// Maintenance changes (Home; modules redesign, December 15), on commons 1.21.0's Homes,
// Appliances, MaintenanceSchedules and MaintenanceLogs. Doing a job logs it and sets the next
// due date (done date + interval); a job you haven't started has no next date yet. A pro who
// did the work is an Organization, keyed by name as everywhere else.

import { randomKey } from '../keys.js';
import { organization, orgKey } from './store-career.js';

/** @typedef {import('./store.js').Change} Change */

export const HOME_TYPES = /** @type {const} */ (['House', 'Apartment', 'Condo', 'Townhouse', 'Mobile Home', 'Other']);
export const OWNERSHIP = /** @type {const} */ (['Own', 'Rent', 'Other']);
export const APPLIANCE_TYPES = /** @type {const} */ (['HVAC', 'Furnace', 'Water Heater', 'Water Softener', 'Refrigerator', 'Dishwasher', 'Washer', 'Dryer', 'Oven', 'Microwave', 'Garage Door Opener', 'Generator', 'Pool Equipment', 'Other']);
/** How often, in days, offered in the form. */
export const INTERVALS = /** @type {const} */ ([7, 14, 30, 60, 90, 182, 365, 730]);
/**
 * Common starting points, offered (never added unasked) when you add a home: the form says
 * they're starting points. `rent` marks the ones a renter usually does too.
 */
export const STARTER_JOBS = /** @type {const} */ ([
  { name: 'Replace the HVAC filter', days: 90, rent: true },
  { name: 'Test smoke and CO detectors', days: 30, rent: true },
  { name: 'Clean the dryer vent', days: 365, rent: true },
  { name: 'Flush the water heater', days: 365, rent: false },
  { name: 'Clean the gutters', days: 182, rent: false },
]);

const cut = (/** @type {unknown} */ v, /** @type {number} */ max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const oneOf = (/** @type {readonly string[]} */ list, /** @type {unknown} */ v, /** @type {string | null} */ fallback) => (typeof v === 'string' && list.includes(v) ? v : fallback);
const day = (/** @type {unknown} */ d) => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);
const whole = (/** @type {unknown} */ n, /** @type {number} */ min, /** @type {number} */ max) => (typeof n === 'number' && Number.isInteger(n) && n >= min && max >= n ? n : null);
const money = (/** @type {unknown} */ n) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 && n < 1e8 ? Math.round(n * 100) / 100 : null);
const https = (/** @type {unknown} */ u) => (typeof u === 'string' && /^https:\/\/\S+$/i.test(u.trim()) ? u.trim().slice(0, 2000) : null);

/** A date some days on. @param {string} d YYYY-MM-DD @param {number} days */
export const addDays = (d, days) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)) + days)).toISOString().slice(0, 10);
const dayNumber = (/** @type {string} */ d) => Math.round(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / 86_400_000);
/** A month and day in a year, a day past the month's end being its last. @param {number} y @param {number} month @param {number} day */
const onDay = (y, month, day) => new Date(Date.UTC(y, month - 1, Math.min(day, new Date(Date.UTC(y, month, 0)).getUTCDate()))).toISOString().slice(0, 10);

/**
 * The next due date after `from`. With a time of year (DueMonth, and DueDay or the 1st), it's
 * that day's next occurrence; done is late or early often enough, so it counts once at least
 * half the interval has passed (a yearly June 1 job done June 3 is next due June 1, not a year
 * after). Without one, it's `from` plus the interval.
 * @param {string} from YYYY-MM-DD @param {number} days @param {number | null} [month] @param {number | null} [day] @param {number} [minDays] at least this many days on
 */
export function nextDue(from, days, month = null, day = null, minDays = Math.ceil(days / 2)) {
  if (!month) return addDays(from, days);
  const start = Number(from.slice(0, 4));
  for (let y = start; y <= start + 11; y++) {
    const d = onDay(y, month, day ?? 1);
    if (dayNumber(d) - dayNumber(from) >= Math.max(1, minDays)) return d;
  }
  return addDays(from, days);
}

/** @typedef {{ name: string, type?: string | null, ownership?: string | null, yearBuilt?: number | null, placeKey?: string | null }} HomeIn */
/** @param {HomeIn} h */
const homeColumns = (h) => ({
  Name: cut(h.name, 100) ?? 'Home', HomeType: oneOf(HOME_TYPES, h.type, null), Ownership: oneOf(OWNERSHIP, h.ownership, null), YearBuilt: whole(h.yearBuilt, 1600, 2100), PlaceKey: cut(h.placeKey, 80),
});

/** A home, with the starter jobs you ticked. @param {HomeIn & { jobs?: string[] }} h @param {number} now */
export function addHome(h, now) {
  const key = randomKey();
  /** @type {Change[]} */
  const changes = [{ o: 'put', t: 'Homes', k: key, v: { ...homeColumns(h), CreatedAt: now } }];
  for (const j of STARTER_JOBS) if (h.jobs?.includes(j.name)) changes.push(...addJob({ homeKey: key, name: j.name, days: j.days }, now, '2000-01-01').changes);
  return { key, changes };
}
/** @param {string} key @param {HomeIn} h */
export const editHome = (key, h) => /** @type {Change[]} */ ([{ o: 'set', t: 'Homes', k: key, v: homeColumns(h) }]);

/** @typedef {{ homeKey: string, type: string, model?: string | null, installed?: string | null, filter?: string | null, manual?: string | null, notes?: string | null }} ApplianceIn */
/** @param {ApplianceIn} a */
const applianceColumns = (a) => ({
  ApplianceType: oneOf(APPLIANCE_TYPES, a.type, 'Other'), ModelNumber: cut(a.model, 100), InstalledDate: day(a.installed) ?? (typeof a.installed === 'string' && /^\d{4}(-\d{2})?$/.test(a.installed) ? a.installed : null),
  FilterSize: cut(a.filter, 40), ManualURL: https(a.manual), Notes: cut(a.notes, 2000),
});
/** @param {ApplianceIn} a @param {number} now */
export function addAppliance(a, now) {
  const key = randomKey();
  return { key, changes: /** @type {Change[]} */ ([{ o: 'put', t: 'Appliances', k: key, v: { HomeID: a.homeKey, ...applianceColumns(a), CreatedAt: now } }]) };
}
/** @param {string} key @param {ApplianceIn} a */
export const editAppliance = (key, a) => /** @type {Change[]} */ ([{ o: 'set', t: 'Appliances', k: key, v: applianceColumns(a) }]);

/**
 * @typedef {{ homeKey: string, name: string, days: number, next?: string | null, month?: number | null, dueDay?: number | null, applianceKey?: string | null, instructions?: string | null }} JobIn
 */
/** A job's columns; a time of year with no date picked is due at its next occurrence from `today`. @param {Omit<JobIn, 'homeKey'>} j @param {string} today */
function jobColumns(j, today) {
  const days = whole(j.days, 1, 3650);
  if (days === null) throw new Error('A job needs how often, in days');
  const month = whole(j.month, 1, 12);
  const dueDay = month === null ? null : whole(j.dueDay, 1, 31);
  return {
    Name: cut(j.name, 200) ?? 'Upkeep', Instructions: cut(j.instructions, 2000), ApplianceID: j.applianceKey ?? null, IntervalDays: days, DueMonth: month, DueDay: dueDay,
    NextDueDate: day(j.next) ?? (month === null ? null : nextDue(today, days, month, dueDay, 0)),
  };
}
/** A recurring job. @param {JobIn} j @param {number} now @param {string} today */
export function addJob(j, now, today) {
  const key = randomKey();
  return { key, changes: /** @type {Change[]} */ ([{ o: 'put', t: 'MaintenanceSchedules', k: key, v: { HomeID: j.homeKey, ...jobColumns(j, today), IsActive: 1, CreatedAt: now } }]) };
}
/** @param {string} key @param {Omit<JobIn, 'homeKey'>} j @param {string} today */
export const editJob = (key, j, today) => /** @type {Change[]} */ ([{ o: 'set', t: 'MaintenanceSchedules', k: key, v: jobColumns(j, today) }]);
/** Paused or going again. @param {string} key @param {boolean} active */
export const setJobActive = (key, active) => /** @type {Change[]} */ ([{ o: 'set', t: 'MaintenanceSchedules', k: key, v: { IsActive: active ? 1 : 0 } }]);

/**
 * Work done: logged, and when it's a scheduled job, the job's last and next dates move on.
 * Returns the changes and, for a job, the ones that put its dates back (Undo).
 * @param {{ homeKey: string, description: string, date: string, job?: { key: string, days: number, month?: number | null, dueDay?: number | null, lastDate: string | null, nextDate: string | null } | null, applianceKey?: string | null,
 *   pro?: { name: string, exists: boolean } | null, cost?: number | null, notes?: string | null }} w @param {number} now
 */
export function logWork(w, now) {
  const date = day(w.date);
  if (!date) throw new Error('logWork: a date is needed');
  /** @type {Change[]} */
  const changes = [];
  /** @type {string | null} */
  let pro = null;
  if (w.pro && w.pro.name.trim()) { const o = organization({ name: w.pro.name, exists: w.pro.exists, type: 'Company' }, now); pro = o.key; changes.push(...o.changes); }
  const key = randomKey();
  changes.push({ o: 'put', t: 'MaintenanceLogs', k: key, v: {
    HomeID: w.homeKey, ApplianceID: w.applianceKey ?? null, MaintenanceScheduleID: w.job?.key ?? null, Description: cut(w.description, 500) ?? 'Upkeep', DoneDate: date,
    ProviderOrganizationID: pro, Cost: money(w.cost), CurrencyCode: money(w.cost) === null ? null : 'USD', Notes: cut(w.notes, 2000), CreatedAt: now,
  } });
  /** @type {Change[]} */
  const undo = [{ o: 'set', t: 'MaintenanceLogs', k: key, v: { TrashedAt: now } }];
  if (w.job) {
    // Doing it late or early counts from the day it was done; an older log doesn't move a newer date back.
    const later = !w.job.lastDate || date >= w.job.lastDate;
    if (later) {
      changes.push({ o: 'set', t: 'MaintenanceSchedules', k: w.job.key, v: { LastDoneDate: date, NextDueDate: nextDue(date, w.job.days, w.job.month, w.job.dueDay) } });
      undo.push({ o: 'set', t: 'MaintenanceSchedules', k: w.job.key, v: { LastDoneDate: w.job.lastDate, NextDueDate: w.job.nextDate } });
    }
  }
  return { key, changes, undo };
}

export { orgKey };
/** To the Trash. @param {'Homes' | 'Appliances' | 'MaintenanceSchedules' | 'MaintenanceLogs'} table @param {string} key @param {number} now */
export const trashRow = (table, key, now) => /** @type {Change[]} */ ([{ o: 'set', t: table, k: key, v: { TrashedAt: now } }]);
