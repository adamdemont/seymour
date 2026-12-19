// A vehicle's year, make, model, trim, kind and fuel from its VIN (Car care, December 16),
// from the National Highway Traffic Safety Administration's free vPIC decoder, asked from this
// device with only the VIN. The VIN itself isn't kept: it fills the form in, and that's all.

/** A VIN as typed, cleaned up: 17 letters and digits, never I, O or Q. @param {string} s */
export function cleanVin(s) {
  const v = String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^[A-HJ-NPR-Z0-9]{17}$/.test(v) ? v : null;
}

/** "HONDA" as Honda, "MERCEDES-BENZ" as Mercedes-Benz; short ones (BMW, GMC) stay. @param {string} s */
const named = (s) => s.trim().split(/\s+/).map((w) => (w.length <= 3 ? w : w.toLowerCase().replace(/(^|-)([a-z])/g, (_, a, b) => a + b.toUpperCase()))).join(' ');

/** @param {any} r */
function typeOf(r) {
  const body = String(r.BodyClass ?? ''), kind = String(r.VehicleType ?? '');
  if (/motorcycle/i.test(kind)) return 'Motorcycle';
  if (/trailer/i.test(kind)) return 'Trailer';
  if (/pickup/i.test(body)) return 'Truck';
  if (/minivan|\bvan\b/i.test(body)) return 'Van';
  if (/^truck/i.test(kind)) return 'Truck';
  if (/sport utility|SUV|crossover/i.test(body)) return 'SUV';
  if (/motorhome|recreational/i.test(body)) return 'RV';
  if (/off-road|ATV/i.test(body)) return 'ATV';
  if (/passenger car/i.test(kind) || /sedan|coupe|hatchback|convertible|wagon/i.test(body)) return 'Car';
  return null;
}

/** @param {any} r */
function fuelOf(r) {
  const level = String(r.ElectrificationLevel ?? ''), first = String(r.FuelTypePrimary ?? '');
  if (/^PHEV|plug-in/i.test(level)) return 'Plug-in Hybrid';
  if (/^BEV/i.test(level) || /^electric/i.test(first)) return 'Electric';
  if (/^(HEV|MHEV)|hybrid/i.test(level)) return 'Hybrid';
  if (/diesel/i.test(first)) return 'Diesel';
  if (/hydrogen|fuel cell/i.test(first)) return 'Hydrogen';
  if (/gasoline|flexible/i.test(first)) return 'Gasoline';
  return null;
}

/**
 * What vPIC's DecodeVinValues answer says, or null when it found no make and model.
 * @param {any} body @returns {{ year: number | null, make: string, model: string, trim: string | null, type: string | null, fuel: string | null } | null}
 */
export function vehicleOf(body) {
  const r = Array.isArray(body?.Results) ? body.Results[0] : null;
  if (!r || !String(r.Make ?? '').trim() || !String(r.Model ?? '').trim()) return null;
  const y = Number(r.ModelYear);
  return {
    year: Number.isInteger(y) && y >= 1885 && y <= 2100 ? y : null,
    make: named(String(r.Make)).slice(0, 100),
    model: String(r.Model).trim().slice(0, 100),
    trim: String(r.Trim ?? '').trim().slice(0, 100) || null,
    type: typeOf(r),
    fuel: fuelOf(r),
  };
}

/** Decode a VIN. Throws when vPIC can't be reached. @param {string} vin a cleanVin @param {AbortSignal} [signal] */
export async function decodeVin(vin, signal) {
  const r = await fetch(`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${encodeURIComponent(vin)}?format=json`, { credentials: 'omit', referrerPolicy: 'no-referrer', signal });
  if (!r.ok) throw new Error(`vpic ${r.status}`);
  return vehicleOf(await r.json());
}
