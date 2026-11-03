// What a podcast feed says about an episode beyond what the core reads (3.5.1, 3.5.4):
// its Podcasting 2.0 transcript and chapters, from the item's namespaced elements
// (ParsedItem.extra). Runs on each item as it arrives (core/modules.js, refineItems).

/** The order transcripts are preferred in: timed ones first, so the reader can seek. */
const TRANSCRIPT_TYPES = ['text/vtt', 'application/x-subrip', 'application/srt', 'application/json', 'text/html', 'text/plain'];

const list = (/** @type {unknown} */ v) => (Array.isArray(v) ? v : v == null ? [] : [v]);

/** An absolute address, or null. */
function abs(/** @type {unknown} */ u, /** @type {string | null} */ base) {
  if (typeof u !== 'string' || !u.trim()) return null;
  try {
    const url = new URL(u.trim(), base ?? undefined);
    return /^https?:$/.test(url.protocol) ? url.href : null;
  } catch { return null; }
}

/**
 * @param {import('../../core/feed-parse.js').ParsedItem} item
 * @returns {Partial<import('../../core/feed-parse.js').ParsedItem>}
 */
export default function refine(item) {
  const x = /** @type {Record<string, any>} */ (item.extra ?? {});
  /** @type {Partial<import('../../core/feed-parse.js').ParsedItem>} */ const out = {};
  const transcripts = list(x['podcast:transcript'])
    .map((n) => ({ url: abs(n?.['@url'], item.url), type: String(n?.['@type'] ?? '').toLowerCase().split(';')[0].trim() }))
    .filter((n) => n.url);
  if (transcripts.length) {
    const rank = (/** @type {string} */ type) => { const i = TRANSCRIPT_TYPES.indexOf(type); return i < 0 ? TRANSCRIPT_TYPES.length : i; };
    out.transcriptUrl = transcripts.sort((a, b) => rank(a.type) - rank(b.type))[0].url;
  }
  const chapters = list(x['podcast:chapters']).map((n) => abs(n?.['@url'], item.url)).find(Boolean);
  if (chapters) out.chaptersUrl = chapters;
  return out;
}
