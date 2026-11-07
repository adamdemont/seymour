// Repeating events (4.1.1): an iCalendar event's repeat rules (RRULE, RDATE, EXDATE,
// RFC 5545) turned into the dates it happens on, so each is listed on its own date.
// Worked out on the wall clock of the event's zone (zones.js), so a weekly 7 pm stays
// 7 pm across a clock change. Daily, weekly, monthly and yearly rules, with an interval,
// a count or an end, the days of the week (the 2nd Tuesday, the last Friday), of the
// month and the months; BYSETPOS for a monthly rule's "last weekday". Not hourly or by
// the minute: no calendar a person follows repeats that way.

import { instantOf } from './zones.js';

/** @typedef {import('./zones.js').Wall} Wall */
/** @typedef {{ wall: Wall, utc: boolean, date: boolean }} Value an iCalendar date or date-time (wallOfValue) */
/** @typedef {{ freq: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY', interval: number, count: number | null, until: number | null, byDay: { n: number, wd: number }[], byMonthDay: number[], byMonth: number[], bySetPos: number[] }} Rule */

const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const FREQS = new Set(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY']);
const MAX_PERIODS = 5000;
const DAY = 86_400_000;
// Each kind of period at its longest, so skipping ahead never skips a date in the window.
const LONGEST = { DAILY: DAY, WEEKLY: 7 * DAY, MONTHLY: 31 * DAY, YEARLY: 366 * DAY };
const MAX_OCCURRENCES = 1000;

/** An iCalendar DATE or DATE-TIME value as a wall-clock time, and whether it's UTC or a date alone. */
export function wallOfValue(/** @type {string} */ v) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(String(v).trim());
  if (!m) return null;
  return { wall: { y: +m[1], mo: +m[2], d: +m[3], h: +(m[4] ?? 0), mi: +(m[5] ?? 0), s: +(m[6] ?? 0) }, utc: !!m[7], date: !m[4] };
}

/**
 * An RRULE's parts, or null when it's one this doesn't follow.
 * @param {string} text FREQ=WEEKLY;BYDAY=TU,TH;UNTIL=20261231T235959Z
 * @param {string | null} zone the event's zone, for an UNTIL in local time
 * @param {boolean} [allDay] an all-day event's dates are UTC midnights, and so is a date alone as its UNTIL
 * @returns {Rule | null}
 */
export function parseRule(text, zone, allDay = false) {
  /** @type {Record<string, string>} */ const p = {};
  for (const part of String(text).split(';')) { const eq = part.indexOf('='); if (eq > 0) p[part.slice(0, eq).trim().toUpperCase()] = part.slice(eq + 1).trim(); }
  const freq = p.FREQ?.toUpperCase();
  if (!freq || !FREQS.has(freq)) return null;
  const list = (/** @type {string | undefined} */ s) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : []);
  const ints = (/** @type {string | undefined} */ s) => list(s).map(Number).filter((n) => Number.isInteger(n) && n !== 0);
  const byDay = list(p.BYDAY).map((d) => { const m = /^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/i.exec(d); return m ? { n: m[1] ? Number(m[1]) : 0, wd: WEEKDAYS.indexOf(m[2].toUpperCase()) } : null; }).filter((x) => x !== null);
  let until = null;
  if (p.UNTIL) {
    const u = wallOfValue(p.UNTIL);
    if (u) until = u.utc ? Date.UTC(u.wall.y, u.wall.mo - 1, u.wall.d, u.wall.h, u.wall.mi, u.wall.s)
      : allDay ? Date.UTC(u.wall.y, u.wall.mo - 1, u.wall.d) : instantOf(u.date ? { ...u.wall, h: 23, mi: 59, s: 59 } : u.wall, zone);
  }
  const count = p.COUNT && Number.isInteger(Number(p.COUNT)) && Number(p.COUNT) > 0 ? Number(p.COUNT) : null;
  const interval = Math.max(1, Math.min(1000, Number(p.INTERVAL) || 1));
  return { freq: /** @type {Rule['freq']} */ (freq), interval, count, until, byDay: /** @type {{ n: number, wd: number }[]} */ (byDay), byMonthDay: ints(p.BYMONTHDAY), byMonth: ints(p.BYMONTH).filter((m) => m >= 1 && m <= 12), bySetPos: ints(p.BYSETPOS) };
}

/* ------------------------------------------------------------------ dates on the wall clock */

const daysIn = (/** @type {number} */ y, /** @type {number} */ mo) => new Date(Date.UTC(y, mo, 0)).getUTCDate();
const weekdayOf = (/** @type {number} */ y, /** @type {number} */ mo, /** @type {number} */ d) => new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
/** A date some days on. @returns {{ y: number, mo: number, d: number }} */
function addDays(/** @type {{ y: number, mo: number, d: number }} */ x, /** @type {number} */ n) {
  const t = new Date(Date.UTC(x.y, x.mo - 1, x.d + n));
  return { y: t.getUTCFullYear(), mo: t.getUTCMonth() + 1, d: t.getUTCDate() };
}
const dayKey = (/** @type {{ y: number, mo: number, d: number }} */ x) => x.y * 10000 + x.mo * 100 + x.d;

/** The days of one month a monthly (or yearly) rule picks, in order. */
function daysOfMonth(/** @type {number} */ y, /** @type {number} */ mo, /** @type {Rule} */ r, /** @type {number} */ startDay) {
  const last = daysIn(y, mo);
  /** @type {Set<number>} */ let days = new Set();
  if (r.byMonthDay.length) {
    for (const md of r.byMonthDay) { const d = md > 0 ? md : last + md + 1; if (d >= 1 && d <= last) days.add(d); }
    if (r.byDay.length) days = new Set([...days].filter((d) => r.byDay.some((b) => b.wd === weekdayOf(y, mo, d))));
  } else if (r.byDay.length) {
    for (const b of r.byDay) {
      const all = [];
      for (let d = 1; d <= last; d++) if (weekdayOf(y, mo, d) === b.wd) all.push(d);
      if (!b.n) all.forEach((d) => days.add(d));
      else { const d = b.n > 0 ? all[b.n - 1] : all[all.length + b.n]; if (d) days.add(d); }
    }
  } else if (startDay <= last) {
    days.add(startDay);
  }
  let out = [...days].sort((a, b) => a - b);
  if (r.bySetPos.length && out.length) out = r.bySetPos.map((p) => (p > 0 ? out[p - 1] : out[out.length + p])).filter((d) => d !== undefined).sort((a, b) => a - b);
  return out;
}

/**
 * The dates a rule's period holds, in order: a day, a week, a month or a year from the start.
 * @param {Rule} r
 * @param {{ y: number, mo: number, d: number }} start
 * @param {number} k the period's number from the first
 */
function datesOfPeriod(r, start, k) {
  if (r.freq === 'DAILY') {
    const day = addDays(start, k * r.interval);
    const ok = (!r.byMonth.length || r.byMonth.includes(day.mo)) && (!r.byMonthDay.length || r.byMonthDay.some((md) => (md > 0 ? md : daysIn(day.y, day.mo) + md + 1) === day.d))
      && (!r.byDay.length || r.byDay.some((b) => b.wd === weekdayOf(day.y, day.mo, day.d)));
    return ok ? [day] : [];
  }
  if (r.freq === 'WEEKLY') {
    // Weeks start on Monday (WKST's default).
    const startWd = (weekdayOf(start.y, start.mo, start.d) + 6) % 7;
    const monday = addDays(start, -startWd + k * 7 * r.interval);
    const wds = r.byDay.length ? r.byDay.map((b) => (b.wd + 6) % 7) : [startWd];
    return [...new Set(wds)].sort((a, b) => a - b).map((w) => addDays(monday, w)).filter((x) => !r.byMonth.length || r.byMonth.includes(x.mo));
  }
  if (r.freq === 'MONTHLY') {
    const m0 = start.y * 12 + (start.mo - 1) + k * r.interval;
    const y = Math.floor(m0 / 12), mo = (m0 % 12) + 1;
    if (r.byMonth.length && !r.byMonth.includes(mo)) return [];
    return daysOfMonth(y, mo, r, start.d).map((d) => ({ y, mo, d }));
  }
  const y = start.y + k * r.interval;
  const months = r.byMonth.length ? [...r.byMonth].sort((a, b) => a - b) : [start.mo];
  return months.flatMap((mo) => daysOfMonth(y, mo, { ...r, bySetPos: [] }, start.d).map((d) => ({ y, mo, d })));
}

/**
 * When a repeating event happens, between two instants: the starts of its occurrences,
 * in order, the first being the event's own start when it's in the window.
 * @param {{ start: Wall, zone: string | null, allDay: boolean, rules: string[], rdates?: Value[], exdates?: Value[] }} event
 *   all-day events' starts are midnight UTC; rules are RRULE values; rdates and exdates as wallOfValue reads them
 * @param {{ from: number, to: number }} window
 * @returns {number[]}
 */
export function occurrences(event, { from, to }) {
  const at = (/** @type {Wall} */ w) => (event.allDay ? Date.UTC(w.y, w.mo - 1, w.d) : instantOf(w, event.zone));
  const first = at(event.start);
  // A date alone takes the event's time of day; a UTC time is that instant.
  const instant = (/** @type {Value} */ v) => (event.allDay || v.date ? at({ ...event.start, y: v.wall.y, mo: v.wall.mo, d: v.wall.d })
    : v.utc ? Date.UTC(v.wall.y, v.wall.mo - 1, v.wall.d, v.wall.h, v.wall.mi, v.wall.s) : at(v.wall));
  const skip = new Set((event.exdates ?? []).map(instant));
  /** @type {Set<number>} */ const found = new Set();
  const keep = (/** @type {number} */ ms) => { if (ms >= from && ms <= to && !skip.has(ms)) found.add(ms); };
  keep(first);
  for (const text of event.rules) {
    const r = parseRule(text, event.zone, event.allDay);
    if (!r) continue;
    const startDay = { y: event.start.y, mo: event.start.mo, d: event.start.d };
    let n = 0;
    let done = false;
    // A rule without a count that began long before the window (a daily event since 2010)
    // skips the periods before it, rather than walking through every one.
    const skipTo = r.count === null && from > first ? Math.max(0, Math.floor((from - first) / (LONGEST[r.freq] * r.interval)) - 1) : 0;
    for (let k = skipTo; k < skipTo + MAX_PERIODS && !done; k++) {
      for (const day of datesOfPeriod(r, startDay, k)) {
        if (dayKey(day) < dayKey(startDay)) continue;
        const ms = at({ ...event.start, ...day });
        if (ms < first) continue;
        if (r.until !== null && ms > r.until) { done = true; break; }
        n += 1;
        if (r.count !== null && n > r.count) { done = true; break; }
        if (ms > to || found.size >= MAX_OCCURRENCES) { done = true; break; }
        keep(ms);
      }
    }
  }
  for (const v of event.rdates ?? []) keep(instant(v));
  return [...found].sort((a, b) => a - b);
}
