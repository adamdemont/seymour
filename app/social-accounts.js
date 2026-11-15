// Your own social accounts, connected (modules/social.md, Connect your account; 9.7; R7
// step 5): Mastodon by signing in on your server (OAuth with PKCE), Bluesky with an app
// password (never kept: it's swapped for a session at once). Then Like, Boost or Repost,
// Bookmark, Reply and Follow from Seymour, and import who you follow. Tokens live in this
// device's encrypted store (security/secrets.js), one entry per account, never in the
// library, a backup or an export, and never sent through Seymour's relay: every call goes
// straight from this page to your server, which both networks allow. Disconnect ends the
// sign-in there where the network allows it, then deletes it here.

import { openSecrets } from '../security/secrets.js';
import { BLUESKY } from '@core/social-networks.js';
import { mastodonStatusAt } from './social-reader.js';

/** Where your server sends you back after you sign in. */
export const SOCIAL_RETURN = '/connect/social';
const STARTED = 'seymour-social:';
const MAX_AGE = 15 * 60_000;
const SCOPES = 'read write:favourites write:bookmarks write:statuses write:follows'; // Mastodon's scopes (its API's spelling)
const PREFIX = 'social:';

/** @typedef {{ network: 'Mastodon', id: string, acct: string, server: string, token: string, accountId: string, connectedAt: number }} MastodonSignIn */
/** @typedef {{ network: 'Bluesky', id: string, handle: string, did: string, pds: string, accessJwt: string, refreshJwt: string, connectedAt: number }} BlueskySignIn */
/** @typedef {MastodonSignIn | BlueskySignIn} SignIn */
/** @typedef {{ id: string, network: string, handle: string, server: string, connectedAt: number }} Connected */

/** Why connecting or acting didn't work, in a word the page has words for (frame.connect.error.<code>). */
export class SocialRefused extends Error {
  constructor(/** @type {string} */ code, detail = '') { super(detail || code); this.code = code; this.name = 'SocialRefused'; }
}

/** @type {Promise<any> | null} */ let opened = null;
const store = () => (opened ??= openSecrets().catch((e) => { opened = null; throw e; }));
const b64url = (/** @type {Uint8Array} */ bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)));
const challenge = async (/** @type {string} */ v) => b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))));

/** A JSON call straight to a network, or SocialRefused with what it said. @param {string} url @param {RequestInit & { json?: any }} [init] */
async function call(url, init = {}) {
  const { json, ...rest } = init;
  /** @type {Response} */ let r;
  try {
    r = await fetch(url, { ...rest, referrerPolicy: 'no-referrer', credentials: 'omit',
      ...(json !== undefined ? { body: JSON.stringify(json), headers: { 'content-type': 'application/json', ...(rest.headers ?? {}) } } : {}) });
  } catch (e) { throw new SocialRefused('unreachable', String(/** @type {any} */ (e)?.message ?? e)); }
  const text = await r.text();
  /** @type {any} */ let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = null; }
  if (!r.ok) {
    const said = body?.error_description || body?.message || body?.error || `HTTP ${r.status}`;
    throw new SocialRefused(r.status === 401 || body?.error === 'ExpiredToken' || body?.error === 'invalid_token' ? 'signedOut' : r.status === 404 ? 'notFound' : 'refused', String(said));
  }
  return body;
}
const serverOf = (/** @type {string} */ raw) => {
  const s = String(raw ?? '').trim().replace(/^@?[\w.-]+@/, '').replace(/^https?:\/\//i, '').replace(/\/.*$/, '').toLowerCase();
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s) ? s : null;
};

/* ------------------------------------------------------------------ what's connected */

/** The accounts connected on this device, without their tokens. @returns {Promise<Connected[]>} */
export async function connected() {
  const s = await store();
  const ids = (await s.ids()).filter((/** @type {string} */ id) => id.startsWith(PREFIX));
  const out = [];
  for (const id of ids) {
    const v = /** @type {SignIn | null} */ (await s.get(id));
    if (v) out.push({ id, network: v.network, handle: v.network === 'Mastodon' ? `@${v.acct}` : `@${v.handle}`, server: v.network === 'Mastodon' ? v.server : v.pds.replace(/^https:\/\//, ''), connectedAt: v.connectedAt });
  }
  return out.sort((a, b) => a.connectedAt - b.connectedAt);
}

/** The first account connected on a network, with its tokens. @param {string} network */
async function signInOn(network) {
  const s = await store();
  for (const id of await s.ids()) {
    if (!String(id).startsWith(PREFIX)) continue;
    const v = /** @type {SignIn | null} */ (await s.get(id));
    if (v?.network === network) return v;
  }
  return null;
}
/** Which networks have an account connected here. @returns {Promise<Set<string>>} */
export async function connectedNetworks() { return new Set((await connected()).map((c) => c.network)); }

/* ------------------------------------------------------------------ Mastodon */

/**
 * Starts signing in on a Mastodon server: Seymour registered with it (once per server, kept
 * on this device), then your server's own sign-in page, where the page goes.
 * @param {string} raw a server, or a handle on it
 * @returns {Promise<string>} the address to go to
 */
export async function startMastodon(raw, origin = location.origin) {
  const server = serverOf(raw);
  if (!server) throw new SocialRefused('server');
  const s = await store();
  const redirect = origin + SOCIAL_RETURN;
  let app = await s.get(`social-app:${server}`);
  if (!app || app.redirect !== redirect) {
    const made = await call(`https://${server}/api/v1/apps`, { method: 'POST', json: { client_name: 'Seymour', redirect_uris: redirect, scopes: SCOPES, website: origin } });
    if (!made?.client_id) throw new SocialRefused('server');
    app = { clientId: made.client_id, clientSecret: made.client_secret ?? null, redirect };
    await s.set(`social-app:${server}`, app);
  }
  const state = random(16);
  const verifier = random(48);
  sessionStorage.setItem(STARTED + state, JSON.stringify({ server, verifier, at: Date.now() }));
  const u = new URL(`https://${server}/oauth/authorize`);
  for (const [k, v] of Object.entries({ client_id: app.clientId, redirect_uri: redirect, response_type: 'code', scope: SCOPES, state, code_challenge: await challenge(verifier), code_challenge_method: 'S256' })) u.searchParams.set(k, v);
  return u.href;
}

/**
 * Your server's return: checked against a sign-in this tab started, recently; the code
 * swapped for a token and the account it signs in as kept.
 * @param {string} search @returns {Promise<Connected>}
 */
export async function finishMastodon(search, origin = location.origin) {
  const q = new URLSearchParams(search);
  const state = q.get('state') ?? '';
  const raw = state ? sessionStorage.getItem(STARTED + state) : null;
  if (state) sessionStorage.removeItem(STARTED + state);
  if (!raw) throw new SocialRefused('otherTab');
  const started = JSON.parse(raw);
  if (Date.now() - started.at > MAX_AGE) throw new SocialRefused('stale');
  if (q.get('error')) throw new SocialRefused(q.get('error') === 'access_denied' ? 'declined' : 'refused', q.get('error_description') ?? '');
  const code = q.get('code');
  if (!code) throw new SocialRefused('refused', 'no code came back');
  const s = await store();
  const app = await s.get(`social-app:${started.server}`);
  if (!app) throw new SocialRefused('stale');
  const tok = await call(`https://${started.server}/oauth/token`, { method: 'POST', json: { grant_type: 'authorization_code', code, client_id: app.clientId, client_secret: app.clientSecret ?? undefined,
    redirect_uri: origin + SOCIAL_RETURN, code_verifier: started.verifier, scope: SCOPES } });
  if (!tok?.access_token) throw new SocialRefused('refused', 'no token came back');
  const me = await call(`https://${started.server}/api/v1/accounts/verify_credentials`, { headers: { authorization: `Bearer ${tok.access_token}` } });
  const acct = String(me.acct ?? '').includes('@') ? me.acct : `${me.acct}@${started.server}`;
  /** @type {MastodonSignIn} */ const v = { network: 'Mastodon', id: `${PREFIX}mastodon:${acct.toLowerCase()}`, acct, server: started.server, token: tok.access_token, accountId: String(me.id), connectedAt: Date.now() };
  await s.set(v.id, v);
  return { id: v.id, network: 'Mastodon', handle: `@${acct}`, server: v.server, connectedAt: v.connectedAt };
}

/** A post's id on your server: looked up there by its address, which brings it in if it's elsewhere. @param {MastodonSignIn} me @param {string} url */
async function idOnServer(me, url) {
  const at = mastodonStatusAt(url);
  if (at && at.host === me.server) return at.id;
  const r = await call(`https://${me.server}/api/v2/search?q=${encodeURIComponent(url)}&type=statuses&resolve=true&limit=1`, { headers: { authorization: `Bearer ${me.token}` } });
  const id = r?.statuses?.[0]?.id;
  if (!id) throw new SocialRefused('notFound');
  return String(id);
}

/* ------------------------------------------------------------------ Bluesky */

/** Where an account's data is kept (its PDS), from its DID's document. @param {string} did */
async function pdsOf(did) {
  const doc = did.startsWith('did:web:') ? await call(`https://${did.slice(8)}/.well-known/did.json`) : await call(`https://plc.directory/${did}`);
  const svc = (doc?.service ?? []).find((/** @type {any} */ x) => x.id === '#atproto_pds' || x.type === 'AtprotoPersonalDataServer');
  return String(svc?.serviceEndpoint ?? 'https://bsky.social').replace(/\/$/, '');
}

/**
 * Connects a Bluesky account with an app password (Bluesky, Settings, Privacy and security,
 * App passwords). The password is swapped for a session at once and never kept.
 * @param {string} handle @param {string} password @returns {Promise<Connected>}
 */
export async function connectBluesky(handle, password) {
  const h = String(handle ?? '').trim().replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h) && !h.startsWith('did:')) throw new SocialRefused('handle');
  if (!/^[a-z0-9]{4}(-[a-z0-9]{4}){3}$/i.test(String(password ?? '').trim())) throw new SocialRefused('appPassword');
  const did = h.startsWith('did:') ? h : (await call(`${BLUESKY}/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(h)}`))?.did;
  if (!did) throw new SocialRefused('handle');
  const pds = await pdsOf(did);
  const sess = await call(`${pds}/xrpc/com.atproto.server.createSession`, { method: 'POST', json: { identifier: did, password: password.trim() } });
  /** @type {BlueskySignIn} */ const v = { network: 'Bluesky', id: `${PREFIX}bluesky:${sess.did}`, handle: sess.handle, did: sess.did, pds, accessJwt: sess.accessJwt, refreshJwt: sess.refreshJwt, connectedAt: Date.now() };
  await (await store()).set(v.id, v);
  return { id: v.id, network: 'Bluesky', handle: `@${v.handle}`, server: pds.replace(/^https:\/\//, ''), connectedAt: v.connectedAt };
}

/** A call as your Bluesky account, its session renewed once when it has run out. @param {BlueskySignIn} me @param {string} method @param {any} [body] */
async function asBluesky(me, method, body) {
  const go = (/** @type {string} */ jwt) => call(`${me.pds}/xrpc/${method}`, body === undefined ? { headers: { authorization: `Bearer ${jwt}` } } : { method: 'POST', json: body, headers: { authorization: `Bearer ${jwt}` } });
  try { return await go(me.accessJwt); } catch (e) {
    if (!(e instanceof SocialRefused) || e.code !== 'signedOut') throw e;
    const fresh = await call(`${me.pds}/xrpc/com.atproto.server.refreshSession`, { method: 'POST', headers: { authorization: `Bearer ${me.refreshJwt}` } });
    Object.assign(me, { accessJwt: fresh.accessJwt, refreshJwt: fresh.refreshJwt });
    await (await store()).set(me.id, me);
    return go(me.accessJwt);
  }
}
/** A post's address and version (uri and cid), and its thread's first post, from the public reader. @param {string} uri */
async function blueskyRef(uri) {
  const r = await call(`${BLUESKY}/app.bsky.feed.getPosts?uris=${encodeURIComponent(uri)}`);
  const p = r?.posts?.[0];
  if (!p?.cid) throw new SocialRefused('notFound');
  const root = p.record?.reply?.root ?? { uri: p.uri, cid: p.cid };
  return { uri: p.uri, cid: p.cid, root: { uri: root.uri, cid: root.cid } };
}
const record = (/** @type {BlueskySignIn} */ me, /** @type {string} */ collection, /** @type {any} */ rec) =>
  asBluesky(me, 'com.atproto.repo.createRecord', { repo: me.did, collection, record: { $type: collection, createdAt: new Date().toISOString(), ...rec } });

/* ------------------------------------------------------------------ acting on a post or an account */

/** What each network lets Seymour do for you. */
export const ACTS = /** @type {Record<string, string[]>} */ ({ Mastodon: ['like', 'boost', 'bookmark', 'reply'], Bluesky: ['like', 'boost', 'reply'] });

/**
 * Likes, boosts (reposts), bookmarks or replies to a post as your account on its network.
 * @param {{ network: string, url: string | null, externalId: string | null }} post
 * @param {'like' | 'boost' | 'bookmark' | 'reply'} act
 * @param {string} [text] a reply's words
 */
export async function actOn(post, act, text = '') {
  const me = await signInOn(post.network);
  if (!me) throw new SocialRefused('notConnected');
  if (me.network === 'Mastodon') {
    const id = await idOnServer(me, String(post.url));
    const auth = { authorization: `Bearer ${me.token}` };
    if (act === 'reply') return call(`https://${me.server}/api/v1/statuses`, { method: 'POST', headers: auth, json: { status: text, in_reply_to_id: id } });
    const verb = { like: 'favourite', boost: 'reblog', bookmark: 'bookmark' }[act]; // (its API's spelling)
    return call(`https://${me.server}/api/v1/statuses/${id}/${verb}`, { method: 'POST', headers: auth });
  }
  const ref = await blueskyRef(String(post.externalId));
  if (act === 'like') return record(me, 'app.bsky.feed.like', { subject: { uri: ref.uri, cid: ref.cid } });
  if (act === 'boost') return record(me, 'app.bsky.feed.repost', { subject: { uri: ref.uri, cid: ref.cid } });
  if (act === 'reply') return record(me, 'app.bsky.feed.post', { text, reply: { root: ref.root, parent: { uri: ref.uri, cid: ref.cid } } });
  throw new SocialRefused('notHere');
}

/**
 * Follows an account on its network as your account there.
 * @param {{ network: string, address: string }} who its Seymour address (its feed, or its Bluesky profile)
 */
export async function followThere(who) {
  const me = await signInOn(who.network);
  if (!me) throw new SocialRefused('notConnected');
  if (me.network === 'Mastodon') {
    const m = /^https:\/\/([^/]+)\/@([\w.-]+?)(?:\.rss)?$/.exec(who.address);
    if (!m) throw new SocialRefused('notHere');
    const auth = { authorization: `Bearer ${me.token}` };
    const r = await call(`https://${me.server}/api/v2/search?q=${encodeURIComponent(`@${m[2]}@${m[1]}`)}&type=accounts&resolve=true&limit=1`, { headers: auth });
    const id = r?.accounts?.[0]?.id;
    if (!id) throw new SocialRefused('notFound');
    return call(`https://${me.server}/api/v1/accounts/${id}/follow`, { method: 'POST', headers: auth });
  }
  const m = /bsky\.app\/profile\/([^/]+)/.exec(who.address);
  if (!m) throw new SocialRefused('notHere');
  const did = m[1].startsWith('did:') ? m[1] : (await call(`${BLUESKY}/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(m[1])}`))?.did;
  if (!did) throw new SocialRefused('notFound');
  return record(me, 'app.bsky.graph.follow', { subject: did });
}

/**
 * Who a connected account follows, to follow in Seymour too: Mastodon's list as your
 * server keeps it (up to 1,000), or Bluesky's.
 * @param {string} id @returns {Promise<{ handle: string, name: string | null, avatar: string | null, address: string }[]>}
 */
export async function followsOf(id) {
  const me = /** @type {SignIn | null} */ (await (await store()).get(id));
  if (!me) throw new SocialRefused('notConnected');
  if (me.network === 'Bluesky') {
    const { blueskyFollows } = await import('./social-finder.js');
    return (await blueskyFollows(me.handle)) ?? [];
  }
  /** @type {any[]} */ const out = [];
  let next = `https://${me.server}/api/v1/accounts/${me.accountId}/following?limit=80`;
  for (let i = 0; i < 13 && next; i += 1) {
    const r = await fetch(next, { headers: { authorization: `Bearer ${me.token}` }, referrerPolicy: 'no-referrer', credentials: 'omit' }).catch(() => null);
    if (!r?.ok) break;
    for (const a of await r.json()) {
      const acct = String(a.acct ?? '').includes('@') ? a.acct : `${a.acct}@${me.server}`;
      const [name, server] = acct.split('@');
      out.push({ handle: `@${acct}`, name: a.display_name || null, avatar: a.avatar_static ?? null, address: `https://${server}/@${name}.rss` });
    }
    next = /<([^>]+)>;\s*rel="next"/.exec(r.headers.get('link') ?? '')?.[1] ?? '';
  }
  return out;
}

/** Disconnects an account: its sign-in ended on its network where it allows it, then deleted here. @param {string} id */
export async function disconnect(id) {
  const s = await store();
  const me = /** @type {SignIn | null} */ (await s.get(id));
  try {
    if (me?.network === 'Mastodon') {
      const app = await s.get(`social-app:${me.server}`);
      if (app) await call(`https://${me.server}/oauth/revoke`, { method: 'POST', json: { client_id: app.clientId, client_secret: app.clientSecret ?? undefined, token: me.token } });
    } else if (me?.network === 'Bluesky') {
      await call(`${me.pds}/xrpc/com.atproto.server.deleteSession`, { method: 'POST', headers: { authorization: `Bearer ${me.refreshJwt}` } });
    }
  } catch { /* deleted here either way */ }
  await s.delete(id);
}
