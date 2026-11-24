// Series in a channel (11.5.2): videos whose titles are the same but for a part number
// ("Building a shed, part 3", "Shed build #4", "Episode 12: …") belong together, so a video
// page can offer them in order. Only a number marked as a part, episode, chapter or "#"
// counts: "Top 10 telescopes" isn't part 10 of anything.

const MARK = /(?:^|[\s(\[\-–—:|,])(?:part|pt\.?|episode|ep\.?|chapter|ch\.?|vol\.?|volume|day|#)\s*(\d{1,3})(?=$|[\s)\]\-–—:|,.!?])/i;
const SMALL = /\b(?:the|a|an|and|of|in|on|to)\b/g;

/**
 * Its series and its place in it, or null when its title names no part.
 * @param {string} title
 * @returns {{ series: string, n: number } | null}
 */
export function seriesOf(title) {
  const m = MARK.exec(title);
  if (!m) return null;
  const n = Number(m[1]);
  const plain = (/** @type {string} */ s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(SMALL, ' ').replace(/\s+/g, ' ').trim();
  // What comes before the part names the series ("Building a shed, part 3: the roof"); with
  // nothing before it, what comes after does ("Episode 2: Night sky basics").
  const before = plain(title.slice(0, m.index));
  const rest = before.length >= 3 ? before : plain(title.slice(m.index + m[0].length));
  return rest.length >= 3 ? { series: rest, n } : null;
}

/**
 * The series a video is in, from its channel's videos: the parts in order, at least two,
 * one each (the first upload of a part kept when there are two).
 * @template {{ key: string, title: string, publishedAt: number }} V
 * @param {V} one
 * @param {V[]} all its channel's videos
 * @returns {(V & { n: number })[] | null}
 */
export function seriesWith(one, all) {
  const mine = seriesOf(one.title);
  if (!mine) return null;
  /** @type {Map<number, V & { n: number }>} */ const parts = new Map();
  for (const v of [...all].sort((a, b) => a.publishedAt - b.publishedAt)) {
    const s = seriesOf(v.title);
    if (s && s.series === mine.series && !parts.has(s.n)) parts.set(s.n, { ...v, n: s.n });
  }
  if (!parts.has(mine.n)) parts.set(mine.n, { ...one, n: mine.n });
  return parts.size >= 2 ? [...parts.values()].sort((a, b) => a.n - b.n) : null;
}
