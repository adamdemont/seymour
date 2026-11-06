// Chapters from a video's description (3.10.12): the timestamps creators put at the start
// of lines ("0:00 Intro", "4:12 - The test", "1:02:03 Questions"), read on the device from
// the description Seymour already has, so nothing more is asked of YouTube. Held to the
// rules YouTube itself uses before it shows chapters, so a description that only mentions
// a time or two isn't mistaken for a list: the first at 0:00, at least three, each later
// than the last and at least 10 seconds long.

/** @typedef {{ start: number, title: string }} Chapter */

const LINE = /^\s*[[(]?((?:\d{1,2}:)?\d{1,2}:\d{2})[\])]?\s*(?:[-–—:|.)•]\s*)?(.+?)\s*$/;
const ENTITIES = /** @type {Record<string, string>} */ ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: ' ' });

/** A description's text, its lines kept, from the HTML Seymour stores (items.js, describe). */
export function textOf(/** @type {string | null | undefined} */ html) {
  return String(html ?? '')
    .replace(/<br\s*\/?>|<\/p>\s*<p[^>]*>|<\/(?:p|div|li)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#\d+|#x[\da-f]+|[a-z]+);/gi, (m, e) => {
      const k = e.toLowerCase();
      if (k in ENTITIES) return ENTITIES[k];
      if (k.startsWith('#x')) return String.fromCodePoint(parseInt(k.slice(2), 16));
      if (k.startsWith('#')) return String.fromCodePoint(Number(k.slice(1)));
      return m;
    });
}

const seconds = (/** @type {string} */ stamp) => stamp.split(':').map(Number).reduce((n, part) => n * 60 + part, 0);

/**
 * The chapters a description lists, or none.
 * @param {string | null | undefined} html
 * @param {number} [length] the video's length in seconds, when known: a chapter past it ends the list
 * @returns {Chapter[]}
 */
export function chaptersOf(html, length = 0) {
  /** @type {Chapter[]} */ const found = [];
  for (const line of textOf(html).split('\n')) {
    const m = LINE.exec(line);
    if (!m) continue;
    const start = seconds(m[1]);
    const title = m[2].replace(/\s+/g, ' ').slice(0, 120);
    if (!title) continue;
    if (length > 0 && start >= length) break;
    // The first list in the description is the one: a later time that goes back starts another.
    if (found.length && start <= found[found.length - 1].start) {
      if (found.length >= 3) break;
      found.length = 0;
    }
    if (!found.length && start !== 0) continue;
    found.push({ start, title });
  }
  if (found.length < 3) return [];
  for (let i = 1; i < found.length; i += 1) if (found[i].start - found[i - 1].start < 10) return [];
  if (length > 0 && length - found[found.length - 1].start < 10) return [];
  return found;
}

/** The chapter playing at a time, by its place in the list (-1 before the first). */
export function chapterAt(/** @type {Chapter[]} */ chapters, /** @type {number} */ at) {
  let i = -1;
  for (const [n, c] of chapters.entries()) if (at >= c.start) i = n;
  return i;
}

/** "4:12" or "1:02:03", as a description writes it. */
export function stamp(/** @type {number} */ s) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}
