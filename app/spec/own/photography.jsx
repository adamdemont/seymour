// Hobbies > Photography's own code (expert pass, December 19): planning a shoot (sunrise and sunset,
// the golden hours, the moon and the forecast for one of your places), a backup check for your
// cameras, and a copy of a photo without its location and camera details, made on this device.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { sunDay, moon } from '@core/sun.js';
import { library, useQuery } from '../../library.js';
import { addRecord } from '@db/v2/records.js';
import { forecastFor, pointAt, weatherWords } from '../../weather.js';
import { AHEAD } from '../../weather-math.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Facts, Nothing, Steps, today } from '../Tools.jsx';
import { svc } from '../../screens/Weather.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

const time = (/** @type {number | null} */ ms) => (ms == null ? '—' : new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));

// Sun, moon and weather for one of your places on a day.
function Plan() {
  useWords('photography');
  const places = /** @type {{ key: string, name: string, lat: number, lon: number }[]} */ (useQuery('places.list').result.value ?? []).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
  const [where, setWhere] = useState('');
  const [day, setDay] = useState(today());
  const [sky, setSky] = useState(/** @type {string | null} */ (null));
  const place = places.find((p) => p.key === where) ?? places[0];
  const sun = place ? sunDay(place.lat, place.lon, day) : null;
  const gold = place ? sunDay(place.lat, place.lon, day, 6) : null;
  const evening = gold?.set ?? null;
  useEffect(() => {
    setSky(null);
    if (!place || !evening || Date.now() > evening || evening - Date.now() > AHEAD) return;
    let live = true;
    forecastFor(place.lat, place.lon).then((series) => { const p = series && pointAt(series, evening); if (live && p) setSky(weatherWords(p)); });
    return () => { live = false; };
  }, [place?.key, evening]);
  if (!places.length) return <Nothing text={t('frame.photography.plan.first')} />;
  const m = moon(new Date(`${day}T21:00:00`).getTime());
  const add = async () => {
    if (!evening || !place) return;
    const now = Date.now();
    await library.change(addRecord('CalendarEvents', { Title: t('frame.photography.plan.title', { place: place.name }), StartAt: evening, EndAt: sun?.set ?? null, LocationText: place.name }, now).changes);
    say(t('frame.photography.plan.added'));
  };
  return (
    <>
      <div class="fr-toolgrid">
        <div class="fr-formfield">
          <label class="fr-label" for="fr-ph-where">{t('frame.photography.plan.where')}</label>
          <select id="fr-ph-where" class="fr-input" value={place?.key} onChange={(e) => setWhere(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
            {places.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
          </select>
        </div>
        <div class="fr-formfield">
          <label class="fr-label" for="fr-ph-day">{t('frame.photography.plan.day')}</label>
          <input id="fr-ph-day" class="fr-input" type="date" value={day} onInput={(e) => setDay(/** @type {HTMLInputElement} */ (e.currentTarget).value || today())} />
        </div>
      </div>
      {sun?.up ? <Nothing text={t(sun.up === 'day' ? 'frame.sun.allDay' : 'frame.sun.allNight')} /> : (
        <Facts rows={[
          [t('frame.sun.rise'), time(sun?.rise ?? null)],
          [t('frame.photography.plan.morning'), `${time(sun?.rise ?? null)} – ${time(gold?.rise ?? null)}`, 'good'],
          [t('frame.photography.plan.evening'), `${time(gold?.set ?? null)} – ${time(sun?.set ?? null)}`, 'good'],
          [t('frame.sun.set'), time(sun?.set ?? null)],
          [t('frame.sun.moon'), t(`frame.sun.phase.${m.phase}`)],
          [t('frame.photography.plan.sky'), sky ?? t('frame.photography.plan.noSky')],
        ]} />
      )}
      <p class="fr-hint">{t('frame.photography.plan.how')}</p>
      {evening && <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--primary" onClick={add}><Icon name="calendar" />{t('frame.photography.plan.add')}</button></p>}
    </>
  );
}

/** @param {ToolProps} p */
function Backup({ all }) {
  useWords('photography');
  const gear = all.gear ?? [];
  return (
    <>
      <Steps id="photography.backup" heading={t('frame.photography.bk.rule')} items={['three', 'two', 'one', 'test'].map((id) => ({ id, text: t(`frame.photography.bk.${id}`) }))} />
      {gear.length > 0 && <Steps id="photography.backup.gear" heading={t('frame.photography.bk.each')} items={gear.map((g) => ({ id: g.key, text: g.Name }))} />}
      <p class="fr-hint">{t('frame.photography.bk.hint')}</p>
    </>
  );
}

/**
 * A photo drawn again without what's written around its pixels (EXIF: GPS, camera, dates), as a
 * JPEG, on this device. Turned the way it's shown.
 * @param {Blob} file
 */
export async function withoutDetails(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const canvas = document.createElement('canvas');
  canvas.width = bmp.width; canvas.height = bmp.height;
  /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d')).drawImage(bmp, 0, 0);
  bmp.close();
  return /** @type {Promise<Blob>} */ (new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('no image'))), 'image/jpeg', 0.92)));
}

// Pick a photo; get a copy without its location.
function StripGps() {
  useWords('photography');
  const [busy, setBusy] = useState(false);
  const pick = async (/** @type {Event} */ e) => {
    const input = /** @type {HTMLInputElement} */ (e.currentTarget);
    const file = input.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const blob = await withoutDetails(file);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${file.name.replace(/\.[^.]+$/, '') || 'photo'}-no-location.jpg`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      say(t('frame.photography.gps.done'));
    } catch { say(t('frame.photography.gps.failed')); }
    setBusy(false);
    input.value = '';
  };
  return (
    <>
      <div class="fr-toolfile">
        <label class="fr-label" for="fr-ph-file">{t('frame.photography.gps.pick')}</label>
        <input id="fr-ph-file" type="file" accept="image/jpeg,image/png,image/webp,image/heic" disabled={busy} onChange={pick} />
      </div>
      <p class="fr-hint">{t('frame.photography.gps.how')}</p>
    </>
  );
}

/**
 * Places that match what's typed for a spot, with their coordinates (the places search Weather uses).
 * @param {string} q @param {AbortSignal} signal
 * @returns {Promise<import('../../RecordsScreen.jsx').LookupHit[]>}
 */
async function findSpot(q, signal) {
  if (signal.aborted) return [];
  const r = await svc(`/api/svc/places/find?q=${encodeURIComponent(q)}`);
  const list = /** @type {{ name: string, label: string, lat: number, lon: number }[]} */ (Array.isArray(r?.results) ? r.results : []);
  return list.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon)).slice(0, 8)
    .map((p, i) => ({ id: `${i}:${p.lat},${p.lon}`, name: p.label || p.name, detail: `${p.lat.toFixed(4)}, ${p.lon.toFixed(4)}`, values: { PlaceName: p.label || p.name, Latitude: p.lat, Longitude: p.lon } }));
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tabs: {
    // A spot needs its coordinates (it's one of your places, so Plan a shoot and Weather can use it):
    // Find fills them in from what's typed, or paste them from a map app.
    spots: {
      fields: { Latitude: { hint: true }, Longitude: { hint: true } },
      tab: { lookup: { after: 'PlaceName', query: (v) => String(v.PlaceName ?? ''), find: findSpot, words: 'frame.photography.spots.find' } },
    },
  },
  tools: {
    plan: { Sheet: Plan, icon: 'sunrise', uses: [] },
    backup: { Sheet: Backup, icon: 'save', uses: [] },
    'strip-gps': { Sheet: StripGps, icon: 'pin', uses: [] },
  },
};
