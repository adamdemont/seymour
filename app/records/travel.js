// Travel (Trips and Flights; modules redesign, December 16): what both screens say about a
// trip's days. A trip's dates are whole days; one with no dates is still being planned.

import { daysBetween } from '../../db/v2/records.js';

const FULL = /^\d{4}-\d{2}-\d{2}$/;

/** A trip's first and last day, when it has them (the last is the first when only that's known). @param {any} r */
export function daysOf(r) {
  const start = FULL.test(r?.StartDate ?? '') ? r.StartDate : null;
  const end = FULL.test(r?.EndDate ?? '') && (!start || r.EndDate >= start) ? r.EndDate : start;
  return { start, end };
}

/**
 * Where a trip stands on a day: coming (in n days), on (day n of how many), over, or open
 * (no dates yet). Canceled and completed trips are over.
 * @param {any} r @param {string} today YYYY-MM-DD
 * @returns {{ state: 'open' | 'coming' | 'on' | 'over', n: number, of: number }}
 */
export function tripState(r, today) {
  const { start, end } = daysOf(r);
  const of = start && end ? daysBetween(start, end) + 1 : 0;
  if (r?.Status === 'Cancelled' || r?.Status === 'Completed') return { state: 'over', n: 0, of }; // (its API's spelling)
  if (!start || !end) return { state: 'open', n: 0, of };
  if (today < start) return { state: 'coming', n: daysBetween(today, start), of };
  if (today > end) return { state: 'over', n: 0, of };
  return { state: 'on', n: daysBetween(start, today) + 1, of };
}

/** Whether a trip is behind you. @param {any} r @param {string} today */
export const isPast = (r, today) => tripState(r, today).state === 'over';

/**
 * The trip to show first: the one you're on, else the next one coming, else one still being
 * planned (the newest). Null when there's none.
 * @param {any[]} trips @param {string} today
 */
export function nextTrip(trips, today) {
  const live = trips.map((r) => ({ r, s: tripState(r, today) })).filter((x) => x.s.state !== 'over');
  return live.find((x) => x.s.state === 'on')?.r
    ?? live.filter((x) => x.s.state === 'coming').sort((a, b) => a.s.n - b.s.n)[0]?.r
    ?? live.filter((x) => x.s.state === 'open').sort((a, b) => b.r.CreatedAt - a.r.CreatedAt)[0]?.r
    ?? null;
}

/** Every day of a trip, first to last, at most max of them. @param {string} start @param {string} end @param {number} [max] */
export function tripDays(start, end, max = 21) {
  /** @type {string[]} */ const out = [];
  for (let d = start; d <= end && out.length < max; d = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + 1)).toISOString().slice(0, 10)) out.push(d);
  return out;
}

/** "Thu, Dec 24" (with the year when it isn't this one). @param {string} d @param {string} today */
export const weekday = (d, today) => new Date(`${d}T12:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: d.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric' });

/** A local day (YYYY-MM-DD) of a moment, on this device's clock. @param {number} ms */
export const localDay = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
