// Signing in to Google Drive, Dropbox and OneDrive, and keeping the sign-in fresh.
//
// Every provider uses the same flow (OAuth 2 with PKCE): Seymour sends the person to the
// provider's own sign-in page, the provider sends them back to callback.html with a
// one-time code, and Seymour swaps the code for tokens. Dropbox does the swap directly
// with the page. Google and Microsoft only give long-lived sign-ins to apps holding a
// secret, so for them the swap goes through Seymour's relay, which adds the secret and
// keeps nothing. Tokens stay on this device (IndexedDB), never in the cloud folder.

import { SignedOut } from './http.js';

export const REDIRECT_PATH = '/02-sync/callback.html';

export const PROVIDERS = {
  dropbox: {
    label: 'Dropbox',
    authorizeUrl: 'https://www.dropbox.com/oauth2/authorize',
    tokenUrl: 'https://api.dropboxapi.com/oauth2/token', // direct: no secret needed
    params: (cfg) => ({ client_id: cfg.appKey, token_access_type: 'offline' }),
    clientId: (cfg) => cfg.appKey,
  },
  google: {
    label: 'Google Drive',
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    relay: true,
    params: (cfg) => ({
      client_id: cfg.clientId, scope: 'https://www.googleapis.com/auth/drive.file',
      access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true',
    }),
    clientId: (cfg) => cfg.clientId,
  },
  microsoft: {
    label: 'OneDrive',
    authorizeUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    relay: true,
    params: (cfg) => ({
      // User.Read only shows which Microsoft account is connected.
      client_id: cfg.clientId, scope: 'https://graph.microsoft.com/Files.ReadWrite.AppFolder https://graph.microsoft.com/User.Read offline_access',
      response_mode: 'query', prompt: 'select_account',
    }),
    clientId: (cfg) => cfg.clientId,
  },
};

/* ----------------------------------------------------------- small store */

function idb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('seymour-spike2', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export async function kvGet(key) {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const r = db.transaction('kv').objectStore('kv').get(key);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export async function kvSet(key, value) {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('kv', 'readwrite');
    if (value === undefined) tx.objectStore('kv').delete(key); else tx.objectStore('kv').put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/* ------------------------------------------------------------------ PKCE */

const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const randomString = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)));
async function challengeFor(verifier) {
  return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
}

let configPromise = null;
export function relayConfig() {
  configPromise ??= fetch('/api/config').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  return configPromise;
}

// Main thread: sends the person to the provider's sign-in page.
export async function startSignIn(provider) {
  const p = PROVIDERS[provider];
  const cfg = (await relayConfig())[provider];
  if (!cfg) throw new Error(`${p.label} isn't set up yet.`);
  const verifier = randomString(48);
  const state = randomString(16);
  sessionStorage.setItem(`seymour-signin-${state}`, JSON.stringify({ provider, verifier, back: location.href }));
  const url = new URL(p.authorizeUrl);
  const params = {
    ...p.params(cfg), response_type: 'code', redirect_uri: location.origin + REDIRECT_PATH, state,
    code_challenge: await challengeFor(verifier), code_challenge_method: 'S256',
  };
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  location.assign(url.toString());
}

async function tokenRequest(provider, body) {
  const p = PROVIDERS[provider];
  let res;
  if (p.relay) {
    res = await fetch('/api/auth/token', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ provider, ...body }) });
  } else {
    const cfg = (await relayConfig())[provider];
    res = await fetch(p.tokenUrl, { method: 'POST', body: new URLSearchParams({ ...body, client_id: p.clientId(cfg) }) });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    const err = new Error(data.error_description || data.error || `Sign-in failed (${res.status})`);
    err.code = data.error;
    throw err;
  }
  return data;
}

function save(provider, data, previous = {}) {
  const tokens = {
    provider,
    access_token: data.access_token,
    // Dropbox and Google keep the same refresh token; Microsoft sends a new one each time.
    refresh_token: data.refresh_token || previous.refresh_token,
    expires_at: Date.now() + (Number(data.expires_in) || 3600) * 1000,
    scope: data.scope || previous.scope, // what this sign-in was allowed; refreshes ask for the same
    connected_at: previous.connected_at || Date.now(),
  };
  return kvSet(`tokens:${provider}`, tokens).then(() => tokens);
}

// Callback page: swaps the code for tokens. Returns where to go back to.
export async function finishSignIn(search = location.search) {
  const q = new URLSearchParams(search);
  const state = q.get('state');
  const saved = state && sessionStorage.getItem(`seymour-signin-${state}`);
  if (!saved) throw new Error('This sign-in link has expired or was opened in a different tab. Start again from Seymour.');
  sessionStorage.removeItem(`seymour-signin-${state}`);
  const { provider, verifier, back } = JSON.parse(saved);
  if (q.get('error')) throw new Error(q.get('error_description') || q.get('error'));
  const data = await tokenRequest(provider, {
    grant_type: 'authorization_code', code: q.get('code'), code_verifier: verifier, redirect_uri: location.origin + REDIRECT_PATH,
  });
  if (!data.refresh_token) throw new Error(`${PROVIDERS[provider].label} didn't allow a lasting sign-in.`);
  await save(provider, data);
  await kvSet('provider', provider);
  return { provider, back };
}

// Any context: a valid access token, refreshing it when it's about to run out.
const refreshing = new Map();
export function tokensFor(provider) {
  return {
    async get({ force = false } = {}) {
      const t = await kvGet(`tokens:${provider}`);
      if (!t) throw new SignedOut(PROVIDERS[provider].label);
      if (!force && t.expires_at - Date.now() > 120_000) return t.access_token;
      if (!refreshing.has(provider)) {
        refreshing.set(provider, (async () => {
          try {
            const data = await tokenRequest(provider, { grant_type: 'refresh_token', refresh_token: t.refresh_token, ...(t.scope && PROVIDERS[provider].relay ? { scope: t.scope } : {}) });
            return (await save(provider, data, t)).access_token;
          } catch (e) {
            if (e.code === 'invalid_grant') { await kvSet(`tokens:${provider}`, undefined); throw new SignedOut(PROVIDERS[provider].label); }
            throw e;
          } finally {
            refreshing.delete(provider);
          }
        })());
      }
      return refreshing.get(provider);
    },
  };
}

export async function signOut(provider) {
  await kvSet(`tokens:${provider}`, undefined);
  if ((await kvGet('provider')) === provider) await kvSet('provider', undefined);
}
