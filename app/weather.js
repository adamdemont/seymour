// The weather line on an event's page (7.2.8; Settings, Sections, Events, off by default):
// MET Norway's forecast for where the event is, through the relay (relay/src/weather.js),
// for an in-person event in the next nine days: the temperature and the sky at its start,
// in °F where that's what's used and °C elsewhere. Credited to MET Norway (CC BY 4.0).

import { t, getFormatLocale } from '@core/catalog.js';
import { library } from './library.js';
import { pref } from './prefs.js';
import { inPerson } from './place-words.js';
import { fahrenheit, skyOf, AHEAD } from './weather-math.js';

export { pointAt } from './weather-math.js';

/** @typedef {import('./weather-math.js').Point} Point */

/** The line: "64°F, partly cloudy". @param {Point} p @param {boolean} [f] */
export function weatherWords(p, f = fahrenheit(getFormatLocale())) {
  const temp = Math.round(f ? p.temp * 9 / 5 + 32 : p.temp);
  const sky = skyOf(p.symbol);
  const degrees = t(f ? 'frame.weather.f' : 'frame.weather.c', { n: temp });
  return sky ? t('frame.weather.line', { degrees, sky: t(`frame.weather.sky.${sky}`) }) : degrees;
}

const kept = new Map();

/** The forecast for a place (two decimals, as the relay asks), once a page. @param {number} lat @param {number} lon @returns {Promise<Point[] | null>} */
export function forecastFor(lat, lon) {
  const k = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  if (!kept.has(k)) {
    kept.set(k, (async () => {
      try {
        const r = await fetch(`/api/svc/weather?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`, { credentials: 'omit', headers: { accept: 'application/json', 'x-seymour-device': library.info?.deviceId ?? '' } });
        if (!r.ok) { kept.delete(k); return null; }
        const a = await r.json();
        return Array.isArray(a?.series) ? a.series : null;
      } catch { kept.delete(k); return null; }
    })());
  }
  return /** @type {Promise<Point[] | null>} */ (kept.get(k));
}

/**
 * Whether an event gets the line: turned on, held in person, not canceled, and starting
 * between an hour ago and the forecast's reach.
 * @param {import('./place-words.js').Placed} e @param {number} at its start
 */
export function weatherDue(e, at, now = Date.now()) {
  return pref('events.weather') === true && inPerson(e) && e.status !== 'Canceled' && at > now - 3_600_000 && at < now + AHEAD;
}
