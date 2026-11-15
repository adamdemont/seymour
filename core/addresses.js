// Addresses as people type them, and the feed links a page carries (0.4.1). Pure
// functions, no DOM, so they run in a worker and in Node.

const FEED_TYPES = /rss|atom|feed\+json|json|calendar/i;

/** A typed address, made whole: "example.com" → "https://example.com/". */
export function completeAddress(/** @type {string} */ raw) {
  let s = raw.trim();
  if (!s) return null;
  if (!/^[a-z]+:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (!u.hostname.includes('.') && u.hostname !== 'localhost' && !/^\d/.test(u.hostname)) return null;
    return u.href;
  } catch { return null; }
}

/** Does it look like an address rather than words to search for? */
export const looksLikeAddress = (/** @type {string} */ s) => /^[a-z]+:\/\//i.test(s.trim()) || (/^[\w.-]+\.[a-z]{2,}(\/|$|:)/i.test(s.trim()) && !/\s/.test(s.trim()));

/**
 * The feed addresses a page links to, in its own order. A small parser of <link> tags,
 * not DOMParser: under Trusted Types the page can't parse HTML it fetched, and this way
 * the same code runs in a worker.
 */
export function feedLinks(/** @type {string} */ html, /** @type {string} */ base) {
  const head = html.slice(0, 200_000).replace(/<!--[\s\S]*?-->/g, '');
  const out = [];
  const baseTag = /<base\s[^>]*href\s*=\s*("([^"]*)"|'([^']*)')/i.exec(head);
  let pageBase = base;
  if (baseTag) { try { pageBase = new URL(baseTag[2] ?? baseTag[3] ?? '', base).href; } catch { /* keep the page's address */ } }
  for (const m of head.matchAll(/<link\s([^>]*?)\/?>/gi)) {
    /** @type {Record<string, string>} */ const attrs = {};
    for (const a of m[1].matchAll(/([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) attrs[a[1].toLowerCase()] = decodeEntities(a[2] ?? a[3] ?? a[4] ?? '');
    if (!/(^|\s)alternate(\s|$)/i.test(attrs.rel ?? '') || !FEED_TYPES.test(attrs.type ?? '') || !attrs.href) continue;
    try { out.push({ url: new URL(attrs.href, pageBase).href, title: attrs.title ?? '' }); } catch { /* a broken href */ }
  }
  return out;
}

const ENTITIES = /** @type {Record<string, string>} */ ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" });
const decodeEntities = (/** @type {string} */ s) => s.replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (m, e) => {
  if (ENTITIES[e]) return ENTITIES[e];
  if (/^#x/i.test(e)) return String.fromCodePoint(parseInt(e.slice(2), 16));
  if (/^#/.test(e)) return String.fromCodePoint(Number(e.slice(1)));
  return m;
});

