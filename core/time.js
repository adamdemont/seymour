// Dates as the lists show them (0.8.10, relative by default): "12 min ago", "Yesterday",
// "Oct 29", through Intl so they follow the device's language and formats.

import { getLocale } from './catalog.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** @param {number} ms a time in milliseconds since 1970 */
export function when(ms, now = Date.now()) {
  if (!ms) return '';
  const locale = getLocale();
  const diff = now - ms;
  const rel = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'narrow' });
  if (diff < MINUTE) return rel.format(0, 'minute').replace(/^in /, '');
  if (diff < HOUR) return rel.format(-Math.round(diff / MINUTE), 'minute');
  if (diff < DAY && new Date(ms).getDate() === new Date(now).getDate()) return rel.format(-Math.round(diff / HOUR), 'hour');
  if (diff < 2 * DAY) return rel.format(-1, 'day');
  const then = new Date(ms);
  const sameYear = then.getFullYear() === new Date(now).getFullYear();
  return new Intl.DateTimeFormat(locale, sameYear ? { month: 'short', day: 'numeric' } : { year: 'numeric', month: 'short', day: 'numeric' }).format(then);
}

/** An exact date and time, for tooltips and the reader. */
export function exact(/** @type {number} */ ms) {
  return new Intl.DateTimeFormat(getLocale(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(ms));
}
