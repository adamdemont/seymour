// Listening stats' sums (10.8; app/PodcastStats.jsx), apart from the sheet so they can be
// tested on their own.

/** @typedef {{ key: string | null, name: string | null, options: string | null, seconds: number, episodes: number }} Heard */

/** A show's own speed, else the Playback setting's (as the player picks it). @param {string | null} options @param {number} fallback */
export function speedOf(options, fallback) {
  let own = 0;
  try { own = Number(options ? JSON.parse(options).speed : 0) || 0; } catch { own = 0; }
  return own || fallback || 1;
}

/**
 * What was heard, and the time a faster speed saved: each show's seconds of episode, less
 * the seconds they took at its speed. A show slower than 1× saves nothing (and costs time,
 * which isn't counted against the rest).
 * @param {Heard[]} rows @param {number} fallback the Playback setting's speed
 */
export function heardOf(rows, fallback) {
  let seconds = 0;
  let saved = 0;
  let episodes = 0;
  for (const r of rows) {
    const s = Math.max(0, Number(r.seconds) || 0);
    seconds += s;
    episodes += Number(r.episodes) || 0;
    const speed = speedOf(r.options, fallback);
    if (speed > 1) saved += s - s / speed;
  }
  return { seconds, saved: Math.round(saved), episodes };
}
