// Days things are closed: weekends, legal holidays, school breaks and your own job's days off. A date that lands on one can move to the day before or after.
import { addTo, dayOf } from './dates.js';

const WEEKEND = { Mail: [0], 'Trash pickup': [], Schools: [0, 6] };
const FEDERAL = new Set(['State offices', 'County offices', 'City offices', 'Courts', 'Schools', 'Mail', 'Banks']);
export const weekday = (day) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d).getDay(); };
/** Which places' lists count here: the whole country, and the places you live. */
const mine = (store) => { const out = new Set(); for (const p of store.where('SavedPlaces', { IsDefault: 1 })) for (const k of [p.PlaceKey, p.CountyKey]) if (k) out.add(k); return out; };
let memo = null;
function closings(store) {
  if (memo?.store === store && memo.rev === store.rev) return memo.map;
  const map = new Map(); const put = (g, day, name) => { if (!day) return; if (!map.has(g)) map.set(g, new Map()); if (!map.get(g).has(day)) map.get(g).set(day, name); }; const here = mine(store);
  for (const c of store.all('ClosedDays')) if (c.WhoCloses !== 'One office' && (!c.PlaceKey || /^country:/.test(c.PlaceKey) || here.has(c.PlaceKey))) put(c.WhoCloses, c.ClosedDate ?? c.HolidayDate, c.Name);
  const meId = store.me()?.ID; const jobs = new Set(store.where('PersonOrganizations', (j) => j.PersonID === meId && !j.EndDate).map((j) => j.ID));
  for (const h of store.all('JobHolidays')) if (h.WorkStatus === 'Off' && (!jobs.size || jobs.has(h.PersonOrganizationID))) put('My job', h.HolidayDate, h.Name);
  for (const e of store.all('CalendarEvents')) if (['No school', 'Break'].includes(e.SchoolDayKind) && e.Status !== 'Canceled') { const a = dayOf('CalendarEvents', e, 'StartAt'); const b = dayOf('CalendarEvents', e, 'EndAt') ?? a; for (let d = a, n = 0; d <= b && n < 60; d = addTo(d, 1, 'day'), n++) put('Schools', d, e.Title); }
  memo = { store, rev: store.rev, map }; return map;
}
/** Why this day is closed ("Christmas Day", "a weekend"), or null when it isn't. No group = a weekend or a legal holiday. */
export function closedOn(store, day, group = null) {
  const map = closings(store); const holiday = map.get(group)?.get(day) ?? (!group || (FEDERAL.has(group) && !map.has(group)) ? map.get('Federal offices')?.get(day) : null);
  if (holiday) return holiday; return (WEEKEND[group] ?? [0, 6]).includes(weekday(day)) ? (weekday(day) === 6 ? 'a Saturday' : 'a Sunday') : null;
}
const EVES = { '12-24': 'Christmas Eve', '12-31': 'New Year\'s Eve' };
/** A legal holiday, its eve or the day after Thanksgiving, by name. Null on any other day. Weekends don't count. */
export function holidayOn(store, day) { const f = closings(store).get('Federal offices'); return f?.get(day) ?? EVES[day.slice(5)] ?? (/thanksgiving/i.test(f?.get(addTo(day, -1, 'day')) ?? '') ? 'the day after Thanksgiving' : null); }
/** Moves a day off a closed one. { day, why } where why is null when nothing moved. */
export function openDay(store, day, how, group = null) {
  if (!how || how === 'Keep the date' || day?.length !== 10) return { day, why: null };
  const why = closedOn(store, day, group); if (!why) return { day, why: null };
  let d = day; for (let i = 0; i < 40 && closedOn(store, d, group); i++) d = addTo(d, how === 'Day before' ? -1 : 1, 'day'); return { day: d, why };
}
