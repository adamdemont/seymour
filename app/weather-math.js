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
