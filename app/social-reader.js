// Reading a social account the fullest way its network allows (modules/social.md, 9.1; R7
// step 2), its feed when that's all there is. Mastodon and the servers that answer as it does
// (Pixelfed, GoToSocial, Akkoma) from the account's own server; Bluesky accounts, custom
// feeds and lists from its public reader; Nostr notes by public key from public relays. What
// comes back is shaped as the fetch worker's parsed feed, so the checker stores it the same
// way (app/checker.js, storeNew). Each answer is asked straight from this device where the
// site lets a page read it, else through the relay's single route (workers/fetch.js); a
// Nostr relay is a WebSocket the page opens itself.

import { BLUESKY, socialSource, blueskyItem, mastodonItem, nostrItem, blueskyHtml, blueskyPostUrl, mastodonHandle } from '@core/social-networks.js';
import { fetchText } from './checker.js';

/** How many posts one read asks for. */
const PAGE = 40;
/** The fediverse server a Threads account sharing there is asked of: the largest, which hears most of them. */
export const THREADS_VIA = 'mastodon.social';
/** The public relays a Nostr account's notes are asked of, two at once. */
export const RELAYS = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net'];
const RELAY_WAIT_MS = 8000;

/** @typedef {{ ok: true, status: number, feed: { title: string | null, link: string | null, items: any[] } } | { ok: false, code: string, reason?: string, status?: number }} Read */

/** A network's JSON, or the reason it didn't answer. @param {string} url @returns {Promise<{ error?: Read, value?: any }>} */
async function json(url) {
  const r = await fetchText({ url });
  if (!r.ok) return { error: /** @type {Read} */ ({ ok: false, code: r.code ?? 'feed.unreachable', reason: r.reason, status: r.status }) };
  try { return { value: JSON.parse(r.text) }; } catch { return { error: /** @type {Read} */ ({ ok: false, code: 'feed.not-a-feed', reason: 'not JSON' }) }; }
}
const feedOf = (/** @type {string | null} */ title, /** @type {string | null} */ link, /** @type {any[]} */ items) => /** @type {Read} */ ({ ok: true, status: 200, feed: { title, link, items: items.filter(Boolean) } });

/* ------------------------------------------------------------------ Mastodon */

// Servers whose @name pages aren't a fediverse account: their feeds are read as feeds.
const NOT_FEDIVERSE = /(^|\.)(medium\.com|youtube\.com|tiktok\.com|threads\.(net|com)|substack\.com|instagram\.com|x\.com|twitter\.com)$/;
/** Servers that didn't answer Mastodon's API this session: read by their feeds. @type {Set<string>} */ const noApi = new Set();
/** An account's id on its server, once looked up. @type {Map<string, string>} */ const ids = new Map();

/** An account on its server: its id, name and page, or why it couldn't be found. @param {string} host @param {string} name @returns {Promise<{ error?: Read, id?: string, name?: string, url?: string | null }>} */
async function mastodonAccount(host, name) {
  const at = `${host}/${name.toLowerCase()}`;
  if (ids.has(at)) return { id: ids.get(at) };
  const r = await json(`https://${host}/api/v1/accounts/lookup?acct=${encodeURIComponent(name)}`);
  if (r.error) return r;
  const id = r.value && typeof r.value.id === 'string' ? r.value.id : null;
  if (!id) return { error: /** @type {Read} */ ({ ok: false, code: 'feed.not-a-feed' }) };
  ids.set(at, id);
  return { id, name: String(r.value.display_name || r.value.username || name), url: String(r.value.url ?? '') || null };
}

/* ------------------------------------------------------------------ Bluesky */

/** A Bluesky handle as its DID, which a feed's and a list's address are made of. @param {string} actor @returns {Promise<{ error?: Read, did?: string | null }>} */
async function didOf(actor) {
  if (actor.startsWith('did:')) return { did: actor };
  const r = await json(`${BLUESKY}/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(actor)}`);
  return r.error ? r : { did: String(r.value?.did ?? '') || null };
}

/* ------------------------------------------------------------------ Nostr */

/**
 * The notes (kind 1) and profile (kind 0) one relay holds for a public key, until it says
 * it has sent them all or stops answering. Signatures aren't checked (docs/r7-plan.md).
 * @param {string} relay @param {string} pubkey @returns {Promise<any[]>}
 */
export function askRelay(relay, pubkey, wait = RELAY_WAIT_MS) {
  return new Promise((resolve) => {
    /** @type {any[]} */ const got = [];
    /** @type {WebSocket} */ let ws;
    const done = () => { clearTimeout(timer); try { ws.close(); } catch { /* closed */ } resolve(got); };
    const timer = setTimeout(done, wait);
    let open = 2;
    try { ws = new WebSocket(relay); } catch { clearTimeout(timer); resolve(got); return; }
    ws.onopen = () => {
      ws.send(JSON.stringify(['REQ', 'notes', { kinds: [1], authors: [pubkey], limit: PAGE }]));
      ws.send(JSON.stringify(['REQ', 'profile', { kinds: [0], authors: [pubkey], limit: 1 }]));
    };
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(String(ev.data)); } catch { return; }
      if (!Array.isArray(m)) return;
      if (m[0] === 'EVENT' && m[2]?.pubkey === pubkey) got.push(m[2]);
      if (m[0] === 'EOSE' || m[0] === 'CLOSED') { open -= 1; if (!open) done(); }
    };
    ws.onerror = done;
    ws.onclose = done;
  });
}

/** @param {string} pubkey */
async function nostrNotes(pubkey) {
  const answers = await Promise.all(RELAYS.slice(0, 2).map((r) => askRelay(r, pubkey)));
  const events = new Map(answers.flat().filter((e) => typeof e?.id === 'string').map((e) => [e.id, e]));
  if (!events.size) return /** @type {Read} */ ({ ok: false, code: 'feed.unreachable', reason: 'no relay answered' });
  const profiles = [...events.values()].filter((e) => e.kind === 0).sort((a, b) => b.created_at - a.created_at);
  let profile = {}; try { profile = JSON.parse(profiles[0]?.content ?? '{}') ?? {}; } catch { /* none */ }
  const name = /** @type {any} */ (profile).display_name || /** @type {any} */ (profile).name || null;
  const notes = [...events.values()].filter((e) => e.kind === 1).sort((a, b) => b.created_at - a.created_at).slice(0, PAGE);
  return feedOf(name, null, notes.map((e) => nostrItem(e, { name })));
}

/* ------------------------------------------------------------------ any source */

/**
 * A social source read through its network: a parsed feed, the reason it couldn't be read,
 * or null to read it as a feed (the network gives no more than its feed, or its API didn't
 * answer and a feed is there to fall back on).
 * @param {{ address: string, platform?: string | null }} s
 * @returns {Promise<Read | null>}
 */
export async function readSocial(s) {
  const at = socialSource(s.address);
  if (!at) return null;
  if (at.network === 'Nostr') return nostrNotes(at.pubkey);
  if (at.network === 'Bluesky') {
    if (at.kind === 'account') {
      const r = await json(`${BLUESKY}/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(at.actor)}&limit=${PAGE}&filter=posts_with_replies`);
      if (r.error) return null;
      const items = (r.value?.feed ?? []).map(blueskyItem);
      const first = r.value?.feed?.find((/** @type {any} */ f) => !f.reason)?.post?.author;
      return feedOf(first?.displayName || null, `https://bsky.app/profile/${at.actor}`, items);
    }
    const who = await didOf(at.actor);
    if (who.error || !who.did) return who.error ?? { ok: false, code: 'feed.not-a-feed' };
    let uri = `at://${who.did}/${at.kind === 'feed' ? 'app.bsky.feed.generator' : 'app.bsky.graph.list'}/${at.rkey}`;
    if (at.kind === 'pack') {
      const p = await json(`${BLUESKY}/app.bsky.graph.getStarterPack?starterPack=${encodeURIComponent(`at://${who.did}/app.bsky.graph.starterpack/${at.rkey}`)}`);
      const list = p.value?.starterPack?.list?.uri;
      if (p.error || typeof list !== 'string') return p.error ?? { ok: false, code: 'feed.not-a-feed' };
      uri = list;
    }
    const r = await json(`${BLUESKY}/app.bsky.feed.${at.kind === 'feed' ? 'getFeed?feed' : 'getListFeed?list'}=${encodeURIComponent(uri)}&limit=${PAGE}`);
    if (r.error) return r.error;
    return feedOf(null, s.address, (r.value?.feed ?? []).map(blueskyItem));
  }
  // Threads, when the account shares to the fediverse; no feed to fall back on.
  if (at.network === 'Threads') {
    const who = await mastodonAccount(THREADS_VIA, `${at.name}@threads.net`);
    if (who.error) return who.error.status === 404 ? { ok: false, code: 'social.threads-off', reason: 'not sharing to the fediverse' } : who.error;
    const r = await json(`https://${THREADS_VIA}/api/v1/accounts/${who.id}/statuses?limit=${PAGE}`);
    if (r.error || !Array.isArray(r.value)) return r.error ?? { ok: false, code: 'feed.not-a-feed' };
    return feedOf(who.name ?? null, `https://www.threads.net/@${at.name}`, r.value.map((st) => mastodonItem(st, 'threads.net')));
  }
  // Mastodon and the servers that answer as it does; their feed when the API won't.
  if (NOT_FEDIVERSE.test(at.host) || noApi.has(at.host)) return null;
  if (at.kind === 'tag') {
    const r = await json(`https://${at.host}/api/v1/timelines/tag/${encodeURIComponent(at.tag)}?limit=${PAGE}`);
    if (r.error || !Array.isArray(r.value)) return null;
    return feedOf(`#${at.tag}`, `https://${at.host}/tags/${at.tag}`, r.value.map((st) => mastodonItem(st, at.host)));
  }
  const who = await mastodonAccount(at.host, at.name);
  if (who.error) { if (who.error.status !== 404) noApi.add(at.host); return null; }
  const r = await json(`https://${at.host}/api/v1/accounts/${who.id}/statuses?limit=${PAGE}`);
  if (r.error || !Array.isArray(r.value)) return null;
  return feedOf(who.name ?? null, who.url ?? null, r.value.map((st) => mastodonItem(st, at.host)));
}

/** Whether an address is one only its network can read: no feed to fall back on. @param {string} address */
export function apiOnly(address) {
  const at = socialSource(address);
  return !!at && (at.network === 'Nostr' || at.network === 'Threads' || (at.network === 'Bluesky' && at.kind !== 'account'));
}

/* ------------------------------------------------------------------ a post's page, an account's page */

/** @typedef {{ id: string, parent: string | null, author: string | null, handle: string | null, at: number, html: string, url: string | null, here?: boolean }} Said */

const ms = (/** @type {unknown} */ v) => { const n = Date.parse(String(v ?? '')); return Number.isFinite(n) ? n : 0; };
/** A Mastodon post's server and its id there, from its page's address. @param {string | null} url */
export function mastodonStatusAt(url) {
  try {
    const u = new URL(String(url));
    const m = /^\/(?:@[^/]+|users\/[^/]+\/statuses)\/(\d+)\/?$/.exec(u.pathname);
    return m ? { host: u.hostname, id: m[1] } : null;
  } catch { return null; }
}
/** @param {any} st @param {string} host @returns {Said} */
const mastodonSaid = (st, host) => ({ id: String(st.id), parent: st.in_reply_to_id ? String(st.in_reply_to_id) : null, author: st.account?.display_name || st.account?.username || null,
  handle: mastodonHandle(st.account, host), at: ms(st.created_at), html: String(st.content ?? ''), url: st.url ?? st.uri ?? null });
/** @param {any} p @returns {Said} */
const blueskySaid = (p) => ({ id: String(p.uri), parent: p.record?.reply?.parent?.uri ?? null, author: p.author?.displayName || p.author?.handle || null,
  handle: p.author?.handle ? `@${p.author.handle}` : null, at: ms(p.record?.createdAt ?? p.indexedAt), html: blueskyHtml(p.record?.text ?? '', p.record?.facets),
  url: p.author ? blueskyPostUrl(p.author.handle || p.author.did, p.uri) : null });

/**
 * A post's whole conversation where its network gives it (Mastodon's context, Bluesky's
 * thread), in order with each post's parent, and when it was last edited; null where the
 * network gives none (a feed's post, Nostr).
 * @param {{ network: string, url: string | null, externalId: string | null }} x
 * @returns {Promise<{ posts: Said[], editedAt: number | null, history: boolean } | null>}
 */
export async function conversationOf(x) {
  if (x.network === 'Bluesky' && String(x.externalId ?? '').startsWith('at://') && !String(x.externalId).includes('app.bsky.feed.repost')) {
    const r = await json(`${BLUESKY}/app.bsky.feed.getPostThread?uri=${encodeURIComponent(String(x.externalId))}&depth=8&parentHeight=20`);
    if (r.error || !r.value?.thread?.post) return null;
    /** @type {Said[]} */ const before = [];
    for (let p = r.value.thread.parent; p?.post; p = p.parent) before.unshift(blueskySaid(p.post));
    /** @type {Said[]} */ const after = [];
    const walk = (/** @type {any[]} */ list) => { for (const n of list ?? []) { if (!n?.post) continue; after.push(blueskySaid(n.post)); walk(n.replies); } };
    walk(r.value.thread.replies);
    return { posts: [...before, { ...blueskySaid(r.value.thread.post), here: true }, ...after.sort((a, b) => a.at - b.at)], editedAt: null, history: false };
  }
  const at = mastodonStatusAt(x.url);
  if (!at || NOT_FEDIVERSE.test(at.host)) return null;
  const [one, ctx] = await Promise.all([json(`https://${at.host}/api/v1/statuses/${at.id}`), json(`https://${at.host}/api/v1/statuses/${at.id}/context`)]);
  if (one.error || !one.value?.id || ctx.error) return null;
  return {
    posts: [...(ctx.value.ancestors ?? []).map((/** @type {any} */ s) => mastodonSaid(s, at.host)), { ...mastodonSaid(one.value, at.host), here: true },
      ...(ctx.value.descendants ?? []).map((/** @type {any} */ s) => mastodonSaid(s, at.host))],
    editedAt: ms(one.value.edited_at) || null, history: Boolean(one.value.edited_at),
  };
}

/** A Mastodon post's earlier versions, oldest first. @param {string | null} url @returns {Promise<{ at: number, html: string }[]>} */
export async function editsOf(url) {
  const at = mastodonStatusAt(url);
  if (!at) return [];
  const r = await json(`https://${at.host}/api/v1/statuses/${at.id}/history`);
  return Array.isArray(r.value) ? r.value.map((/** @type {any} */ v) => ({ at: ms(v.created_at), html: String(v.content ?? '') })) : [];
}

/**
 * Who an account, hashtag, feed or list is, as its network says: name, handle, picture,
 * bio, server, how many follow it. Null where the network says nothing more than its feed.
 * @param {string} address
 * @returns {Promise<{ name: string | null, handle: string | null, avatar: string | null, bio: string | null, server: string | null, followers: number | null, url: string | null } | null>}
 */
export async function profileOf(address) {
  const at = socialSource(address);
  if (!at) return null;
  const n = (/** @type {unknown} */ v) => (typeof v === 'number' ? v : null);
  if (at.network === 'Bluesky') {
    if (at.kind === 'account') {
      const r = await json(`${BLUESKY}/app.bsky.actor.getProfile?actor=${encodeURIComponent(at.actor)}`);
      const p = r.value;
      return p?.did ? { name: p.displayName || null, handle: `@${p.handle}`, avatar: p.avatar ?? null, bio: p.description ? blueskyHtml(p.description, []) : null, server: 'bsky.social', followers: n(p.followersCount), url: `https://bsky.app/profile/${p.handle}` } : null;
    }
    if (at.kind === 'pack') return null;
    const who = await didOf(at.actor);
    if (!who.did) return null;
    const feed = at.kind === 'feed';
    const uri = `at://${who.did}/${feed ? 'app.bsky.feed.generator' : 'app.bsky.graph.list'}/${at.rkey}`;
    const r = await json(feed ? `${BLUESKY}/app.bsky.feed.getFeedGenerator?feed=${encodeURIComponent(uri)}` : `${BLUESKY}/app.bsky.graph.getList?list=${encodeURIComponent(uri)}&limit=1`);
    const v = feed ? r.value?.view : r.value?.list;
    return v ? { name: v.displayName ?? v.name ?? null, handle: v.creator?.handle ? `@${v.creator.handle}` : null, avatar: v.avatar ?? null, bio: v.description ? blueskyHtml(v.description, []) : null,
      server: 'bsky.social', followers: n(v.likeCount), url: address } : null;
  }
  if (at.network === 'Mastodon' && at.kind === 'account' && !NOT_FEDIVERSE.test(at.host)) {
    const r = await json(`https://${at.host}/api/v1/accounts/lookup?acct=${encodeURIComponent(at.name)}`);
    const a = r.value;
    return a?.id ? { name: a.display_name || a.username || null, handle: mastodonHandle(a, at.host), avatar: a.avatar_static ?? a.avatar ?? null, bio: a.note ? String(a.note) : null,
      server: at.host, followers: n(a.followers_count), url: a.url ?? null } : null;
  }
  if (at.network === 'Mastodon' && at.kind === 'tag') return { name: `#${at.tag}`, handle: null, avatar: null, bio: null, server: at.host, followers: null, url: `https://${at.host}/tags/${at.tag}` };
  return null;
}
