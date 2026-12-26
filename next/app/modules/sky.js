// Where the sun, moon and planets are, worked out on the device with no network. Standard low-precision formulas: the sun and moon
// are good to a minute or two, the planets to a small part of a degree. Used by Weather (I05). Not a module.
const R = Math.PI / 180;
export const days2000 = (ms) => ms / 864e5 - 0.5 + 2440588 - 2451545;
const TILT = R * 23.4397; const wrap = (x) => ((x % 360) + 360) % 360;
/** Ecliptic longitude and latitude, in radians, to right ascension and declination. */
const place = (l, b) => ({ ra: Math.atan2(Math.sin(l) * Math.cos(TILT) - Math.tan(b) * Math.sin(TILT), Math.cos(l)), dec: Math.asin(Math.sin(b) * Math.cos(TILT) + Math.cos(b) * Math.sin(TILT) * Math.sin(l)) });
const sunLon = (d) => { const M = R * (357.5291 + 0.98560028 * d); return M + R * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M)) + R * 102.9372 + Math.PI; };
const moonLon = (d) => { const M = R * (134.963 + 13.064993 * d); return R * (218.316 + 13.176396 * d) + R * 6.289 * Math.sin(M); };
export const sunAt = (d) => place(sunLon(d), 0);
export const moonAt = (d) => ({ ...place(moonLon(d), R * 5.128 * Math.sin(R * (93.272 + 13.22935 * d))), dist: 385001 - 20905 * Math.cos(R * (134.963 + 13.064993 * d)) });

const hourAngle = (c, d, lng) => R * (280.16 + 360.9856235 * d) + R * lng - c.ra;
/** Degrees above the horizon. */
export const height = (c, d, lat, lng) => Math.asin(Math.sin(R * lat) * Math.sin(c.dec) + Math.cos(R * lat) * Math.cos(c.dec) * Math.cos(hourAngle(c, d, lng))) / R;
/** Compass direction in degrees, north 0, east 90. */
export const bearing = (c, d, lat, lng) => { const H = hourAngle(c, d, lng); return wrap(Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(R * lat) - Math.tan(c.dec) * Math.cos(R * lat)) / R + 180); };
export const facing = (deg) => ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round(deg / 45) % 8];

/** Midnight on that date where the place is, not where this device is. */
export function midnightIn(day, tz) {
  const [y, m, d] = day.split('-').map(Number); const u = Date.UTC(y, m - 1, d);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(u + 432e5).map((x) => [x.type, Number(x.value)]));
  return u + 432e5 - (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - u);
}
/** The stretches of time when a test is true, checked every two minutes. */
export function windows(from, until, ok) { const out = []; let a = null; for (let t = from; t <= until; t += 12e4) { const y = ok(days2000(t)); if (y && a === null) a = t; if (!y && a !== null) { out.push([a, t]); a = null; } } if (a !== null) out.push([a, until]); return out; }

/** How much of the moon is lit, 0 to 100, and its age as an angle from the sun, 0 to 360 (0 new, 180 full). */
export const moonAngle = (ms) => wrap((moonLon(days2000(ms)) - sunLon(days2000(ms))) / R);
export function moonLit(ms) { const d = days2000(ms); const s = sunAt(d); const m = moonAt(d); const phi = Math.acos(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra)); const inc = Math.atan2(149598000 * Math.sin(phi), m.dist - 149598000 * Math.cos(phi)); return Math.round(((1 + Math.cos(inc)) / 2) * 100); }
export const phaseName = (ms) => { const a = moonAngle(ms); return a < 7 || a > 353 ? 'New moon' : a < 83 ? 'Waxing crescent' : a < 97 ? 'First quarter' : a < 173 ? 'Waxing gibbous' : a < 187 ? 'Full moon' : a < 263 ? 'Waning gibbous' : a < 277 ? 'Last quarter' : 'Waning crescent'; };
/** The next time the moon reaches an angle: 0 for new, 180 for full. */
export function nextPhase(ms, angle) { let was = wrap(moonAngle(ms) - angle); for (let t = ms + 36e5; t < ms + 31 * 864e5; t += 36e5) { const now = wrap(moonAngle(t) - angle); if (now < 90 && was > 270) return t; was = now; } return null; }

// Orbits from the Jet Propulsion Laboratory's table of approximate positions of the planets, good from 1800 to 2050:
// distance, how oval, tilt, mean longitude, longitude of perihelion, longitude of the node, then the change in each over a century.
const ORBIT = {
  Earth: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0, 0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0],
  Mercury: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593, 0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
  Venus: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255, 0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
  Mars: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
  Jupiter: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  Saturn: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
};
export const PLANETS = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
function sunSide(name, d) {
  const o = ORBIT[name]; const T = d / 36525; const [a, e, I, L, w, N] = [0, 1, 2, 3, 4, 5].map((i) => o[i] + o[i + 6] * T);
  const M = R * wrap(L - w); let E = M; for (let i = 0; i < 8; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const x = a * (Math.cos(E) - e); const y = a * Math.sqrt(1 - e * e) * Math.sin(E); const [cw, sw, cN, sN, cI, sI] = [Math.cos(R * (w - N)), Math.sin(R * (w - N)), Math.cos(R * N), Math.sin(R * N), Math.cos(R * I), Math.sin(R * I)];
  return [(cw * cN - sw * sN * cI) * x + (-sw * cN - cw * sN * cI) * y, (cw * sN + sw * cN * cI) * x + (-sw * sN + cw * cN * cI) * y, sw * sI * x + cw * sI * y];
}
export function planetAt(name, d) { const p = sunSide(name, d); const e = sunSide('Earth', d); const [x, y, z] = p.map((v, i) => v - e[i]); const l = Math.atan2(y, x) + R * (0.0139 * (d / 365.25)); return { ...place(l, Math.atan2(z, Math.hypot(x, y))), dist: Math.hypot(x, y, z) }; }

// The space station, from the short list of numbers CelesTrak publishes for it: a tilted oval orbit that the Earth's bulge slowly turns. Good to well under a minute for a few days.
const MU = 398600.4418; const RE = 6378.137; const J2 = 1.08262668e-3; const TURN = 2 * Math.PI;
/** Where it is, in kilometers from the middle of the Earth. `o` is { at, turns, oval, tilt, node, peri, mean, drag }, angles in degrees, turns a day. */
export function orbitAt(o, ms) {
  const t = (ms - o.at) / 864e5; const n = (o.turns * TURN) / 86400; const i = R * o.tilt; const a = Math.cbrt(MU / (n * n)); const p = a * (1 - o.oval ** 2); const k = 1.5 * J2 * (RE / p) ** 2 * n * 86400; const a1 = a * (1 - (J2 * (RE / p) ** 2 * (1 - 1.5 * Math.sin(i) ** 2)) / 2);
  const N = R * o.node - k * Math.cos(i) * t; const w = R * o.peri + (k / 2) * (5 * Math.cos(i) ** 2 - 1) * t; const M = R * o.mean + TURN * (o.turns * t + o.drag * t * t); let E = M; for (let j = 0; j < 6; j++) E -= (E - o.oval * Math.sin(E) - M) / (1 - o.oval * Math.cos(E));
  const v = 2 * Math.atan2(Math.sqrt(1 + o.oval) * Math.sin(E / 2), Math.sqrt(1 - o.oval) * Math.cos(E / 2)); const s2 = Math.sin(i) ** 2; const u0 = v + w; const r = a1 * (1 - o.oval * Math.cos(E)) + ((J2 * RE * RE) / (4 * p)) * s2 * Math.cos(2 * u0); const u = u0 - (J2 / 8) * (RE / p) ** 2 * (7 * Math.cos(i) ** 2 - 1) * Math.sin(2 * u0); const N2 = N + ((3 * J2) / 4) * (RE / p) ** 2 * Math.cos(i) * Math.sin(2 * u0); const i2 = i + ((3 * J2) / 8) * (RE / p) ** 2 * Math.sin(2 * i) * Math.cos(2 * u0);
  return [r * (Math.cos(N2) * Math.cos(u) - Math.sin(N2) * Math.sin(u) * Math.cos(i2)), r * (Math.sin(N2) * Math.cos(u) + Math.cos(N2) * Math.sin(u) * Math.cos(i2)), r * Math.sin(u) * Math.sin(i2)];
}
/** How high it stands over a place, which way, and whether the sun still lights it. */
export function overhead(o, ms, lat, lng) {
  const d = days2000(ms); const st = R * (280.16 + 360.9856235 * d) + R * lng; const f = 1 / 298.257; const c = 1 / Math.sqrt(1 - (2 * f - f * f) * Math.sin(R * lat) ** 2); const me = [RE * c * Math.cos(R * lat) * Math.cos(st), RE * c * Math.cos(R * lat) * Math.sin(st), RE * c * (1 - f) ** 2 * Math.sin(R * lat)];
  const p = orbitAt(o, ms); const [x, y, z] = p.map((q, i) => q - me[i]); const S = Math.sin(R * lat) * (Math.cos(st) * x + Math.sin(st) * y) - Math.cos(R * lat) * z; const E = -Math.sin(st) * x + Math.cos(st) * y; const Z = Math.cos(R * lat) * (Math.cos(st) * x + Math.sin(st) * y) + Math.sin(R * lat) * z;
  const s = sunAt(d); const sun = [Math.cos(s.dec) * Math.cos(s.ra), Math.cos(s.dec) * Math.sin(s.ra), Math.sin(s.dec)]; const along = p[0] * sun[0] + p[1] * sun[1] + p[2] * sun[2]; const off = Math.sqrt(Math.max(0, p[0] ** 2 + p[1] ** 2 + p[2] ** 2 - along ** 2));
  return { height: Math.asin(Z / Math.hypot(S, E, Z)) / R, bearing: wrap(Math.atan2(E, -S) / R), lit: along > 0 || off > RE };
}
/** The times someone can see it: dark out, the station in sunlight, and at least `low` degrees up at its best. */
export function stationPasses(o, from, until, lat, lng, low = 25) {
  const out = []; let w = null; for (let t = from; t <= until; t += w ? 1e4 : 3e4) { const q = overhead(o, t, lat, lng); const see = q.height >= 10 && q.lit && height(sunAt(days2000(t)), days2000(t), lat, lng) < -6; if (see) { if (!w) w = { from: t, start: q.bearing, high: q.height, best: t, top: q.bearing }; w.until = t; w.end = q.bearing; if (q.height > w.high) Object.assign(w, { high: q.height, best: t, top: q.bearing }); } else if (w) { if (w.high >= low) out.push(w); w = null; } } return out;
}
/** How strong a solar storm (the 0 to 9 Kp number) has to be before the northern lights can be seen low in the north from a place. Null in the tropics. */
export function kpNeeded(lat, lng) { const g = Math.asin(Math.sin(R * lat) * Math.sin(R * 80.8) + Math.cos(R * lat) * Math.cos(R * 80.8) * Math.cos(R * (lng + 72.7))) / R; const k = Math.ceil((66.5 - Math.abs(g)) / 2.044); return k > 9 ? null : Math.max(0, k); }
