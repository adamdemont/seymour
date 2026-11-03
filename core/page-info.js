// What a web page says about itself (0.4.19, Fill from the page): title, description,
// author and image from its head, read without a DOM so it runs in a worker too.

const META = /<meta\s[^>]*>/gi;
const ATTR = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
const ENT = /** @type {Record<string, string>} */ ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'", nbsp: ' ' });
const decode = (/** @type {string} */ s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => ENT[e] ?? (/^#x/i.test(e) ? String.fromCodePoint(parseInt(e.slice(2), 16)) : /^#/.test(e) ? String.fromCodePoint(Number(e.slice(1))) : m));

/** @returns {{ title: string | null, description: string | null, author: string | null, image: string | null, site: string | null }} */
export function pageInfo(/** @type {string} */ html, /** @type {string} */ url) {
  const head = html.slice(0, 300_000);
  /** @type {Record<string, string>} */ const meta = {};
  for (const m of head.matchAll(META)) {
    /** @type {Record<string, string>} */ const a = {};
    for (const x of m[0].matchAll(ATTR)) a[x[1].toLowerCase()] = decode(x[2] ?? x[3] ?? x[4] ?? '');
    const key = (a.property ?? a.name ?? a.itemprop ?? '').toLowerCase();
    if (key && a.content && !(key in meta)) meta[key] = a.content.trim();
  }
  const titleTag = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1];
  const abs = (/** @type {string | undefined} */ u) => { try { return u ? new URL(u, url).href : null; } catch { return null; } };
  const clean = (/** @type {string | undefined} */ s) => (s ? decode(s).replace(/\s+/g, ' ').trim() || null : null);
  return {
    title: clean(meta['og:title'] ?? meta['twitter:title'] ?? titleTag),
    description: clean(meta['og:description'] ?? meta.description ?? meta['twitter:description']),
    author: clean(meta.author ?? meta['article:author'] ?? meta['twitter:creator'] ?? meta['dc.creator']),
    image: abs(meta['og:image'] ?? meta['twitter:image']),
    site: clean(meta['og:site_name']),
  };
}
