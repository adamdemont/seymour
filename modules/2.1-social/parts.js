// What the library keeps of a post, read for showing or downloading (2.1.1): its pictures
// (ItemBodies.Media), its details (ItemBodies.Details.post: handle, whom it replies to,
// content warning, link preview, poll) and the post it reposts or quotes (RepostOf).

/** @typedef {import('../../core/feed-parse.js').MediaPicture} Picture */

const json = (/** @type {unknown} */ v) => { if (v && typeof v === 'object') return v; try { return JSON.parse(String(v ?? 'null')); } catch { return null; } };

/** @param {any} row an item with its body */
export function postParts(row) {
  const media = /** @type {Picture[]} */ ((json(row.media) ?? []).filter((/** @type {any} */ p) => p && typeof p.url === 'string'));
  const details = /** @type {any} */ (json(row.details))?.post ?? {};
  const repostOf = /** @type {import('../../core/feed-parse.js').RepostOf | null} */ (json(row.repostOf));
  return { media, details, repostOf, boost: repostOf?.kind === 'boost' ? repostOf : null, quote: repostOf?.kind === 'quote' ? repostOf : null };
}
