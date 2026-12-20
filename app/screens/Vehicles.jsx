// Vehicles (Travel; modules redesign, December 15; prototype "Vehicles"): your cars and other
// vehicles on commons' vehicle tables. Tabs Vehicles (each one's mileage, registration and the
// service coming up), Service (what was done, when and what it cost) and Fuel (fill-ups and
// miles per gallon). Mileage, what's due and fuel economy are worked out from what you log.

import { cleanVin, decodeVin } from '../vin.js';
import { useEffect, useState } from 'preact/hooks';
import { closest } from '../form-smart.js';
import { t } from '@core/catalog.js';
import * as cars from '@db/v2/store-vehicles.js';
import { library, useQuery } from '../library.js';
import { ScreenHead, Empty, ConfirmButton } from '../ui.jsx';
import { FormSheet, Field } from '../FormSheet.jsx';
import { say } from '../toast.jsx';
import { restoreRow } from '../trash.js';
import { Icon } from '../Icon.jsx';
import { useWords } from '../words.js';
import { route } from '../router.js';
import { ModuleTabs } from '../ModuleTabs.jsx';

/**
 * @typedef {{ key: string, year: number | null, make: string | null, model: string | null, type: string | null, trim: string | null, nickname: string | null, fuel: string | null,
 *   plate: string | null, color: string | null, status: string, mileage: number | null, firstReading: string | null, lastReading: string | null, regKey: string | null, regExpires: string | null, regUrl: string | null }} Vehicle
 * @typedef {{ key: string, vehicleKey: string, type: string, miles: number | null, months: number | null, lastDate: string | null, lastOdometer: number | null }} Reminder
 * @typedef {{ key: string, vehicleKey: string, date: string, odometer: number | null, type: string, about: string | null, cost: number | null }} Service
 * @typedef {{ key: string, vehicleKey: string, at: number, odometer: number | null, units: number | null, kwh: number, total: number | null, full: number }} Fill
 */

const TABS = /** @type {const} */ (['vehicles', 'service', 'fuel']);
const val = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (e.currentTarget).value;
const checked = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (e.currentTarget).checked;
const iso = (/** @type {Date} */ d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => iso(new Date());
const dayNumber = (/** @type {string} */ d) => Math.round(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / 86_400_000);
const daysTo = (/** @type {string} */ d) => dayNumber(d) - dayNumber(today());
const num = (/** @type {number} */ n) => Math.round(n).toLocaleString('en-US');
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
/** "Dec 28", or "Feb 14, 2027" for another year. @param {string} d */
const shortDate = (d) => {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day || 1).toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(y === new Date().getFullYear() ? {} : { year: 'numeric' }) });
};
/** "2019 Honda CR-V EX". @param {Vehicle} v */
export const modelName = (v) => [v.year, v.make, v.model, v.trim].filter(Boolean).join(' ');
/** The name to show: the nickname, else the model. @param {Vehicle} v */
export const vehicleName = (v) => v.nickname || modelName(v) || t('frame.vehicles.unnamed');
/** Within 60 days, or past. @param {number} n */
const soon = (n) => !(n > 60);
/** Miles a month, from the first and latest readings a month or more apart. @param {Vehicle} v */
function perMonth(v) {
  if (!v.firstReading || !v.lastReading) return null;
  const [d1, o1] = v.firstReading.split(' ');
  const [d2, o2] = v.lastReading.split(' ');
  const days = dayNumber(d2) - dayNumber(d1);
  return days >= 30 ? Math.round(((Number(o2) - Number(o1)) / days) * 30.44) : null;
}

export function VehiclesScreen() {
  const ready = useWords('vehicles');
  const rows = /** @type {Vehicle[] | null} */ (useQuery('vehicles.list').result.value ?? null);
  const reminders = /** @type {Reminder[]} */ (useQuery('vehicles.reminders').result.value ?? []);
  const [adding, setAdding] = useState(false);
  const tab = /** @type {typeof TABS[number]} */ (TABS.find((x) => x === route.value.params.tab) ?? 'vehicles');
  if (!ready || rows === null) return <div class="fr-screen fr-resume fr-g-local" />;
  const active = rows.filter((v) => v.status === 'Active');
  const past = rows.filter((v) => v.status !== 'Active');
  return (
    <div class="fr-screen fr-resume fr-g-local">
      <ScreenHead title={t('frame.section.vehicles')} sub={rows.length ? t('frame.vehicles.sub', { n: active.length }) : t('frame.vehicles.subEmpty')}
        add={{ label: t('frame.vehicles.add'), onClick: () => setAdding(true) }} />
      <ModuleTabs base="/vehicles" module="carCare" label={t('frame.section.vehicles')} current={tab} tabs={TABS.map((id) => ({ id, label: t(`frame.vehicles.tab.${id}`) }))} />
      {adding && <VehicleForm open vehicle={null} onClose={() => setAdding(false)} />}
      {!rows.length ? <Empty title={t('frame.vehicles.empty.title')} text={t('frame.vehicles.empty.text')} />
        : tab === 'service' ? <ServiceTab vehicles={rows} reminders={reminders} />
          : tab === 'fuel' ? <FuelTab vehicles={active.length ? active : rows} />
            : <>
              <ul class="fr-resume__list">{active.map((v) => <VehicleCard key={v.key} v={v} reminders={reminders.filter((r) => r.vehicleKey === v.key)} />)}</ul>
              {past.length > 0 && (
                <details class="fr-vehicles__past">
                  <summary>{t('frame.vehicles.past', { n: past.length })}</summary>
                  <ul class="fr-resume__list">{past.map((v) => <VehicleCard key={v.key} v={v} reminders={[]} />)}</ul>
                </details>
              )}
            </>}
    </div>
  );
}

/** @param {{ v: Vehicle, reminders: Reminder[] }} props */
function VehicleCard({ v, reminders }) {
  const [form, setForm] = useState(/** @type {null | 'edit' | 'service' | 'fuel' | 'reg' | 'reminder'} */ (null));
  const [serviceType, setServiceType] = useState(/** @type {string | null} */ (null));
  const [miles, setMiles] = useState('');
  const name = vehicleName(v);
  const month = perMonth(v);
  const reg = v.regExpires ? daysTo(v.regExpires) : null;
  const saveMiles = () => {
    const n = Number(miles);
    if (!miles || !Number.isFinite(n) || n < 0) return;
    library.change(cars.logMileage(v.key, n, today(), Date.now()));
    say(t('frame.vehicles.mileageSaved', { name, miles: num(n) }));
    setMiles('');
  };
  const due = reminders.map((r) => ({ r, d: cars.reminderDue({ miles: r.miles, months: r.months, lastDate: r.lastDate, lastOdometer: r.lastOdometer }, v.mileage, today()) }))
    .sort((a, b) => (b.d?.percent ?? -1) - (a.d?.percent ?? -1));
  return (
    <li class="fr-resume__row fr-vehicles__card">
      <div class="fr-vehicles__main">
        <div class="fr-resume__name">{name}</div>
        <div class="fr-resume__meta">{[v.nickname ? modelName(v) : '', v.status !== 'Active' ? t(`frame.vehicles.status.${v.status}`) : '', v.plate ? t('frame.vehicles.plateIs', { plate: v.plate }) : ''].filter(Boolean).join(' · ')}</div>
        <div class="fr-vehicles__facts">
          <div><span class="fr-vehicles__k">{t('frame.vehicles.mileage')}</span> <b class="fr-num">{v.mileage !== null ? t('frame.vehicles.miles', { n: num(v.mileage) }) : t('frame.vehicles.noMileage')}</b>
            {month ? <span class="fr-resume__meta"> · {t('frame.vehicles.perMonth', { n: num(month) })}</span> : null}</div>
          {v.status === 'Active' && (
            <form class="fr-vehicles__miles" onSubmit={(e) => { e.preventDefault(); saveMiles(); }}>
              <input class="fr-input" type="number" inputMode="numeric" min="0" step="1" value={miles} aria-label={t('frame.vehicles.mileageNow', { name })} placeholder={t('frame.vehicles.mileageNowShort')} onInput={(e) => setMiles(val(e))} />
              <button type="submit" class="fr-btn" disabled={!miles}><Icon name="gauge" />{t('frame.vehicles.logMileage')}</button>
            </form>
          )}
          <div>
            <span class="fr-vehicles__k">{t('frame.vehicles.registration')}</span>{' '}
            {v.regExpires && reg !== null
              ? <span class={soon(reg) ? 'fr-vehicles__warn' : ''}>{reg < 0 ? t('frame.vehicles.regExpired', { date: shortDate(v.regExpires) }) : t('frame.vehicles.regExpires', { date: shortDate(v.regExpires), n: reg })}</span>
              : <span class="fr-resume__meta">{t('frame.vehicles.regNone')}</span>}
            {v.regUrl && <> · <a href={v.regUrl} target="_blank" rel="noopener noreferrer">{t('frame.vehicles.renewOnline')}</a></>}
            {v.status === 'Active' && <button type="button" class="fr-btn fr-btn--quiet fr-vehicles__inline" onClick={() => setForm('reg')}>{v.regExpires ? t('frame.vehicles.renewed') : t('frame.vehicles.addReg')}</button>}
          </div>
        </div>
        {v.status === 'Active' && (
          <div class="fr-vehicles__next">
            <div class="fr-vehicles__k">{t('frame.vehicles.comingUp')}</div>
            {due.length ? (
              <ul class="fr-vehicles__due">
                {due.map(({ r, d }) => (
                  <li key={r.key}>
                    <div>
                      <span>{t(`frame.vehicles.type.${r.type}`)}</span>
                      <span class="fr-resume__meta"> · {d === null ? t('frame.vehicles.dueStart') : dueWords(d)}</span>
                      <span class="fr-resume__meta"> · {everyWords(r)}</span>
                    </div>
                    {d !== null && <div class="fr-lists__bar" role="progressbar" aria-label={t('frame.vehicles.dueBar', { what: t(`frame.vehicles.type.${r.type}`) })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={d.percent}><span class={d.percent >= 90 ? 'is-warn' : ''} style={{ width: `${d.percent}%` }} /></div>}
                    <button type="button" class="fr-btn fr-btn--quiet fr-vehicles__inline" onClick={() => { setServiceType(r.type); setForm('service'); }}
                      aria-label={t('frame.vehicles.doneLabel', { what: t(`frame.vehicles.type.${r.type}`) })}>{t('frame.vehicles.done')}</button>
                  </li>
                ))}
              </ul>
            ) : <div class="fr-resume__meta">{t('frame.vehicles.noReminders')}</div>}
            <button type="button" class="fr-btn fr-btn--quiet fr-vehicles__inline" onClick={() => setForm('reminder')}>{t('frame.vehicles.addReminder')}</button>
          </div>
        )}
      </div>
      <div class="fr-resume__acts">
        {v.status === 'Active' && <button type="button" class="fr-btn fr-btn--primary" onClick={() => { setServiceType(null); setForm('service'); }} aria-label={t('frame.vehicles.logServiceFor', { name })}><Icon name="wrench" />{t('frame.vehicles.logService')}</button>}
        {v.status === 'Active' && <button type="button" class="fr-btn" onClick={() => setForm('fuel')} aria-label={t('frame.vehicles.logFuelFor', { name })}><Icon name="fuel" />{t('frame.vehicles.logFuel')}</button>}
        <button type="button" class="fr-btn" onClick={() => setForm('edit')} aria-label={t('frame.vehicles.changeLabel', { name })}><Icon name="edit" />{t('frame.vehicles.change')}</button>
        <ConfirmButton icon="trash" label={t('frame.vehicles.remove')} confirm={t('frame.vehicles.removeConfirm')} onConfirm={() => {
          library.change(cars.trashRow('Vehicles', v.key, Date.now()));
          say(t('frame.vehicles.removed', { name }), () => restoreRow('Vehicles', v.key), t('frame.undo'));
        }} />
      </div>
      {form === 'edit' && <VehicleForm open vehicle={v} onClose={() => setForm(null)} />}
      {form === 'service' && <ServiceForm open vehicles={[v]} reminders={reminders} type={serviceType} onClose={() => setForm(null)} />}
      {form === 'fuel' && <FuelForm open vehicles={[v]} onClose={() => setForm(null)} />}
      {form === 'reg' && <RegistrationForm open v={v} onClose={() => setForm(null)} />}
      {form === 'reminder' && <ReminderForm open v={v} have={reminders.map((r) => r.type)} onClose={() => setForm(null)} />}
    </li>
  );
}

/** "At 38,000 mi (about 400 miles)" or "By Feb 28, 2027", whichever comes first. @param {NonNullable<ReturnType<typeof cars.reminderDue>>} d */
function dueWords(d) {
  const byMiles = d.milesLeft !== null && d.dueMiles !== null ? (d.milesLeft < 0 ? t('frame.vehicles.overMiles', { n: num(-d.milesLeft) }) : t('frame.vehicles.atMiles', { at: num(d.dueMiles), n: num(d.milesLeft) })) : '';
  const byDate = d.dueDate && d.daysLeft !== null ? (d.daysLeft < 0 ? t('frame.vehicles.overDate', { date: shortDate(d.dueDate) }) : t('frame.vehicles.byDate', { date: shortDate(d.dueDate) })) : '';
  return [byMiles, byDate].filter(Boolean).join(t('frame.vehicles.or'));
}
/** "Every 5,000 miles or 6 months". @param {{ miles: number | null, months: number | null }} r */
const everyWords = (r) => (r.miles && r.months ? t('frame.vehicles.everyBoth', { miles: num(r.miles), n: r.months }) : r.miles ? t('frame.vehicles.everyMiles', { miles: num(r.miles) }) : t('frame.vehicles.everyMonths', { n: r.months ?? 0 }));

/** @param {{ vehicles: Vehicle[], reminders: Reminder[] }} props */
function ServiceTab({ vehicles, reminders }) {
  const rows = /** @type {Service[]} */ (useQuery('vehicles.service').result.value ?? []);
  const [logging, setLogging] = useState(false);
  const names = new Map(vehicles.map((v) => [v.key, vehicleName(v)]));
  const year = String(new Date().getFullYear());
  const spent = rows.filter((s) => s.date.startsWith(year)).reduce((n, s) => n + (s.cost ?? 0), 0);
  const active = vehicles.filter((v) => v.status === 'Active');
  return (
    <>
      <div class="fr-bills__stats">
        <div class="fr-bills__stat"><div class="fr-bills__statLabel">{t('frame.vehicles.spentYear', { year })}</div><div class="fr-bills__statValue fr-num">{usd.format(spent)}</div></div>
        <div class="fr-bills__stat"><div class="fr-bills__statLabel">{t('frame.vehicles.services')}</div><div class="fr-bills__statValue fr-num">{rows.length}</div></div>
      </div>
      {active.length > 0 && <p><button type="button" class="fr-btn fr-btn--primary" onClick={() => setLogging(true)}><Icon name="plus" />{t('frame.vehicles.logService')}</button></p>}
      {logging && <ServiceForm open vehicles={active} reminders={reminders} type={null} onClose={() => setLogging(false)} />}
      {rows.length ? (
        <ul class="fr-resume__list">
          {rows.map((s) => (
            <li key={s.key} class="fr-resume__row">
              <div>
                <div class="fr-resume__name">{t(`frame.vehicles.type.${s.type}`)}{s.about ? `: ${s.about}` : ''}</div>
                <div class="fr-resume__meta">{[shortDate(s.date), s.odometer !== null ? t('frame.vehicles.miles', { n: num(s.odometer) }) : '', vehicles.length > 1 ? names.get(s.vehicleKey) ?? '' : ''].filter(Boolean).join(' · ')}</div>
              </div>
              <b class="fr-num">{s.cost !== null ? usd.format(s.cost) : ''}</b>
              <div class="fr-resume__acts">
                <ConfirmButton icon="trash" label={t('frame.vehicles.remove')} confirm={t('frame.vehicles.removeEntry')} onConfirm={() => {
                  library.change(cars.trashRow('ServiceRecords', s.key, Date.now()));
                  say(t('frame.vehicles.entryRemoved'), () => restoreRow('ServiceRecords', s.key), t('frame.undo'));
                }} />
              </div>
            </li>
          ))}
        </ul>
      ) : <Empty title={t('frame.vehicles.empty.service.title')} text={t('frame.vehicles.empty.service.text')} />}
    </>
  );
}

/** @param {{ vehicles: Vehicle[] }} props */
function FuelTab({ vehicles }) {
  const rows = /** @type {Fill[]} */ (useQuery('vehicles.fuel').result.value ?? []);
  const [logging, setLogging] = useState(false);
  const names = new Map(vehicles.map((v) => [v.key, vehicleName(v)]));
  const month = today().slice(0, 7);
  return (
    <>
      {vehicles.map((v) => {
        const mine = rows.filter((f) => f.vehicleKey === v.key);
        const economy = cars.milesPerUnit([...mine].reverse().map((f) => ({ odometer: f.odometer, units: f.units, full: f.full })));
        const kwh = mine.some((f) => f.kwh);
        const spent = mine.filter((f) => iso(new Date(f.at)).startsWith(month)).reduce((n, f) => n + (f.total ?? 0), 0);
        return (
          <div key={v.key} class="fr-bills__stats" aria-label={vehicleName(v)}>
            <div class="fr-bills__stat"><div class="fr-bills__statLabel">{vehicles.length > 1 ? t('frame.vehicles.economyOf', { name: vehicleName(v) }) : t('frame.vehicles.economy')}</div>
              <div class="fr-bills__statValue fr-num">{economy !== null ? t(kwh ? 'frame.vehicles.mpkwh' : 'frame.vehicles.mpg', { n: economy }) : '—'}</div>
              {economy === null && <div class="fr-resume__meta">{t('frame.vehicles.economyHow')}</div>}</div>
            <div class="fr-bills__stat"><div class="fr-bills__statLabel">{t('frame.vehicles.spentMonth')}</div><div class="fr-bills__statValue fr-num">{usd.format(spent)}</div></div>
          </div>
        );
      })}
      <p><button type="button" class="fr-btn fr-btn--primary" onClick={() => setLogging(true)}><Icon name="plus" />{t('frame.vehicles.logFuel')}</button></p>
      {logging && <FuelForm open vehicles={vehicles} onClose={() => setLogging(false)} />}
      {rows.length ? (
        <ul class="fr-resume__list">
          {rows.map((f) => (
            <li key={f.key} class="fr-resume__row">
              <div>
                <div class="fr-resume__name">{f.units !== null ? t(f.kwh ? 'frame.vehicles.kwhN' : 'frame.vehicles.gallons', { n: f.units }) : t('frame.vehicles.fillUp')}{f.full ? '' : ` ${t('frame.vehicles.partial')}`}</div>
                <div class="fr-resume__meta">{[shortDate(iso(new Date(f.at))), f.odometer !== null ? t('frame.vehicles.miles', { n: num(f.odometer) }) : '', vehicles.length > 1 ? names.get(f.vehicleKey) ?? '' : ''].filter(Boolean).join(' · ')}</div>
              </div>
              <b class="fr-num">{f.total !== null ? usd.format(f.total) : ''}</b>
              <div class="fr-resume__acts">
                <ConfirmButton icon="trash" label={t('frame.vehicles.remove')} confirm={t('frame.vehicles.removeEntry')} onConfirm={() => {
                  library.change(cars.trashRow('FuelLogs', f.key, Date.now()));
                  say(t('frame.vehicles.entryRemoved'), () => restoreRow('FuelLogs', f.key), t('frame.undo'));
                }} />
              </div>
            </li>
          ))}
        </ul>
      ) : <Empty title={t('frame.vehicles.empty.fuel.title')} text={t('frame.vehicles.empty.fuel.text')} />}
    </>
  );
}

/** Which vehicle, when there's more than one. @param {{ vehicles: Vehicle[], value: string, onChange: (k: string) => void }} props */
function WhichVehicle({ vehicles, value, onChange }) {
  if (vehicles.length < 2) return null;
  return (
    <Field label={t('frame.vehicles.which')}>
      <select class="fr-select" value={value} onChange={(e) => onChange(val(e))}>{vehicles.map((v) => <option key={v.key} value={v.key}>{vehicleName(v)}</option>)}</select>
    </Field>
  );
}

/**
 * Every make and model NHTSA lists (commons VehicleMakes/VehicleModels, vPIC, public domain;
 * core/lists/vehicles.json from scripts/standard-lists.mjs), loaded the first time the form opens.
 * @typedef {[string, [string, string][]][]} MakeList
 * @type {Promise<MakeList> | null}
 */
let makeList = null;
const loadMakes = () => (makeList ??= import('../../core/lists/vehicles.json').then((m) => /** @type {MakeList} */ (/** @type {unknown} */ (m.default))).catch(() => { makeList = null; return []; }));
const same = (/** @type {string} */ a, /** @type {string} */ b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** @param {{ open: boolean, vehicle: Vehicle | null, onClose: () => void }} props */
function VehicleForm({ open, vehicle, onClose }) {
  const names = /** @type {{ key: string, make: string, model: string, type: string }[]} */ (useQuery('vehicles.names').result.value ?? []);
  const [year, setYear] = useState(vehicle?.year ? String(vehicle.year) : '');
  const [make, setMake] = useState(vehicle?.make ?? '');
  const [model, setModel] = useState(vehicle?.model ?? '');
  const [type, setType] = useState(vehicle?.type ?? 'Car');
  const [trim, setTrim] = useState(vehicle?.trim ?? '');
  const [nickname, setNickname] = useState(vehicle?.nickname ?? '');
  const [fuel, setFuel] = useState(vehicle?.fuel ?? 'Gasoline');
  const [plate, setPlate] = useState(vehicle?.plate ?? '');
  const [status, setStatus] = useState(vehicle?.status ?? 'Active');
  const [mileage, setMileage] = useState('');
  const [starters, setStarters] = useState(/** @type {string[]} */ ([]));
  const [vin, setVin] = useState('');
  const [vinSaid, setVinSaid] = useState(/** @type {{ busy?: boolean, text: string, bad?: boolean }} */ ({ text: '' }));
  const [list, setList] = useState(/** @type {MakeList} */ ([]));
  useEffect(() => { if (open) loadMakes().then(setList); }, [open]);
  // Your own makes first, then NHTSA's that match what's typed (after two letters).
  const own = [...new Set(names.map((n) => n.make))];
  const makes = [...own, ...closest(list.map(([m]) => /** @type {const} */ ([m, ''])), make).map(([m]) => m).filter((m) => !own.some((o) => same(o, m)))];
  const listed = list.find(([m]) => same(m, make))?.[1] ?? [];
  const ownModels = names.filter((n) => cars.makeKey(n.make) === cars.makeKey(make)).map((n) => n.model);
  const models = [...ownModels.map((m) => /** @type {[string, string]} */ ([m, ''])), ...listed.filter(([m]) => !ownModels.some((o) => same(o, m)))];
  // Picking one of NHTSA's models sets its kind (car, SUV, truck, motorcycle).
  const pickModel = (/** @type {string} */ m) => { setModel(m); const hit = listed.find(([x]) => same(x, m)); if (hit && cars.VEHICLE_TYPES.includes(/** @type {any} */ (hit[1]))) setType(hit[1]); };
  // A VIN fills the form in from NHTSA's decoder (app/vin.js); the VIN isn't kept.
  const fromVin = async () => {
    const clean = cleanVin(vin);
    if (!clean) { setVinSaid({ text: t('frame.vehicles.vinBad'), bad: true }); return; }
    setVinSaid({ busy: true, text: t('frame.vehicles.vinLooking') });
    try {
      const got = await decodeVin(clean);
      if (!got) { setVinSaid({ text: t('frame.vehicles.vinNone'), bad: true }); return; }
      if (got.year) setYear(String(got.year));
      setMake(got.make); setModel(got.model);
      if (got.trim) setTrim(got.trim);
      if (got.type) setType(got.type);
      if (got.fuel) setFuel(got.fuel);
      setVinSaid({ text: t('frame.vehicles.vinFound', { name: [got.year, got.make, got.model, got.trim].filter(Boolean).join(' ') }) });
    } catch { setVinSaid({ text: t('frame.vehicles.vinFailed'), bad: true }); }
  };
  const save = () => {
    const mk = { name: make, exists: names.some((n) => cars.makeKey(n.make) === cars.makeKey(make)) };
    const md = { name: model, exists: names.some((n) => n.key === cars.modelKey(make, model)), type };
    const v = { year: year ? Number(year) : null, make: mk, model: md, trim, nickname, fuel, plate, status };
    const now = Date.now();
    if (vehicle) library.change(cars.editVehicle(vehicle.key, v, now));
    else library.change(cars.addVehicle({ ...v, mileage: mileage ? Number(mileage) : null, reminders: starters }, now, today()).changes);
    say(t(vehicle ? 'frame.vehicles.saved' : 'frame.vehicles.added', { name: nickname.trim() || [year, make.trim(), model.trim()].filter(Boolean).join(' ') }));
    onClose();
  };
  const reset = () => { setYear(''); setMake(''); setModel(''); setTrim(''); setNickname(''); setPlate(''); setMileage(''); setStarters([]); setVin(''); setVinSaid({ text: '' }); };
  const toggle = (/** @type {string} */ x, /** @type {boolean} */ on) => setStarters(on ? [...starters, x] : starters.filter((s) => s !== x));
  return (
    <FormSheet open={open} onClose={onClose} id={vehicle ? `fr-vehicle-${vehicle.key}` : 'fr-vehicleform'} title={vehicle ? t('frame.vehicles.changeTitle', { name: vehicleName(vehicle) }) : t('frame.vehicles.add')}
      onSubmit={save} onClear={reset} submit={t(vehicle ? 'frame.vehicles.save' : 'frame.vehicles.addIt')} canSubmit={!!make.trim() && !!model.trim()}>
      {!vehicle && (
        <Field label={t('frame.vehicles.vin')} hint={t('frame.vehicles.vinHelp')} wide>
          <span class="fr-vehicles__vin">
            <input class="fr-input" type="text" value={vin} maxLength={20} autoComplete="off" autoCapitalize="characters" spellcheck={false}
              onInput={(e) => setVin(val(e))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); fromVin(); } }} />
            <button type="button" class="fr-btn" disabled={!vin.trim() || !!vinSaid.busy} onClick={fromVin}><Icon name="search" />{t('frame.vehicles.vinGo')}</button>
          </span>
        </Field>
      )}
      {!vehicle && <p class={`fr-hint fr-vehicles__vinsaid${vinSaid.bad ? ' fr-records__error' : ''}`} role="status">{vinSaid.text}</p>}
      <Field label={t('frame.vehicles.year')}><input class="fr-input" type="number" inputMode="numeric" min="1885" max="2100" value={year} onInput={(e) => setYear(val(e))} /></Field>
      <Field label={t('frame.vehicles.make')}>
        <input class="fr-input" type="text" value={make} maxLength={100} required autoComplete="off" list="fr-makes" placeholder="Honda" onInput={(e) => setMake(val(e))} />
        <datalist id="fr-makes">{makes.map((m) => <option key={m} value={m} />)}</datalist>
      </Field>
      <Field label={t('frame.vehicles.model')}>
        <input class="fr-input" type="text" value={model} maxLength={100} required autoComplete="off" list="fr-models" placeholder="CR-V" onInput={(e) => pickModel(val(e))} />
        <datalist id="fr-models">{models.map(([m, kind]) => <option key={m} value={m} label={kind ? t(`frame.vehicles.vtype.${kind}`) : undefined} />)}</datalist>
      </Field>
      <Field label={t('frame.vehicles.trim')}><input class="fr-input" type="text" value={trim} maxLength={100} autoComplete="off" placeholder="EX" onInput={(e) => setTrim(val(e))} /></Field>
      <Field label={t('frame.vehicles.kind')}>
        <select class="fr-select" value={type} onChange={(e) => setType(val(e))}>{cars.VEHICLE_TYPES.map((x) => <option key={x} value={x}>{t(`frame.vehicles.vtype.${x}`)}</option>)}</select>
      </Field>
      <Field label={t('frame.vehicles.fuel')}>
        <select class="fr-select" value={fuel} onChange={(e) => setFuel(val(e))}>{cars.FUEL_TYPES.map((x) => <option key={x} value={x}>{t(`frame.vehicles.fueltype.${x}`)}</option>)}</select>
      </Field>
      <Field label={t('frame.vehicles.nickname')}><input class="fr-input" type="text" value={nickname} maxLength={100} autoComplete="off" placeholder={t('frame.vehicles.nicknamePlaceholder')} onInput={(e) => setNickname(val(e))} /></Field>
      <Field label={t('frame.vehicles.plate')} hint={t('frame.vehicles.plateHelp')}><input class="fr-input" type="text" value={plate} maxLength={12} autoComplete="off" onInput={(e) => setPlate(val(e))} /></Field>
      {vehicle ? (
        <Field label={t('frame.vehicles.statusLabel')}>
          <select class="fr-select" value={status} onChange={(e) => setStatus(val(e))}>{cars.STATUSES.map((x) => <option key={x} value={x}>{t(`frame.vehicles.status.${x}`)}</option>)}</select>
        </Field>
      ) : (
        <>
          <Field label={t('frame.vehicles.mileageNowShort')}><input class="fr-input" type="number" inputMode="numeric" min="0" step="1" value={mileage} onInput={(e) => setMileage(val(e))} /></Field>
          <fieldset class="fr-vehicles__starters">
            <legend>{t('frame.vehicles.starters')}</legend>
            {cars.STARTER_REMINDERS.filter((r) => !(r.fuel && fuel === 'Electric')).map((r) => (
              <label key={r.type} class="fr-check"><input type="checkbox" checked={starters.includes(r.type)} onChange={(e) => toggle(r.type, checked(e))} /> {t(`frame.vehicles.type.${r.type}`)}, {everyWords(r).toLowerCase()}</label>
            ))}
            <p class="fr-hint">{t('frame.vehicles.startersHelp')}</p>
          </fieldset>
        </>
      )}
    </FormSheet>
  );
}

/** @param {{ open: boolean, vehicles: Vehicle[], reminders: Reminder[], type: string | null, onClose: () => void }} props */
function ServiceForm({ open, vehicles, reminders, type: start, onClose }) {
  const [vehicleKey, setVehicleKey] = useState(vehicles[0]?.key ?? '');
  const v = vehicles.find((x) => x.key === vehicleKey) ?? vehicles[0];
  const [type, setType] = useState(start ?? 'Oil Change');
  const [date, setDate] = useState(today());
  const [odometer, setOdometer] = useState(v?.mileage !== null && v?.mileage !== undefined ? String(v.mileage) : '');
  const [about, setAbout] = useState('');
  const [cost, setCost] = useState('');
  const reset = () => { setAbout(''); setCost(''); setDate(today()); };
  const save = () => {
    const reminder = reminders.some((r) => r.vehicleKey === v.key && r.type === type);
    library.change(cars.logService({ vehicleKey: v.key, date, odometer: odometer ? Number(odometer) : null, type, description: about, cost: cost ? Number(cost) : null, reminder }, Date.now()).changes);
    say(t('frame.vehicles.serviceLogged', { what: t(`frame.vehicles.type.${type}`), name: vehicleName(v) }));
    onClose();
  };
  return (
    <FormSheet open={open} onClose={onClose} id="fr-serviceform" title={t('frame.vehicles.logService')} onSubmit={save} onClear={reset} submit={t('frame.vehicles.logIt')} canSubmit={!!v && /^\d{4}-\d{2}-\d{2}$/.test(date)}>
      <WhichVehicle vehicles={vehicles} value={vehicleKey} onChange={setVehicleKey} />
      <Field label={t('frame.vehicles.what')}>
        <select class="fr-select" value={type} onChange={(e) => setType(val(e))}>{cars.SERVICE_TYPES.map((x) => <option key={x} value={x}>{t(`frame.vehicles.type.${x}`)}</option>)}</select>
      </Field>
      <Field label={t('frame.vehicles.when')}><input class="fr-input" type="date" value={date} max={today()} required onInput={(e) => setDate(val(e))} /></Field>
      <Field label={t('frame.vehicles.odometer')}><input class="fr-input" type="number" inputMode="numeric" min="0" step="1" value={odometer} onInput={(e) => setOdometer(val(e))} /></Field>
      <Field label={t('frame.vehicles.cost')}><input class="fr-input" type="number" inputMode="decimal" min="0" step="0.01" value={cost} onInput={(e) => setCost(val(e))} /></Field>
      <Field label={t('frame.vehicles.details')} wide><input class="fr-input" type="text" value={about} maxLength={2000} autoComplete="off" placeholder={t('frame.vehicles.detailsPlaceholder')} onInput={(e) => setAbout(val(e))} /></Field>
    </FormSheet>
  );
}

/** @param {{ open: boolean, vehicles: Vehicle[], onClose: () => void }} props */
function FuelForm({ open, vehicles, onClose }) {
  const [vehicleKey, setVehicleKey] = useState(vehicles[0]?.key ?? '');
  const v = vehicles.find((x) => x.key === vehicleKey) ?? vehicles[0];
  const electric = v?.fuel === 'Electric';
  const [date, setDate] = useState(today());
  const [odometer, setOdometer] = useState('');
  const [units, setUnits] = useState('');
  const [total, setTotal] = useState('');
  const [full, setFull] = useState(true);
  const reset = () => { setOdometer(''); setUnits(''); setTotal(''); setFull(true); setDate(today()); };
  const save = () => {
    const at = date === today() ? Date.now() : new Date(`${date}T12:00:00`).getTime();
    const u = units ? Number(units) : null;
    library.change(cars.logFuel({ vehicleKey: v.key, at, odometer: odometer ? Number(odometer) : null, gallons: electric ? null : u, kwh: electric ? u : null, total: total ? Number(total) : null, full }, Date.now()).changes);
    say(t('frame.vehicles.fuelLogged', { name: vehicleName(v) }));
    onClose();
  };
  return (
    <FormSheet open={open} onClose={onClose} id="fr-fuelform" title={t(electric ? 'frame.vehicles.logCharge' : 'frame.vehicles.logFuel')} onSubmit={save} onClear={reset} submit={t('frame.vehicles.logIt')}
      canSubmit={!!v && /^\d{4}-\d{2}-\d{2}$/.test(date) && (!!units || !!total)}>
      <WhichVehicle vehicles={vehicles} value={vehicleKey} onChange={setVehicleKey} />
      <Field label={t('frame.vehicles.when')}><input class="fr-input" type="date" value={date} max={today()} required onInput={(e) => setDate(val(e))} /></Field>
      <Field label={t('frame.vehicles.odometer')} hint={t('frame.vehicles.odometerHelp')}><input class="fr-input" type="number" inputMode="numeric" min="0" step="1" value={odometer} onInput={(e) => setOdometer(val(e))} /></Field>
      <Field label={t(electric ? 'frame.vehicles.kwh' : 'frame.vehicles.gallonsLabel')}><input class="fr-input" type="number" inputMode="decimal" min="0" step="0.001" value={units} onInput={(e) => setUnits(val(e))} /></Field>
      <Field label={t('frame.vehicles.total')}><input class="fr-input" type="number" inputMode="decimal" min="0" step="0.01" value={total} onInput={(e) => setTotal(val(e))} /></Field>
      <label class="fr-check"><input type="checkbox" checked={full} onChange={(e) => setFull(checked(e))} /> {t(electric ? 'frame.vehicles.fullCharge' : 'frame.vehicles.fullTank')}</label>
    </FormSheet>
  );
}

/** @param {{ open: boolean, v: Vehicle, onClose: () => void }} props */
function RegistrationForm({ open, v, onClose }) {
  const [expires, setExpires] = useState('');
  const [url, setUrl] = useState(v.regUrl ?? '');
  const [cost, setCost] = useState('');
  const reset = () => { setExpires(''); setCost(''); };
  const save = () => {
    // A renewal is a new row, so the old dates stay as history.
    library.change(cars.setRegistration({ vehicleKey: v.key, expires, url, cost: cost ? Number(cost) : null }, Date.now()).changes);
    say(t('frame.vehicles.regSaved', { name: vehicleName(v), date: shortDate(expires) }));
    onClose();
  };
  return (
    <FormSheet open={open} onClose={onClose} id={`fr-reg-${v.key}`} title={t('frame.vehicles.regTitle', { name: vehicleName(v) })} onSubmit={save} onClear={reset} submit={t('frame.vehicles.save')} canSubmit={/^\d{4}-\d{2}-\d{2}$/.test(expires)}>
      <Field label={t('frame.vehicles.regExpiresLabel')}><input class="fr-input" type="date" value={expires} required onInput={(e) => setExpires(val(e))} /></Field>
      <Field label={t('frame.vehicles.cost')}><input class="fr-input" type="number" inputMode="decimal" min="0" step="0.01" value={cost} onInput={(e) => setCost(val(e))} /></Field>
      <Field label={t('frame.vehicles.regUrl')} wide hint={t('frame.vehicles.regUrlHelp')}><input class="fr-input" type="url" value={url} placeholder="https://" onInput={(e) => setUrl(val(e))} /></Field>
    </FormSheet>
  );
}

/** @param {{ open: boolean, v: Vehicle, have: string[], onClose: () => void }} props */
function ReminderForm({ open, v, have, onClose }) {
  const [type, setType] = useState('Oil Change');
  const [miles, setMiles] = useState('');
  const [months, setMonths] = useState('');
  const reset = () => { setMiles(''); setMonths(''); };
  const save = () => {
    library.change(cars.setReminder(v.key, type, { miles: miles ? Number(miles) : null, months: months ? Number(months) : null }, Date.now(), have.includes(type)));
    say(t('frame.vehicles.reminderSaved', { what: t(`frame.vehicles.type.${type}`) }));
    onClose();
  };
  return (
    <FormSheet open={open} onClose={onClose} id={`fr-reminder-${v.key}`} title={t('frame.vehicles.addReminder')} onSubmit={save} onClear={reset} submit={t('frame.vehicles.save')} canSubmit={!!miles || !!months}>
      <Field label={t('frame.vehicles.what')}>
        <select class="fr-select" value={type} onChange={(e) => setType(val(e))}>{cars.SERVICE_TYPES.map((x) => <option key={x} value={x}>{t(`frame.vehicles.type.${x}`)}</option>)}</select>
      </Field>
      <Field label={t('frame.vehicles.everyMilesLabel')}><input class="fr-input" type="number" inputMode="numeric" min="1" step="500" value={miles} onInput={(e) => setMiles(val(e))} /></Field>
      <Field label={t('frame.vehicles.everyMonthsLabel')} hint={t('frame.vehicles.reminderHelp')}><input class="fr-input" type="number" inputMode="numeric" min="1" max="600" step="1" value={months} onInput={(e) => setMonths(val(e))} /></Field>
    </FormSheet>
  );
}
