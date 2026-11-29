// A feed's older entries, beyond the newest few it lists (ported from the Node build's
// backfill, 4.3.0). Where it got to is this device's own (Sources.BackCatalogCursor):
//   url:<address>      the next archive or page the feed itself names (RFC 5005)
//   page:<n>:<style>   the next page by a paging style that worked (?paged=, ?page=, /n/)
//   end                nothing older

/** Addresses worth trying for page n of a feed that pages, most likely first. @param {string} address @param {number} n @returns {string[]} */
export function pagedGuesses(address, n) {
  let url;
  try { url = new URL(address); } catch { return []; }
  if (!/^https?:$/.test(url.protocol)) return [];
  const out = [];
  // WordPress and most of its imitators, then the plain word.
  for (const name of ['paged', 'page']) {
    const u = new URL(url.href);
    u.searchParams.set(name, String(n));
    out.push(u.href);
  }
  // Ghost, Hugo and others put the page in the path.
  if (/\/(feed|rss|atom)(\.xml)?\/?$/i.test(url.pathname)) {
    const u = new URL(url.href);
    u.pathname = url.pathname.replace(/\/?$/, `/${n}/`);
    out.push(u.href);
  }
  return out;
}

/** What a cursor says to fetch next. @param {string | null | undefined} cursor @returns {{ kind: 'start' } | { kind: 'url', url: string } | { kind: 'page', n: number, style: number } | { kind: 'end' }} */
export function readCursor(cursor) {
  if (!cursor) return { kind: 'start' };
  if (cursor === 'end') return { kind: 'end' };
  if (cursor.startsWith('url:')) return { kind: 'url', url: cursor.slice(4) };
  const m = /^page:(\d+):(\d+)$/.exec(cursor);
  return m ? { kind: 'page', n: Number(m[1]), style: Number(m[2]) } : { kind: 'start' };
}

/** The ids of a feed's entries, to tell a real older page from the newest one sent again. @param {{ items?: { externalId?: string, url?: string | null }[] }} feed */
export function entryIds(feed) {
  return new Set((feed.items ?? []).map((i) => i.externalId || i.url || '').filter(Boolean));
}

/** True when a page brings entries the newest page doesn't have. @param {Set<string>} newest @param {Set<string>} page */
export function isOlderPage(newest, page) {
  return page.size > 0 && [...page].some((id) => !newest.has(id));
}
