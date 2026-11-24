// Ad-skip memory (10.2.3; modules/podcasts.md). Skip the same stretch of a show by hand in
// two of its episodes (a sponsor read where it always falls, a long intro) and Seymour offers
// to skip it for you from then on. It's opt-in: nothing is skipped until you press Always
// skip, and the show's page lists what it skips, each with Remove. What you skipped by hand
// is kept on this device only (podcasts.skipped), the last few per show. The player
// (app/player.js) tells this what was skipped and does the skipping.

/** @typedef {{ from: number, to: number }} Stretch */
/** @typedef {Stretch & { ep: string, at: number }} Skipped */
/** @typedef {{ key: string, show: string, from: number, to: number, at: number }} Run */

/** A stretch skipped by hand counts once it's at least this long, in seconds. */
export const LEAST = 15;
/** Jumps this close together, each from about where the last landed, are one stretch. */
export const RUN_MS = 6000;
/** Two stretches are the same when their starts are this close, and their ends. */
const NEAR = 20;
/** Where the last jump landed, give or take what played between presses. */
const LANDED = 8;
const KEEP = 6;

/** @param {Stretch} a @param {Stretch} b */
export const same = (a, b) => Math.abs(a.from - b.from) <= NEAR && Math.abs(a.to - b.to) <= NEAR;

/**
 * A jump by hand in an episode (a skip, a drag of the slider): it carries on the stretch being
 * skipped when it comes soon after and from about where the last one landed (going back
 * before the start drops it); otherwise that stretch is done and, going forward, a new one
 * starts.
 * @param {Run | null} run @param {Run} j
 * @returns {{ run: Run | null, done: Run | null }}
 */
export function jump(run, j) {
  if (run && run.key === j.key && j.at - run.at < RUN_MS && Math.abs(j.from - run.to) <= LANDED) {
    return { run: j.to > run.from ? { ...run, to: j.to, at: j.at } : null, done: null };
  }
  return { run: j.to - j.from >= 3 ? j : null, done: run };
}

/**
 * One more stretch skipped by hand in a show: what to keep, and the stretch to offer when it
 * matches one from another of its episodes. What's offered is the part both skipped (from the
 * start, when both began there), so nothing you'd have listened to is skipped.
 * @param {Skipped[]} kept this show's, oldest first @param {Skipped} s @param {Stretch[]} skips what the show skips already
 * @returns {{ kept: Skipped[], offer: Stretch | null }}
 */
export function learn(kept, s, skips) {
  if (s.to - s.from < LEAST || skips.some((k) => same(k, s))) return { kept, offer: null };
  const match = kept.find((x) => x.ep !== s.ep && same(x, s));
  if (match) {
    const from = Math.max(match.from, s.from) <= 5 ? 0 : Math.round(Math.max(match.from, s.from));
    const to = Math.round(Math.min(match.to, s.to));
    if (to - from >= LEAST) return { kept: kept.filter((x) => x !== match), offer: { from, to } };
  }
  return { kept: [...kept.filter((x) => !(x.ep === s.ep && same(x, s))), s].slice(-KEEP), offer: null };
}

/** A show's stretches to skip, from its options. @param {Record<string, any>} options @returns {Stretch[]} */
export function skipsOf(options) {
  const list = Array.isArray(options?.skips) ? options.skips : [];
  return list.filter((s) => Number.isFinite(s?.from) && Number.isFinite(s?.to) && s.to > s.from);
}

/**
 * Where playing on lands, when it has just come into a stretch to skip (from before its
 * start, not by a jump into its middle), or null. Within a few seconds of the end, nothing.
 * @param {Stretch[]} skips @param {number} before the last time heard @param {number} now @param {number} length 0 when unknown
 * @param {Stretch | null} spared a stretch you went back into, left alone
 */
export function landing(skips, before, now, length, spared) {
  for (const s of skips) {
    if (spared && s.from === spared.from && s.to === spared.to) continue;
    if (before <= s.from + 1 && now >= s.from && now < s.to - 1 && !(length && s.to >= length - 3)) return s;
  }
  return null;
}
