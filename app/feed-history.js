// A feed's older posts, a page at a time, for Articles and Podcasts (ported from the Node
// build's "Fetch older posts"): the archive the feed names first (RFC 5005), otherwise its
// pages by whichever style the site answers. Where it got to is this device's own
// (Sources.BackCatalogCursor; core/feed-history.js).

import { pagedGuesses, readCursor, entryIds, isOlderPage } from '@core/feed-history.js';
import { fetchFeed, storeNew } from './checker.js';
import { library } from './library.js';

/**
 * Loads the next page of a feed's older posts.
 * @param {{ key: string, section: string, kind: string | null, name: string, address: string, platform: string | null, platformId?: string | null, cursor?: string | null }} s
 * @returns {Promise<{ ok: boolean, added: number, more: boolean }>}
 */
export async function loadOlderPosts(s) {
  const at = readCursor(s.cursor);
  if (at.kind === 'end') return { ok: true, added: 0, more: false };
  /** @type {any} */ let feed = null;
  /** @type {string | null} */ let next = null;
  if (at.kind === 'url') {
    const r = await fetchFeed({ url: at.url, fresh: true });
    if (!r.ok) return { ok: false, added: 0, more: true };
    feed = r.feed;
    next = feed.older && feed.older !== at.url ? `url:${feed.older}` : 'end';
  } else {
    // The newest page, to find the archive it names, or to tell a real older page from it.
    const top = await fetchFeed({ url: s.address, fresh: true });
    if (!top.ok) return { ok: false, added: 0, more: true };
    if (at.kind === 'start' && top.feed.older) {
      const r = await fetchFeed({ url: top.feed.older, fresh: true });
      if (!r.ok) return { ok: false, added: 0, more: true };
      feed = r.feed;
      next = feed.older && feed.older !== top.feed.older ? `url:${feed.older}` : 'end';
    } else {
      const newest = entryIds(top.feed);
      const n = at.kind === 'page' ? at.n : 2;
      const guesses = pagedGuesses(s.address, n);
      const styles = at.kind === 'page' ? [at.style] : guesses.map((_, i) => i);
      for (const style of styles) {
        const url = guesses[style];
        if (!url) continue;
        const r = await fetchFeed({ url, fresh: true });
        if (r.ok && isOlderPage(newest, entryIds(r.feed))) { feed = r.feed; next = `page:${n + 1}:${style}`; break; }
      }
      if (!feed) {
        await library.deviceWrite([{ table: 'Sources', key: s.key, values: { BackCatalogCursor: 'end' } }]);
        return { ok: true, added: 0, more: false };
      }
    }
  }
  const added = await storeNew({ key: s.key, section: s.section, kind: s.kind ?? '', name: s.name, address: s.address, platform: s.platform, platformId: s.platformId ?? null }, feed);
  // A site that sends its last page for every page after it: nothing new, so that's the end.
  if (!added && next?.startsWith('page:')) next = 'end';
  await library.deviceWrite([{ table: 'Sources', key: s.key, values: { BackCatalogCursor: next } }]);
  return { ok: true, added, more: next !== 'end' };
}
