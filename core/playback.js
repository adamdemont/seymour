// The player's decisions, apart from the audio element (core/player.js), so the tests
// can check them in Node: where an episode starts, when its place is kept (0.7.27), the
// options in force, and how times read on screen and to a screen reader.

import { t } from './catalog.js';

/** @typedef {import('./modules.js').PlayOptions} PlayOptions */
/** @typedef {import('./modules.js').Chapter} Chapter */

/** The Playback settings as options, before a type's player part or a podcast's own say more. */
export function baseOptions(/** @type {(key: string) => unknown} */ setting) {
  return /** @type {PlayOptions} */ ({
    speed: clampSpeed(Number(setting('playback_speed')) || 100),
    skipStart: 0,
    skipEnd: 0,
    playNext: setting('play_next') !== false,
    autoplay: false,
    size: 'large',
  });
}

/** A speed in percent, inside the Requirements' 50% to 300%. */
export const clampSpeed = (/** @type {number} */ p) => Math.min(300, Math.max(50, Math.round(p)));

/**
 * Where an episode starts. "start" is the beginning, less any seconds the podcast skips
 * there; "resume" is where you stopped, if Remember where I stopped is on and you hadn't
 * got to the end; a number is that second (a chapter, a transcript's line).
 * @param {{ position?: number | null, duration?: number | null }} item
 * @param {{ from?: 'resume' | 'start' | number, resume?: boolean, skipStart?: number }} how
 */
export function startAt(item, { from = 'resume', resume = true, skipStart = 0 } = {}) {
  if (typeof from === 'number') return Math.max(0, from);
  const begin = Math.max(0, skipStart || 0);
  if (from === 'start' || !resume) return begin;
  const at = Number(item.position) || 0;
  const length = Number(item.duration) || 0;
  if (at <= 0 || (length > 0 && at >= length - 5)) return begin;
  return Math.max(begin, at);
}

/**
 * Whether to keep an episode's place now (0.7.27): only once you've listened for the
 * setting's seconds this time, or it already had a place kept (you came back to it).
 * @param {{ resume: boolean, listened: number, threshold: number, hadPosition: boolean }} s
 */
export function shouldSave({ resume, listened, threshold, hadPosition }) {
  if (!resume) return false;
  return hadPosition || listened >= Math.max(0, Number(threshold) || 0);
}

/** Whether playing has reached the end the podcast keeps (its last seconds skipped). */
export const pastEnd = (/** @type {number} */ at, /** @type {number} */ length, /** @type {number} */ skipEnd) => length > 0 && skipEnd > 0 && at >= length - skipEnd;

/** The chapter playing at a time: the last one that started by then, or -1. */
export function chapterAt(/** @type {Chapter[]} */ chapters, /** @type {number} */ at) {
  let found = -1;
  for (let i = 0; i < chapters.length; i += 1) if (chapters[i].start <= at + 0.5) found = i;
  return found;
}

/** "4:05", "58:02", "1:02:03". */
export function clock(/** @type {number} */ seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const two = (/** @type {number} */ n) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(r)}` : `${m}:${two(r)}`;
}

/** A time in words, for screen readers: "12 minutes 41 seconds", "1 hour 2 minutes". */
export function spoken(/** @type {number} */ seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const parts = [];
  if (h) parts.push(t('player.hours', { n: h }));
  if (m) parts.push(t('player.minutesSpoken', { n: m }));
  if (r && !h) parts.push(t('player.seconds', { n: r }));
  return parts.length ? parts.join(' ') : t('player.seconds', { n: 0 });
}

/** A length as lists show it: "58 min", "1 h 2 min". */
export function length(/** @type {number} */ seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  if (!s) return '';
  const h = Math.floor(s / 3600), m = Math.max(h ? 0 : 1, Math.round((s % 3600) / 60));
  return h ? t('player.lengthHours', { h, m }) : t('player.lengthMinutes', { n: m });
}

/** How far through an episode is, 0 to 100, for the resume marker. */
export const played = (/** @type {number | null} */ position, /** @type {number | null} */ total) => (position && total ? Math.min(100, Math.max(1, Math.round((position / total) * 100))) : 0);
