// Devices (Technology; modules redesign, December 16): the kinds of device, which are
// HardwareCategories' rows (seeded in schema.sql, the same IDs everywhere), and where a
// device's updates stand from its model's EndOfSupportDate.

import { today, daysBetween } from './records.js';

/** The kinds of device, in the order of HardwareCategories' row IDs: ID = place + 1. */
export const KINDS = /** @type {const} */ (['Laptop', 'Desktop', 'Phone', 'Tablet', 'Watch', 'Headphones', 'Speaker', 'Router', 'Smart home', 'TV', 'Streaming device', 'Game console', 'Printer', 'Camera', 'Storage', 'Other']);
/** A kind's row ID; anything else is Other. @param {string | null | undefined} k */
export const kindID = (k) => (KINDS.indexOf(/** @type {any} */ (k)) + 1) || KINDS.length;
/** Updates that end within this many days end soon. */
export const SOON = 180;

/** The last day a partial date covers: 2027 is Dec 31, 2027; 2027-02 is Feb 28. @param {string} d */
export function lastDay(d) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  if (/^\d{4}-\d{2}$/.test(d)) return new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)).toISOString().slice(0, 10);
  return `${d.slice(0, 4)}-12-31`;
}

/**
 * Where a device's updates stand: ended, ending within six months, or fine; null when no date
 * is known (an unknown end is never guessed).
 * @param {string | null | undefined} end @param {string} [now]
 * @returns {'ended' | 'soon' | 'fine' | null}
 */
export function updatesState(end, now = today()) {
  if (!end) return null;
  const left = daysBetween(now, lastDay(end));
  return 0 > left ? 'ended' : SOON >= left ? 'soon' : 'fine';
}
