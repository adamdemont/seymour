// When an event happens (modules/events.md; 7.1, 7.3.3): a calendar's times in their own
// time zone, and every date a repeating event falls on, from its iCalendar repeat rules
// (RRULE, RDATE, EXDATE). Worked out on each device for the range Events shows, and kept
// in EventDates (workers/library-ops.js), never synced.
//
// Times are placed in the event's zone (TZID), so "every Tuesday at 7 PM" stays at 7 PM
// across a daylight-saving change, and shown in yours. A time with no zone ("floating")
// is taken in the device's own zone; an all-day date is a date, kept as midnight UTC.
//
// The rules covered are the ones calendars publish: FREQ (daily, weekly, monthly, yearly),
// INTERVAL, COUNT, UNTIL, BYDAY (with "2TU" or "-1FR" in a month), BYMONTHDAY (negative
// from the month's end), BYMONTH and BYSETPOS. Hourly and finer repeats aren't events
// people go to, and are read as their first date only.

const DAY = 86_400_000;
const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
/** Windows' zone names, which Outlook writes, for the common ones. */
const WINDOWS = /** @type {Record<string, string>} */ ({
  'Eastern Standard Time': 'America/New_York', 'Central Standard Time': 'America/Chicago', 'Mountain Standard Time': 'America/Denver',
  'US Mountain Standard Time': 'America/Phoenix', 'Pacific Standard Time': 'America/Los_Angeles', 'Alaskan Standard Time': 'America/Anchorage',
  'Hawaiian Standard Time': 'Pacific/Honolulu', 'Atlantic Standard Time': 'America/Halifax', 'GMT Standard Time': 'Europe/London',
  'W. Europe Standard Time': 'Europe/Berlin', 'Romance Standard Time': 'Europe/Paris', 'Central European Standard Time': 'Europe/Warsaw',
  'E. Europe Standard Time': 'Europe/Bucharest', 'AUS Eastern Standard Time': 'Australia/Sydney', 'Tokyo Standard Time': 'Asia/Tokyo',
  'India Standard Time': 'Asia/Kolkata', 'China Standard Time': 'Asia/Shanghai', UTC: 'UTC',
});

/** @type {Map<string, Intl.DateTimeFormat | null>} */ const formats = new Map();

/** A zone name as the browser knows it, or null when it doesn't. @param {string | null | undefined} zone */
export function knownZone(zone) {
  if (!zone) return null;
  const name = WINDOWS[zone] ?? zone.replace(/^\/[^/]+\/[^/]+\//, ''); // "/mozilla.org/20050126_1/America/New_York"
  if (!formats.has(name)) {
    try {
      formats.set(name, new Intl.DateTimeFormat('en-US', { timeZone: name, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }));
    } catch { formats.set(name, null); }
  }
  return formats.get(name) ? name : null;
}

/**
 * A moment's wall-clock date and time in a zone (null: the device's own).
 * @param {number} ms @param {string | null} zone
 * @returns {{ y: number, mo: number, d: number, h: number, mi: number, s: number }} mo from 1
 */
export function wallOf(ms, zone) {
  const name = knownZone(zone);
  if (!name) { const t = new Date(ms); return { y: t.getFullYear(), mo: t.getMonth() + 1, d: t.getDate(), h: t.getHours(), mi: t.getMinutes(), s: t.getSeconds() }; }
  const parts = Object.fromEntries(/** @type {Intl.DateTimeFormat} */ (formats.get(name)).formatToParts(new Date(ms)).map((p) => [p.type, Number(p.value)]));
  return { y: parts.year, mo: parts.month, d: parts.day, h: parts.hour % 24, mi: parts.minute, s: parts.second };
}

/**
 * The moment a wall-clock time in a zone (null: the device's own) happens. A time that
 * doesn't exist (skipped by daylight saving) moves forward an hour, as calendars do.
 * @param {{ y: number, mo: number, d: number, h?: number, mi?: number, s?: number }} w mo from 1
 * @param {string | null} zone
 */
export function momentOf(w, zone) {
  const { y, mo, d, h = 0, mi = 0, s = 0 } = w;
  const name = knownZone(zone);
  if (!name) return new Date(y, mo - 1, d, h, mi, s).getTime();
  const asUtc = Date.UTC(y, mo - 1, d, h, mi, s);
  const offset = (/** @type {number} */ t) => { const x = wallOf(t, name); return Date.UTC(x.y, x.mo - 1, x.d, x.h, x.mi, x.s) - t; };
  const t1 = asUtc - offset(asUtc);
  const t2 = asUtc - offset(t1);
  const w2 = wallOf(t2, name);
  return w2.h === h && w2.mi === mi ? t2 : Math.max(t1, t2);
}

/**
 * An iCalendar date or date-time ("20261117T190000", "20261117T190000Z", "20261117") in a
 * zone: its moment, and whether it's a whole day.
 * @param {string | null | undefined} value @param {string | null} [zone]
 */
export function icalMoment(value, zone = null) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(String(value ?? '').trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  if (!h) return { ms: Date.UTC(+y, +mo - 1, +d), allDay: true };
  if (z) return { ms: Date.UTC(+y, +mo - 1, +d, +h, +mi, +(s ?? 0)), allDay: false };
  return { ms: momentOf({ y: +y, mo: +mo, d: +d, h: +h, mi: +mi, s: +(s ?? 0) }, zone), allDay: false };
}

/* ------------------------------------------------------------------ dates as day numbers */

export const dayNo = (/** @type {number} */ y, /** @type {number} */ mo, /** @type {number} */ d) => Math.floor(Date.UTC(y, mo - 1, d) / DAY);
export const fromDayNo = (/** @type {number} */ n) => { const t = new Date(n * DAY); return { y: t.getUTCFullYear(), mo: t.getUTCMonth() + 1, d: t.getUTCDate() }; };
export const weekdayOf = (/** @type {number} */ n) => (n + 4) % 7; // day 0 (1970-01-01) was a Thursday
const daysIn = (/** @type {number} */ y, /** @type {number} */ mo) => new Date(Date.UTC(y, mo, 0)).getUTCDate();

/** @typedef {{ freq: string, interval: number, count: number | null, until: string | null, byDay: { n: number, wd: number }[], byMonthDay: number[], byMonth: number[], bySetPos: number[], wkst: number }} Rule */

/** One RRULE's parts. @param {string} text @returns {Rule | null} */
export function parseRule(text) {
  /** @type {Record<string, string>} */ const p = {};
  for (const part of text.replace(/^RRULE:/i, '').split(';')) { const eq = part.indexOf('='); if (eq > 0) p[part.slice(0, eq).toUpperCase()] = part.slice(eq + 1).toUpperCase(); }
  if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(p.FREQ)) return null;
  const list = (/** @type {string | undefined} */ v) => (v ? v.split(',').map((x) => x.trim()).filter(Boolean) : []);
  const ints = (/** @type {string | undefined} */ v) => list(v).map(Number).filter((n) => Number.isInteger(n) && n !== 0);
  return {
    freq: p.FREQ,
    interval: Math.max(1, Number(p.INTERVAL) || 1),
    count: p.COUNT ? Math.max(0, Number(p.COUNT) || 0) : null,
    until: p.UNTIL ?? null,
    byDay: list(p.BYDAY).map((x) => { const m = /^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/.exec(x); return m ? { n: Number(m[1] ?? 0), wd: WEEKDAYS.indexOf(m[2]) } : null; }).filter((x) => x !== null),
    byMonthDay: ints(p.BYMONTHDAY),
    byMonth: ints(p.BYMONTH).filter((n) => n >= 1 && n <= 12),
    bySetPos: ints(p.BYSETPOS),
    wkst: Math.max(0, WEEKDAYS.indexOf(p.WKST ?? 'MO')),
  };
}

/** The days of one month a rule picks, as day numbers in order. @param {Rule} r @param {number} y @param {number} mo @param {{ d: number }} first */
function monthDays(r, y, mo, first) {
  const len = daysIn(y, mo);
  const start = dayNo(y, mo, 1);
  /** @type {Set<number>} */ const out = new Set();
  const byDay = r.byDay;
  const byMonthDay = r.byMonthDay.map((n) => (n > 0 ? n : len + n + 1)).filter((n) => n >= 1 && n <= len);
  if (!byDay.length && !byMonthDay.length) { if (first.d <= len) out.add(start + first.d - 1); return [...out]; }
  /** @type {Set<number> | null} */ let fromDays = null;
  if (byDay.length) {
    fromDays = new Set();
    for (const { n, wd } of byDay) {
      const all = [];
      for (let i = 0; i < len; i += 1) if (weekdayOf(start + i) === wd) all.push(start + i);
      if (n === 0) all.forEach((x) => fromDays?.add(x));
      else { const pick = n > 0 ? all[n - 1] : all[all.length + n]; if (pick != null) fromDays.add(pick); }
    }
  }
  if (byMonthDay.length) {
    for (const d of byMonthDay) { const x = start + d - 1; if (!fromDays || fromDays.has(x)) out.add(x); }
  } else for (const x of fromDays ?? []) out.add(x);
  return [...out].sort((a, b) => a - b);
}

/** BYSETPOS: which of a period's days are kept. @param {number[]} days @param {number[]} pos */
const setPos = (days, pos) => (pos.length ? [...new Set(pos.map((p) => (p > 0 ? days[p - 1] : days[days.length + p])).filter((x) => x != null))].sort((a, b) => a - b) : days);

/**
 * Every date a repeating rule gives, as day numbers in order, from the first date to
 * `lastDay`, at most `limit` of them (COUNT counts from the first date).
 * @param {Rule} r @param {number} firstDay @param {number} lastDay @param {number} [limit]
 */
export function ruleDays(r, firstDay, lastDay, limit = 5000) {
  const first = fromDayNo(firstDay);
  const firstWd = weekdayOf(firstDay);
  /** @type {number[]} */ const out = [];
  const keep = (/** @type {number[]} */ days) => {
    for (const x of days) {
      if (x < firstDay) continue;
      if (x > lastDay || (r.count != null && out.length >= r.count) || out.length >= limit) return false;
      out.push(x);
    }
    return true;
  };
  const months = r.byMonth;
  if (r.freq === 'DAILY') {
    for (let x = firstDay; ; x += r.interval) {
      const f = fromDayNo(x);
      const ok = (!months.length || months.includes(f.mo)) && (!r.byDay.length || r.byDay.some((b) => b.wd === weekdayOf(x)))
        && (!r.byMonthDay.length || monthDays({ ...r, byDay: [] }, f.y, f.mo, first).includes(x));
      if (!keep(ok ? [x] : [])) break;
    }
  } else if (r.freq === 'WEEKLY') {
    const weekStart = firstDay - ((firstWd - r.wkst + 7) % 7);
    const wds = r.byDay.length ? r.byDay.map((b) => b.wd) : [firstWd];
    for (let w = weekStart; ; w += 7 * r.interval) {
      const days = [];
      for (let i = 0; i < 7; i += 1) { const x = w + i; if (wds.includes(weekdayOf(x)) && (!months.length || months.includes(fromDayNo(x).mo))) days.push(x); }
      if (!keep(setPos(days, r.bySetPos))) break;
      if (w > lastDay) break;
    }
  } else if (r.freq === 'MONTHLY') {
    for (let k = 0; ; k += r.interval) {
      const y = first.y + Math.floor((first.mo - 1 + k) / 12);
      const mo = ((first.mo - 1 + k) % 12) + 1;
      if (dayNo(y, mo, 1) > lastDay) break;
      const days = !months.length || months.includes(mo) ? setPos(monthDays(r, y, mo, first), r.bySetPos) : [];
      if (!keep(days)) break;
    }
  } else {
    for (let y = first.y; ; y += r.interval) {
      if (dayNo(y, 1, 1) > lastDay) break;
      const days = [];
      for (const mo of months.length ? months : [first.mo]) {
        if (!r.byDay.length && !r.byMonthDay.length) { if (first.d <= daysIn(y, mo)) days.push(dayNo(y, mo, first.d)); } else days.push(...monthDays(r, y, mo, first));
      }
      if (!keep(setPos(days.sort((a, b) => a - b), r.bySetPos))) break;
    }
  }
  return out;
}

/**
 * Every time an event happens between from and to: [start, end] moments, in order, at most
 * `limit`. One date for an event that doesn't repeat (when it's in the range).
 * @param {{ startsAt: number, endsAt?: number | null, allDay?: boolean, zone?: string | null, recurrence?: string | null }} e
 * @param {number} from @param {number} to
 * @param {number} [limit]
 * @returns {[number, number | null][]}
 */
export function occurrences(e, from, to, limit = 1000) {
  const length = e.endsAt != null && e.endsAt > e.startsAt ? e.endsAt - e.startsAt : null;
  const span = (/** @type {number} */ s) => /** @type {[number, number | null]} */ ([s, length == null ? null : s + length]);
  const lines = String(e.recurrence ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  const rule = lines.map((l) => (/^RRULE[:;]/i.test(l) ? parseRule(l.slice(l.indexOf(':') + 1)) : null)).find(Boolean) ?? null;
  const zone = e.allDay ? 'UTC' : (knownZone(e.zone) ?? null);
  const wall = wallOf(e.startsAt, zone);
  const at = (/** @type {number} */ n) => { const d = fromDayNo(n); return momentOf({ ...d, h: wall.h, mi: wall.mi, s: wall.s }, zone); };
  /** @type {Set<number>} */ const starts = new Set([e.startsAt]);
  if (rule) {
    let lastDay = Math.floor(to / DAY) + 2;
    if (rule.until) {
      const u = icalMoment(rule.until, zone);
      if (u) lastDay = Math.min(lastDay, Math.floor((u.allDay ? u.ms : momentOf(wallOf(u.ms, zone), 'UTC')) / DAY));
    }
    const firstDay = dayNo(wall.y, wall.mo, wall.d);
    // An event repeating for decades is read from far enough back to count its COUNT
    // right, but no further than twenty years.
    const days = ruleDays(rule, firstDay, Math.min(lastDay, firstDay + 20 * 366), rule.count ?? 20 * 366);
    for (const n of days) {
      const s = at(n);
      if (rule.until) { const u = icalMoment(rule.until, zone); if (u && !u.allDay && s > u.ms) break; }
      starts.add(s);
    }
  }
  // RDATE adds dates; EXDATE takes them away (matched to the minute, or the whole day).
  /** @type {Set<number>} */ const exDays = new Set();
  /** @type {Set<number>} */ const exTimes = new Set();
  for (const l of lines) {
    const m = /^(RDATE|EXDATE)((?:;[^:]*)?):(.*)$/i.exec(l);
    if (!m) continue;
    const tz = /TZID=([^;:]+)/i.exec(m[2])?.[1] ?? null;
    for (const v of m[3].split(',')) {
      const x = icalMoment(v, tz ?? zone);
      if (!x) continue;
      if (m[1].toUpperCase() === 'RDATE') starts.add(x.allDay && !e.allDay ? at(Math.floor(x.ms / DAY)) : x.ms);
      else if (x.allDay) exDays.add(Math.floor(x.ms / DAY));
      else exTimes.add(Math.floor(x.ms / 60_000));
    }
  }
  return [...starts]
    .filter((s) => !exTimes.has(Math.floor(s / 60_000)) && !exDays.has(Math.floor(momentOf(wallOf(s, zone), 'UTC') / DAY)))
    .sort((a, b) => a - b)
    .map(span)
    .filter(([s, end]) => (end ?? s) >= from && s < to)
    .slice(0, limit);
}
