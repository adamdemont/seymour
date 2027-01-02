// Finding what to follow in Social (modules/social.md, Add; 9.6; R7 step 4): a handle, a
// profile's address, a hashtag, a Bluesky feed, list or starter pack, a Tumblr tag, a
// Pinterest board, a Nostr key, or a name to search for; one post from its link; and who an
// account follows, from a Mastodon export or a Bluesky handle. What can't be followed says
// why. Each answer is asked straight from this device where the network lets a page read
// it, else through the relay (workers/fetch.js).

import { inTime } from './in-time.js';
import { BLUESKY, socialSource, mastodonItem, blueskyItem } from '@core/social-networks.js';
import { feedLinks } from '@core/addresses.js';
import { postFrom } from '@db/v2/from-feed.js';
import { fetchFeed, fetchText } from './checker.js';
import { readSocial, profileOf, apiOnly, mastodonStatusAt } from './social-reader.js';

/** The server a hashtag or a search by name is asked of when none is named. */
export const HOME_SERVER = 'mastodon.social';

/** Networks Seymour can't follow, and the reason's key (frame.addSocial.no.<key>). */
const REFUSED = /** @type {[RegExp, string][]} */ ([
  [/^https?:\/\/([\w-]+\.)*tiktok\.com\//i, 'tiktok'], [/^https?:\/\/([\w-]+\.)*linkedin\.com\//i, 'linkedin'], [/^https?:\/\/([\w-]+\.)*snapchat\.com\//i, 'snapchat'],
  [/^https?:\/\/([\w-]+\.)*instagram\.com\//i, 'instagram'], [/^https?:\/\/([\w-]+\.)*(facebook|fb)\.com\//i, 'facebook'],
  [/^https?:\/\/([\w-]+\.)*substack\.com\/(notes|@)/i, 'substackNotes'], [/^https?:\/\/(t\.me|telegram\.me)\//i, 'telegram'], [/^https?:\/\/(www\.|mobile\.)?(x|twitter)\.com\//i, 'x'],
]);

/**
 * What was typed, as a social address: the one Seymour follows it by, or why it can't be
 * followed, or that it's one post; null when it isn't one (a name, or any other site).
 * @param {string} raw
 * @returns {{ address: string } | { post: string } | { error: string } | null}
 */
export function socialAddress(raw) {
  const s = String(raw ?? '').trim();
  let m;
  if ((m = /^(?:nostr:)?(npub1[02-9ac-hj-np-z]{58})$/i.exec(s))) return { address: `nostr:${m[1].toLowerCase()}` };
  if ((m = /^@?([\w.-]+)@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/i.exec(s))) return { address: `https://${m[2].toLowerCase()}/@${m[1]}.rss` };
  if ((m = /^#([\p{L}\p{N}_]+)(?:@([a-z0-9-]+(?:\.[a-z0-9-]+)+))?$/iu.exec(s))) return { address: `https://${(m[2] ?? HOME_SERVER).toLowerCase()}/tags/${m[1].toLowerCase()}.rss` };
  if ((m = /^@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/i.exec(s)) || (m = /^([a-z0-9-]+\.bsky\.social)$/i.exec(s))) return { address: `https://bsky.app/profile/${m[1].toLowerCase()}/rss` };
  if (!/^https?:\/\//i.test(s)) return null;
  for (const [re, why] of REFUSED) if (re.test(s)) return { error: why };
  let u; try { u = new URL(s); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'bsky.app') {
    if (/^\/profile\/[^/]+\/post\/[\w-]+\/?$/.test(u.pathname)) return { post: u.href };
    if ((m = /^\/profile\/([^/]+)\/?$/.exec(u.pathname))) return { address: `https://bsky.app/profile/${decodeURIComponent(m[1]).toLowerCase()}/rss` };
    return socialSource(u.href) ? { address: u.href.replace(/\/$/, '') } : null;
  }
  if ((m = /^([\w-]+)\.tumblr\.com$/.exec(host))) {
    const tag = /^\/tagged\/([^/]+)/.exec(u.pathname);
    return { address: tag ? `https://${host}/tagged/${tag[1]}/rss` : `https://${host}/rss` };
  }
  if (host === 'tumblr.com' && (m = /^\/(?:blog\/(?:view\/)?)?([\w-]+)\/?$/.exec(u.pathname))) return { address: `https://${m[1]}.tumblr.com/rss` };
  if (/^([a-z]{2}\.)?pinterest\.[a-z.]+$/.test(host)) {
    const parts = u.pathname.split('/').filter(Boolean);
    if (parts.length === 1) return { address: `https://${host}/${parts[0]}/feed.rss` };
    if (parts.length === 2) return { address: `https://${host}/${parts[0]}/${parts[1].replace(/\.rss$/, '')}.rss` };
    return null;
  }
  if (/^threads\.(net|com)$/.test(host)) return socialSource(u.href) ? { address: `https://www.threads.net${u.pathname.replace(/\/$/, '')}` } : null;
  // A fediverse post, or an account's page (its feed is its address with .rss).
  if (mastodonStatusAt(u.href) && /^\/@[\w.-]+\/\d+\/?$/.test(u.pathname)) return { post: u.href };
  if (!/\.rss$/.test(u.pathname) && (m = /^\/@([\w.-]+?)\/?$/.exec(u.pathname)) && socialSource(`${u.origin}/@${m[1]}.rss`)) return { address: `${u.origin}/@${m[1]}.rss` };
  if (/^\/tags\/[\p{L}\p{N}_]+\/?$/u.test(decodeURIComponent(u.pathname))) return { address: `${u.origin}${u.pathname.replace(/\/$/, '')}.rss` };
  return socialSource(u.href) ? { address: u.href } : null;
}

const json = async (/** @type {string} */ url) => {
  const r = await fetchText({ url });
  if (!r.ok) return null;
  try { return JSON.parse(r.text); } catch { return null; }
};

/** How often a feed's items came, a week. @param {any[]} items @param {number} now */
export function perWeek(items, now = Date.now()) {
  const at = items.map((i) => i.publishedAt || 0).filter(Boolean);
  if (!at.length) return 0;
  const weeks = Math.max(now - Math.min(...at), 86_400_000) / (7 * 86_400_000);
  return Math.round((at.length / weeks) * 10) / 10;
}

/**
 * @typedef {{ address: string, network: string, kind: string, name: string, handle: string | null, avatar: string | null, bio: string | null, bioBase: string | null,
 *   followers: number | null, perWeek: number, feed: any, result: any, format: string }} Candidate
 * @typedef {{ handle: string, name: string | null, avatar: string | null, address: string }} Someone
 * @typedef {() => Promise<Someone[] | null>} Getter a way to the accounts to tick
 */

/** The kind of source an address is, as Feeds.SourceKind says it. @param {string} address */
function kindOf(address) {
  const at = socialSource(address);
  if (!at) return 'Account';
  if (at.kind === 'tag') return 'Hashtag';
  if (at.kind === 'feed') return 'Custom feed';
  if (at.kind === 'list' || at.kind === 'pack') return 'List';
  return 'Account';
}
/** Which network an address is on. @param {string} address */
export function networkOf(address) {
  const at = socialSource(address);
  if (at) return at.network;
  if (/\.tumblr\.com\//.test(address)) return 'Tumblr';
  if (/pinterest\./.test(address)) return 'Pinterest';
  if (/flickr\.com\//.test(address)) return 'Flickr';
  if (/micro\.blog\//.test(address)) return 'Micro.blog';
  return 'Web';
}

/**
 * An address read to show before you follow it: who it is, its bio, how often it posts, and
 * what it holds now (stored when you follow). A starter pack is its accounts, to tick.
 * @param {string} address
 * @returns {Promise<{ candidate: Candidate } | { pack: { name: string | null, accounts: Someone[] } } | { error: string }>}
 */
export async function candidateAt(address) {
  const at = socialSource(address);
  if (at?.network === 'Bluesky' && at.kind === 'pack') {
    const did = at.actor.startsWith('did:') ? at.actor : (await json(`${BLUESKY}/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(at.actor)}`))?.did;
    const pack = did ? await json(`${BLUESKY}/app.bsky.graph.getStarterPack?starterPack=${encodeURIComponent(`at://${did}/app.bsky.graph.starterpack/${at.rkey}`)}`) : null;
    const list = pack?.starterPack?.list?.uri;
    if (!list) return { error: 'unreachable' };
    const members = await json(`${BLUESKY}/app.bsky.graph.getList?list=${encodeURIComponent(list)}&limit=100`);
    const accounts = (members?.items ?? []).map((/** @type {any} */ i) => i.subject).filter((/** @type {any} */ p) => p?.handle)
      .map((/** @type {any} */ p) => ({ handle: `@${p.handle}`, name: p.displayName || null, avatar: p.avatar ?? null, address: `https://bsky.app/profile/${p.handle}/rss` }));
    return { pack: { name: pack.starterPack.record?.name ?? null, accounts } };
  }
  if (at?.network === 'Threads') {
    const r = await readSocial({ address });
    if (r && !r.ok) return { error: r.code === 'social.threads-off' ? 'threadsOff' : 'unreachable' };
  }
  const [read, who] = await Promise.all([readSocial({ address }).catch(() => null), profileOf(address).catch(() => null)]);
  let r = read;
  if (!r || !r.ok) {
    if (apiOnly(address)) return { error: 'unreachable' };
    let f = await fetchFeed({ url: address, fresh: true });
    // A page (a Flickr group, a Micro.blog profile, a bridge's page) that names its feed.
    if (!f.ok && f.code === 'feed.not-a-feed' && f.html) {
      const link = feedLinks(f.html, f.finalUrl ?? address)[0]?.url;
      if (link) { address = link; f = await fetchFeed({ url: link, fresh: true }); }
    }
    if (!f.ok || !f.feed) return { error: f.code === 'feed.not-a-feed' ? 'none' : 'unreachable' };
    r = { ok: true, status: 200, feed: f.feed, ...f };
  }
  const feed = /** @type {any} */ (r).feed;
  return { candidate: {
    address, network: networkOf(address), kind: kindOf(address), name: who?.name || feed.title || address, handle: who?.handle ?? null, avatar: who?.avatar ?? null,
    bio: who?.bio ?? null, bioBase: who?.url ?? null, followers: who?.followers ?? null, perWeek: perWeek(feed.items ?? []), feed, result: r,
    format: apiOnly(address) ? 'API' : feed.format === 'RSS 1.0' ? 'RSS' : feed.format ?? 'RSS',
  } };
}

/**
 * Accounts by name: Bluesky's search and a Mastodon server's, side by side.
 * @param {string} q @returns {Promise<(Someone & { network: string, bio: string | null })[]>}
 */
export async function accountsNamed(q) {
  const [b, m] = await Promise.all([
    inTime(json(`${BLUESKY}/app.bsky.actor.searchActors?q=${encodeURIComponent(q)}&limit=6`)),
    inTime(json(`https://${HOME_SERVER}/api/v2/search?q=${encodeURIComponent(q)}&type=accounts&limit=6`)),
  ]);
  const blue = (b?.actors ?? []).map((/** @type {any} */ p) => ({ network: 'Bluesky', handle: `@${p.handle}`, name: p.displayName || null, avatar: p.avatar ?? null,
    bio: p.description ?? null, address: `https://bsky.app/profile/${p.handle}/rss` }));
  const masto = (m?.accounts ?? []).map((/** @type {any} */ a) => {
    const acct = String(a.acct ?? '').includes('@') ? a.acct : `${a.acct}@${HOME_SERVER}`;
    const [name, server] = acct.split('@');
    return { network: 'Mastodon', handle: `@${acct}`, name: a.display_name || null, avatar: a.avatar_static ?? null, bio: a.note ? String(a.note).replace(/<[^>]+>/g, ' ').trim() : null,
      address: `https://${server}/@${name}.rss` };
  });
  // Interleaved, so neither network crowds out the other.
  /** @type {any[]} */ const out = [];
  for (let i = 0; i < Math.max(blue.length, masto.length); i += 1) { if (masto[i]) out.push(masto[i]); if (blue[i]) out.push(blue[i]); }
  return out;
}

/**
 * Who a Bluesky account follows, up to a thousand.
 * @param {string} handle @returns {Promise<Someone[] | null>}
 */
export async function blueskyFollows(handle) {
  const actor = handle.replace(/^@/, '').trim().toLowerCase();
  /** @type {Someone[]} */ const out = [];
  let cursor = '';
  for (let i = 0; i < 10; i += 1) {
    const r = await json(`${BLUESKY}/app.bsky.graph.getFollows?actor=${encodeURIComponent(actor)}&limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
    if (!r) return out.length ? out : null;
    for (const p of r.follows ?? []) if (p?.handle) out.push({ handle: `@${p.handle}`, name: p.displayName || null, avatar: p.avatar ?? null, address: `https://bsky.app/profile/${p.handle}/rss` });
    if (!r.cursor) break;
    cursor = r.cursor;
  }
  return out;
}

/**
 * Who you follow, from Mastodon's export (Preferences, Import and export: Follows, a CSV):
 * each account with whether you show its boosts there.
 * @param {string} text @returns {(Someone & { boosts: boolean })[]}
 */
export function mastodonFollows(text) {
  const lines = String(text ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const head = /account address/i.test(lines[0] ?? '') ? lines.shift()?.split(',').map((c) => c.trim().toLowerCase()) ?? [] : [];
  const boostsAt = head.indexOf('show boosts');
  /** @type {(Someone & { boosts: boolean })[]} */ const out = [];
  for (const line of lines) {
    const cols = line.split(',').map((c) => c.trim());
    const m = /^@?([\w.-]+)@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/i.exec(cols[0] ?? '');
    if (!m) continue;
    out.push({ handle: `@${m[1]}@${m[2].toLowerCase()}`, name: null, avatar: null, address: `https://${m[2].toLowerCase()}/@${m[1]}.rss`, boosts: boostsAt < 0 || cols[boostsAt] !== 'false' });
  }
  return out;
}

/**
 * One post from its link, ready to keep: Mastodon's or Bluesky's.
 * @param {string} url @returns {Promise<{ fetched: any } | { error: string }>}
 */
export async function postAt(url) {
  const now = Date.now();
  const at = mastodonStatusAt(url);
  if (at && !/bsky\.app$/.test(at.host)) {
    const st = await json(`https://${at.host}/api/v1/statuses/${at.id}`);
    const item = st ? mastodonItem(st, at.host) : null;
    if (!item) return { error: 'post' };
    return { fetched: postFrom(item, { now, network: 'Mastodon', account: /** @type {any} */ (item.details)?.post?.handle ?? `@${st.account?.acct}` }) };
  }
  const m = /^https:\/\/bsky\.app\/profile\/([^/]+)\/post\/([\w-]+)/.exec(url);
  if (!m) return { error: 'post' };
  const actor = decodeURIComponent(m[1]);
  const did = actor.startsWith('did:') ? actor : (await json(`${BLUESKY}/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(actor)}`))?.did;
  const r = did ? await json(`${BLUESKY}/app.bsky.feed.getPosts?uris=${encodeURIComponent(`at://${did}/app.bsky.feed.post/${m[2]}`)}`) : null;
  const item = r?.posts?.[0] ? blueskyItem({ post: r.posts[0] }) : null;
  if (!item) return { error: 'post' };
  return { fetched: postFrom(item, { now, network: 'Bluesky', account: /** @type {any} */ (item.details)?.post?.handle ?? `@${actor}` }) };
}
