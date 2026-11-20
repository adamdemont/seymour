// Signing in to cloud storage (docs/security.md, "Signing in to cloud storage"), ported
// from spike 2 (spikes/02-sync/cloud/auth.js). Every provider uses the same flow, OAuth 2
// with a one-time state and, where the provider takes it, PKCE (S256):
//
//   1. startSignIn: the page makes a verifier and a state, keeps them in this tab's session
//      storage, and goes to the provider's own sign-in page.
//   2. The provider comes back to Seymour's return address, /connect/done, with a one-time
//      code. takeReturn takes the code out of the address bar at once.
//   3. finishSignIn checks the state is one this tab started, and not long ago, then swaps
//      the code for tokens. Dropbox swaps it directly with the page. Google, Microsoft and
//      Box only give lasting sign-ins to apps holding a secret, so their swap goes through
//      Seymour's relay (relay/src/index.js), which adds the secret and keeps nothing. Box
//      doesn't take PKCE (its reference names no code_challenge), so its return rests on
//      the state, the secret and a code that lasts 30 seconds.
//
// Tokens are kept in this device's encrypted store (security/secrets.js), one entry per
// library, never in the library, the cloud folder, a backup or an export. Where to go
// afterwards is always Settings → Sync and data, never read from the address.
//
// tokensFor gives the library worker (or the page) a valid access token, refreshing it
// when it's about to run out. Microsoft and Box hand out a new refresh token each time and
// refuse the old one, so a refresh happens under a lock every tab and worker shares, and
// whoever waited reads the new tokens instead of refreshing again. A refresh the provider
// refuses ends the sign-in (SignedOut): the Logs show sync.signed-out with Reconnect.

import { openSecrets } from '../../security/secrets.js';
import { FolderError } from '../folder.js';
import { SignedOut } from './http.js';

/** Seymour's own return address; each provider's console lists it (docs/api-access.md). */
export const RETURN_PATH = '/connect/done';
const STARTED = 'seymour-signin:'; // this tab's session storage: sign-ins it started
const MAX_AGE = 15 * 60_000; // a return later than this is refused
const EARLY = 120_000; // a token is refreshed this long before it runs out

/**
 * @typedef {object} Cloud
 * @property {string} label
 * @property {string} authorize the provider's sign-in page
 * @property {string} [token] where the code is swapped, when it's done directly (Dropbox)
 * @property {boolean} relay whether the swap goes through Seymour's relay
 * @property {boolean} pkce
 * @property {(config: any) => Record<string, string>} params
 * @property {(config: any) => string} clientId
 */
/** @type {Record<string, Cloud>} */
export const CLOUDS = {
  google: {
    label: 'Google Drive',
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    relay: true,
    pkce: true,
    params: (c) => ({ client_id: c.clientId, scope: 'https://www.googleapis.com/auth/drive.file', access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true' }),
    clientId: (c) => c.clientId,
  },
  dropbox: {
    label: 'Dropbox',
    authorize: 'https://www.dropbox.com/oauth2/authorize',
    token: 'https://api.dropboxapi.com/oauth2/token',
    relay: false,
    pkce: true,
    params: (c) => ({ client_id: c.appKey, token_access_type: 'offline' }),
    clientId: (c) => c.appKey,
  },
  microsoft: {
    label: 'OneDrive',
    authorize: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    relay: true,
    pkce: true,
    // User.Read only shows which Microsoft account is connected.
    params: (c) => ({ client_id: c.clientId, scope: 'https://graph.microsoft.com/Files.ReadWrite.AppFolder https://graph.microsoft.com/User.Read offline_access', response_mode: 'query', prompt: 'select_account' }),
    clientId: (c) => c.clientId,
  },
  box: {
    label: 'Box',
    authorize: 'https://account.box.com/api/oauth2/authorize',
    relay: true,
    pkce: false,
    params: (c) => ({ client_id: c.clientId }),
    clientId: (c) => c.clientId,
  },
};
/** In the order Settings offers them. */
export const KINDS = ['google', 'dropbox', 'microsoft', 'box'];
const label = (/** @type {string | undefined} */ kind) => CLOUDS[kind ?? '']?.label ?? 'cloud storage';

/** Why a return to /connect/done wasn't accepted: other-tab, stale, declined, failed, no-lasting or not-ready. */
export class SignInRefused extends Error {
  /** @param {string} code @param {string} [detail] @param {string} [kind] */
  constructor(code, detail = '', kind = '') {
    super(`Sign-in not finished (${code})${detail ? `: ${detail}` : ''}`);
    this.name = 'SignInRefused';
    this.code = code;
    this.detail = detail;
    this.kind = kind;
  }
}

/**
 * A library's sign-in, as kept (encrypted) in the device's store.
 * @typedef {{ kind: string, clientId: string, account: { name: string, email: string } | null, access_token: string | null, refresh_token: string | null, expires_at: number, scope: string, connected_at: number }} SignIn
 */
/** @typedef {{ get: (id: string) => Promise<any>, set: (id: string, value: any) => Promise<void>, delete: (id: string) => Promise<void> }} Store */
/**
 * What the sign-in uses from where it runs; the tests give their own.
 * @typedef {{ origin: string, fetch: (url: string, init?: RequestInit) => Promise<Response>, now: () => number, store: () => Promise<Store>, locks: any, session: Storage | undefined }} Env
 */

/** @type {Promise<Store> | null} */ let opened = null;
/** @returns {Env} */
const defaults = () => ({
  origin: globalThis.location?.origin ?? '',
  fetch: (url, init) => globalThis.fetch(url, init),
  now: () => Date.now(),
  store: () => (opened ??= openSecrets().catch((/** @type {unknown} */ e) => { opened = null; throw e; })),
  locks: /** @type {any} */ (globalThis.navigator)?.locks ?? null,
  session: sessionStore(),
});
/** This tab's session storage; none in a worker, or where the browser refuses it. */
function sessionStore() {
  try { return globalThis.sessionStorage; } catch { return undefined; }
}
const use = (/** @type {Partial<Env>} */ env = {}) => /** @type {Env} */ ({ ...defaults(), ...env });
const entryId = (/** @type {string} */ library) => `sync:${library}`;

const b64url = (/** @type {Uint8Array} */ bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const randomString = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)));
/** The PKCE challenge for a verifier (S256). @param {string} verifier */
export async function challengeFor(verifier) {
  return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
}

/* ------------------------------------------------------------------ the page's side */

/**
 * The provider's sign-in address for a library; the page goes there. Throws if the relay
 * says this provider isn't set up.
 * @param {string} kind
 * @param {{ library: string, config: any, more?: 'sharing' }} options config: the relay's /api/config; more: a permission
 *   beyond syncing's, asked for when it's first needed (Dropbox's sharing.write, for a calendar feed's link), with the ones already given
 * @param {Partial<Env>} [env]
 */
export async function startSignIn(kind, { library, config, more }, env = {}) {
  const e = use(env);
  const cloud = CLOUDS[kind];
  const cfg = config?.[kind];
  if (!cloud || !cfg?.ready || !e.session) throw new SignInRefused('not-ready', '', kind);
  forgetOld(e);
  const state = randomString(16);
  const verifier = cloud.pkce ? randomString(48) : null;
  e.session.setItem(STARTED + state, JSON.stringify({ kind, library, verifier, clientId: cloud.clientId(cfg), at: e.now() }));
  const url = new URL(cloud.authorize);
  /** @type {Record<string, string>} */ const params = { ...cloud.params(cfg), response_type: 'code', redirect_uri: e.origin + RETURN_PATH, state };
  if (verifier) Object.assign(params, { code_challenge: await challengeFor(verifier), code_challenge_method: 'S256' });
  if (more === 'sharing' && kind === 'dropbox') Object.assign(params, { scope: 'sharing.write', include_granted_scopes: 'user' });
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.href;
}

/** Sign-ins this tab started and never finished, once they're too old to be accepted. @param {Env} e */
function forgetOld(e) {
  const session = /** @type {Storage} */ (e.session);
  for (let i = session.length - 1; i >= 0; i -= 1) {
    const key = session.key(i);
    if (!key?.startsWith(STARTED)) continue;
    try { if (e.now() - JSON.parse(String(session.getItem(key))).at <= MAX_AGE) continue; } catch { /* unreadable: goes */ }
    session.removeItem(key);
  }
}

/**
 * The return's query, taken out of the address bar at once, so the code isn't left in
 * the browser's history or shown on screen.
 * @param {{ search: string, pathname: string }} [where]
 * @param {{ replaceState: (data: any, unused: string, url: string) => void }} [history]
 */
export function takeReturn(where = globalThis.location, history = globalThis.history) {
  const search = where.search;
  if (search) history.replaceState(null, '', where.pathname);
  return search;
}

/**
 * Checks a return is one this tab started, recently, then swaps its code for tokens. The
 * start is used up either way, so a return can't be accepted twice.
 * @param {string} search the return's query
 * @param {Partial<Env>} [env]
 * @returns {Promise<{ kind: string, library: string, signIn: SignIn }>}
 */
export async function finishSignIn(search, env = {}) {
  const e = use(env);
  const session = /** @type {Storage} */ (e.session);
  const q = new URLSearchParams(search);
  const state = q.get('state') ?? '';
  const raw = state ? session.getItem(STARTED + state) : null;
  if (state) session.removeItem(STARTED + state);
  if (!raw) throw new SignInRefused('other-tab');
  /** @type {{ kind: string, library: string, verifier: string | null, clientId: string, at: number }} */ let started;
  try { started = JSON.parse(raw); } catch { throw new SignInRefused('other-tab'); }
  const { kind } = started;
  if (!CLOUDS[kind] || !(e.now() - started.at <= MAX_AGE && e.now() >= started.at)) throw new SignInRefused('stale', '', kind);
  const error = q.get('error');
  if (error) throw new SignInRefused(error === 'access_denied' ? 'declined' : 'failed', q.get('error_description') || error, kind);
  const code = q.get('code');
  if (!code) throw new SignInRefused('failed', 'no code came back', kind);
  let data;
  try {
    data = await tokenRequest(kind, { grant_type: 'authorization_code', code, ...(started.verifier ? { code_verifier: started.verifier } : {}), redirect_uri: e.origin + RETURN_PATH }, started.clientId, e);
  } catch (err) {
    throw new SignInRefused('failed', String(/** @type {any} */ (err)?.message ?? err), kind);
  }
  if (!data.refresh_token) throw new SignInRefused('no-lasting', '', kind);
  return { kind, library: started.library, signIn: kept(kind, started.clientId, data, null, e.now()) };
}

/** Keeps a library's sign-in, encrypted. @param {string} library @param {SignIn} signIn @param {Partial<Env>} [env] */
export async function saveSignIn(library, signIn, env = {}) {
  await (await use(env).store()).set(entryId(library), signIn);
}

/**
 * Which provider and account a library is signed in to, without its tokens; null if none.
 * @param {string} library @param {Partial<Env>} [env]
 * @returns {Promise<{ kind: string, account: { name: string, email: string } | null, connectedAt: number, signedOut: boolean } | null>}
 */
export async function signInFor(library, env = {}) {
  const s = /** @type {SignIn | null} */ (await (await use(env).store()).get(entryId(library)));
  return s && CLOUDS[s.kind] ? { kind: s.kind, account: s.account ?? null, connectedAt: s.connected_at, signedOut: !s.refresh_token } : null;
}

/**
 * Signs a library out: where the provider allows it (Google and Dropbox) the sign-in is
 * ended there too, so the tokens are no use to anyone; then they're deleted here.
 * @param {string} library @param {Partial<Env>} [env]
 */
export async function forgetSignIn(library, env = {}) {
  const e = use(env);
  const store = await e.store();
  const s = /** @type {SignIn | null} */ (await store.get(entryId(library)));
  try {
    if (s?.kind === 'google' && (s.refresh_token || s.access_token)) {
      await e.fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(String(s.refresh_token || s.access_token))}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' } });
    } else if (s?.kind === 'dropbox' && s.refresh_token) {
      // Ending any of its access tokens ends the refresh token too.
      const token = await tokensFor(library, env).get();
      await e.fetch('https://api.dropboxapi.com/2/auth/token/revoke', { method: 'POST', headers: { authorization: `Bearer ${token}` } });
    }
  } catch { /* deleted here either way */ }
  await store.delete(entryId(library));
}

/* ------------------------------------------------------------------ tokens, anywhere */

/**
 * The code or refresh token, swapped for tokens. Throws an error carrying the provider's
 * OAuth error (oauth: 'invalid_grant' when the sign-in has ended).
 * @param {string} kind @param {Record<string, string>} body @param {string} clientId @param {Env} e
 * @returns {Promise<any>}
 */
async function tokenRequest(kind, body, clientId, e) {
  const cloud = CLOUDS[kind];
  let res;
  try {
    res = cloud.relay
      ? await e.fetch(`${e.origin}/api/auth/token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ provider: kind, ...body }) })
      : await e.fetch(/** @type {string} */ (cloud.token), { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ ...body, client_id: clientId }) });
  } catch {
    throw Object.assign(new Error(`couldn't reach ${cloud.label}`), { oauth: 'network' });
  }
  const data = await res.json().catch(() => ({}));
  if (res.ok && data.access_token) return data;
  throw Object.assign(new Error(String(data.error_description || data.error || `${cloud.label} answered ${res.status}`)), { oauth: String(data.error || res.status) });
}

/** @param {string} kind @param {string} clientId @param {any} data @param {SignIn | null} previous @param {number} now @returns {SignIn} */
const kept = (kind, clientId, data, previous, now) => ({
  kind,
  clientId,
  account: previous?.account ?? null,
  access_token: String(data.access_token),
  // Dropbox and Google keep the same refresh token; Microsoft and Box send a new one each time.
  refresh_token: data.refresh_token || previous?.refresh_token || null,
  expires_at: now + (Number(data.expires_in) || 3600) * 1000,
  scope: data.scope || previous?.scope || '', // what this sign-in was allowed; Microsoft's refreshes ask for the same
  connected_at: previous?.connected_at ?? now,
});

/** @type {Map<string, Promise<unknown>>} where there are no Web Locks (the tests) */ const queued = new Map();
/** @template T @param {string} name @param {() => Promise<T>} fn @param {any} locks @returns {Promise<T>} */
function exclusive(name, fn, locks) {
  if (locks?.request) return locks.request(name, fn);
  const run = (queued.get(name) ?? Promise.resolve()).then(fn, fn);
  queued.set(name, run.catch(() => {}));
  return run;
}

/**
 * A library's access token, in the page or a worker: the kept one while it has more than
 * two minutes left, otherwise a refreshed one. force: the last one given was refused.
 * @param {string} library @param {Partial<Env>} [env]
 * @returns {import('./http.js').Tokens}
 */
export function tokensFor(library, env = {}) {
  const e = use(env);
  const id = entryId(library);
  /** @type {string | null} */ let given = null;
  return {
    async get({ force = false } = {}) {
      const store = await e.store();
      let s = /** @type {SignIn | null} */ (await store.get(id));
      if (!s?.refresh_token) throw new SignedOut(label(s?.kind));
      if (!force && s.access_token && s.expires_at - e.now() > EARLY) return (given = s.access_token);
      const refused = force ? given : null;
      return exclusive(`seymour-signin:${library}`, async () => {
        s = /** @type {SignIn | null} */ (await store.get(id)); // another tab or the worker may have refreshed it meanwhile
        if (!s?.refresh_token) throw new SignedOut(label(s?.kind));
        if (s.access_token && s.access_token !== refused && s.expires_at - e.now() > EARLY) return (given = s.access_token);
        let data;
        try {
          data = await tokenRequest(s.kind, { grant_type: 'refresh_token', refresh_token: s.refresh_token, ...(s.kind === 'microsoft' && s.scope ? { scope: s.scope } : {}) }, s.clientId, e);
        } catch (err) {
          if (/** @type {any} */ (err).oauth === 'invalid_grant') {
            // The sign-in has ended. Which provider and account stay, for Reconnect.
            await store.set(id, { ...s, access_token: null, refresh_token: null, expires_at: 0 });
            throw new SignedOut(label(s.kind));
          }
          throw new FolderError(`Couldn't renew the sign-in to ${label(s.kind)}: ${/** @type {any} */ (err).message}`, { status: 503, code: 'refresh' });
        }
        const next = kept(s.kind, s.clientId, data, s, e.now());
        await store.set(id, next);
        return (given = /** @type {string} */ (next.access_token));
      }, e.locks);
    },
  };
}
