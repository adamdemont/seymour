// The pictures a favorite shows (Quality step 1; app/offline.js keeps them on the device):
// its own picture, the pictures in its text, and a post's pictures and link card. Web
// addresses only, each once, at most a dozen. Pure.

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
