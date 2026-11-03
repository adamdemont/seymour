// Playback per podcast (3.5.5): a podcast's own speed, seconds skipped at the start and
// end, and next-episode choice, kept as JSON in Feeds.PlaybackOptions. What it leaves
// out follows the Playback settings; nothing set at all is empty, not {}.

/** @typedef {{ speed?: number, skipStart?: number, skipEnd?: number, playNext?: boolean }} Own */

const SKIP_MAX = 600;

/** A podcast's own options, from the feed's column; anything odd in it is left out. */
export function ownOptions(/** @type {unknown} */ json) {
  /** @type {any} */ let v = json;
  if (typeof json === 'string') { try { v = JSON.parse(json); } catch { v = null; } }
  /** @type {Own} */ const out = {};
  if (!v || typeof v !== 'object') return out;
  const speed = Number(v.speed);
  if (Number.isFinite(speed) && speed >= 50 && speed <= 300) out.speed = Math.round(speed);
  for (const k of /** @type {const} */ (['skipStart', 'skipEnd'])) {
    const n = Number(v[k]);
    if (Number.isFinite(n) && n > 0) out[k] = Math.min(SKIP_MAX, Math.round(n));
  }
  if (typeof v.playNext === 'boolean') out.playNext = v.playNext;
  return out;
}

/**
 * The column's new value with one option changed: undefined clears that option, and no
 * options left clears the column.
 * @param {unknown} json
 * @param {Partial<Record<keyof Own, number | boolean | undefined>>} change
 */
export function withOwn(json, change) {
  /** @type {Record<string, unknown>} */ const next = { ...ownOptions(json) };
  for (const [k, v] of Object.entries(change)) { if (v === undefined) delete next[k]; else next[k] = v; }
  const clean = ownOptions(next);
  return Object.keys(clean).length ? JSON.stringify(clean) : null;
}

/**
 * The options the core's player uses for an episode: the podcast's own, then this
 * module's settings (Start playing immediately, Player size).
 * @param {any} row items.one
 * @param {(key: string) => unknown} setting
 * @returns {Partial<import('../../core/modules.js').PlayOptions>}
 */
export function playOptions(row, setting) {
  const own = ownOptions(row?.playbackOptions);
  return {
    ...(own.speed ? { speed: own.speed } : {}),
    skipStart: own.skipStart ?? 0,
    skipEnd: own.skipEnd ?? 0,
    ...(own.playNext != null ? { playNext: own.playNext } : {}),
    autoplay: setting('podcasts_start_immediately') !== false,
    size: setting('podcasts_player_size') === 'small' ? 'small' : 'large',
  };
}
