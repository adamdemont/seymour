// oEmbed (0.4.20): a bare video or audio link, added as an item by hand (0.4.19), gets its
// title, maker and picture from its site's oEmbed address, which says what a link is
// without the page itself. Only these sites, each asked for JSON; straight from the
// device where the site lets web pages read the answer, otherwise through the relay
// (core/fetch-text.js). On or off in Connections.

import { fetchText } from './fetch-text.js';

/** The sites asked, by the links they answer for. */
export const OEMBED = [
  { match: /^https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?|shorts\/|live\/|playlist\?)|youtu\.be\/)/i, endpoint: 'https://www.youtube.com/oembed' },
  { match: /^https?:\/\/(?:www\.|player\.)?vimeo\.com\/(?:video\/)?\d+/i, endpoint: 'https://vimeo.com/api/oembed.json' },
  { match: /^https?:\/\/(?:www\.|m\.)?soundcloud\.com\/[^/?#]+\/[^/?#]+/i, endpoint: 'https://soundcloud.com/oembed' },
  { match: /^https?:\/\/open\.spotify\.com\/(?:episode|show|track|album|playlist)\//i, endpoint: 'https://open.spotify.com/oembed' },
  { match: /^https?:\/\/(?:www\.)?dailymotion\.com\/video\//i, endpoint: 'https://www.dailymotion.com/services/oembed' },
];

/** The oEmbed address that describes a link, or null for a link none of them knows. */
export function oembedAddress(/** @type {string} */ url) {
  const p = OEMBED.find((x) => x.match.test(url));
  return p ? `${p.endpoint}?${new URLSearchParams({ format: 'json', url })}` : null;
}

const words = (/** @type {unknown} */ s, max = 500) => (typeof s === 'string' && s.trim() ? s.replace(/\s+/g, ' ').trim().slice(0, max) : null);
const https = (/** @type {unknown} */ u) => (typeof u === 'string' && /^https:\/\//i.test(u) ? u : null);

/** What an oEmbed answer says: the title, who made it, its picture and the site. Its HTML is never used. */
export function fromOembed(/** @type {any} */ json) {
  if (!json || typeof json !== 'object') return null;
  const title = words(json.title);
  return title ? { title, author: words(json.author_name, 200), image: https(json.thumbnail_url), site: words(json.provider_name, 100) } : null;
}

/** What a link's site says about it through oEmbed, or null (no site for it, or no answer). */
export async function oembedFor(/** @type {string} */ url) {
  const address = oembedAddress(url);
  if (!address) return null;
  const r = await fetchText(address, { accept: 'application/json' });
  try { return fromOembed(JSON.parse(r.text)); } catch { return null; }
}
