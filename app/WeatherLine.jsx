// The weather line on an event's page (7.2.8; app/weather.js): Weather, then "64°F, partly
// cloudy" and who it's from. Nothing until the forecast is in, and nothing at all when the
// line is off, the event is online, it's too far ahead, or the place can't be found.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { placeOf } from './event-place.js';
import { forecastFor, pointAt, weatherWords, weatherDue } from './weather.js';

const MIDDAY = 12 * 3_600_000;

/** @param {{ e: import('./place-words.js').Placed & { allDay?: number | boolean }, at: number }} props */
export function WeatherLine({ e, at }) {
  const [words, setWords] = useState(/** @type {string | null} */ (null));
  const due = weatherDue(e, at);
  useEffect(() => {
    setWords(null);
    if (!due) return undefined;
    let live = true;
    (async () => {
      const where = await placeOf(e);
      const series = where ? await forecastFor(where.lat, where.lon) : null;
      const p = series ? pointAt(series, e.allDay ? at + MIDDAY : at) : null;
      if (live && p) setWords(weatherWords(p));
    })();
    return () => { live = false; };
  }, [due, e.key, at, e.lat, e.lon]);
  if (!words) return null;
  return (
    <div class="fr-event-weather">
      <dt>{t('frame.weather.label')}</dt>
      <dd>{words}<br /><span class="fr-hint">{t('frame.weather.credit')}</span></dd>
    </div>
  );
}
