// Adding by name (docs/api-access.md, "Blogs by name"; prototype round 1, Add): words that
// aren't an address are searched where each kind of source can be found, through the relay
// with Seymour's keys. Blogs and sites from Marginalia Search (its results credited), shows
// from the open podcast index, and a YouTube channel by its handle. Opened from a section,
// only that section's search runs.

import { looksLikeAddress } from '@core/addresses.js';

/** @typedef {{ url: string, title: string, description: string | null }} Site */
/** @typedef {{ url: string, title: string, author: string | null, image: string | null, episodeCount: number | null }} Show */
/** @typedef {{ url: string, title: string, image: string | null, handle: string }} Channel */

const get = async (/** @type {string} */ path) => {
  try {
    const r = await fetch(path, { credentials: 'omit', headers: { accept: 'application/json' } });
    return r.ok ? await r.json() : null;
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
    want('articles') ? get(`/api/svc/marginalia/search?q=${encodeURIComponent(words)}`) : null,
    want('podcasts') ? get(`/api/svc/podcastIndex/search?q=${encodeURIComponent(words)}`) : null,
    want('videos') && /^[\w.\s-]{3,40}$/.test(words) ? get(`/api/svc/youtube/channel?handle=${encodeURIComponent(handle)}`) : null,
  ]);
  const sites = /** @type {Site[]} */ ((m?.results ?? []).slice(0, 8));
  const shows = /** @type {Show[]} */ ((p?.feeds ?? []).slice(0, 8));
  const channels = y?.channelId ? [{ url: `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(y.channelId)}`, title: y.title ?? handle, image: y.image ?? null, handle }] : [];
  return { sites, shows, channels, answered: Boolean(m || p || y) };
}
