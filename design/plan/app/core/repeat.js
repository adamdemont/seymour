// Repeats: the days a saved repeat rule falls on (FREQ=WEEKLY;BYDAY=TU), and every event between two days, repeats included.
import { addTo, daysBetween, dayOf, isDayOnly, fromDay } from './dates.js';
import { weekday, closedOn, openDay } from './closed.js';

const TWO = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
const UNIT = { DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month', YEARLY: 'year' };
const nth = (d, n) => (!n ? true : n > 0 ? Math.ceil(Number(d.slice(8)) / 7) === n : addTo(d, 7, 'day').slice(0, 7) !== d.slice(0, 7));
/** The days of a rule from its first day on, between two days. COUNT, UNTIL, INTERVAL, BYDAY and BYMONTHDAY are read; anything else is left alone. */
export function repeatDays(rule, start, from, to) {
  const r = Object.fromEntries(String(rule).split(';').map((x) => x.split('='))); const unit = UNIT[r.FREQ]; if (!unit || !start) return [];
  const every = Math.max(1, Number(r.INTERVAL) || 1); const by = String(r.BYDAY ?? '').split(',').map((x) => /^(-?\d)?([A-Z]{2})$/.exec(x)).filter(Boolean).map((m) => ({ n: Number(m[1] ?? 0), d: TWO[m[2]] })); const dom = String(r.BYMONTHDAY ?? '').split(',').map(Number).filter(Boolean);
  const until = r.UNTIL ? `${r.UNTIL.slice(0, 4)}-${r.UNTIL.slice(4, 6)}-${r.UNTIL.slice(6, 8)}` : null; const count = Number(r.COUNT) || Infinity; const last = until && until < to ? until : to; const out = []; let n = 0; const put = (d) => { if (d < start || d > last || n >= count) return; n++; if (d >= from) out.push(d); };
  const skip = count === Infinity && !by.length && !dom.length && from > start ? Math.max(0, Math.floor(daysBetween(start, from) / ({ day: 1, week: 7, month: 31, year: 366 }[unit] * every)) - 1) : 0;
  for (let i = skip, g = 0; g < 2000; i++, g++) {
    if (unit === 'week' && by.length) { const a = addTo(addTo(start, -weekday(start), 'day'), i * every, 'week'); if (a > last || n >= count) break; for (const d of by.map((b) => addTo(a, b.d, 'day')).sort()) put(d); continue; }
    if (unit === 'month' && (by.length || dom.length)) { const m = addTo(`${start.slice(0, 7)}-01`, i * every, 'month'); if (m > last || n >= count) break; for (let d = m; d.slice(0, 7) === m.slice(0, 7); d = addTo(d, 1, 'day')) if (by.length ? by.some((b) => b.d === weekday(d) && nth(d, b.n)) : dom.includes(Number(d.slice(8))) || (dom.includes(-1) && nth(d, 0) && addTo(d, 1, 'day').slice(8) === '01')) put(d); continue; }
    const d = addTo(start, i * every, unit); if (d > last || n >= count) break; put(d);
  }
  return out;
}
/** The next day of a rule after a day, or null when it's over. */
export const nextRepeat = (rule, start, after) => repeatDays(rule, start, addTo(after, 1, 'day'), addTo(after, 400, 'day'))[0] ?? null;
/** Every event that touches the days from..to, soonest first: { e, day, until, at, whole }. Repeats are worked out; a day off is skipped or moved the way the event says. */
export function eventsBetween(store, from, to) {
  const out = []; const moved = new Set(store.all('CalendarEvents').filter((e) => e.SeriesKey && !e.RecurrenceRule).map((e) => `${e.SeriesKey}|${dayOf('CalendarEvents', e, 'StartAt')}`));
  for (const e of store.all('CalendarEvents')) {
    if (store.secret('CalendarEvents', e) || e.Status === 'Canceled' || e.CanceledAt || e.DidHappen === 'Moved') continue; const a = dayOf('CalendarEvents', e, 'StartAt'); if (!a || a > to) continue;
    const b = e.EndAt ? dayOf('CalendarEvents', e, 'EndAt') : a; const len = Math.min(60, Math.max(0, daysBetween(a, b))); const whole = isDayOnly('CalendarEvents', 'StartAt', e); const add = (day) => { const until = len ? addTo(day, len, 'day') : day; if (until < from || day > to) return; const x = new Date(e.StartAt); out.push({ e, day, until, whole, at: whole ? null : day === a ? e.StartAt : fromDay(day, 0) + (x.getHours() * 60 + x.getMinutes()) * 6e4 }); };
    if (!e.RecurrenceRule) { add(a); continue; }
    for (const d of repeatDays(e.RecurrenceRule, a, addTo(from, -len - 7, 'day'), e.RepeatUntilDate && e.RepeatUntilDate < to ? e.RepeatUntilDate : to)) {
      if (d !== a && e.SeriesKey && moved.has(`${e.SeriesKey}|${d}`)) continue; const off = e.SkipHolidays && e.SkipHolidays !== 'No' && closedOn(store, d, e.DayOffGroup); if (!off || /^a S/.test(off)) add(d); else if (e.SkipHolidays !== 'Skip it') add(openDay(store, d, /before/.test(e.SkipHolidays) ? 'Day before' : 'Day after', e.DayOffGroup).day);
    }
  }
  return out.sort((x, y) => (x.day < y.day ? -1 : x.day > y.day ? 1 : (x.at ?? 0) - (y.at ?? 0)));
}
