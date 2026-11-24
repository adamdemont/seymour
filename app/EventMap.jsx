// Events' Map view (7.1.1; modules/events.md): the events listed, pinned where they happen,
// on OpenFreeMap's map (no key, no account; OpenStreetMap's data), drawn by MapLibre, which
// loads only when the Map view opens. An event's place is the one its calendar gives, else
// its address found once (app/event-place.js), a few at a time while the map is open. Under
// the map, the same events as a list: the way to them by keyboard and screen reader, and
// the ones that aren't on it (online, or no place given).

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { href } from './router.js';
import { scriptURL } from '@core/trusted.js';
import { inertHTML } from './inert.js';
import { placeOf } from './event-place.js';
import { inPerson } from './place-words.js';
import { eventPath } from './screens/Events.jsx';
import { whenWords } from './events.js';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

/** OpenFreeMap's style: free, no key, OpenStreetMap's data, credited on the map. */
export const STYLE = 'https://tiles.openfreemap.org/styles/liberty';
/** Addresses looked up while the map is open, one after another (OpenStreetMap asks for light use). */
const LOOK_UP = 25;

/** @param {{ rows: any[], now: number }} props */
export function EventMap({ rows, now }) {
  const box = useRef(/** @type {HTMLDivElement | null} */ (null));
  const map = useRef(/** @type {any} */ (null));
  const lib = useRef(/** @type {any} */ (null));
  const [state, setState] = useState(/** @type {'loading' | 'ready' | 'failed'} */ ('loading'));
  const [found, setFound] = useState(/** @type {Record<string, { lat: number, lon: number } | null>} */ ({}));
  // One pin per event, the first date of each in the list.
  const events = useMemo(() => [...new Map(rows.map((e) => [e.key, e])).values()], [rows]);
  const where = (/** @type {any} */ e) => (e.lat != null && e.lon != null ? { lat: e.lat, lon: e.lon } : found[e.key] ?? null);
  const placed = events.filter((e) => where(e));
  const toFind = events.filter((e) => !where(e) && inPerson(e) && !(e.key in found));
  const unplaced = events.filter((e) => !where(e) && !(inPerson(e) && !(e.key in found)));

  // The map, once.
  useEffect(() => {
    let gone = false;
    (async () => {
      try {
        const m = await import('maplibre-gl');
        lib.current = m;
        m.setTrustedTypesPolicy({ createHTML: inertHTML, createScriptURL: scriptURL });
        m.setWorkerUrl(new URL(workerUrl, location.href).href);
        if (gone || !box.current) return;
        const made = new m.Map({ container: box.current, style: STYLE, center: [0, 20], zoom: 1, attributionControl: { compact: true }, cooperativeGestures: true });
        made.addControl(new m.NavigationControl({ showCompass: false }), 'top-right');
        map.current = made;
        setState('ready');
      } catch (e) {
        console.warn('The map', e);
        if (!gone) setState('failed');
      }
    })();
    return () => { gone = true; map.current?.remove(); map.current = null; };
  }, []);

  // Addresses found a few at a time, one after another.
  useEffect(() => {
    if (!toFind.length) return undefined;
    let live = true;
    (async () => {
      for (const e of toFind.slice(0, LOOK_UP)) {
        const p = await placeOf(e);
        if (!live) return;
        setFound((was) => ({ ...was, [e.key]: p }));
      }
    })();
    return () => { live = false; };
  }, [toFind.map((e) => e.key).join('|')]);

  // The pins, and the map moved to show them all.
  useEffect(() => {
    const m = lib.current;
    const made = map.current;
    if (state !== 'ready' || !m || !made) return undefined;
    const pins = placed.map((e) => {
      const p = /** @type {{ lat: number, lon: number }} */ (where(e));
      const pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'fr-map-pin';
      pin.setAttribute('aria-label', e.title);
      const card = document.createElement('div');
      const a = document.createElement('a');
      a.href = href(eventPath(e.key, e.startsAt));
      a.textContent = e.title;
      const when = document.createElement('p');
      when.className = 'fr-hint';
      when.textContent = [whenWords(e, now), e.place].filter(Boolean).join(' · ');
      card.append(a, when);
      return new m.Marker({ element: pin, anchor: 'bottom' }).setLngLat([p.lon, p.lat]).setPopup(new m.Popup({ offset: 24, closeButton: false }).setDOMContent(card)).addTo(made);
    });
    if (placed.length) {
      const bounds = new m.LngLatBounds();
      for (const e of placed) { const p = where(e); if (p) bounds.extend([p.lon, p.lat]); }
      made.fitBounds(bounds, { padding: 48, maxZoom: 14, duration: 0 });
    }
    return () => { for (const pin of pins) pin.remove(); };
  }, [state, placed.map((e) => e.key).join('|'), now]);

  return (
    <section class="fr-event-map" aria-label={t('frame.events.view.map')}>
      {state === 'failed'
        ? <p class="fr-hint fr-event-map__none">{t('frame.events.map.cant')}</p>
        : <div class="fr-event-map__map" ref={box} />}
      <p class="fr-hint">{[
        t('frame.events.map.on', { n: placed.length }),
        toFind.length ? t('frame.events.map.finding', { n: toFind.length }) : '',
        unplaced.length ? t('frame.events.map.off', { n: unplaced.length }) : '',
      ].filter(Boolean).join(' · ')}</p>
      <ul class="fr-rows">
        {[...placed, ...toFind, ...unplaced].map((e) => (
          <li key={e.key} class="fr-rows__row">
            <div class="fr-rows__body">
              <p class="fr-rows__title"><a href={href(eventPath(e.key, e.startsAt))}>{e.title}</a></p>
              <p class="fr-rows__meta">{[whenWords(e, now), e.place || e.address || (e.onlineUrl ? t('frame.events.map.online') : t('frame.event.noPlace'))].filter(Boolean).join(' · ')}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
