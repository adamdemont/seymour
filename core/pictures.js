// The pictures a favorite shows (Quality step 1; app/offline.js keeps them on the device):
// its own picture, the pictures in its text, and a post's pictures and link card. Web
// addresses only, each once, at most a dozen. A picture with other sizes (srcset) shows
// whichever suits the screen, so those addresses are listed as other names for the one kept.
// Pure.

const MAX = 12;

/**
 * @param {{ imageUrl?: string | null, html?: string | null, media?: string | any[] | null }} x
 * @returns {string[]}
 */
export function picturesIn(x) {
  /** @type {string[]} */ const out = [];
  const add = (/** @type {unknown} */ u) => {
    if (typeof u !== 'string' || out.length >= MAX) return;
    const url = u.replaceAll('&amp;', '&').trim();
    if (/^https:\/\/[^\s"'<>]+$/i.test(url) && !out.includes(url)) out.push(url);
  };
  add(x.imageUrl);
  let media = x.media;
  if (typeof media === 'string') { try { media = JSON.parse(media); } catch { media = null; } }
  for (const m of Array.isArray(media) ? media : []) {
    if (!m || typeof m !== 'object') continue;
    if (!m.kind) add(m.url);
    else if (m.kind === 'card') add(m.image);
  }
  for (const m of String(x.html ?? '').matchAll(/<img\b[^>]*?\ssrc\s*=\s*["']([^"']+)["']/gi)) add(m[1]);
  return out;
}

const srcsetUrls = (/** @type {string} */ v) => v.split(',').map((p) => p.trim().split(/\s+/)[0]?.replaceAll('&amp;', '&')).filter((u) => u && /^https:\/\//i.test(u));
const attr = (/** @type {string} */ tag, /** @type {string} */ name) => new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(tag)?.[1] ?? null;

/**
 * The other addresses a kept picture may be asked for by (its srcset sizes, and a
 * <picture>'s sources), each pointing at the address that was kept.
 * @param {string | null | undefined} html @param {string[]} kept
 * @returns {Record<string, string>}
 */
export function pictureAliases(html, kept) {
  /** @type {Record<string, string>} */ const out = {};
  const keep = new Set(kept);
  const text = String(html ?? '');
  /** @param {string[]} urls @param {string | null} src */
  const point = (urls, src) => {
    const to = src?.replaceAll('&amp;', '&');
    if (!to || !keep.has(to)) return;
    for (const u of urls) if (u !== to) out[u] = to;
  };
  for (const m of text.matchAll(/<picture\b[^>]*>([\s\S]*?)<\/picture>/gi)) {
    const img = /<img\b[^>]*>/i.exec(m[1])?.[0];
    if (!img) continue;
    const sources = [...m[1].matchAll(/<source\b[^>]*>/gi)].flatMap((x) => srcsetUrls(attr(x[0], 'srcset') ?? ''));
    point(sources, attr(img, 'src'));
  }
  for (const m of text.matchAll(/<img\b[^>]*>/gi)) point(srcsetUrls(attr(m[0], 'srcset') ?? ''), attr(m[0], 'src'));
  return out;
}
