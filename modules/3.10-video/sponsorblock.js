// SponsorBlock (3.10.7): the sponsor segments people have marked in a video, skipped as it
// plays. Asked by the first 4 characters of the SHA-256 of the video's id, never the id:
// the answer covers every marked video sharing them (about one in 65,000), and Seymour
// picks this one out on the device. Asked through the relay, which keeps each prefix's
// answer and shares it, so SponsorBlock sees Cloudflare rather than you and its servers
// are asked less (relay/src/ajay.js; docs/modules/3.10-video.md, "Decided here").
// SponsorBlock's data is CC BY-NC-SA 4.0, credited in Settings.

import { library } from '../../core/library.js';
import { serviceState } from '../../core/services.js';
import { notePaused } from '../../core/relay-config.js';

const PREFIX = 4;

/** The first characters of the SHA-256 of a video's id, in hex: what's sent instead of the id. */
const TIMEOUT_MS = 15_000;

/**
 * One question for the relay's SponsorBlock or DeArrow route: its answer, or null when it
 * didn't give one (the caller asks again another time). Nothing is asked while the
 * service is off in Connections or paused by Seymour's server (0.11.3).
 * @param {'sponsorblock/segments' | 'dearrow/branding'} route
 * @param {Record<string, string>} params
 */
export async function askRelay(route, params) {
  if ((await serviceState(route.startsWith('sponsorblock') ? 'sponsorBlock' : 'deArrow')) !== 'ok') return null;
  const device = library?.info?.deviceId ?? '';
  try {
    const r = await fetch(`/api/svc/${route}?${new URLSearchParams(params)}`, {
      credentials: 'omit', referrerPolicy: 'no-referrer', headers: device ? { 'x-seymour-device': device } : {}, signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (r.status === 503) { const body = await r.json().catch(() => null); if (body?.error === 'paused') notePaused(body); return null; }
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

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
      const answer = await askRelay('sponsorblock/segments', { prefix: await hashPrefix(id) });
      if (answer == null) { asked.delete(id); return []; }
      return segmentsFor(answer, id);
    })();
    asked.set(id, p);
  }
  return p;
}
