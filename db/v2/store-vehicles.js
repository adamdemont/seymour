// Vehicles changes (Travel; modules redesign, December 15), on commons 1.20.0's vehicle tables.
// Makes and models are keyed by name, so the same model named on two devices is one row; a
// vehicle's service reminder is keyed by vehicle and service type. Mileage, the next service
// and miles per gallon are worked out from what you log, never stored.

import { randomKey } from '../keys.js';

/** @typedef {import('./store.js').Change} Change */

export const SERVICE_TYPES = /** @type {const} */ (['Oil Change', 'Tire Rotation', 'Tires', 'Brakes', 'Battery', 'Inspection', 'Alignment', 'Fluids', 'Filter', 'Repair', 'Recall Repair', 'Detailing', 'Other']);
export const FUEL_TYPES = /** @type {const} */ (['Gasoline', 'Diesel', 'Hybrid', 'Plug-in Hybrid', 'Electric', 'Hydrogen', 'Other']);
export const VEHICLE_TYPES = /** @type {const} */ (['Car', 'SUV', 'Truck', 'Van', 'Motorcycle', 'RV', 'Boat', 'Trailer', 'ATV', 'Other']);
export const STATUSES = /** @type {const} */ (['Active', 'Stored', 'Sold', 'Totaled']);
/**
 * Common starting points, offered (never added unasked) when you add a vehicle: the form says to
 * check the owner's manual. Oil isn't offered for an electric vehicle.
 */
export const STARTER_REMINDERS = /** @type {const} */ ([
  { type: 'Oil Change', miles: 5000, months: 6, fuel: true },
  { type: 'Tire Rotation', miles: 7500, months: null, fuel: false },
  { type: 'Filter', miles: 15000, months: 12, fuel: false },
]);

const cut = (/** @type {unknown} */ v, /** @type {number} */ max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const oneOf = (/** @type {readonly string[]} */ list, /** @type {unknown} */ v, /** @type {string | null} */ fallback) => (typeof v === 'string' && list.includes(v) ? v : fallback);
const day = (/** @type {unknown} */ d) => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);
const whole = (/** @type {unknown} */ n, /** @type {number} */ max = 10_000_000) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 && max >= n ? Math.round(n) : null);
const amount = (/** @type {unknown} */ n, /** @type {number} */ places = 2) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 && n < 1e7 ? Math.round(n * 10 ** places) / 10 ** places : null);
const https = (/** @type {unknown} */ u) => (typeof u === 'string' && /^https:\/\/\S+$/i.test(u.trim()) ? u.trim().slice(0, 2000) : null);
const norm = (/** @type {string} */ s) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
const tidy = (/** @type {string} */ s) => s.trim().replace(/\s+/g, ' ').slice(0, 100);

/** @param {string} make */
export const makeKey = (make) => `make:${norm(make)}`;
/** @param {string} make @param {string} model */
export const modelKey = (make, model) => `model:${norm(make)}:${norm(model)}`;
/** One reminder per vehicle and service type. @param {string} vehicleKey @param {string} type */
export const reminderKey = (vehicleKey, type) => `reminder:${vehicleKey}:${type}`;

/**
 * @typedef {{ year?: number | null, make: { name: string, exists: boolean }, model: { name: string, exists: boolean, type?: string | null }, trim?: string | null,
 *   nickname?: string | null, fuel?: string | null, plate?: string | null, color?: string | null, status?: string | null }} VehicleIn
 */
/** The make and model rows a vehicle needs, when new. @param {VehicleIn} v @param {number} now */
function modelRows(v, now) {
  /** @type {Change[]} */
  const changes = [];
  const mk = makeKey(v.make.name);
  const md = modelKey(v.make.name, v.model.name);
  if (!v.make.exists) changes.push({ o: 'put', t: 'VehicleMakes', k: mk, v: { Name: tidy(v.make.name), CreatedAt: now } });
  if (!v.model.exists) changes.push({ o: 'put', t: 'VehicleModels', k: md, v: { VehicleMakeID: mk, Name: tidy(v.model.name), VehicleType: oneOf(VEHICLE_TYPES, v.model.type, 'Car'), CreatedAt: now } });
  return { md, changes };
}
/** @param {VehicleIn} v */
const vehicleColumns = (v) => ({
  ModelYear: whole(v.year, 2100), Trim: cut(v.trim, 100), Nickname: cut(v.nickname, 100), FuelType: oneOf(FUEL_TYPES, v.fuel, null),
  LicensePlate: cut(v.plate, 12)?.toUpperCase() ?? null, Color: cut(v.color, 40), Status: oneOf(STATUSES, v.status, 'Active'),
});

/**
 * A vehicle, with its mileage now and the starter reminders you ticked.
 * @param {VehicleIn & { mileage?: number | null, reminders?: string[] }} v @param {number} now @param {string} today YYYY-MM-DD
 */
export function addVehicle(v, now, today) {
  const { md, changes } = modelRows(v, now);
  const key = randomKey();
  changes.push({ o: 'put', t: 'Vehicles', k: key, v: { VehicleModelID: md, ...vehicleColumns(v), CreatedAt: now } });
  const miles = whole(v.mileage);
  if (miles !== null) changes.push({ o: 'put', t: 'OdometerReadings', k: randomKey(), v: { VehicleID: key, ReadingDate: today, Odometer: miles, CreatedAt: now } });
  for (const r of STARTER_REMINDERS) {
    if (v.reminders?.includes(r.type)) changes.push(...setReminder(key, r.type, { miles: r.miles, months: r.months }, now));
  }
  return { key, changes };
}
/** Changes to a vehicle. @param {string} key @param {VehicleIn} v @param {number} now */
export function editVehicle(key, v, now) {
  const { md, changes } = modelRows(v, now);
  return [...changes, /** @type {Change} */ ({ o: 'set', t: 'Vehicles', k: key, v: { VehicleModelID: md, ...vehicleColumns(v) } })];
}

/**
 * How often a service is due (by miles, months or both). Changing one you have keeps when it
 * was last done.
 * @param {string} vehicleKey @param {string} type @param {{ miles?: number | null, months?: number | null }} every @param {number} now @param {boolean} [exists]
 */
export function setReminder(vehicleKey, type, every, now, exists = false) {
  const interval = { IntervalMiles: whole(every.miles, 1_000_000) || null, IntervalMonths: whole(every.months, 600) || null, IsActive: 1, TrashedAt: null };
  const k = reminderKey(vehicleKey, type);
  return /** @type {Change[]} */ ([exists ? { o: 'set', t: 'ServiceReminders', k, v: interval }
    : { o: 'put', t: 'ServiceReminders', k, v: { VehicleID: vehicleKey, ServiceType: oneOf(SERVICE_TYPES, type, 'Other'), ...interval, CreatedAt: now } }]);
}
/** No longer reminded. @param {string} key */
export const stopReminder = (key) => /** @type {Change[]} */ ([{ o: 'set', t: 'ServiceReminders', k: key, v: { IsActive: 0 } }]);

/** The odometer today. @param {string} vehicleKey @param {number} odometer @param {string} date @param {number} now */
export function logMileage(vehicleKey, odometer, date, now) {
  const miles = whole(odometer);
  if (miles === null || !day(date)) throw new Error('logMileage: a mileage and a date are needed');
  return /** @type {Change[]} */ ([{ o: 'put', t: 'OdometerReadings', k: randomKey(), v: { VehicleID: vehicleKey, ReadingDate: date, Odometer: miles, CreatedAt: now } }]);
}

/**
 * Service done: logged, and the reminder of that type (if you have one) counts from it.
 * @param {{ vehicleKey: string, date: string, odometer?: number | null, type: string, description?: string | null, cost?: number | null, reminder?: boolean }} s @param {number} now
 */
export function logService(s, now) {
  const date = day(s.date);
  if (!date) throw new Error('logService: a date is needed');
  const type = oneOf(SERVICE_TYPES, s.type, 'Other');
  const odometer = whole(s.odometer);
  const key = randomKey();
  /** @type {Change[]} */
  const changes = [{ o: 'put', t: 'ServiceRecords', k: key, v: {
    VehicleID: s.vehicleKey, ServiceDate: date, Odometer: odometer, ServiceType: type, Description: cut(s.description, 2000), Cost: amount(s.cost), CurrencyCode: amount(s.cost) === null ? null : 'USD', CreatedAt: now,
  } }];
  if (s.reminder) changes.push({ o: 'set', t: 'ServiceReminders', k: reminderKey(s.vehicleKey, /** @type {string} */ (type)), v: { LastDoneDate: date, LastDoneOdometer: odometer } });
  return { key, changes };
}

/**
 * A fill-up (or a charge, in kWh).
 * @param {{ vehicleKey: string, at: number, odometer?: number | null, gallons?: number | null, kwh?: number | null, total?: number | null, full?: boolean }} f @param {number} now
 */
export function logFuel(f, now) {
  const gallons = amount(f.gallons, 3) || null;
  const kwh = amount(f.kwh, 3) || null;
  const total = amount(f.total);
  const units = gallons ?? kwh;
  const key = randomKey();
  return { key, changes: /** @type {Change[]} */ ([{ o: 'put', t: 'FuelLogs', k: key, v: {
    VehicleID: f.vehicleKey, FilledAt: f.at, Odometer: whole(f.odometer), Gallons: gallons, EnergyKWh: kwh, TotalCost: total,
    PricePerUnit: units && total !== null ? Math.round((total / units) * 1000) / 1000 : null, IsFullTank: f.full === false ? 0 : 1, CreatedAt: now,
  } }]) };
}

/** A registration (or inspection) and when it runs out. @param {{ vehicleKey: string, type?: string, expires: string | null, cost?: number | null, url?: string | null, key?: string | null }} r @param {number} now */
export function setRegistration(r, now) {
  const key = r.key ?? randomKey();
  const v = { RegistrationType: oneOf(['Registration', 'Inspection', 'Emissions', 'Permit', 'Title'], r.type, 'Registration'), ExpirationDate: day(r.expires), Cost: amount(r.cost), DocumentURL: https(r.url) };
  return { key, changes: /** @type {Change[]} */ ([r.key ? { o: 'set', t: 'VehicleRegistrations', k: key, v } : { o: 'put', t: 'VehicleRegistrations', k: key, v: { VehicleID: r.vehicleKey, ...v, CreatedAt: now } }]) };
}

/** To the Trash. @param {'Vehicles' | 'ServiceRecords' | 'FuelLogs' | 'OdometerReadings' | 'VehicleRegistrations'} table @param {string} key @param {number} now */
export const trashRow = (table, key, now) => /** @type {Change[]} */ ([{ o: 'set', t: table, k: key, v: { TrashedAt: now } }]);

const dayNumber = (/** @type {string} */ d) => Math.round(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10) || 1)) / 86_400_000);
/** A date some months on, YYYY-MM-DD. @param {string} d @param {number} months */
export function addMonths(d, months) {
  const [y, m, dd] = [Number(d.slice(0, 4)), Number(d.slice(5, 7) || 1), Number(d.slice(8, 10) || 1)];
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(dd, last))).toISOString().slice(0, 10);
}

/**
 * When a reminder comes due: miles left and days left (whichever applies), and how far along,
 * 0 to 100. Null when it hasn't been done yet (nothing to count from).
 * @param {{ miles: number | null, months: number | null, lastDate: string | null, lastOdometer: number | null }} r @param {number | null} mileage @param {string} today
 */
export function reminderDue(r, mileage, today) {
  const milesLeft = r.miles && r.lastOdometer !== null && mileage !== null ? r.lastOdometer + r.miles - mileage : null;
  const dueDate = r.months && r.lastDate ? addMonths(r.lastDate, r.months) : null;
  const daysLeft = dueDate ? dayNumber(dueDate) - dayNumber(today) : null;
  if (milesLeft === null && daysLeft === null) return null;
  const parts = [milesLeft !== null && r.miles ? 1 - milesLeft / r.miles : 0, daysLeft !== null && dueDate && r.lastDate ? 1 - daysLeft / Math.max(1, dayNumber(dueDate) - dayNumber(r.lastDate)) : 0];
  return { milesLeft, dueMiles: milesLeft !== null && mileage !== null ? mileage + milesLeft : null, dueDate, daysLeft, percent: Math.max(0, Math.min(100, Math.round(Math.max(...parts) * 100))) };
}

/**
 * Miles per gallon (or per kWh) between full tanks: the fuel put in since the last full tank,
 * over the miles driven. Null until there are two full tanks with odometers.
 * @param {{ odometer: number | null, units: number | null, full: number }[]} fills oldest first
 */
export function milesPerUnit(fills) {
  let miles = 0;
  let units = 0;
  let since = 0;
  /** @type {number | null} */
  let lastFull = null;
  for (const f of fills) {
    if (f.odometer === null || f.units === null) { lastFull = null; since = 0; continue; }
    since += f.units;
    if (!f.full) continue;
    if (lastFull !== null && f.odometer > lastFull) { miles += f.odometer - lastFull; units += since; }
    lastFull = f.odometer;
    since = 0;
  }
  return units > 0 ? Math.round((miles / units) * 10) / 10 : null;
}
