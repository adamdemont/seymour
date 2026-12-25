// Days are text (2026-12-24, or 1985-09, or 1985); times are UTC milliseconds. All math is in the person's own time zone.
const p2 = (n) => String(n).padStart(2, '0');
export const clock = { now: () => Date.now() };
export const toDay = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
export const today = () => toDay(clock.now());
export const fromDay = (s, hour = 9) => { const [y, m = 1, d = 1] = String(s).split('-').map(Number); return new Date(y, m - 1, d, hour).getTime(); };
/** Dates that name a day, not a moment: an all-day event, a day whose hour isn't known, a task for any time that day. They are kept as noon UTC of the day and read back as that UTC day, so Monday stays Monday when you fly west. */
const DAY_ONLY = { CalendarEvents: { cols: ['StartAt', 'EndAt'], on: (r) => !!r.IsAllDay || r.IsTimeSet === 0 }, Tasks: { cols: ['DueDate'], on: (r) => !r.HasDueTime } };
export const isDayOnly = (table, col, row) => { const d = DAY_ONLY[table]; return !!d && d.cols.includes(col) && d.on(row); };
export const dayOnlyCols = (table) => DAY_ONLY[table]?.cols ?? [];
export const noonUTC = (s) => { const [y, m = 1, d = 1] = String(s).split('-').map(Number); return Date.UTC(y, m - 1, d, 12); };
export const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10);
/** The day a row's date falls on, whatever kind of date it is. */
export const dayOf = (table, row, col) => { const v = row?.[col]; return v === null || v === undefined || v === '' ? null : typeof v !== 'number' ? String(v) : isDayOnly(table, col, row) ? utcDay(v) : toDay(v); };
export function addTo(v, n, unit) {
  const isDay = typeof v === 'string'; const d = new Date(isDay ? fromDay(v, 12) : v);
  if (/^minute/.test(unit)) d.setMinutes(d.getMinutes() + n);
  else if (/^hour/.test(unit)) d.setHours(d.getHours() + n);
  else if (/^week/.test(unit)) d.setDate(d.getDate() + 7 * n);
  else if (/^month/.test(unit)) { const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); } else if (/^year/.test(unit)) d.setFullYear(d.getFullYear() + n);
  else d.setDate(d.getDate() + n);
  return isDay ? toDay(d.getTime()) : d.getTime();
}
// Noon UTC exactly is how a whole day is kept (see isDayOnly), so it reads back as that day everywhere.
export const asDay = (v) => (v === null || v === undefined || v === '' ? null : typeof v === 'number' ? (v % 864e5 === 432e5 ? utcDay(v) : toDay(v)) : String(v));
export const daysBetween = (a, b) => Math.round((fromDay(asDay(b), 12) - fromDay(asDay(a), 12)) / 864e5);
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
export function nice(v, { short = false, weekday = false } = {}) {
  if (v === null || v === undefined || v === '') return '';
  const s = asDay(v); const [y, m, d] = s.split('-').map(Number);
  const mon = m ? (short ? MONTHS[m - 1].slice(0, 3) : MONTHS[m - 1]) : '';
  if (!m) return String(y); if (!d) return `${mon} ${y}`;
  const w = weekday && y ? `${'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ')[new Date(y, m - 1, d).getDay()].slice(0, short ? 3 : 9)}, ` : '';
  return `${w}${mon} ${d}${!y || (y === new Date(clock.now()).getFullYear() && short) ? '' : `, ${y}`}`;
}
export const niceTime = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
