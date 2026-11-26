// Dates and times as the screens show them (0.8.10, relative by default; 0.12.2): "12 min
// ago", "Yesterday", "Oct 29", through Intl so they follow the device's region, or the
// clock and date order chosen in General settings (core/catalog.js keeps both). Every
// date or time on screen comes from here.

import { getLocale, getFormatLocale, getDateOrder } from './catalog.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const DATE_PARTS = new Set(['day', 'month', 'year']);

/**
 * The day on this device's calendar as YYYY-MM-DD. toISOString() gives the UTC day, which
 * is already tomorrow in the evening west of Greenwich.
 * @param {number | Date} [at]
 */
export const localDay = (at = Date.now()) => {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * On this day for your notes (14.2.1): this day's start and end here in each earlier year,
 * with how many years ago, as notes.onThisDay asks for them (db/v2/queries.js). A February 29 is looked for
 * only in leap years.
 * @param {string} day YYYY-MM-DD
 * @param {number} [years]
 * @returns {[number, number, number][]}
 */
export function sameDayBefore(day, years = 30) {
  const [y, m, d] = day.split('-').map(Number);
  /** @type {[number, number, number][]} */ const out = [];
  for (let n = 1; n <= years; n++) {
    const start = new Date(y - n, m - 1, d);
    if (start.getMonth() !== m - 1) continue;
    out.push([start.getTime(), new Date(y - n, m - 1, d + 1).getTime(), n]);
  }
  return out;
}

/**
 * Formats with Intl, then puts the day, month and year in the chosen order, keeping the
 * rest (the time after them) as the locale writes it.
 * @param {Intl.DateTimeFormatOptions} options
 * @param {Date} date
 * @param {import('./catalog.js').DateOrder | null} [order]
 */
export function formatDate(options, date, order = getDateOrder()) {
  const f = new Intl.DateTimeFormat(getFormatLocale(), options);
  if (!order) return f.format(date);
  const parts = f.formatToParts(date);
  const value = (/** @type {string} */ type) => parts.find((p) => p.type === type)?.value;
  const first = parts.findIndex((p) => DATE_PARTS.has(p.type));
  let last = parts.length - 1;
  while (last > first && !DATE_PARTS.has(parts[last].type)) last -= 1;
  if (first < 0 || value('day') === undefined || value('month') === undefined) return f.format(date);
  const day = /** @type {string} */ (value('day'));
  const month = /** @type {string} */ (value('month'));
  const year = value('year');
  let text;
  if (/^\d+$/.test(month)) {
    const pad = (/** @type {string} */ s) => (order === 'ymd' ? s.padStart(2, '0') : s);
    const seq = order === 'dmy' ? [day, month, year] : order === 'ymd' ? [year, pad(month), pad(day)] : [month, day, year];
    text = seq.filter((s) => s !== undefined).join(order === 'ymd' ? '-' : '/');
  } else if (order === 'dmy') text = `${day} ${month}${year ? ` ${year}` : ''}`;
  else if (order === 'ymd') text = `${year ? `${year} ` : ''}${month} ${day}`;
  else text = `${month} ${day}${year ? `, ${year}` : ''}`;
  return parts.slice(0, first).map((p) => p.value).join('') + text + parts.slice(last + 1).map((p) => p.value).join('');
}

/** Days since 1970 on this device's calendar (a summer-time day is still one day). @param {number} ms */
const dayNumber = (ms) => { const d = new Date(ms); return Math.round(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / DAY); };

/** Home's greeting for an hour of the day: the small hours are still the evening, not "Good morning" at 1 am. @param {number} hour 0 to 23 */
export const partOfDay = (hour) => (hour < 4 || hour >= 18 ? 'evening' : hour < 12 ? 'morning' : 'afternoon');

/** @param {number} ms a time in milliseconds since 1970 */
export function when(ms, now = Date.now()) {
  if (!ms) return '';
  const diff = now - ms;
  // Relative words are the language's own; only the dates take the region's form.
  const rel = new Intl.RelativeTimeFormat(getLocale(), { numeric: 'auto', style: 'narrow' });
  if (diff < MINUTE) return rel.format(0, 'minute').replace(/^in /, '');
  // Whole minutes and hours gone, as a clock counts them: 59 minutes until it's an hour (not
  // "60 min. ago"); and yesterday is the day before today on the calendar, not "within two
  // days" (Sunday night isn't yesterday on Tuesday morning).
  if (diff < HOUR) return rel.format(-Math.floor(diff / MINUTE), 'minute');
  const days = dayNumber(now) - dayNumber(ms);
  if (days === 0) return rel.format(-Math.floor(diff / HOUR), 'hour');
  if (days === 1) return rel.format(-1, 'day');
  const then = new Date(ms);
  const sameYear = then.getFullYear() === new Date(now).getFullYear();
  return formatDate(sameYear ? { month: 'short', day: 'numeric' } : { year: 'numeric', month: 'short', day: 'numeric' }, then);
}

/** An exact date and time, for tooltips and the reader. */
export function exact(/** @type {number} */ ms) {
  return formatDate({ dateStyle: 'medium', timeStyle: 'short' }, new Date(ms));
}

/** A time of day: "8:00 PM", or "20:00" on a 24-hour clock. */
export const timeOfDay = (/** @type {number} */ ms) => new Intl.DateTimeFormat(getFormatLocale(), { hour: 'numeric', minute: '2-digit' }).format(ms);

/** A day of the week by its number (1 Monday to 7 Sunday; 0 is Sunday too): "Monday". */
export const weekdayName = (/** @type {number} */ day) => new Intl.DateTimeFormat(getFormatLocale(), { weekday: 'long' }).format(new Date(2026, 0, 4 + (day % 7))); // January 4, 2026 was a Sunday

/** An hour of the day on its own (the Dashboard's heatmap): "3 PM", or "15:00". */
export function hourLabel(/** @type {number} */ hour) {
  const at = new Date(2026, 0, 1, hour);
  const f = new Intl.DateTimeFormat(getFormatLocale(), { hour: 'numeric' });
  return f.resolvedOptions().hourCycle === 'h23' || f.resolvedOptions().hourCycle === 'h24'
    ? new Intl.DateTimeFormat(getFormatLocale(), { hour: '2-digit', minute: '2-digit' }).format(at)
    : f.format(at);
}

/** A local day, as the library's queries name it ("2026-11-05"): "Nov 5, 2026". */
export function dayLabel(/** @type {string} */ day) {
  const [y, m, d] = String(day).split('-').map(Number);
  return y && m && d ? formatDate({ year: 'numeric', month: 'short', day: 'numeric' }, new Date(y, m - 1, d)) : String(day);
}

/** A month, as the library's queries name it ("2026-11"): "Nov 2026". */
export function monthLabel(/** @type {string} */ month) {
  const [y, m] = String(month).split('-').map(Number);
  return y && m ? new Intl.DateTimeFormat(getFormatLocale(), { year: 'numeric', month: 'short' }).format(new Date(y, m - 1, 1)) : String(month);
}
