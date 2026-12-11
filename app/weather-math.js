// The weather line's arithmetic (app/weather.js), apart so it can be tested on its own:
// which way temperatures go where you are, MET Norway's sky as a few kinds, and the
// forecast nearest an event's start.

/** @typedef {{ at: number, temp: number, symbol: string | null, rain: number | null }} Point */

/** How far ahead the forecast goes, and how far a point may be from the event's start. */
export const AHEAD = 9 * 86_400_000;
const NEAR = 7 * 3_600_000;
const F = new Set(['US', 'BS', 'BZ', 'KY', 'PW', 'LR', 'FM', 'MH']);

/** Whether temperatures are in °F where you are. */
export function fahrenheit(/** @type {string} */ locale) {
  try { return F.has(new Intl.Locale(locale).maximize().region ?? ''); } catch { return false; }
}

/** MET Norway's sky (partlycloudy_day, lightrainshowers_night…) as one of a few kinds. @param {string | null} symbol */
export function skyOf(symbol) {
  const s = (symbol ?? '').replace(/_(day|night|polartwilight)$/, '');
  if (!s) return null;
  if (s.includes('thunder')) return 'thunder';
  if (s.includes('snow')) return 'snow';
  if (s.includes('sleet')) return 'sleet';
  if (s.includes('rain')) return s.startsWith('light') ? 'lightrain' : s.startsWith('heavy') ? 'heavyrain' : 'rain';
  if (['clearsky', 'fair', 'partlycloudy', 'cloudy', 'fog'].includes(s)) return s;
  return null;
}

/**
 * The forecast nearest a time (an all-day event's at midday), or null outside the forecast.
 * @param {Point[]} series @param {number} at
 */
export function pointAt(series, at) {
  let best = null;
  for (const p of series) if (!best || Math.abs(p.at - at) < Math.abs(best.at - at)) best = p;
  return best && Math.abs(best.at - at) <= NEAR ? best : null;
}

// ---------------------------------------------------------------- the Weather section (December 11)

/** @typedef {Point & { wind?: number | null, gust?: number | null, from?: number | null, humid?: number | null }} FullPoint */
/** @typedef {{ day: string, hi: number, lo: number, rain: number, symbol: string | null }} Day */

/** Temperature in the units chosen. @param {number} c @param {boolean} us */
export const tempIn = (c, us) => Math.round(us ? c * 9 / 5 + 32 : c);
/** Wind (m/s) as mph or km/h. @param {number} ms @param {boolean} us */
export const windIn = (ms, us) => Math.round(us ? ms * 2.236936 : ms * 3.6);
/** Rain (mm) as inches to two places or millimeters to one. @param {number} mm @param {boolean} us */
export const rainIn = (mm, us) => (us ? Math.round(mm / 25.4 * 100) / 100 : Math.round(mm * 10) / 10);

/**
 * How far a place's clock is from UTC, near enough: this device's own when the place is
 * within two hours of it by the sun, else the place's sun time to the half hour (the
 * forecast has no time zone). @param {number} lon @param {number} at
 */
export function offsetFor(lon, at = Date.now()) {
  const mine = -new Date(at).getTimezoneOffset() * 60_000;
  const sun = Math.round(lon / 7.5) * 30 * 60_000;
  return Math.abs(sun - mine) <= 2 * 3_600_000 ? mine : sun;
}

/** The YYYY-MM-DD a time falls on, at an offset from UTC. @param {number} at @param {number} offset */
export const dayAt = (at, offset) => new Date(at + offset).toISOString().slice(0, 10);

const WORST = ['thunder', 'snow', 'sleet', 'heavyrain', 'rain', 'lightrain', 'fog', 'cloudy', 'partlycloudy', 'fair', 'clearsky'];

/**
 * The forecast by day, from today: each day's high and low, rain added up, and its sky: the worst of the daytime hours'.
 * @param {FullPoint[]} series @param {number} offset @param {number} [now]
 * @returns {Day[]}
 */
export function daysOf(series, offset, now = Date.now()) {
  const today = dayAt(now, offset);
  /** @type {Map<string, { hi: number, lo: number, rain: number, skies: string[] }>} */
  const by = new Map();
  const sorted = [...series].sort((a, b) => a.at - b.at);
  sorted.forEach((p) => {
    const day = dayAt(p.at, offset);
    if (day < today) return;
    const d = by.get(day) ?? { hi: -Infinity, lo: Infinity, rain: 0, skies: [] };
    d.hi = Math.max(d.hi, p.temp);
    d.lo = Math.min(d.lo, p.temp);
    // Each step carries the rain until the next one (an hour, later six), so adding them counts each hour once.
    if (p.rain != null) d.rain += p.rain;
    const hour = new Date(p.at + offset).getUTCHours();
    if (hour >= 7 && hour <= 19 && p.symbol) d.skies.push(p.symbol.replace(/_(day|night|polartwilight)$/, ''));
    by.set(day, d);
  });
  return [...by].map(([day, d]) => ({
    day, hi: d.hi, lo: d.lo, rain: Math.round(d.rain * 10) / 10,
    symbol: d.skies.length ? d.skies.reduce((w, s) => (rank(s) < rank(w) ? s : w)) : null,
  }));
}
const rank = (/** @type {string} */ s) => { const r = WORST.indexOf(skyOf(s) ?? ''); return r === -1 ? WORST.length : r; };

/** The next hours from now (the one under way first), at most `n`. @param {FullPoint[]} series @param {number} [n] @param {number} [now] */
export function hoursOf(series, n = 24, now = Date.now()) {
  return [...series].sort((a, b) => a.at - b.at).filter((p) => p.at > now - 3_600_000).slice(0, n);
}

/** Which way the wind blows from, as one of eight. @param {number | null | undefined} deg */
export function compass(deg) {
  if (deg == null || !Number.isFinite(deg)) return null;
  return ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'][Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}
