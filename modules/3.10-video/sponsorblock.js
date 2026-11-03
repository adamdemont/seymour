// SponsorBlock (3.10.7): the sponsor segments people have marked in a video, skipped as it
// plays. Asked by the first 4 characters of the SHA-256 of the video's id, never the id:
// the answer covers every marked video sharing them (about one in 65,000), and Seymour
// picks this one out on the device. Straight from the device, so the relay's shared
// allowance isn't spent on it (docs/modules/3.10-video.md, "Decided here"); through the
// relay only when the browser can't read SponsorBlock's answer (core/fetch-text.js).
// SponsorBlock's data is CC BY-NC-SA 4.0, credited in Settings.

import { fetchText, FetchFailed } from '../../core/fetch-text.js';

export const SPONSORBLOCK = 'https://sponsor.ajay.app';
const PREFIX = 4;

/** The first characters of the SHA-256 of a video's id, in hex: what's sent instead of the id. */
export async function hashPrefix(/** @type {string} */ id, length = PREFIX) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, length);
}

/** @typedef {{ start: number, end: number }} Segment */

/**
 * This video's sponsor segments from an answer about every video with the same prefix:
 * in order, overlapping ones joined, the skippable ones only.
 * @param {unknown} answer
 * @param {string} id
 * @returns {Segment[]}
 */
export function segmentsFor(answer, id) {
  const entry = Array.isArray(answer) ? answer.find((v) => v?.videoID === id) : null;
  /** @type {Segment[]} */ const list = [];
  for (const s of Array.isArray(entry?.segments) ? entry.segments : []) {
    if (s?.category !== 'sponsor' || (s.actionType && s.actionType !== 'skip')) continue;
    const [start, end] = Array.isArray(s.segment) ? s.segment.map(Number) : [NaN, NaN];
    if (Number.isFinite(start) && Number.isFinite(end) && end - start >= 1 && start >= 0) list.push({ start, end });
  }
  list.sort((a, b) => a.start - b.start);
  /** @type {Segment[]} */ const joined = [];
  for (const s of list) {
    const last = joined.at(-1);
    if (last && s.start <= last.end + 0.5) last.end = Math.max(last.end, s.end);
    else joined.push({ ...s });
  }
  return joined;
}

/**
 * Where to jump to, if playing has reached a segment not yet skipped this time: its end.
 * Each is skipped once per play, so seeking back into one plays it.
 * @param {Segment[]} segments
 * @param {number} at
 * @param {Set<number>} done the starts of segments already skipped
 */
export function skipFrom(segments, at, done) {
  for (const s of segments) {
    if (at >= s.start && at < s.end - 0.5 && !done.has(s.start)) { done.add(s.start); return s.end; }
  }
  return null;
}

/** @type {Map<string, Promise<Segment[]>>} */ const asked = new Map();

/** A video's sponsor segments, asked once per page; none when SponsorBlock has none or doesn't answer. */
export function sponsorSegments(/** @type {string} */ id) {
  let p = asked.get(id);
  if (!p) {
    p = (async () => {
      const prefix = await hashPrefix(id);
      const q = new URLSearchParams({ categories: '["sponsor"]', actionTypes: '["skip"]' });
      try {
        const r = await fetchText(`${SPONSORBLOCK}/api/skipSegments/${prefix}?${q}`, { accept: 'application/json' });
        return segmentsFor(JSON.parse(r.text), id);
      } catch (e) {
        if (e instanceof FetchFailed && e.status === 404) return []; // no video with that prefix has segments
        asked.delete(id);
        return [];
      }
    })();
    asked.set(id, p);
  }
  return p;
}
