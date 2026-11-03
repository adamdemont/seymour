// DeArrow (3.10.8): titles and thumbnails people have written in place of clickbait ones.
// Asked by hash prefix like SponsorBlock (sponsorblock.js), straight from the device; a
// thumbnail is a picture from DeArrow's thumbnail server, which names the video, so it
// loads through the image proxy like every picture. Shown on screen only, never kept in
// the library: the feed's own title stays, and comes back when DeArrow is off.
// DeArrow's data is CC BY-NC-SA 4.0, credited in Settings.

import { fetchText, FetchFailed } from '../../core/fetch-text.js';
import { hashPrefix } from './sponsorblock.js';

export const DEARROW = 'https://sponsor.ajay.app';
export const DEARROW_THUMBNAILS = 'https://dearrow-thumb.ajay.app';

/** @typedef {{ title: string | null, thumbnail: string | null }} Branding */

/** A title as DeArrow keeps it: a ">" before a word only asks not to change its case. */
const cleanTitle = (/** @type {string} */ s) => s.replace(/(^|\s)>(?=\S)/g, '$1').replace(/\s+/g, ' ').trim();

/** Whether people's votes let a submission show: none against it, or locked by DeArrow's moderators. */
const trusted = (/** @type {any} */ x) => x && (x.locked === true || Number(x.votes ?? 0) >= 0);

/**
 * This video's title and thumbnail from an answer about every video with the same prefix.
 * The first of each (DeArrow sorts them best first) when its votes allow and it isn't
 * "keep the original".
 * @param {unknown} answer
 * @param {string} id
 * @returns {Branding}
 */
export function brandingFor(answer, id) {
  const entry = answer && typeof answer === 'object' ? /** @type {any} */ (answer)[id] : null;
  const title = Array.isArray(entry?.titles) ? entry.titles[0] : null;
  const thumb = Array.isArray(entry?.thumbnails) ? entry.thumbnails[0] : null;
  const text = trusted(title) && !title.original && typeof title.title === 'string' ? cleanTitle(title.title) : '';
  const at = trusted(thumb) && !thumb.original ? Number(thumb.timestamp) : NaN;
  return {
    title: text || null,
    thumbnail: Number.isFinite(at) && at >= 0 ? `${DEARROW_THUMBNAILS}/api/v1/getThumbnail?${new URLSearchParams({ videoID: id, time: String(at) })}` : null,
  };
}

/** @type {Map<string, Promise<Branding>>} */ const asked = new Map();

/** A video's DeArrow title and thumbnail, asked once per page; none when it has none or doesn't answer. */
export function branding(/** @type {string} */ id) {
  let p = asked.get(id);
  if (!p) {
    p = (async () => {
      try {
        const r = await fetchText(`${DEARROW}/api/branding/${await hashPrefix(id)}`, { accept: 'application/json' });
        return brandingFor(JSON.parse(r.text), id);
      } catch (e) {
        if (!(e instanceof FetchFailed && e.status === 404)) asked.delete(id);
        return { title: null, thumbnail: null };
      }
    })();
    asked.set(id, p);
  }
  return p;
}
