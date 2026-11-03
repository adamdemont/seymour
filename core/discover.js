// Finding the feeds at an address (0.4.1): what a module's finder makes of it first (a
// YouTube @handle, ID or address, 3.10.2); then the address itself if it's a feed; a
// page's <link rel="alternate"> feeds; then the well-known paths. Each feed found is read,
// so the list shows its name, how many items, how recent, and the type detected with its
// reason (0.4.7, 0.4.8). Runs in the asking tab: it only reads.

import { fetchFeed, normalizeFeedUrl } from './checker.js';
import { detectType, finderFor, loadPart } from './modules.js';
import { library } from './library.js';
import { completeAddress, feedLinks } from './addresses.js';
export { completeAddress, looksLikeAddress, feedLinks } from './addresses.js';

const WELL_KNOWN = ['/feed', '/rss', '/feed.xml', '/rss.xml', '/atom.xml', '/index.xml', '/feed.json', '/feed/', '/rss/', '/blog/feed', '/blog/rss', '/.rss', '/feeds/posts/default'];

/** @typedef {{ url: string, title: string, format: string, items: number, newestAt: number | null, type: string, reason: string, followed: { key: string, name: string, trashed: boolean } | null, site: string | null, image: string | null }} Found */

/** @param {string} url @returns {Promise<Found | null>} */
async function tryFeed(url) {
  const r = await fetchFeed({ url, fresh: true });
  if (!r.ok || !r.feed) return null;
  const address = normalizeFeedUrl(r.finalUrl ?? url);
  const detected = detectType({ url: address, feed: r.feed });
  const have = await library.query('feeds.byUrl', { url: address }).catch(() => null);
  return {
    url: address, title: r.feed.title || new URL(address).hostname, format: r.feed.format, items: r.feed.items.length,
    newestAt: r.feed.items.reduce((/** @type {number | null} */ m, /** @type {any} */ it) => (it.publishedAt && (!m || it.publishedAt > m) ? it.publishedAt : m), null),
    type: detected.type, reason: detected.reason, followed: have ? { key: have.key, name: have.name, trashed: !!have.trashedAt } : null,
    site: r.feed.link, image: r.feed.image,
  };
}

/**
 * @param {string} raw what was typed
 * @param {{ onProgress?: (text: string) => void }} [opts]
 * @returns {Promise<{ address: string, found: Found[], page: boolean, error?: string }>}
 */
export async function discoverFeeds(raw, { onProgress } = {}) {
  const finder = finderFor(raw);
  if (finder) {
    const part = await loadPart(finder.find);
    /** @type {import('./modules.js').FindResult | null} */
    const r = part ? await part.find(raw).catch(() => ({ error: /** @type {const} */ ('unavailable') })) : null;
    if (r?.feeds?.length) {
      const results = await Promise.all(r.feeds.slice(0, 4).map((u) => tryFeed(u).catch(() => null)));
      /** @type {Found[]} */ const found = [];
      for (const f of results) if (f && !found.some((x) => x.url === f.url)) found.push(f);
      return { address: r.feeds[0], found, page: false, ...(found.length ? {} : { error: 'unreachable' }) };
    }
    // Nothing a page could add: the finder knows its platform.
    if (r?.error === 'notFound' || !completeAddress(raw) || /^@/.test(raw.trim())) return { address: raw, found: [], page: false, error: r?.error ?? 'notFound' };
  }
  const address = completeAddress(raw);
  if (!address) return { address: raw, found: [], page: false, error: 'invalid' };
  const r = await fetchFeed({ url: address, fresh: true });
  if (r.ok && r.feed) {
    const one = await tryFeed(address);
    return { address, found: one ? [one] : [], page: false };
  }
  if (!r.ok && r.code !== 'feed.not-a-feed') return { address, found: [], page: false, error: r.code };
  const base = r.finalUrl ?? address;
  const candidates = new Map();
  if (r.html) for (const l of feedLinks(r.html, base)) candidates.set(l.url, l);
  if (!candidates.size) for (const p of WELL_KNOWN) { try { candidates.set(new URL(p, new URL(base).origin).href, { url: p, title: '' }); } catch { /* skip */ } }
  onProgress?.(String(candidates.size));
  const results = await Promise.all([...candidates.keys()].slice(0, 12).map((u) => tryFeed(u).catch(() => null)));
  /** @type {Found[]} */ const found = [];
  const seen = new Set();
  for (const f of results) if (f && !seen.has(f.url)) { seen.add(f.url); found.push(f); }
  return { address, found, page: true };
}
