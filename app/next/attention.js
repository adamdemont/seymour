// Needs attention (0.4.6, 0.15.1): the sources that need you on this device, less the ones
// you snoozed. The status line, the panel and the screen all read it from here.

import { useQuery } from './library.js';
import { pref, setPref } from './prefs.js';

const WEEK = 7 * 86_400_000;

/** @returns {{ open: any[], snoozed: { key: string, name: string, until: number }[] }} */
export function useAttention() {
  const rows = /** @type {any[]} */ (useQuery('frame.needsAttention').result.value ?? []);
  const snoozes = /** @type {Record<string, number>} */ (pref('attention.snoozed') ?? {});
  const now = Date.now();
  const open = rows.filter((r) => !(snoozes[r.key] > now));
  const snoozed = rows.filter((r) => snoozes[r.key] > now).map((r) => ({ key: r.key, name: r.name, until: snoozes[r.key] }));
  return { open, snoozed };
}

/** Snoozes a source's problem for a week, or brings it back. @param {string} key @param {boolean} on */
export function snooze(key, on = true) {
  const now = Date.now();
  /** @type {Record<string, number>} */ const next = {};
  for (const [k, until] of Object.entries(pref('attention.snoozed') ?? {})) if (until > now && k !== key) next[k] = until;
  if (on) next[key] = now + WEEK;
  return setPref('attention.snoozed', next);
}
