// An item's pictures (2.3.1): the ones its feed lists in Media RSS or as image enclosures
// (the core reads those, ParsedItem.media), and the ones in its text, each with its alt
// text and caption (a figure's figcaption, else the image's title). Tracking pixels and
// emoji are left out. Small and with no imports, since detection uses it.

/** @typedef {import('../../core/feed-parse.js').MediaPicture} Picture */

const attr = (/** @type {string} */ tag, /** @type {string} */ name) => {
  const m = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
  return m ? (m[2] ?? m[3] ?? m[4] ?? '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>') : null;
};
const words = (/** @type {string | null | undefined} */ s) => {
  const t = String(s ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  return t ? t.slice(0, 500) : null;
};
const size = (/** @type {string | null} */ v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n) : null; };
const abs = (/** @type {string | null} */ u, /** @type {string | null} */ base) => {
  if (!u) return null;
  try { const url = new URL(u, base ?? undefined); return /^https?:$/.test(url.protocol) ? url.href : null; } catch { return null; }
};
const tiny = (/** @type {Picture} */ p) => (p.width !== null && p.width <= 2) || (p.height !== null && p.height <= 2);
const emoji = (/** @type {string} */ tag, /** @type {string} */ url) => /class\s*=\s*["'][^"']*\b(emoji|wp-smiley)\b/i.test(tag) || /s\.w\.org\/images\/core\/emoji/.test(url);

/**
 * The pictures in an item's HTML, in order.
 * @param {string | null | undefined} html
 * @param {string | null} base
 * @returns {Picture[]}
 */
export function picturesIn(html, base) {
  /** @type {Picture[]} */ const out = [];
  const src = String(html ?? '');
  // A figure's caption goes with the first picture in it.
  /** @type {Map<number, string>} */ const captions = new Map();
  for (const f of src.matchAll(/<figure\b[\s\S]*?<\/figure>/gi)) {
    const cap = /<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i.exec(f[0]);
    const img = /<img\b/i.exec(f[0]);
    if (cap && img && f.index !== undefined) captions.set(f.index + img.index, words(cap[1]) ?? '');
  }
  for (const m of src.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0];
    const url = abs(attr(tag, 'src') ?? attr(tag, 'data-src'), base);
    if (!url || emoji(tag, url)) continue;
    const p = { url, width: size(attr(tag, 'width')), height: size(attr(tag, 'height')), caption: (m.index !== undefined ? captions.get(m.index) : null) || words(attr(tag, 'title')), alt: words(attr(tag, 'alt')) };
    if (!tiny(p)) out.push(p);
  }
  return out;
}

/**
 * Every picture an item has: its feed's, then its text's, each once; what one source
 * leaves out (alt text, a caption) filled in from the other.
 * @param {import('../../core/feed-parse.js').ParsedItem} item
 * @returns {Picture[]}
 */
export function picturesOf(item) {
  /** @type {Map<string, Picture>} */ const byUrl = new Map();
  for (const p of [...(item.media ?? []), ...picturesIn(item.content ?? item.summary, item.url)]) {
    const had = byUrl.get(p.url);
    byUrl.set(p.url, had ? { ...had, alt: had.alt ?? p.alt, caption: had.caption ?? p.caption, width: had.width ?? p.width, height: had.height ?? p.height } : p);
  }
  return [...byUrl.values()].slice(0, 50);
}

/** The words an item has besides its pictures. */
export function wordsBeside(/** @type {import('../../core/feed-parse.js').ParsedItem} */ item) {
  return String(words(item.content ?? item.summary) ?? '').split(/\s+/).filter(Boolean).length;
}
