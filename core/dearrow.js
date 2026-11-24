// Better titles and thumbnails (11.13): DeArrow's crowd-sourced titles and thumbnails for
// YouTube videos, in place of clickbait, when Settings, Sections, Videos says so. Asked
// through Seymour's relay by the first 4 characters of the SHA-256 of a video's id, so
// DeArrow sees neither you nor which video (relay/src/ajay.js). Pure: what to show from
// DeArrow's answer.

/**
 * DeArrow's choice for one video in a prefix's answer: a title other than the original
 * that its community voted for (or locked), and a moment for the thumbnail likewise; null
 * where the original stands.
 * @param {string} id the video's id
 * @param {any} answer DeArrow's answer for the prefix: { [videoID]: { titles, thumbnails } }
 * @returns {{ title: string | null, thumbAt: number | null }}
 */
export function brandingFor(id, answer) {
  const b = answer && typeof answer === 'object' ? answer[id] : null;
  const chosen = (/** @type {any[]} */ list) => {
    const first = Array.isArray(list) ? list[0] : null;
    return first && !first.original && (first.locked || Number(first.votes) >= 0) ? first : null;
  };
  const t = chosen(b?.titles);
  const th = chosen(b?.thumbnails);
  const title = typeof t?.title === 'string' ? cleanTitle(t.title) : '';
  const at = Number(th?.timestamp);
  return { title: title || null, thumbAt: Number.isFinite(at) && at >= 0 ? at : null };
}

/** DeArrow marks a word to keep its case with ">" before it; that's not for showing. @param {string} title */
export const cleanTitle = (title) => title.replace(/(^|\s)>(?=\S)/g, '$1').replace(/\s+/g, ' ').trim().slice(0, 300);

/** Where DeArrow's thumbnail for a moment is, fetched through the relay so its server sees Cloudflare. @param {string} id @param {number} at */
export const thumbAddress = (id, at) => `/api/fetch?url=${encodeURIComponent(`https://dearrow-thumb.ajay.app/api/v1/getThumbnail?videoID=${encodeURIComponent(id)}&time=${at}`)}`;
