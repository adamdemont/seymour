// Videos' settings worked out (11.12, 11.3.3; app/VideoPlayer.jsx, app/screens/Videos.jsx):
// the speed a video starts at, when it counts as watched, whether the next in Up next plays,
// the captions asked of the embed, and whether pointing at a thumbnail shows its frames.
// Pure, so the unit tests can reach it (app/video-settings.test.js).

import { onMobileData } from './mobile-data.js';

/** YouTube's player plays at a quarter step from 0.25× to 2×. */
const SLOWEST = 0.25;
const FASTEST = 2;

/**
 * The speed a video starts at: Videos' own (0: as Playback says), as YouTube's player allows.
 * @param {any} videos Settings, Sections, Videos: the speed
 * @param {any} playback Settings, Playback: the speed
 */
export function speedFor(videos, playback) {
  const x = Number(videos) || Number(playback) || 1;
  return Math.min(FASTEST, Math.max(SLOWEST, Math.round(x * 4) / 4));
}

/** How far in a video counts as watched: 80 to 95 percent, or 100, only at the very end. @param {any} v */
export const watchedFraction = (v) => { const n = Number(v); return n >= 100 ? Infinity : (n > 0 ? n : 90) / 100; };

/**
 * Whether the next in Up next plays when a video ends.
 * @param {{ autoplay?: any, playbackContinue?: any, dataSaver?: any, connection?: { type?: string, saveData?: boolean } | null }} s
 *   autoplay: Videos' own ('playback' as Playback says, 'on', 'off'); dataSaver: none of it on mobile data
 */
export function playsOn({ autoplay, playbackContinue, dataSaver, connection }) {
  if (dataSaver !== false && onMobileData(connection)) return false;
  if (autoplay === 'on') return true;
  if (autoplay === 'off') return false;
  return playbackContinue !== false;
}

/**
 * The captions asked of YouTube's embed: on from the start, in a language (auto: the browser's).
 * @param {any} on @param {any} lang @param {string} [browser] the browser's language, as navigator.language
 */
export function captionParams(on, lang, browser = 'en') {
  if (!on) return '';
  const code = lang && lang !== 'auto' ? String(lang) : String(browser || 'en').split('-')[0].toLowerCase();
  return `&cc_load_policy=1&cc_lang_pref=${encodeURIComponent(code)}&hl=${encodeURIComponent(code)}`;
}

/**
 * Whether pointing at a thumbnail shows the video's frames: on a computer with a mouse, motion
 * allowed, and not on mobile data with the data saver on.
 * @param {{ previews?: any, dataSaver?: any, connection?: { type?: string, saveData?: boolean } | null, hover?: boolean, lessMotion?: boolean }} s
 */
export function previewsOn({ previews, dataSaver, connection, hover = false, lessMotion = false }) {
  if (previews === false || !hover || lessMotion) return false;
  return !(dataSaver !== false && onMobileData(connection));
}

/** A YouTube video's three frames, at a quarter, half and three quarters through. @param {string} id */
export const framesOf = (id) => [1, 2, 3].map((n) => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/mq${n}.jpg`);
