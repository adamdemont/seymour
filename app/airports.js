// Airports for Flights (app/records/travel.jsx): commons' Airports list as a static file
// (core/airports.json, written by scripts/airports.mjs), loaded only when a flight's form is
// open, so the app's first load never carries it. An airport is known by its IATA code; its
// time zone reads a flight's times as the airport's own clock says them.

/**
 * @typedef {{ code: string, name: string, city: string | null, region: string | null, country: string | null, zone: string, icao: string | null }} Airport
 */

/** @type {Map<string, Airport> | null} */ let byCode = null;
/** @type {Promise<Map<string, Airport>> | null} */ let loading = null;

/** The list from its file's shape. @param {{ zones: string[], airports: any[][] }} data */
export function airportsFrom(data) {
  /** @type {Map<string, Airport>} */ const m = new Map();
  for (const [code, name, city, region, country, z, icao] of data.airports) m.set(code, { code, name, city, region, country, zone: data.zones[z], icao });
  return m;
}

/** The airports, loaded once. */
export function loadAirports() {
  if (byCode) return Promise.resolve(byCode);
  loading ??= import('../core/airports.json').then((x) => (byCode = airportsFrom(/** @type {any} */ (x.default ?? x))));
  return loading;
}
/** Whether the list is here yet (a form can't read times until it is). */
export const airportsReady = () => byCode !== null;
/** For tests: use this list. @param {Map<string, Airport>} m */
export const useAirports = (m) => { byCode = m; };

/** An airport by its code ("tpa" or "TPA"), or a code typed with its name ("TPA Tampa..."). @param {unknown} typed @returns {Airport | null} */
export function airportOf(typed) {
  if (!byCode || typeof typed !== 'string') return null;
  const code = typed.trim().toUpperCase().match(/^([A-Z0-9]{3})(\b|$)/)?.[1];
  return code ? byCode.get(code) ?? null : null;
}

/** How an airport reads in a list: "TPA · Tampa International Airport, Tampa, Florida". @param {Airport} a */
export const airportWords = (a) => `${a.code} · ${[a.name, a.city !== a.name ? a.city : null, a.region].filter(Boolean).join(', ')}`;

const fold = (/** @type {string} */ s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');

/**
 * Airports for what's typed, best first: the code itself, then codes that start with it, then
 * cities and names with a word that starts with it. At most n.
 * @param {string} typed @param {number} [n]
 * @returns {Airport[]}
 */
export function findAirports(typed, n = 8) {
  const q = fold(typed.trim());
  if (!byCode || q.length < 2) return [];
  const up = q.toUpperCase();
  /** @type {[number, Airport][]} */ const hits = [];
  for (const a of byCode.values()) {
    let score = -1;
    if (a.code === up) score = 0;
    else if (a.code.startsWith(up)) score = 1;
    else if (a.city && fold(a.city).startsWith(q)) score = 2;
    else if (a.city && fold(a.city).includes(` ${q}`)) score = 3;
    else if (fold(a.name).split(/[\s\-/]+/).some((w) => w.startsWith(q))) score = 4;
    if (score >= 0) hits.push([score, a]);
  }
  // Big airports first among equals: international ones, then the ones with an ICAO code, then by code.
  const big = (/** @type {Airport} */ a) => (/\bInternational\b/.test(a.name) ? 0 : a.icao ? 1 : 2);
  return hits.sort((x, y) => x[0] - y[0] || big(x[1]) - big(y[1]) || x[1].code.localeCompare(y[1].code)).slice(0, n).map((x) => x[1]);
}

/** How far a time zone is ahead of UTC at a moment, in milliseconds. @param {number} ms @param {string} zone */
function offsetAt(ms, zone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return asUtc - Math.floor(ms / 1000) * 1000;
}

/**
 * A clock time in a time zone ("2026-12-24T10:05" in America/New_York) as UTC milliseconds,
 * or null when it isn't one. A time a clock skips (spring forward) reads as an hour later.
 * @param {unknown} local @param {string} zone
 */
export function zonedMs(local, zone) {
  const m = typeof local === 'string' ? local.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/) : null;
  if (!m) return null;
  const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  if (!Number.isFinite(wall)) return null;
  let ms = wall - offsetAt(wall, zone);
  const again = wall - offsetAt(ms, zone);
  if (again !== ms) ms = Math.max(ms, again);
  return ms;
}

/** UTC milliseconds as a clock time in a time zone, as a datetime-local input wants it. @param {number} ms @param {string} zone */
export function localIn(ms, zone) {
  const d = new Date(ms + offsetAt(ms, zone));
  const p2 = (/** @type {number} */ n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}T${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
}

/** The day (YYYY-MM-DD) a moment falls on in a time zone. @param {number} ms @param {string} zone */
export const dayIn = (ms, zone) => localIn(ms, zone).slice(0, 10);

/** "10:05 AM" as a time zone's clock says it. @param {number} ms @param {string} zone */
export const clockIn = (ms, zone) => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', timeZone: zone });
/** "Thu, Dec 24" as a time zone's calendar says it (with the year when it isn't this one). @param {number} ms @param {string} zone */
export const dateIn = (ms, zone) => new Date(ms).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: zone,
  year: dayIn(ms, zone).slice(0, 4) === String(new Date().getFullYear()) ? undefined : 'numeric' });
