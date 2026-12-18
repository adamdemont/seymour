// What changed (modules redesign, December 15): what every module noticed, in one list.
// A module tells it by writing where its query reads (WatchHits for any watch, Products' new
// lowest price, JobApplications' status); new posts are counted by section. Since is when you
// last marked it all seen (synced), or the last seven days, whichever is later.

import { pref, setPref } from './prefs.js';
import { useQuery } from './library.js';

const WEEK = 7 * 86_400_000;

/** Where What changed starts: when you last marked it seen, or a week ago. */
export function changedSince(now = Date.now()) {
  const seen = Number(pref('changed.seen')) || 0;
  // Rounded to the minute, so the queries keep one key while the screen is open.
  return Math.max(seen, Math.floor((now - WEEK) / 60_000) * 60_000);
}

/** Everything noticed since `since`, by kind. @param {number} since */
export function useChanged(since) {
  const hits = /** @type {any[]} */ (useQuery('changed.hits', { since }).result.value ?? []);
  const prices = /** @type {any[]} */ (useQuery('changed.prices', { since }).result.value ?? []);
  const jobs = /** @type {any[]} */ (useQuery('changed.jobs', { since }).result.value ?? []);
  return { hits, prices, jobs, count: hits.length + prices.length + jobs.length };
}

/** How many things changed since you last looked: the badge on What changed. */
export const useChangedCount = () => useChanged(changedSince()).count;

/** Mark all seen, everywhere. */
export const markSeen = (/** @type {number} */ at = Date.now()) => setPref('changed.seen', at);
