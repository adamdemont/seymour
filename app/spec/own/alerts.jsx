// Safety > Alerts' own code (expert pass, December 19; emergency manager, meteorologist, seismologist):
// the weather warnings for your places now (the National Weather Service, the same as Weather's Alerts),
// a check that the alerts which wake you are on (phone emergency alerts, NOAA Weather Radio, this
// device's notifications), and earthquakes near your places this past week (USGS). NASA FIRMS fire
// detections need a free map key: they're on the list of keys to add, and this tool says so.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { useQuery } from '../../library.js';
import { allow, permission } from '../../notify.js';
import { AllAlerts } from '../../screens/Weather.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Facts, Links, Nothing, Steps, help, source } from '../Tools.jsx';
import { quakesNear } from '../tool-math.js';
import { useOpen } from '../open-data.js';

/** Your places with coordinates (Places, photo spots and the rest). */
function usePlaces() {
  return /** @type {import('../../screens/Weather.jsx').Place[]} */ (useQuery('places.list').result.value ?? []).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
}

// The warnings for your places in the United States, now.
function Now() {
  useWords('weather');
  useWords('alerts');
  const places = usePlaces();
  if (!places.length) return <Nothing text={t('frame.alerts.now.first')} />;
  return <AllAlerts places={places} />;
}

// The alerts that can wake you, each to check.
function Test() {
  useWords('alerts');
  const [state, setState] = useState(permission());
  const test = async () => {
    const p = state === 'granted' ? 'granted' : await allow();
    setState(p);
    if (p === 'granted') new Notification(t('frame.alerts.ts.title'), { body: t('frame.alerts.ts.body'), tag: 'alerts-test' });
  };
  return (
    <>
      <Steps id="alerts.test" heading={t('frame.alerts.ts.h')} items={['wea', 'radio', 'same', 'county', 'quiet'].map((id) => ({ id, text: t(`frame.alerts.ts.${id}`) }))} />
      <Facts rows={[state === 'granted' || state === 'denied' ? [t('frame.alerts.ts.here'), t(`frame.alerts.ts.state.${state}`), state === 'granted' ? 'good' : 'bad'] : [t('frame.alerts.ts.here'), t(`frame.alerts.ts.state.${state}`)]]} />
      {state !== 'unsupported' && state !== 'denied' && <p><button type="button" class="fr-btn fr-btn--primary" onClick={test}><Icon name="alarm" />{t('frame.alerts.ts.send')}</button></p>}
      {state === 'denied' && <p class="fr-hint">{t('frame.alerts.ts.denied')}</p>}
      <p class="fr-hint">{t('frame.alerts.ts.open')}</p>
      <Links items={[help('fema_wea'), help('noaa_weather_radio')]} />
    </>
  );
}

/** Fire detections near your first place these past two days (NASA FIRMS), nearest first. @param {{ place: { name: string, lat: number, lon: number } }} p */
function Fires({ place }) {
  const got = useOpen(`/api/svc/fires?lat=${place.lat.toFixed(2)}&lon=${place.lon.toFixed(2)}`);
  const fires = got?.state === 'ok' ? /** @type {{ miles: number, date: string, confidence: string }[]} */ (got.body.fires ?? []) : null;
  return (
    <>
      <h3 class="fr-toolsheet__h">{t('frame.alerts.fi.h', { place: place.name })}</h3>
      <p class="fr-hint" role="status">{got?.state === 'not_set_up' ? t('frame.alerts.qk.fires') : got?.state === 'loading' ? t('frame.alerts.qk.loading') : got?.state === 'failed' ? t('frame.alerts.fi.failed')
        : fires && !fires.length ? t('frame.alerts.fi.none') : fires ? t('frame.alerts.fi.found', { n: fires.length, miles: fires[0].miles }) : ''}</p>
      {fires && fires.length > 0 && <p class="fr-hint">{t('frame.alerts.fi.how')}</p>}
    </>
  );
}

// USGS's feed of magnitude 2.5 and up, the past week (its GeoJSON page, checked December 19, 2026).
const QUAKES = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson';
const MILES = 250;

// Earthquakes near your places this past week.
function Quakes() {
  useWords('alerts');
  const places = usePlaces();
  const [got, setGot] = useState(/** @type {ReturnType<typeof quakesNear> | 'failed' | null} */ (null));
  useEffect(() => {
    if (!places.length) return;
    const stop = new AbortController();
    fetch(QUAKES, { signal: stop.signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((feed) => setGot(quakesNear(feed, places, MILES)))
      .catch(() => { if (!stop.signal.aborted) setGot('failed'); });
    return () => stop.abort();
  }, [places.map((p) => p.key).join(' ')]);
  if (!places.length) return <Nothing text={t('frame.alerts.now.first')} />;
  const fmt = (/** @type {number} */ ms) => new Date(ms).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return (
    <>
      <h3 class="fr-toolsheet__h">{t('frame.alerts.qk.h', { miles: MILES })}</h3>
      {got === null && <p class="fr-hint" role="status">{t('frame.alerts.qk.loading')}</p>}
      {got === 'failed' && <p class="fr-hint" role="status">{t('frame.alerts.qk.failed')}</p>}
      {Array.isArray(got) && !got.length && <p class="fr-hint" role="status">{t('frame.alerts.qk.none')}</p>}
      {Array.isArray(got) && got.length > 0 && (
        <ul class="fr-toollinks__list">
          {got.slice(0, 20).map((q) => (
            <li key={q.id}>
              {q.url ? <a href={q.url} target="_blank" rel="noopener noreferrer">{t('frame.alerts.qk.one', { mag: q.mag.toFixed(1), where: q.where })}</a> : t('frame.alerts.qk.one', { mag: q.mag.toFixed(1), where: q.where })}
              <span class="fr-hint"> {t('frame.alerts.qk.near', { when: fmt(q.at), miles: q.miles, place: q.near })}</span>
            </li>
          ))}
        </ul>
      )}
      <Fires place={places[0]} />
      <Links items={[source('usgs_quakes'), source('firms')]} />
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  views: {
    now: {
      at: 0,
      tab: () => ({ id: 'now', table: 'Watches', query: 'spec.alerts.settings', fields: [], title: () => '', noTable: true, noImport: true, addable: false, always: true,
        view: () => <Now />, count: () => null }),
    },
  },
  tools: {
    test: { Sheet: Test, icon: 'alarm', uses: [] },
    quakes: { Sheet: Quakes, icon: 'map', uses: [] },
  },
};
