// The map in an event's page (7.2; modules/events.md): a small map with the event's pin, on
// OpenFreeMap's map pictures, drawn by MapLibre (app/maplibre.js). It shows when you press
// Show the map, or always when Settings says so; until then opening an event sends nothing
// anywhere. The place is the calendar's own, else its address found once (app/event-place.js),
// the same one the Map view and the weather line use.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { placeOf } from './event-place.js';
import { mapLibre, STYLE } from './maplibre.js';

/** How close the map starts: a few streets around the place. */
const ZOOM = 14;

/** @param {{ e: import('./place-words.js').Placed & { key: string, title: string, place?: string | null, address?: string | null } }} props */
export function EventMapSnippet({ e }) {
  const box = useRef(/** @type {HTMLDivElement | null} */ (null));
  const [state, setState] = useState(/** @type {'loading' | 'ready' | 'nowhere' | 'failed'} */ ('loading'));
  useEffect(() => {
    let gone = false;
    /** @type {any} */
    let made = null;
    setState('loading');
    (async () => {
      const where = await placeOf(e);
      if (gone) return;
      if (!where) { setState('nowhere'); return; }
      try {
        const m = await mapLibre();
        if (gone || !box.current) return;
        made = new m.Map({ container: box.current, style: STYLE, center: [where.lon, where.lat], zoom: ZOOM, attributionControl: { compact: true }, cooperativeGestures: true });
        made.addControl(new m.NavigationControl({ showCompass: false }), 'top-right');
        const pin = document.createElement('span');
        pin.className = 'fr-map-pin';
        new m.Marker({ element: pin, anchor: 'bottom' }).setLngLat([where.lon, where.lat]).addTo(made);
        setState('ready');
      } catch (err) {
        console.warn('The map', err);
        if (!gone) setState('failed');
      }
    })();
    return () => { gone = true; made?.remove(); };
  }, [e.key, e.lat, e.lon]);
  if (state === 'nowhere') return <p class="fr-hint fr-event-snippet">{t('frame.event.map.nowhere')}</p>;
  if (state === 'failed') return <p class="fr-hint fr-event-snippet">{t('frame.event.map.cant')}</p>;
  return <div class="fr-event-snippet fr-event-snippet__map" ref={box} role="region" aria-label={t('frame.event.map.label', { place: e.place || e.address || e.title })} aria-busy={state === 'loading'} />;
}
