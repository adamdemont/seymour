// Official data often comes in capitals: "STEERING:LINKAGES", "ACME FAMILY CLINIC". This puts it in ordinary letters. No drawing here.
const KEEP = new Set('ABS LED LCD LPG CNG USB GPS EPA FDA SUV RV ATV UTV US USA NY VIN HVAC AC DC EV ID TV II III IV LLC PLLC PC MD DO DDS DMD RN NP VA UHS SUNY CUNY YMCA YWCA JFK BMW GMC NHTSA CPSC USDA'.split(' '));
const SMALL = new Set('a an and as at but by for from in into of on or the to with'.split(' '));
const words = (x) => x.match(/[A-Z]{4,}/g)?.length ?? 0;
/** Is this all in capitals? One word of four letters may be a brand or a code, so it takes two, or one longer than six. */
export const shouted = (x) => typeof x === 'string' && !/[a-z]/.test(x) && (words(x) > 1 || /[A-Z]{7,}/.test(x)) && !/\d[A-Z]|[A-Z]\d|_/.test(x);
const low = (x) => x.replace(/[A-Z][A-Z'\u2019]*/g, (w) => (KEEP.has(w) ? w : w.toLowerCase()));
/** A sentence or a part's name: "STEERING:LINKAGES" is "Steering, linkages". */
export const plainCase = (x) => { if (!shouted(x)) return x; const y = low(x.replace(/\s*:\s*(?=[A-Z])/g, ', ')); return y.replace(/(^|[.!?]\s+)([a-z])/g, (m, a, b) => a + b.toUpperCase()); };
/** A name or a street: "ACME FAMILY CLINIC" is "Acme Family Clinic". */
export const nameCase = (x) => (shouted(x) ? low(x).replace(/(^|[\s(/-])([a-z][a-z'\u2019]*)/g, (m, a, b) => (a === ' ' && SMALL.has(b) ? m : a + b[0].toUpperCase() + b.slice(1))) : x);
/** What was recalled, in the middle of a sentence: "steering", "canned stew", "Voice box Talky Tina". */
export const recalled = (x) => { const x0 = String(x ?? '').trim(); const y = (/^[A-Z]{5,}$/.test(x0) && !KEEP.has(x0) ? x0[0] + x0.slice(1).toLowerCase() : plainCase(x0)).replace(/[.:]+$/, ''); return / /.test(y) || /^(Steering|Brakes|Airbags|Tires|Engine|Seats|Wheels|Suspension|Structure|Visibility|Wipers|Lighting)/.test(y) ? (/^[A-Z][a-z]/.test(y) && !/[A-Z]/.test(y.slice(1)) ? y[0].toLowerCase() + y.slice(1) : y) : y; };
