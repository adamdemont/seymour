// DeArrow (3.10.8): titles and thumbnails people have written in place of clickbait ones.
// Asked by hash prefix like SponsorBlock (sponsorblock.js), through the relay, up to 12
// prefixes in one question; a thumbnail is a picture from DeArrow's thumbnail server,
// which names the video, so it loads through the image proxy like every picture. Shown on screen only, never kept in
// the library: the feed's own title stays, and comes back when DeArrow is off.
// DeArrow's data is CC BY-NC-SA 4.0, credited in Settings.

import { askRelay, hashPrefix } from './sponsorblock.js';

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

/** How many prefixes one question to the relay carries (relay/src/ajay.js). */
export const PER_QUESTION = 12;
const GATHER_MS = 30;

/** @type {Map<string, Promise<Branding>>} */ const asked = new Map();
/** @type {Map<string, { id: string, done: (b: Branding) => void }[]>} by prefix */ let gathering = new Map();
/** @type {ReturnType<typeof setTimeout> | null} */ let sending = null;

const NONE = /** @type {Branding} */ ({ title: null, thumbnail: null });

/** Asks the relay about the prefixes gathered so far, PER_QUESTION at a time. */
function send() {
  sending = null;
  const all = [...gathering.entries()];
  gathering = new Map();
  for (let i = 0; i < all.length; i += PER_QUESTION) {
    const batch = all.slice(i, i + PER_QUESTION);
    askRelay('dearrow/branding', { prefixes: batch.map(([prefix]) => prefix).join(',') }).then((answer) => {
      for (const [prefix, waiting] of batch) {
        const got = answer && typeof answer === 'object' ? /** @type {any} */ (answer)[prefix] : undefined;
        for (const w of waiting) w.done(got === undefined ? NONE : brandingFor(got, w.id));
        // Not answered: asked again the next time the video shows.
        if (got === undefined) for (const w of waiting) asked.delete(w.id);
      }
    });
  }
}

/** A video's DeArrow title and thumbnail, asked once per page; none when it has none or doesn't answer. */
export function branding(/** @type {string} */ id) {
  let p = asked.get(id);
  if (!p) {
    p = hashPrefix(id).then((prefix) => new Promise((done) => {
      const list = gathering.get(prefix) ?? [];
      list.push({ id, done: /** @type {(b: Branding) => void} */ (done) });
      gathering.set(prefix, list);
      if (gathering.size >= PER_QUESTION) { if (sending) clearTimeout(sending); send(); } else if (!sending) sending = setTimeout(send, GATHER_MS);
    }));
    asked.set(id, p);
  }
  return p;
}
