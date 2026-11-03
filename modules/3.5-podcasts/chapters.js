// Chapters (3.5.4): the Podcasting 2.0 JSON file an episode names (ItemBodies.ChaptersURL),
// read into the core player's chapters. Only chapters meant for the table of contents
// (toc isn't false) are listed. Not kept in the library: read again when shown.

/** @typedef {import('../../core/modules.js').Chapter} Chapter */

/** @param {any} json @returns {Chapter[]} */
export function readChapters(json) {
  const list = Array.isArray(json?.chapters) ? json.chapters : [];
  return list
    .filter((/** @type {any} */ c) => c && c.toc !== false && Number.isFinite(Number(c.startTime)))
    .map((/** @type {any} */ c) => ({
      start: Math.max(0, Number(c.startTime)),
      title: String(c.title ?? '').replace(/\s+/g, ' ').trim(),
      url: typeof c.url === 'string' && /^https?:\/\//.test(c.url) ? c.url : null,
      image: typeof c.img === 'string' && /^https?:\/\//.test(c.img) ? c.img : null,
    }))
    .sort((/** @type {Chapter} */ a, /** @type {Chapter} */ b) => a.start - b.start)
    .map((/** @type {Chapter} */ c, /** @type {number} */ i) => (c.title ? c : { ...c, title: String(i + 1) })); // an untitled one by its number
}
