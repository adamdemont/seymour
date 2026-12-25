// Vehicles, from the government: crash stars and owner complaints (NHTSA), gas mileage (FuelEconomy.gov), what a VIN says (NHTSA's vPIC), and charging stations (the Energy Department).
import { today } from '../core/dates.js';
import { carOf } from './recalls.js';
import { ratingOf, vinCheck } from '../modules/cars.js';
import { https, num, str } from './keep.js';
import { NoAnswer } from './net.js';

const enc = encodeURIComponent; const list = (x) => (Array.isArray(x) ? x : x ? [x] : []); const flat = (x) => String(x ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''); const many = (n, w, p = `${w}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? w : p}`;
const cap = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1).toLowerCase() : t);
/** No entry for a car is an answer, not a failure. */
const orNone = async (p, none = null) => { try { return await p; } catch (e) { if (e instanceof NoAnswer && e.kind === 'none') return none; throw e; } };
/** What was typed ("2015 Honda Fit", or a year and a name), else the first car of yours or one you looked at that has nothing saved. */
export function carAsked(v, s, done = (r) => !!r?.CheckedDate) {
  const said = [v.year, v.model ?? v.name].filter(Boolean).join(' '); if (v.model || v.name) { const c = carOf(s, { MakeModelText: said, ModelYear: Number(v.year) || null }); return c?.make && c.model ? c : null; }
  const l = [...s.where('Vehicles', { Status: 'Active' }), ...s.where('VehicleCandidates', (c) => !['Bought', 'Ruled out', 'Sold to someone else'].includes(c.Status))].filter((x) => !done(ratingOf(s, x))).map((x) => carOf(s, x)).filter((c) => c?.make && c.model); return l[0] ?? null;
}
const name = (c) => `${c.year} ${c.make} ${c.model}`; const keyOf = (c) => `car:${c.year}:${flat(c.make)}:${flat(c.model)}`;
/** The row these facts go in: the one already kept for this car, or a new one. */
const rowKey = (s, c) => ratingOf(s, { ModelYear: c.year, MakeModelText: `${c.make} ${c.model}` })?.Key ?? keyOf(c);
const askFor = (done) => (v, s) => { const c = carAsked(v, s, done); return c ? { key: `${keyOf(c)}`, car: c } : v.model || v.name ? { say: 'Type the year, the make and the model, such as 2015 Honda Fit.' } : { say: 'Every car here is checked. Type another year, make and model.' }; };
const RATED = { Standard: 'Standard', Optional: 'Costs extra', No: 'No' }; const star = (x) => { const n = num(x); return n >= 1 && n <= 5 ? n : null; };
/** Complaints by part, most first. One complaint can name several parts. */
export function byPart(results) {
  const m = new Map(); for (const r of results) for (const p of new Set(String(r.components ?? '').split(',').map((x) => x.split(':')[0].trim()).filter(Boolean))) { const x = m.get(p) ?? { n: 0, crash: 0 }; x.n++; if (r.crash === true || r.crash === 'Yes' || r.crash === 'Y') x.crash++; m.set(p, x); } return [...m].map(([p, x]) => ({ part: cap(p).slice(0, 80), ...x })).sort((a, b) => b.n - a.n).slice(0, 5);
}

const safety = {
  id: 'car-safety', service: 'nhtsa', label: 'Check the crash stars and complaints', sends: 'only the year, make and model.', tools: ['G06/crash-facts', 'G06/compare'], ask: askFor(),
  async get(net, { car: c }) {
    const base = 'https://api.nhtsa.gov'; const found = await orNone(net.json('nhtsa', `Crash ratings for a ${name(c)}`, `${base}/SafetyRatings/modelyear/${c.year}/make/${enc(c.make)}/model/${enc(c.model)}`)); const first = list(found?.Results).find((x) => num(x.VehicleId)); const one = first ? await orNone(net.json('nhtsa', `Crash stars for a ${name(c)}`, `${base}/SafetyRatings/VehicleId/${num(first.VehicleId)}`)) : null;
    const said = await orNone(net.json('nhtsa', `Owner complaints about a ${name(c)}`, `${base}/complaints/complaintsByVehicle?make=${enc(c.make)}&model=${enc(c.model)}&modelYear=${c.year}`)); return { stars: list(one?.Results)[0] ?? null, versions: list(found?.Results).map((x) => str(x.VehicleDescription, 80)).filter(Boolean), complaints: said ? list(said.results ?? said.Results) : null, count: num(said?.count ?? said?.Count) };
  },
  keep(s, { car: c }, a, w) {
    if (!a.stars && !a.complaints?.length) return; const r = a.stars; const overall = star(r?.OverallRating); const old = ratingOf(s, { ModelYear: c.year, MakeModelText: `${c.make} ${c.model}` }); const pct = num(r?.RolloverPossibility);
    const row = w.put('VehicleRatings', rowKey(s, c), { ModelText: old?.ModelText ?? `${c.make} ${c.model}`, ModelYear: c.year, WasTested: !!(overall || star(r?.OverallFrontCrashRating) || star(r?.RolloverRating)), OverallStars: overall, FrontStars: star(r?.OverallFrontCrashRating), SideStars: star(r?.OverallSideCrashRating), RolloverStars: star(r?.RolloverRating), RolloverPercent: pct === null || pct <= 0 ? null : Math.round((pct <= 1 ? pct * 100 : pct) * 100) / 100, HasForwardWarning: RATED[r?.NHTSAForwardCollisionWarning] ?? null, HasAutoBraking: RATED[r?.NHTSACrashImminentBraking ?? r?.NHTSADynamicBrakeSupport] ?? null, ComplaintCount: a.count ?? a.complaints?.length ?? num(r?.ComplaintsCount), RecallCount: num(r?.RecallsCount), SourceName: 'NHTSA', SourceURL: 'https://www.nhtsa.gov/ratings', CheckedDate: today() });
    const l = byPart(a.complaints ?? []); const keep = new Set(l.map((p) => `${row.Key}:${flat(p.part)}`)); for (const p of l) w.put('VehicleComplaintParts', `${row.Key}:${flat(p.part)}`, { VehicleRatingID: row.ID, PartText: p.part, ComplaintCount: p.n, CrashCount: p.crash }); w.sweep('VehicleComplaintParts', (x) => x.VehicleRatingID === row.ID && x.Key.startsWith(`${row.Key}:`), keep);
  },
  show(a, s, { car: c }) {
    const r = a.stars; const o = star(r?.OverallRating); const parts = byPart(a.complaints ?? []); const got = r || a.complaints?.length; return { headline: got ? `${name(c)}: ${o ? `${o} of 5 stars overall` : 'no overall crash rating'}` : `NHTSA has nothing for a ${name(c)}. Check the spelling of the model.`,
      lines: got ? [...(r?.VehicleDescription ? [{ label: 'The version rated', value: str(r.VehicleDescription, 80), note: a.versions.length > 1 ? `NHTSA lists ${a.versions.length} versions. The stars can differ.` : '' }] : []), ...(a.complaints ? [{ label: 'Complaints from owners', value: (a.count ?? a.complaints.length).toLocaleString('en-US'), note: 'A car that sold well gets more of them. NHTSA has not checked each one.' }] : []), ...parts.slice(0, 3).map((p) => ({ label: p.part, value: many(p.n, 'complaint'), note: p.crash ? `${many(p.crash, 'crash', 'crashes')} reported` : '' }))] : [], credit: 'From the National Highway Traffic Safety Administration.' };
  },
};

const FUEL = [[/plug-in|regular gas(oline)? (and|or) electricity|premium (and|or) electricity/i, 'Plug-in hybrid'], [/^electricity/i, 'Electric'], [/diesel/i, 'Diesel'], [/hydrogen/i, 'Hydrogen'], [/gas|regular|premium|midgrade/i, 'Gasoline']]; const fuelOf = (e) => (e.atvType === 'Hybrid' ? 'Hybrid' : FUEL.find(([re]) => re.test(`${e.atvType === 'Plug-in Hybrid' ? 'plug-in ' : ''}${e.fuelType ?? e.fuelType1 ?? ''}`))?.[1] ?? null);
const menu = (a) => list(a?.menuItem).map((x) => ({ text: str(x?.text, 120), value: str(String(x?.value ?? ''), 120) })).filter((x) => x.text && x.value);
const mileage = {
  id: 'car-mileage', service: 'fueleconomy', label: 'Get the miles per gallon', sends: 'only the year, make and model.', tools: ['G06/crash-facts', 'G06/compare'], ask: askFor((r) => !!r?.FederalVehicleID),
  async get(net, { car: c }) {
    const base = 'https://www.fueleconomy.gov/ws/rest/vehicle'; const models = menu(await orNone(net.json('fueleconomy', `Models of a ${c.year} ${c.make}`, `${base}/menu/model?year=${c.year}&make=${enc(c.make)}`))); const want = flat(c.model); const near = models.find((m) => flat(m.value) === want) ?? models.filter((m) => flat(m.value).startsWith(want)).sort((a, b) => a.value.length - b.value.length)[0] ?? models.filter((m) => want.startsWith(flat(m.value))).sort((a, b) => b.value.length - a.value.length)[0]; if (!near) return { models };
    const options = menu(await orNone(net.json('fueleconomy', `Engines of a ${c.year} ${c.make} ${near.value}`, `${base}/menu/options?year=${c.year}&make=${enc(c.make)}&model=${enc(near.value)}`))); const id = num(options[0]?.value); return { models, near: near.value, options, car: id ? await net.json('fueleconomy', `Mileage of a ${c.year} ${c.make} ${near.value}`, `${base}/${id}`) : null };
  },
  keep(s, { car: c }, a, w) {
    const e = a.car; const mpg = num(e?.comb08); if (!mpg) return; const old = ratingOf(s, { ModelYear: c.year, MakeModelText: `${c.make} ${c.model}` }); const range = num(e.range); w.put('VehicleRatings', rowKey(s, c), { ModelYear: c.year, ModelText: old?.ModelText ?? `${c.make} ${c.model}`, CityMPG: num(e.city08), HighwayMPG: num(e.highway08), CombinedMPG: mpg, YearlyFuelCost: num(e.fuelCost08), FuelType: fuelOf(e), RatedRangeMiles: range > 0 ? range : null, FederalVehicleID: str(String(e.id ?? ''), 12), SourceName: 'NHTSA and FuelEconomy.gov', ...(old?.CheckedDate ? {} : { SourceURL: 'https://www.fueleconomy.gov' }) }, { first: { WasTested: false } });
    for (const x of [...s.where('Vehicles', { ModelYear: c.year }), ...s.where('VehicleCandidates', { ModelYear: c.year })]) { const y = carOf(s, x); if (y && flat(y.make) === flat(c.make) && flat(y.model) === flat(c.model)) w.fill(s.byKey('Vehicles', x.Key) ? 'Vehicles' : 'VehicleCandidates', x, { RatedMPG: mpg }); }
  },
  show(a, s, { car: c }) {
    const e = a.car; const mpg = num(e?.comb08); if (!mpg) return { headline: `FuelEconomy.gov has no ${name(c)}.`, items: a.models.slice(0, 12).map((m) => ({ title: `${c.year} ${c.make} ${m.text}`, label: 'Use it', set: { year: c.year, model: `${c.make} ${m.value}` } })), none: 'It lists cars from 1984 on. Check the year and the make.' };
    return { headline: `${c.year} ${c.make} ${a.near}: ${mpg} miles a gallon`, lines: [{ label: 'City and highway', value: `${num(e.city08) ?? '?'} and ${num(e.highway08) ?? '?'}` }, ...(num(e.fuelCost08) ? [{ label: 'Fuel for a usual year', value: `$${num(e.fuelCost08).toLocaleString('en-US')}`, note: 'Their figure: 15,000 miles, 55% in the city' }] : []), { label: 'This engine', value: a.options[0].text, note: a.options.length > 1 ? `One of ${a.options.length} versions. Others: ${a.options.slice(1, 4).map((o) => o.text).join('; ')}.` : '' }], credit: 'From FuelEconomy.gov, the official U.S. government source for fuel economy information.' };
  },
};

const DRIVE = [[/4WD|4x4/i, 'Four'], [/AWD|all[- ]wheel/i, 'All'], [/FWD|front/i, 'Front'], [/RWD|rear/i, 'Rear']]; const GEAR = [[/CVT|continuously/i, 'CVT'], [/auto|dual-clutch/i, 'Automatic'], [/manual/i, 'Manual'], [/direct/i, 'Direct drive']]; const KIND = [[/motorcycle/i, 'Motorcycle'], [/truck/i, 'Truck'], [/trailer/i, 'Trailer'], [/multipurpose/i, 'SUV'], [/passenger car/i, 'Car']]; const pick = (l, x) => l.find(([re]) => re.test(x ?? ''))?.[1] ?? null;
/** What the VIN says, in our words. */
export function fromVin(r) {
  const make = str(r?.Make, 60); const model = str(r?.Model, 60); const liters = num(r?.DisplacementL); const cyl = num(r?.EngineCylinders); const fuel = str(r?.FuelTypePrimary, 60); const electric = str(r?.ElectrificationLevel, 80); const body = str(r?.BodyClass, 80); if (!make && !model) return null;
  return { year: num(r.ModelYear), make: make ? make.split(' ').map((w) => (w.length > 3 ? cap(w) : w)).join(' ') : null, model, trim: str([r.Trim, r.Series].find((x) => str(x)), 60), engine: str([liters ? `${Math.round(liters * 10) / 10} liter` : null, cyl ? `${cyl} cylinder` : null, num(r.EngineHP) ? `${Math.round(num(r.EngineHP))} horsepower` : null].filter(Boolean).join(', '), 120), drive: pick(DRIVE, r.DriveType), gear: pick(GEAR, r.TransmissionStyle), fuel: /PHEV|plug-in/i.test(electric ?? '') ? 'Plug-in hybrid' : /HEV|hybrid/i.test(electric ?? '') ? 'Hybrid' : /electric/i.test(fuel ?? '') ? 'Electric' : /diesel/i.test(fuel ?? '') ? 'Diesel' : /gas/i.test(fuel ?? '') ? 'Gasoline' : null, body: body?.replace(/\s*\/.*$/, '') ?? null, kind: /van/i.test(body ?? '') ? 'Van' : /pickup/i.test(body ?? '') ? 'Truck' : pick(KIND, r.VehicleType), built: str([r.PlantCity, r.PlantState, r.PlantCountry].filter((x) => str(x)).map(cap).join(', '), 120), problem: String(r.ErrorCode ?? '0').split(',')[0].trim() !== '0' ? str(String(r.ErrorText ?? '').replace(/^\d+\s*-\s*/, ''), 200) : null };
}
const EXAMPLE = '1M8GDM9AXKP042788';
const vin = {
  id: 'car-vin', service: 'nhtsa-vin', label: 'Read the engine and trim', sends: 'the VIN you typed, and nothing else.', tools: ['G06/vin'],
  ask: (v) => { const r = vinCheck(v.vin); return !r || r.bad ? { say: 'Type all 17 characters first.' } : { key: `${r.v}|${v.car ?? ''}`, vin: r.v, car: v.car ?? null }; },
  get: (net, x) => net.json('nhtsa-vin', x.vin === EXAMPLE ? 'What the example VIN says' : `What a VIN ending in ${x.vin.slice(-4)} says`, `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${x.vin}?format=json`),
  show(a, s, x) {
    const c = fromVin(list(a.Results)[0]); if (!c) return { headline: 'NHTSA does not know this VIN.', lines: [{ label: 'What to do', value: 'Check each character against the car', note: 'Older cars, and some built for other countries, are not in the list.' }] }; const mine = x.car ? s.get('Vehicles', x.car) : null; const title = [c.year, c.make, c.model, c.trim].filter(Boolean).join(' ');
    const got = { VIN: x.vin, ModelYear: c.year, MakeModelText: [c.make, c.model].filter(Boolean).join(' '), Trim: c.trim, EngineText: c.engine || null, DriveType: c.drive, Transmission: c.gear, FuelType: c.fuel, BodyText: c.body }; const empty = mine && Object.fromEntries(Object.entries(got).filter(([k, v]) => v && !mine[k]));
    return { headline: title, lines: [['Engine', c.engine], ['Drive', c.drive && `${c.drive === 'All' || c.drive === 'Four' ? `${c.drive}-wheel` : `${c.drive} wheels`}`], ['Transmission', c.gear], ['Fuel', c.fuel], ['Body', c.body], ['Built in', c.built], ['Something is off', c.problem]].filter(([, v]) => v).map(([label, value]) => ({ label, value })), items: mine ? (Object.keys(empty).length ? [{ title: `Fill in what is empty on ${s.title('Vehicles', mine)}`, sub: Object.keys(empty).length === 1 ? 'One detail. Nothing you typed is changed.' : `${Object.keys(empty).length} details. Nothing you typed is changed.`, rows: [{ table: 'Vehicles', id: mine.ID, set: empty }] }] : []) : [{ title: `Add this ${[c.make, c.model].filter(Boolean).join(' ')} to your vehicles`, label: 'Add', rows: [{ table: 'Vehicles', set: { ...Object.fromEntries(Object.entries(got).filter(([, v]) => v)), VehicleType: c.kind ?? 'Car', Status: 'Active', HeldAs: 'Own' } }] }], none: 'Everything the VIN says is already on the vehicle.', credit: 'From NHTSA’s vehicle product information catalog, which the makers fill in.' };
  },
};

const PLUG = { J1772: 'J1772', J1772COMBO: 'CCS', CHADEMO: 'CHAdeMO', TESLA: 'NACS', J3400: 'NACS', NEMA515: 'Wall outlet', NEMA520: 'Wall outlet', NEMA1450: 'Wall outlet' };
const chargers = {
  id: 'car-chargers', service: 'afdc', label: 'Find charging near home', sends: 'where your home place is, rounded to about a mile.', tools: ['G06/stations'],
  ask: (v, s) => { if (v.kind !== 'Charging') return null; const p = s.where('SavedPlaces', (x) => x.IsDefault && x.Latitude !== null)[0]; return p ? { key: `${p.Key}`, lat: Math.round(p.Latitude * 100) / 100, lon: Math.round(p.Longitude * 100) / 100, name: p.Name, plug: s.get('Vehicles', v.car)?.PlugType ?? null } : { say: 'Add your place under Weather first.' }; },
  get: (net, x) => net.keyed('afdc', `Charging stations near ${x.name}`, 'fuel', `/api/alt-fuel-stations/v1/nearest.json?fuel_type=ELEC&access=public&status=E&radius=25&limit=20&latitude=${x.lat}&longitude=${x.lon}`),
  show: (a, s, x) => { const l = list(a.fuel_stations); return { headline: l.length ? `${many(num(a.total_results) ?? l.length, 'station')} within 25 miles of ${x.name}` : null, items: l.slice(0, 20).map((r) => { const plugs = [...new Set(list(r.ev_connector_types).map((p) => PLUG[p]).filter(Boolean))]; const where = [r.street_address, r.city, r.state].map((q) => str(q, 80)).filter(Boolean).join(', '); return { title: str(r.station_name, 120) ?? 'Charging station', sub: [num(r.distance) !== null ? `${Math.round(num(r.distance) * 10) / 10} miles` : null, num(r.ev_dc_fast_num) ? `${num(r.ev_dc_fast_num)} fast` : null, num(r.ev_level2_evse_num) ? `${num(r.ev_level2_evse_num)} level 2` : null, plugs.join(', ')].filter(Boolean).join('. '), note: [where, str(r.access_days_time, 120), r.date_last_confirmed ? `Confirmed ${str(r.date_last_confirmed, 10)}` : null].filter(Boolean).join('. '), rows: [{ table: 'Establishments', set: { Name: str(r.station_name, 120) ?? 'Charging station', EstablishmentType: 'Gas or charging station', AddressText: where, Phone: str(r.station_phone, 40), HoursText: str(r.access_days_time, 200), Latitude: num(r.latitude), Longitude: num(r.longitude), WebsiteURL: https(r.ev_network_web) } }] }; }), none: 'No public station within 25 miles is on the list.', credit: 'From the Alternative Fuels Data Center, U.S. Department of Energy.' }; },
};
export const lookups = [safety, mileage, vin, chargers];
