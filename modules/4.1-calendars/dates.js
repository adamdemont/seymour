// The dates each event happens on (4.1.1), kept on this device in EventDates for the
// agenda: one for an event that doesn't repeat, every one in range for one that does
// (recurrence.js), from a year back to as far ahead as Show events up to says (two years
// for All). Worked out for events that have none yet or whose time has moved, as the
// agenda opens and after each round of checks, and for every repeating event once a day,
// as the range moves on.

import { library } from '../../core/library.js';
import { setting } from '../../core/settings.js';
import { occurrences, wallOfValue } from './recurrence.js';
import { wallAt } from './zones.js';

const DAY = 86_400_000;
const AHEAD = /** @type {Record<string, number>} */ ({ week: 7 * DAY, month: 31 * DAY, quarter: 92 * DAY, year: 366 * DAY, all: 731 * DAY });
const STORE = 'seymour.calendars.datesAt';

/** How far ahead the agenda lists events (Show events up to), in ms. */
export const aheadMs = () => AHEAD[String(setting('calendars_upto') ?? 'all')] ?? AHEAD.all;

/** @typedef {{ key: string, start: number, end: number | null, allDay: number | boolean, zone: string | null, recurrence: string | null }} EventRow */

/** An instant's wall clock, in a zone or the device's. @returns {import('./zones.js').Wall} */
function wallOf(/** @type {number} */ ms, /** @type {string | null} */ zone, /** @type {boolean} */ allDay) {
  if (allDay) { const d = new Date(ms); return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: 0, mi: 0, s: 0 }; }
  if (zone) return wallAt(ms, zone);
  const d = new Date(ms);
  return { y: d.getFullYear(), mo: d.getMonth() + 1, d: d.getDate(), h: d.getHours(), mi: d.getMinutes(), s: d.getSeconds() };
}

/**
 * An event's dates in a range: [start, end] pairs.
 * @param {EventRow} e
 * @param {{ from: number, to: number }} range
 * @returns {[number, number | null][]}
 */
export function datesOf(e, range) {
  const allDay = !!e.allDay;
  const lasts = e.end != null ? Math.max(0, e.end - e.start) : null;
  const lines = String(e.recurrence ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return [[e.start, e.end ?? null]];
  /** @type {string[]} */ const rules = [];
  /** @type {any[]} */ const rdates = [];
  /** @type {any[]} */ const exdates = [];
  for (const line of lines) {
    const colon = line.indexOf(':');
    const name = line.slice(0, colon).split(';')[0].toUpperCase();
    const value = line.slice(colon + 1);
    if (name === 'RRULE') rules.push(value);
    else for (const v of value.split(',')) { const w = wallOfValue(v); if (w) (name === 'RDATE' ? rdates : exdates).push(w); }
  }
  const starts = occurrences({ start: wallOf(e.start, e.zone, allDay), zone: e.zone, allDay, rules, rdates, exdates }, range);
  return starts.map((s) => [s, lasts !== null ? s + lasts : null]);
}

let running = /** @type {Promise<number> | null} */ (null);

/**
 * Works out the dates of the events that need them; every repeating one too when `all`.
 * Resolves to how many events it wrote. One run at a time; a second call joins it.
 * @param {{ all?: boolean, now?: number }} [opts]
 */
export function ensureDates({ all = false, now = Date.now() } = {}) {
  if (running) return running;
  running = (async () => {
    /** @type {EventRow[]} */ const rows = await library.query(all ? 'calendar.repeating' : 'calendar.stale');
    const range = { from: now - 366 * DAY, to: now + aheadMs() };
    for (let i = 0; i < rows.length; i += 100) {
      const writes = rows.slice(i, i + 100).map((e) => ({ item: e.key, dates: datesOf(e, range) }));
      await library.request('eventDates', { writes }, { write: true });
    }
    if (all) { try { localStorage.setItem(STORE, String(now)); } catch { /* not kept here */ } }
    return rows.length;
  })().finally(() => { running = null; });
  return running;
}

/** After each round of checks (Module.afterCheck): new and moved events, and once a day every repeating one. */
export default async function afterCheck({ now = Date.now() } = {}) {
  let last = 0;
  try { last = Number(localStorage.getItem(STORE)) || 0; } catch { /* not kept here */ }
  if (now - last > DAY) await ensureDates({ all: true, now });
  await ensureDates({ now });
}
