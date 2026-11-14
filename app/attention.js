// Needs attention (0.4.6, 0.15.1): the sources that need you on this device, less the ones
// you snoozed. The status line, the panel and the screen all read it from here.

import { useQuery } from './library.js';
import { pref, setPref } from './prefs.js';

const WEEK = 7 * 86_400_000;

/**
 * What needs you: sources with problems (less the ones snoozed), and events you're going to
 * that their calendar moved, canceled or took online since you last looked (7.2.4).
 * @returns {{ open: any[], snoozed: { key: string, name: string, until: number }[], events: any[], count: number }}
 */
export function useAttention() {
  const rows = /** @type {any[]} */ (useQuery('frame.needsAttention').result.value ?? []);
  const events = /** @type {any[]} */ (useQuery('events.changed', { now: Math.floor(Date.now() / 3_600_000) * 3_600_000 }).result.value ?? []);
  const snoozes = /** @type {Record<string, number>} */ (pref('attention.snoozed') ?? {});
  const now = Date.now();
  const open = rows.filter((r) => !(snoozes[r.key] > now));
  const snoozed = rows.filter((r) => snoozes[r.key] > now).map((r) => ({ key: r.key, name: r.name, until: snoozes[r.key] }));
  return { open, snoozed, events, count: open.length + events.length };
}

/** Snoozes a source's problem for a week, or brings it back. @param {string} key @param {boolean} on */
export function snooze(key, on = true) {
  const now = Date.now();
  /** @type {Record<string, number>} */ const next = {};
  for (const [k, until] of Object.entries(pref('attention.snoozed') ?? {})) if (until > now && k !== key) next[k] = until;
  if (on) next[key] = now + WEEK;
  return setPref('attention.snoozed', next);
}
