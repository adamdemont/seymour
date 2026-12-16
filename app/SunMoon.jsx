// Sun and moon for a place (Local, December 16): today's sunrise and sunset, how long the day
// is and how that changed since yesterday, the moon's phase and the next full and new moons.
// Worked out on the device (core/sun.js): nothing is sent and nothing is stored.

import { t } from '@core/catalog.js';
import { formatDate } from '@core/time.js';
import { sunDay, daylight, daylightMs, moon } from '@core/sun.js';
import { offsetFor } from './weather-math.js';
import { Icon } from './Icon.jsx';

/**
 * A moment in the place's own time: by its time zone when known, else by its longitude.
 * @param {number} ms @param {string | null} tz @param {number} lon @param {Intl.DateTimeFormatOptions} how
 */
function inPlace(ms, tz, lon, how) {
  if (tz) {
    try { return formatDate({ ...how, timeZone: tz }, new Date(ms)); } catch { /* an unknown zone: go by longitude */ }
  }
  return formatDate({ ...how, timeZone: 'UTC' }, new Date(ms + offsetFor(lon, ms)));
}

/** The place's own date today, YYYY-MM-DD. @param {number} now @param {string | null} tz @param {number} lon */
function dayThere(now, tz, lon) {
  if (tz) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
      if (/^\d{4}-\d{2}-\d{2}$/.test(parts)) return parts;
    } catch { /* go by longitude */ }
  }
  return new Date(now + offsetFor(lon, now)).toISOString().slice(0, 10);
}

/** "10 h 31 min". @param {number} m */
const length = (m) => t('frame.sun.length', { h: Math.floor(m / 60), m: m % 60 });

/** @param {{ lat: number, lon: number, tz?: string | null, now?: number }} props */
export function SunMoon({ lat, lon, tz = null, now = Date.now() }) {
  const today = dayThere(now, tz, lon);
  const yesterday = new Date(Date.parse(`${today}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const sun = sunDay(lat, lon, today);
  const mins = daylight(sun);
  // The change from the unrounded lengths: near a solstice it's under a minute, so none is said.
  const change = Math.round((daylightMs(sun) - daylightMs(sunDay(lat, lon, yesterday))) / 60_000);
  const m = moon(now);
  const time = (/** @type {number} */ ms) => inPlace(ms, tz, lon, { hour: 'numeric', minute: '2-digit' });
  const date = (/** @type {number} */ ms) => inPlace(ms, tz, lon, { weekday: 'short', month: 'short', day: 'numeric' });
  /** @type {[string, string][]} */
  const rows = [];
  if (sun.up === 'day') rows.push([t('frame.sun.today'), t('frame.sun.allDay')]);
  else if (sun.up === 'night') rows.push([t('frame.sun.today'), t('frame.sun.allNight')]);
  else {
    rows.push([t('frame.sun.rise'), time(/** @type {number} */ (sun.rise))]);
    rows.push([t('frame.sun.set'), time(/** @type {number} */ (sun.set))]);
    rows.push([t('frame.sun.daylight'), change ? t(change > 0 ? 'frame.sun.longer' : 'frame.sun.shorter', { length: length(mins), n: Math.abs(change) }) : length(mins)]);
  }
  rows.push([t('frame.sun.moon'), t(`frame.sun.phase.${m.phase}`)]);
  const [first, second] = m.nextFull < m.nextNew ? [['full', m.nextFull], ['new', m.nextNew]] : [['new', m.nextNew], ['full', m.nextFull]];
  for (const [kind, at] of /** @type {[string, number][]} */ ([first, second])) rows.push([t(`frame.sun.next.${kind}`), date(at)]);
  return (
    <section class="fr-setcard fr-sun" aria-labelledby="pl-sun">
      <h2 class="fr-setcard__title" id="pl-sun"><Icon name="sunrise" />{t('frame.sun.title')}</h2>
      <dl class="fr-kv">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <p class="fr-hint">{t('frame.sun.how')}</p>
    </section>
  );
}
