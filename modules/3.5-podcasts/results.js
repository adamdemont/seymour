// Podcast directories' answers (3.5.2) as Add's search results: a name, who makes it,
// its feed's address, its artwork and how many episodes it has. Results without a feed
// address (Apple lists some podcasts only in its own app) are left out.

/** @typedef {import('../../core/modules.js').SearchResult} SearchResult */

const https = (/** @type {unknown} */ u) => (typeof u === 'string' && /^https?:\/\//i.test(u) ? u : null);
const words = (/** @type {unknown} */ s) => (typeof s === 'string' && s.trim() ? s.replace(/\s+/g, ' ').trim() : null);

/** Apple Podcasts' search (itunes.apple.com/search?media=podcast). @returns {SearchResult[]} */
export function fromApple(/** @type {any} */ json) {
  const list = Array.isArray(json?.results) ? json.results : [];
  return dedupe(list.map((/** @type {any} */ r) => ({
    name: words(r.collectionName ?? r.trackName) ?? '',
    by: words(r.artistName),
    feedUrl: https(r.feedUrl) ?? '',
    image: https(r.artworkUrl600 ?? r.artworkUrl100),
    count: Number.isFinite(Number(r.trackCount)) ? Number(r.trackCount) : null,
  })));
}

/**
 * Podcast Index's search, as the relay passes it on (relay/src/podcast-index.js), or as
 * Podcast Index answers a device that asks it with your own key (its artwork and owner).
 * @returns {SearchResult[]}
 */
export function fromPodcastIndex(/** @type {any} */ json) {
  const list = Array.isArray(json?.feeds) ? json.feeds.slice(0, 25) : [];
  return dedupe(list.map((/** @type {any} */ f) => ({
    name: words(f.title) ?? '',
    by: words(f.author) ?? words(f.ownerName),
    feedUrl: https(f.url) ?? '',
    image: https(f.artwork) ?? https(f.image),
    count: Number.isFinite(Number(f.episodeCount)) ? Number(f.episodeCount) : null,
  })));
}

/** Results with a name and a feed, each feed once. */
function dedupe(/** @type {SearchResult[]} */ rows) {
  const seen = new Set();
  return rows.filter((r) => {
    if (!r.name || !r.feedUrl || seen.has(r.feedUrl)) return false;
    seen.add(r.feedUrl);
    return true;
  });
}
