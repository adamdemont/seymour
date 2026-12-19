// Sun and moon for a place (Local, December 16), worked out on the device: nothing is sent
// anywhere and nothing is stored. Sunrise and sunset use the sunrise equation (the sun's
// center 0.833° below the horizon, for refraction and its size), good to a minute or two
// away from the poles. New and full moons use Jean Meeus's method (Astronomical Algorithms,
// chapter 49) with its main terms, good to a few minutes.

const RAD = Math.PI / 180;
const DAY = 86_400_000;
const J1970 = 2440587.5;
const J2000 = 2451545;
const sin = (/** @type {number} */ d) => Math.sin(d * RAD);
const cos = (/** @type {number} */ d) => Math.cos(d * RAD);
const toMs = (/** @type {number} */ jd) => Math.round((jd - J1970) * DAY);
const toJd = (/** @type {number} */ ms) => ms / DAY + J1970;

/**
 * Sunrise, solar noon and sunset on a calendar day at a place, as UTC milliseconds.
 * `up` is 'day' when the sun never sets that day and 'night' when it never rises (then rise
 * and set are null).
 * @param {number} lat @param {number} lon east positive @param {string} date YYYY-MM-DD (the place's own day)
 * @param {number} [alt] the sun's height in degrees that counts as up (6 for the end of the golden hour)
 * @returns {{ rise: number | null, noon: number, set: number | null, up: 'day' | 'night' | null }}
 */
export function sunDay(lat, lon, date, alt = -0.833) {
  const n = Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) / DAY - 10957;
  const jStar = n - lon / 360;
  const M = (357.5291 + 0.98560028 * jStar) % 360;
  const C = 1.9148 * sin(M) + 0.02 * sin(2 * M) + 0.0003 * sin(3 * M);
  const L = (M + C + 180 + 102.9372) % 360;
  const transit = J2000 + jStar + 0.0053 * sin(M) - 0.0069 * sin(2 * L);
  const dec = Math.asin(sin(L) * sin(23.4397)) / RAD;
  const cosW = (sin(alt) - sin(lat) * sin(dec)) / (cos(lat) * cos(dec));
  const noon = toMs(transit);
  if (cosW < -1) return { rise: null, noon, set: null, up: 'day' };
  if (cosW > 1) return { rise: null, noon, set: null, up: 'night' };
  const w = Math.acos(cosW) / RAD;
  return { rise: toMs(transit - w / 360), noon, set: toMs(transit + w / 360), up: null };
}

/** Milliseconds of daylight (24 h or 0 at the poles). @param {ReturnType<typeof sunDay>} s */
export const daylightMs = (s) => (s.up === 'day' ? 86_400_000 : s.up === 'night' ? 0 : /** @type {number} */ (s.set) - /** @type {number} */ (s.rise));
/** Minutes of daylight. @param {ReturnType<typeof sunDay>} s */
export const daylight = (s) => Math.round(daylightMs(s) / 60_000);

/**
 * The moment of the new (phase 0) or full (phase 0.5) moon numbered k (k = 0 is January 6,
 * 2000), in UTC milliseconds.
 * @param {number} k
 */
function phaseAt(k) {
  const T = k / 1236.85;
  const jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T * T - 0.00000015 * T ** 3 + 0.00000000073 * T ** 4;
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  const M = 2.5534 + 29.1053567 * k - 0.0000014 * T * T - 0.00000011 * T ** 3;
  const Mp = 201.5643 + 385.81693528 * k + 0.0107582 * T * T + 0.00001238 * T ** 3 - 0.000000058 * T ** 4;
  const F = 160.7108 + 390.67050284 * k - 0.0016118 * T * T - 0.00000227 * T ** 3 + 0.000000011 * T ** 4;
  const O = 124.7746 - 1.56375588 * k + 0.0020672 * T * T + 0.00000215 * T ** 3;
  const full = k % 1 !== 0;
  const c = full
    ? -0.40614 * sin(Mp) + 0.17302 * E * sin(M) + 0.01614 * sin(2 * Mp) + 0.01043 * sin(2 * F) + 0.00734 * E * sin(Mp - M) - 0.00515 * E * sin(Mp + M) + 0.00209 * E * E * sin(2 * M)
    : -0.4072 * sin(Mp) + 0.17241 * E * sin(M) + 0.01608 * sin(2 * Mp) + 0.01039 * sin(2 * F) + 0.00739 * E * sin(Mp - M) - 0.00514 * E * sin(Mp + M) + 0.00208 * E * E * sin(2 * M);
  const rest = -0.00111 * sin(Mp - 2 * F) - 0.00057 * sin(Mp + 2 * F) + 0.00056 * E * sin(2 * Mp + M) - 0.00042 * sin(3 * Mp) + 0.00042 * E * sin(M + 2 * F) + 0.00038 * E * sin(M - 2 * F) - 0.00024 * E * sin(2 * Mp - M) - 0.00017 * sin(O);
  // Terrestrial time to UTC: about 69 seconds these years.
  return toMs(jde + c + rest) - 69_000;
}

/**
 * The next new moon and full moon after a moment, and the moon's phase then (one of eight
 * names, from where it is between the new and full moons around it).
 * @param {number} at UTC milliseconds
 * @returns {{ phase: 'new' | 'waxingCrescent' | 'firstQuarter' | 'waxingGibbous' | 'full' | 'waningGibbous' | 'lastQuarter' | 'waningCrescent', nextNew: number, nextFull: number }}
 */
export function moon(at) {
  let k = Math.floor((toJd(at) - 2451550.09766) / 29.530588861) - 1;
  while (phaseAt(k + 1) <= at) k++;
  // Now the new moon k is the last one at or before `at`.
  const lastNew = phaseAt(k), full = phaseAt(k + 0.5), nextNew = phaseAt(k + 1);
  const nextFull = full > at ? full : phaseAt(k + 1.5);
  const part = at < full ? 0.5 * (at - lastNew) / (full - lastNew) : 0.5 + 0.5 * (at - full) / (nextNew - full);
  const NAMES = /** @type {const} */ (['new', 'waxingCrescent', 'firstQuarter', 'waxingGibbous', 'full', 'waningGibbous', 'lastQuarter', 'waningCrescent']);
  // Within about a day of a new or full moon it is that moon.
  const near = (/** @type {number} */ ms) => Math.abs(at - ms) < DAY;
  // A quarter is within about a day of halfway between them; otherwise crescent or gibbous.
  const cycle = (nextNew - lastNew) / DAY;
  const phase = near(lastNew) || near(nextNew) ? NAMES[0] : near(full) ? NAMES[4]
    : Math.abs(part - 0.25) * cycle < 1 ? NAMES[2] : Math.abs(part - 0.75) * cycle < 1 ? NAMES[6]
    : NAMES[part < 0.25 ? 1 : part < 0.5 ? 3 : part < 0.75 ? 5 : 7];
  return { phase, nextNew, nextFull };
}
