// Events' words and arithmetic (modules/events.md; 7.1, 7.3.3): an event date's day and
// time in your zone, its own zone named when it differs, how far off it is, the ranges the
// When filter means, and which dates you're going to clash.

import { t } from '@core/catalog.js';
import { formatDate, timeOfDay } from '@core/time.js';
import { getFormatLocale } from '@core/catalog.js';
import { knownZone } from '@core/recurrence.js';
import { pref } from './prefs.js';

export const DAY = 86_400_000;

/** Midnight at the start of a moment's day, here. @param {number} ms */
export function startOfDay(ms) { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); }

/**
 * The day an event date falls on, as local midnight: an all-day date is a date (kept as
 * midnight UTC), not a moment.
 * @param {{ startsAt: number, allDay?: number | boolean }} e
 */
export function dayOf(e) {
  if (!e.allDay) return startOfDay(e.startsAt);
  const d = new Date(e.startsAt);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()).getTime();
}

/** "Tue, Nov 17", with the year when it isn't this one. @param {number} day local midnight @param {number} [now] */
export function dayWords(day, now = Date.now()) {
  const sameYear = new Date(day).getFullYear() === new Date(now).getFullYear();
  return formatDate({ weekday: 'short', month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) }, new Date(day));
}

/** The device's own zone. */
export const hereZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The time it starts (and ends), or All day. @param {{ startsAt: number, endsAt?: number | null, allDay?: number | boolean }} e */
export function timeWords(e) {
  if (e.allDay) return t('frame.events.allDay');
  return e.endsAt && e.endsAt > e.startsAt ? t('frame.events.fromTo', { from: timeOfDay(e.startsAt), to: timeOfDay(e.endsAt) }) : timeOfDay(e.startsAt);
}

/** "Tue, Nov 17 · 7:00 PM to 8:30 PM". @param {any} e @param {number} [now] */
export const whenWords = (e, now = Date.now()) => `${dayWords(dayOf(e), now)} · ${timeWords(e)}`;

/**
 * Its time where it happens, when that zone isn't yours: "7:00 PM CST".
 * @param {{ startsAt: number, allDay?: number | boolean, zone?: string | null }} e
 */
export function ownZoneWords(e) {
  const zone = knownZone(e.zone);
  if (e.allDay || !zone || zone === hereZone() || pref('events.ownZone') === false) return '';
  const theirs = new Intl.DateTimeFormat(getFormatLocale(), { hour: 'numeric', minute: '2-digit', timeZone: zone, timeZoneName: 'short' }).format(e.startsAt);
  const yours = new Intl.DateTimeFormat(getFormatLocale(), { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(e.startsAt);
  return theirs === yours ? '' : t('frame.events.theirTime', { time: theirs });
}

/** How far off: Happening now, Today, Tomorrow, In 5 days, Past. @param {{ startsAt: number, endsAt?: number | null, allDay?: number | boolean }} e @param {number} now */
export function countdown(e, now) {
  const end = e.endsAt ?? (e.allDay ? e.startsAt + DAY : e.startsAt);
  if (end < now) return t('frame.events.past');
  if (!e.allDay && e.startsAt <= now) return t('frame.events.now');
  const days = Math.round((dayOf(e) - startOfDay(now)) / DAY);
  if (days <= 0) return t('frame.events.today');
  if (days === 1) return t('frame.events.tomorrow');
  return t('frame.events.inDays', { n: days });
}

/** What the When filter means, as a range of moments. @param {string} range @param {number} now */
export function rangeOf(range, now) {
  const today = startOfDay(now);
  const day = (/** @type {number} */ n) => { const d = new Date(today); d.setDate(d.getDate() + n); return d.getTime(); };
  if (range === 'today') return { lo: now, hi: day(1) };
  if (range === 'weekend') {
    const wd = new Date(today).getDay();
    // Saturday and Sunday; on a Sunday, the rest of today.
    const sat = wd === 0 ? -1 : 6 - wd;
    return { lo: Math.max(now, day(sat)), hi: day(sat + 2) };
  }
  if (range === 'week') return { lo: now, hi: day(7) };
  if (range === 'month') return { lo: now, hi: day(31) };
  return { lo: now, hi: null };
}

/** The time of day a date starts in: morning, afternoon, evening. @param {{ startsAt: number, allDay?: number | boolean }} e */
export function partOfDay(e) {
  if (e.allDay) return 'allDay';
  const h = new Date(e.startsAt).getHours();
  return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
}

/** A date's own key in a list: an event's key and when that date starts. @param {{ key: string, startsAt: number }} e */
export const dateKey = (e) => `${e.key}@${e.startsAt}`;

/**
 * The dates you're going to that overlap another you're going to, by dateKey.
 * @param {{ key: string, startsAt: number, endsAt?: number | null, allDay?: number | boolean, going?: string | null, status?: string | null }[]} rows
 */
export function clashesIn(rows) {
  const going = rows.filter((r) => r.going === 'Going' && r.status !== 'Canceled' && !r.allDay).sort((a, b) => a.startsAt - b.startsAt);
  /** @type {Set<string>} */ const out = new Set();
  for (let i = 0; i < going.length; i += 1) {
    const a = going[i];
    const aEnd = a.endsAt ?? a.startsAt + 3_600_000;
    for (let j = i + 1; j < going.length && going[j].startsAt < aEnd; j += 1) {
      if (going[j].key === a.key) continue;
      out.add(dateKey(a));
      out.add(dateKey(going[j]));
    }
  }
  return out;
}

/** Local midnight n days after a day. @param {number} day @param {number} n */
export function addDays(day, n) { const d = new Date(day); d.setDate(d.getDate() + n); return d.getTime(); }

/**
 * The period a calendar view shows, moved on by `offset` periods: a week from the first
 * day of the week you use, a month, or a year.
 * @param {'week' | 'month' | 'year'} kind @param {number} offset @param {number} now @param {number} firstDay 1 Monday … 7 Sunday
 */
export function periodOf(kind, offset, now, firstDay) {
  const today = startOfDay(now);
  if (kind === 'week') {
    const back = (new Date(today).getDay() - (firstDay % 7) + 7) % 7;
    const start = addDays(today, -back + 7 * offset);
    return { start, end: addDays(start, 7) };
  }
  const d = new Date(today);
  if (kind === 'month') {
    const start = new Date(d.getFullYear(), d.getMonth() + offset, 1).getTime();
    return { start, end: new Date(d.getFullYear(), d.getMonth() + offset + 1, 1).getTime() };
  }
  return { start: new Date(d.getFullYear() + offset, 0, 1).getTime(), end: new Date(d.getFullYear() + offset + 1, 0, 1).getTime() };
}

/**
 * Free this weekend? (7.1.1): the coming weekend's dates that don't clash with what you're
 * going to, canceled ones left out, soonest first.
 * @param {any[]} rows the weekend's dates @param {any[]} going the dates you're going to then
 */
export function freeThisWeekend(rows, going) {
  const mine = going.filter((g) => g.going === 'Going' && g.status !== 'Canceled');
  const overlaps = (/** @type {any} */ a, /** @type {any} */ b) => a.startsAt < (b.endsAt ?? b.startsAt + 3_600_000) && (a.endsAt ?? a.startsAt + 3_600_000) > b.startsAt;
  return rows.filter((e) => e.status !== 'Canceled' && e.going !== 'Going' && e.going !== 'No' && (e.allDay || !mine.some((g) => !g.allDay && g.key !== e.key && overlaps(e, g))))
    .sort((a, b) => a.startsAt - b.startsAt);
}

/**
 * Whether a moment falls in the quiet hours chosen ("22-07": 10 PM to 7 AM), here.
 * @param {string | null | undefined} hours @param {number} ms
 */
export function inQuietHours(hours, ms) {
  const m = /^(\d{2})-(\d{2})$/.exec(String(hours ?? ''));
  if (!m) return false;
  const from = Number(m[1]);
  const to = Number(m[2]);
  const h = new Date(ms).getHours();
  return from > to ? h >= from || h < to : h >= from && h < to;
}
