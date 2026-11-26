// Times left at your speed (the module research, Podcasts quick wins): Home's Continue and
// Up next say how long is left as you'll hear or watch it, "25 min left at 1.5×", rather
// than at 1×. An episode plays at its show's own speed, else Settings, Playback's; a video
// at Settings, Videos' (or Playback's), as YouTube's player allows; reading is reading.
// Pure, so the unit tests can reach it (app/speed-time.test.js).

import { speedFor } from './video-settings.js';

/**
 * The speed something plays at.
 * @param {{ section: string, sourceOptions?: string | null }} x
 * @param {{ playback: any, videos: any }} speeds Settings: Playback's speed and Videos' (0: as Playback says)
 */
export function playSpeed(x, speeds) {
  if (x.section === 'videos') return speedFor(speeds.videos, speeds.playback);
  if (x.section !== 'podcasts') return 1;
  let own = 0;
  try { own = Number(JSON.parse(x.sourceOptions || '{}').speed) || 0; } catch { own = 0; }
  return own || Number(speeds.playback) || 1;
}

/**
 * Whole minutes left at a speed, from a length and how far in, both in seconds.
 * @param {number | null | undefined} duration
 * @param {number | null | undefined} at
 * @param {number} [speed]
 */
export const minutesLeftAt = (duration, at, speed = 1) => Math.max(0, Math.round(((duration ?? 0) - (at ?? 0)) / 60 / (speed || 1)));
