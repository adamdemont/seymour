// Trying one change for two weeks, with the numbers from before and during. ChangeTests rows, shared by the health tools. Not a module.
import { addTo, nice, today } from '../core/dates.js';
import { countRows, kindFor, total } from './tasks.js';

const WHEN = { SleepLog: 'SleepDate', MoodLog: 'LoggedAt', SymptomLog: 'StartedAt', HealthMeasurements: 'MeasuredAt', FoodLog: 'EatenAt', Workouts: 'StartedAt', DailyActivity: 'ActivityDate' };
const seriesOf = (s, t) => { const k = s.get('CountKinds', t.CountKindID); if (k) return kindFor(s, { CountKindID: k.ID }); const [T, F] = String(t.WatchSeries ?? '').split('.'); return s.t(T) && WHEN[T] ? kindFor(s, { CountTable: T, CountMethod: 'Average', CountField: F, CountDateField: WHEN[T] }) : null; };
/** The daily average and the days counted between two days, or null when there is nothing. */
export function averageOver(s, t, from, to) {
  const k = seriesOf(s, t); if (!k || from > to) return null; const days = new Map(); for (const x of countRows(s, k, from, to, t.PersonID ?? null)) days.set(x.d, [...(days.get(x.d) ?? []), x]);
  const l = [...days.values()].map((x) => total(k, x)).filter((n) => n !== null && Number.isFinite(n)); return l.length ? { days: l.length, avg: Math.round((l.reduce((a, b) => a + b, 0) / l.length) * 100) / 100 } : null;
}
/** The row that starts a two-week test, with the two weeks before already worked out. */
export function startTest(s, { text, day = today(), series, kindKey = null, person = null, better = 'Higher', days = 14, more = {} }) {
  const base = { ChangeText: text, PersonID: person, WatchSeries: series, CountKindID: kindKey ? s.byKey('CountKinds', kindKey)?.ID ?? null : null, BetterWhen: better }; const from = addTo(day, -days, 'days'); const was = averageOver(s, base, from, addTo(day, -1, 'days'));
  return { table: 'ChangeTests', set: { ...base, StartDate: day, LookBackDate: addTo(day, days, 'days'), Status: 'Underway', BeforeFromDate: from, BeforeDays: was?.days ?? 0, BeforeAverage: was?.avg ?? null, ...more } };
}
export const openTests = (s, fits = () => true) => s.where('ChangeTests', (t) => ['Underway', 'Planned'].includes(t.Status) && fits(t)).sort((a, b) => (a.StartDate < b.StartDate ? 1 : -1));
/** What a test shows so far, in one line. */
export function testLine(s, t, day = today(), say = (n) => String(n)) {
  const end = t.LookBackDate && t.LookBackDate < day ? t.LookBackDate : day; const now = averageOver(s, t, t.StartDate, end);
  return { label: t.LookBackDate && t.LookBackDate <= day ? 'Time to look back' : 'You are testing', value: t.ChangeText, note: [t.BeforeAverage !== null && t.BeforeAverage !== undefined ? `Before: ${say(t.BeforeAverage)}` : 'Nothing logged before', now ? `So far: ${say(now.avg)}, from ${now.days} ${now.days === 1 ? 'day' : 'days'}` : 'Nothing logged yet', t.LookBackDate ? `Look back on ${nice(t.LookBackDate, { short: true })}` : null].filter(Boolean).join('. ') };
}
/** The change that closes a test with its answer. */
export function closeTest(s, t, day, result, keep) { const end = t.LookBackDate && t.LookBackDate < day ? t.LookBackDate : day; const now = averageOver(s, t, t.StartDate, end); return { table: 'ChangeTests', id: t.ID, set: { Status: 'Finished', DuringDays: now?.days ?? 0, DuringAverage: now?.avg ?? null, Result: result, KeepIt: keep ? 1 : 0, ...(t.LookBackDate > day ? { LookBackDate: day } : {}) } }; }
export const RESULTS = ['Helped', 'Helped a little', 'No change', 'Worse', 'Can\'t tell'];
