// Public holidays (7.8; Settings, Sections, Events): a country's public holidays as whole
// days in Events, worked out on the device, no service asked. The United States' federal
// holidays for now (5 U.S.C. 6103), on their own dates; a holiday on a weekend is
// observed on the nearest weekday, which the name says. Pure.

/** The countries there are rules for, as Settings lists them. */
export const COUNTRIES = /** @type {const} */ (['US']);

const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');
/** YYYY-MM-DD. @param {number} y @param {number} m 1-12 @param {number} d */
const day = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
/** The nth weekday of a month (n = -1 for the last). @param {number} y @param {number} m 1-12 @param {number} weekday 0 Sunday @param {number} n */
function nth(y, m, weekday, n) {
  if (n > 0) {
    const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    return 1 + ((weekday - first + 7) % 7) + (n - 1) * 7;
  }
  const last = new Date(Date.UTC(y, m, 0));
  return last.getUTCDate() - ((last.getUTCDay() - weekday + 7) % 7);
}

/**
 * A year's federal holidays in the United States, in date order.
 * @param {number} y
 * @returns {{ day: string, name: string, observed: string | null }[]}
 */
export function holidaysUS(y) {
  const fixed = (/** @type {number} */ m, /** @type {number} */ d, /** @type {string} */ name) => {
    const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    // On a Saturday it's observed the Friday before; on a Sunday, the Monday after.
    const off = w === 6 ? -1 : w === 0 ? 1 : 0;
    const o = off ? new Date(Date.UTC(y, m - 1, d + off)) : null;
    return { day: day(y, m, d), name, observed: o ? day(o.getUTCFullYear(), o.getUTCMonth() + 1, o.getUTCDate()) : null };
  };
  const moving = (/** @type {number} */ m, /** @type {number} */ weekday, /** @type {number} */ n, /** @type {string} */ name) => ({ day: day(y, m, nth(y, m, weekday, n)), name, observed: null });
  return [
    fixed(1, 1, "New Year's Day"),
    moving(1, 1, 3, 'Martin Luther King Jr. Day'),
    moving(2, 1, 3, "Washington's Birthday (Presidents' Day)"),
    moving(5, 1, -1, 'Memorial Day'),
    fixed(6, 19, 'Juneteenth'),
    fixed(7, 4, 'Independence Day'),
    moving(9, 1, 1, 'Labor Day'),
    moving(10, 1, 2, "Columbus Day / Indigenous Peoples' Day"),
    fixed(11, 11, 'Veterans Day'),
    moving(11, 4, 4, 'Thanksgiving Day'),
    fixed(12, 25, 'Christmas Day'),
  ];
}

/** A country's holidays from one day to another, both YYYY-MM-DD, across years. @param {string} country @param {string} from @param {string} to */
export function holidaysBetween(country, from, to) {
  if (country !== 'US') return [];
  const out = [];
  for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y += 1) for (const h of holidaysUS(y)) if (h.day >= from && h.day <= to) out.push(h);
  return out;
}
