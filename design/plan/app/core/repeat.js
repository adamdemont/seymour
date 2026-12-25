// Repeats: the days a saved repeat rule falls on (FREQ=WEEKLY;BYDAY=TU), and every event between two days, repeats included.
import { addTo, asDay, daysBetween, dayOf, isDayOnly, fromDay } from './dates.js';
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
const NAMED = { SU: 'Sunday', MO: 'Monday', TU: 'Tuesday', WE: 'Wednesday', TH: 'Thursday', FR: 'Friday', SA: 'Saturday' }; const nthWord = (n) => ({ 1: 'first', 2: 'second', 3: 'third', 4: 'fourth', 5: 'fifth', '-1': 'last' }[n] ?? ''); const th = (n) => (n < 0 ? 'last day' : `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th'}`); const and = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
/** A repeat in plain words: "Every two weeks on Tuesday", "The second Thursday of every month". Null when it isn't a repeat rule. */
export function repeatWords(rule) {
  if (!/^(?:RRULE:)?FREQ=/.test(String(rule ?? ''))) return null; const r = Object.fromEntries(String(rule).replace(/^RRULE:/, '').split(';').map((x) => x.split('='))); const unit = UNIT[r.FREQ]; if (!unit) return 'Repeats'; const n = Math.max(1, Number(r.INTERVAL) || 1); const every = n === 1 ? `Every ${unit}` : `Every ${{ 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six' }[n] ?? n} ${unit}s`;
  const by = String(r.BYDAY ?? '').split(',').map((x) => /^(-?\d)?([A-Z]{2})$/.exec(x)).filter(Boolean); const dom = String(r.BYMONTHDAY ?? '').split(',').map(Number).filter(Boolean); const days = by.map((m) => m[2]).sort().join(); const of = n === 1 ? 'every month' : `every ${{ 2: 'two', 3: 'three', 6: 'six' }[n] ?? n} months`;
  const end = r.UNTIL ? `, until ${new Date(Date.UTC(+r.UNTIL.slice(0, 4), +r.UNTIL.slice(4, 6) - 1, +r.UNTIL.slice(6, 8))).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}` : r.COUNT ? `, ${r.COUNT} times` : '';
  if (unit === 'month' && by.length) return (by.every((m) => m[1]) ? `The ${and(by.map((m) => `${nthWord(m[1])} ${NAMED[m[2]]}`))} of ${of}` : `${and(by.map((m) => NAMED[m[2]]))}s of ${of}`) + end; if (unit === 'month' && dom.length) return `The ${and(dom.map(th))} of ${of}${end}`;
  if (unit === 'week' && by.length) return (n === 1 && days === 'FR,MO,TH,TU,WE' ? 'Every weekday' : n === 1 ? `Every ${and(by.map((m) => NAMED[m[2]]))}` : `${every} on ${and(by.map((m) => NAMED[m[2]]))}`) + end; return every + end;
}
/** The usual ways to repeat, for a day: [[rule, words]]. The picker shows these, and keeps one it doesn't list. */
export function repeatChoices(day, now = null) {
  const d = String(day ?? '').length === 10 ? day : null; const T = d && Object.keys(TWO).find((k) => TWO[k] === weekday(d)); const k = d && Math.ceil(Number(d.slice(8)) / 7); const last = d && nth(d, -1);
  const l = ['FREQ=DAILY', 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', ...(d ? [`FREQ=WEEKLY;BYDAY=${T}`, `FREQ=WEEKLY;INTERVAL=2;BYDAY=${T}`, `FREQ=MONTHLY;BYMONTHDAY=${Number(d.slice(8))}`, ...(k < 5 ? [`FREQ=MONTHLY;BYDAY=${k}${T}`] : []), ...(last ? [`FREQ=MONTHLY;BYDAY=-1${T}`] : [])] : ['FREQ=WEEKLY', 'FREQ=WEEKLY;INTERVAL=2', 'FREQ=MONTHLY']), 'FREQ=MONTHLY;INTERVAL=3', 'FREQ=YEARLY'];
  if (now && !l.includes(now)) l.unshift(now); return l.map((r) => [r, repeatWords(r) ?? r]);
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

/** The same days with one-time changes applied: a canceled date is gone, a moved one is on its new day. For anything a person reads. */
export function plansBetween(store, from, to) {
  if (!store.tables.has('CalendarEventChanges')) return eventsBetween(store, from, to); const edits = new Map(); for (const c of store.all('CalendarEventChanges')) edits.set(`${c.CalendarEventID}|${asDay(c.OriginalStartAt)}`, c); if (!edits.size) return eventsBetween(store, from, to);
  const out = []; for (const x of eventsBetween(store, from, to)) { const c = x.e.RecurrenceRule ? edits.get(`${x.e.ID}|${x.day}`) : null; if (!c) out.push(x); else if (c.ChangeType !== 'Canceled' && !c.NewStartAt) out.push(c.NewTitle ? { ...x, e: { ...x.e, Title: c.NewTitle } } : x); }
  for (const c of edits.values()) { if (!c.NewStartAt || c.ChangeType === 'Canceled') continue; const e = store.get('CalendarEvents', c.CalendarEventID); const day = asDay(c.NewStartAt); if (!e || e.TrashedAt || e.Status === 'Canceled' || day < from || day > to || store.secret('CalendarEvents', e)) continue; out.push({ e: { ...e, ...(c.NewTitle ? { Title: c.NewTitle } : {}), ...(c.NewLocationText ? { LocationText: c.NewLocationText } : {}) }, day, until: day, at: c.NewStartAt, whole: false }); }
  return out.sort((x, y) => (x.day < y.day ? -1 : x.day > y.day ? 1 : (x.at ?? 0) - (y.at ?? 0)));
}
