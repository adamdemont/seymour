// Days are text (2026-12-24, or 1985-09, or 1985); times are UTC milliseconds. All math is in the person's own time zone.
const p2 = (n) => String(n).padStart(2, '0');
export const clock = { now: () => Date.now() };
export const toDay = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
export const today = () => toDay(clock.now());
export const fromDay = (s, hour = 9) => { const [y, m = 1, d = 1] = String(s).split('-').map(Number); return new Date(y, m - 1, d, hour).getTime(); };
export function addTo(v, n, unit) {
  const isDay = typeof v === 'string'; const d = new Date(isDay ? fromDay(v, 12) : v);
  if (/^minute/.test(unit)) d.setMinutes(d.getMinutes() + n);
  else if (/^hour/.test(unit)) d.setHours(d.getHours() + n);
  else if (/^week/.test(unit)) d.setDate(d.getDate() + 7 * n);
  else if (/^month/.test(unit)) { const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); } else if (/^year/.test(unit)) d.setFullYear(d.getFullYear() + n);
  else d.setDate(d.getDate() + n);
  return isDay ? toDay(d.getTime()) : d.getTime();
}
export const asDay = (v) => (v === null || v === undefined || v === '' ? null : typeof v === 'number' ? toDay(v) : String(v));
export const daysBetween = (a, b) => Math.round((fromDay(asDay(b), 12) - fromDay(asDay(a), 12)) / 864e5);
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
export function nice(v, { short = false, weekday = false } = {}) {
  if (v === null || v === undefined || v === '') return '';
  const s = asDay(v); const [y, m, d] = s.split('-').map(Number);
  const mon = m ? (short ? MONTHS[m - 1].slice(0, 3) : MONTHS[m - 1]) : '';
  if (!m) return String(y); if (!d) return `${mon} ${y}`;
  const w = weekday ? `${'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ')[new Date(y, m - 1, d).getDay()].slice(0, short ? 3 : 9)}, ` : '';
  return `${w}${mon} ${d}${y === new Date(clock.now()).getFullYear() && short ? '' : `, ${y}`}`;
}
export const niceTime = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
