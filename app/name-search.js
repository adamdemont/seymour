// Adding by name (docs/api-access.md, "Blogs by name"; prototype round 1, Add): words that
// aren't an address are searched where each kind of source can be found, through the relay
// with Seymour's keys. Blogs and sites from Marginalia Search (its results credited), shows
// from the open podcast index, and a YouTube channel by its handle. Opened from a section,
// only that section's search runs; Events and Forums search sites, then look on them.

import { looksLikeAddress } from '@core/addresses.js';

/** @typedef {{ url: string, title: string, description: string | null }} Site */
/** @typedef {{ url: string, title: string, author: string | null, image: string | null, episodeCount: number | null }} Show */
/** @typedef {{ url: string, title: string, count: number, image: string | null }} Playlist */
/** @typedef {{ url: string, title: string, image: string | null, handle: string, playlists: Playlist[] }} Channel */

const get = async (/** @type {string} */ path) => {
  try {
    const r = await fetch(path, { credentials: 'omit', headers: { accept: 'application/json' } });
    // A refusal's body is let go at once: left unread, the request stays open until the
    // answer is collected as garbage.
    if (!r.ok) { r.body?.cancel().catch(() => {}); return null; }
    return await r.json();
  } catch { return null; }
};

/** Whether what was typed is words to search for, not an address or a handle. @param {string} text */
export const isName = (text) => !!text.trim() && !looksLikeAddress(text) && !/^@[\w.-]{3,}$/.test(text.trim());

/**
 * Searches by name; each part is empty when its service didn't answer.
 * @param {string} q
 * @param {string | null} section the section Add was opened from, if any
 * @returns {Promise<{ sites: Site[], shows: Show[], channels: Channel[], answered: boolean }>}
 */
export async function searchByName(q, section) {
  const words = q.trim();
  const want = (/** @type {string} */ s) => !section || section === s;
  const handle = `@${words.replace(/\s+/g, '')}`;
  const [m, p, y] = await Promise.all([
    // Sites, for every section that follows sites: Articles, and a venue's, library's or
    // group's site in Events, whose calendar link Add then finds on it.
    want('articles') || section === 'events' || section === 'forums' ? get(`/api/svc/marginalia/search?q=${encodeURIComponent(words)}`) : null,
    want('podcasts') ? get(`/api/svc/podcastIndex/search?q=${encodeURIComponent(words)}`) : null,
    want('videos') && /^[\w.\s-]{3,40}$/.test(words) ? get(`/api/svc/youtube/channel?handle=${encodeURIComponent(handle)}`) : null,
  ]);
  const sites = /** @type {Site[]} */ ((m?.results ?? []).slice(0, 8));
  const shows = /** @type {Show[]} */ ((p?.feeds ?? []).slice(0, 8));
  // A channel found brings its own playlists, each to follow on its own (1 unit more; a
  // search across YouTube's playlists would cost 100).
  const lists = y?.channelId ? await get(`/api/svc/youtube/playlists?channel=${encodeURIComponent(y.channelId)}`) : null;
  /** @type {Playlist[]} */ const playlists = (lists?.playlists ?? []).slice(0, 12).map((/** @type {any} */ p) => ({
    url: `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(p.id)}`, title: p.title, count: p.count, image: p.image ?? null }));
  const channels = y?.channelId ? [{ url: `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(y.channelId)}`, title: y.title ?? handle, image: y.image ?? null, handle, playlists }] : [];
  return { sites, shows, channels, answered: Boolean(m || p || y) };
}

/**
 * A YouTube address as its channel's or playlist's feed (11.1, 11.7): a channel's own id
 * is used as it is; a @handle, an old /user/ name or a video's address is looked up through
 * the relay (one unit of Seymour's quota) rather than by reading YouTube's page, which is
 * large and slow and names its feed too far in to be found. Null for any other address, or
 * when YouTube doesn't know it.
 * @param {string} address
 * @returns {Promise<string | null>}
 */
export async function youtubeFeedFor(address) {
  let u;
  try { u = new URL(address); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  if (host !== 'youtube.com' && host !== 'youtu.be') return null;
  const feed = (/** @type {string} */ q) => `https://www.youtube.com/feeds/videos.xml?${q}`;
  if (u.pathname === '/feeds/videos.xml') return u.href;
  const list = u.searchParams.get('list');
  if (u.pathname === '/playlist' && list) return feed(`playlist_id=${encodeURIComponent(list)}`);
  const channel = u.pathname.match(/^\/channel\/(UC[\w-]{20,})/)?.[1];
  if (channel) return feed(`channel_id=${channel}`);
  const handle = u.pathname.match(/^\/(@[\w.-]{3,})/)?.[1];
  const user = u.pathname.match(/^\/(?:user|c)\/([\w.-]+)/)?.[1];
  const video = host === 'youtu.be' ? u.pathname.slice(1).split('/')[0] : u.searchParams.get('v') ?? u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]{6,})/)?.[1];
  const ask = handle ? `handle=${encodeURIComponent(handle)}` : user ? `user=${encodeURIComponent(user)}` : video ? `video=${encodeURIComponent(video)}` : null;
  if (!ask) return null;
  const r = await get(`/api/svc/youtube/channel?${ask}`);
  return r?.channelId ? feed(`channel_id=${encodeURIComponent(r.channelId)}`) : null;
}
