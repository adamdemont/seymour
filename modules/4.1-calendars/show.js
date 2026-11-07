// Event times as the agenda and the reader show them (4.1.1): in the zone Settings →
// Calendars → Time zone picks (the device's by default), with the user's date order and
// clock (core/time.js). All-day events are dates, the same everywhere.

import { setting } from '../../core/settings.js';
import { formatDate } from '../../core/time.js';
import { wallAt } from './zones.js';

/** The zone times show in: an IANA name, or undefined for the device's. */
export const shownZone = () => { const z = String(setting('calendars_zone') ?? 'device'); return z === 'device' ? undefined : z; };

/** A day's key in the shown zone (YYYY-MM-DD), or in UTC for an all-day date. */
export function dayOf(/** @type {number} */ ms, /** @type {boolean} */ allDay) {
  const zone = allDay ? 'Etc/UTC' : shownZone();
  const w = zone ? wallAt(ms, zone) : (() => { const d = new Date(ms); return { y: d.getFullYear(), mo: d.getMonth() + 1, d: d.getDate() }; })();
  return `${w.y}-${String(w.mo).padStart(2, '0')}-${String(w.d).padStart(2, '0')}`;
}

/** A day's heading: Monday, November 9. */
export const dayHeading = (/** @type {string} */ day) => formatDate({ weekday: 'long', month: 'long', day: 'numeric', timeZone: 'Etc/UTC' }, new Date(`${day}T12:00:00Z`));

/** A time of day in the shown zone: 7:00 PM. */
export const timeIn = (/** @type {number} */ ms) => formatDate({ hour: 'numeric', minute: '2-digit', timeZone: shownZone() }, new Date(ms));

/** A whole date and time in the shown zone: Tue, Nov 10, 2026, 7:00 PM; a date alone for an all-day event. */
export const dateTimeIn = (/** @type {number} */ ms, /** @type {boolean} */ allDay) => (allDay
  ? formatDate({ weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Etc/UTC' }, new Date(ms))
  : formatDate({ weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: shownZone() }, new Date(ms)));

/** The zone's short name at an instant (EST, GMT+1), to say when an event's zone isn't the one shown. */
export function zoneName(/** @type {number} */ ms, /** @type {string | undefined} */ zone) {
  try { return new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'short' }).formatToParts(new Date(ms)).find((p) => p.type === 'timeZoneName')?.value ?? ''; } catch { return ''; }
}
