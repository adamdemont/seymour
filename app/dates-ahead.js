// Dates ahead (December 16): Home's list of what's coming up in your modules, from the dates
// they already keep (query home.dates). Each kind has its own window: a document shows inside
// its own lead time (or the Documents screen's six months), an occasion inside its "remind me"
// days, the rest a month ahead. What's past its date stays a month, marked late, where there's
// still something to do about it (a renewal, a refill, a vaccine, a domain, upkeep); a warranty,
// a release, a harvest or an occasion that's passed simply drops off.
import { SHOW_SOON_DAYS } from '../core/renewal.js';
import { daysBetween, addDays, nextYearly } from '../db/v2/records.js';

/** The modules whose dates it gathers: with none of them on, Home leaves it out. */
export const DATE_MODULES = ['documents', 'vehicles', 'pets', 'medical', 'devices', 'websites', 'maintenance', 'garden', 'games', 'music', 'gifts', 'trips', 'flights'];

/** Days ahead a kind shows, when the row doesn't say. */
export const AHEAD = 30;
/** Days back something late stays. */
export const BEHIND = 30;
/** Kinds that stay once late: there's still something to do. */
const STAYS_LATE = new Set(['expires', 'registration', 'inspection', 'emissions', 'permit', 'vaccine', 'refill', 'domain', 'upkeep']);

/** @typedef {{ module: string, tab: string, kind: string, key: string, name: string | null, whose: string | null, due: string | null, at: number | null, md: string | null, ahead: number | null }} DateRow */
/** @typedef {DateRow & { date: string, days: number, late: boolean }} Dated */

/** The query's window, as dates and as UTC milliseconds. @param {string} today YYYY-MM-DD */
export function windowOf(today) {
  const lo = addDays(today, -BEHIND), hi = addDays(today, 400);
  return { lo, hi, loMs: Date.parse(`${lo}T00:00:00Z`) - 86_400_000, hiMs: Date.parse(`${hi}T00:00:00Z`) };
}

const FULL = /^\d{4}-\d{2}-\d{2}$/;

/** A local day (YYYY-MM-DD) of a time. @param {number} ms */
const dayOfMs = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * The rows to show, soonest first (late ones first of all), each with its date and days away.
 * @param {DateRow[]} rows @param {string} today YYYY-MM-DD @param {number} now ms
 * @returns {Dated[]}
 */
export function datesAhead(rows, today, now) {
  /** @type {Dated[]} */ const out = [];
  for (const r of rows) {
    let date = null;
    if (r.at != null) {
      if (r.at < now - 3_600_000) continue; // a visit that's over
      date = dayOfMs(r.at);
    } else if (r.md && /^\d{2}-\d{2}$/.test(r.md)) date = nextYearly(r.md, today);
    else if (r.due && FULL.test(r.due)) date = r.due;
    if (!date) continue;
    const days = daysBetween(today, date);
    const ahead = r.kind === 'expires' ? (r.ahead ?? SHOW_SOON_DAYS) : r.kind === 'occasion' ? Math.max(r.ahead ?? AHEAD, 7) : AHEAD;
    if (days > ahead) continue;
    if (days < 0 && (!STAYS_LATE.has(r.kind) || days < -BEHIND)) continue;
    out.push({ ...r, date, days, late: days < 0 });
  }
  return out.sort((a, b) => a.days - b.days || (a.at ?? 0) - (b.at ?? 0) || String(a.name).localeCompare(String(b.name)));
}
