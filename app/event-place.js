// Where an in-person event is on the map (7.1.1, 7.2.8): the coordinates its calendar gives
// (iCalendar's GEO), else its address or venue looked up once through the relay
// (OpenStreetMap, cached a month there) and kept with the event, so the map and the
// weather line share them and other devices don't ask again. Online events have none.

import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { lookupWords, inPerson } from './place-words.js';

export { lookupWords, inPerson } from './place-words.js';

/** @typedef {import('./place-words.js').Placed} Placed */

const asked = new Map();

/**
 * Its coordinates, looking them up the first time. Null when it's online or can't be found.
 * @param {Placed} e
 * @returns {Promise<{ lat: number, lon: number } | null>}
 */
export async function placeOf(e) {
  if (e.lat != null && e.lon != null) return { lat: e.lat, lon: e.lon };
  if (!inPerson(e)) return null;
  const q = lookupWords(e);
  if (!asked.has(q)) {
    asked.set(q, (async () => {
      try {
        const r = await fetch(`/api/svc/places/locate?q=${encodeURIComponent(q)}`, { credentials: 'omit', headers: { accept: 'application/json', 'x-seymour-device': library.info?.deviceId ?? '' } });
        if (!r.ok) { asked.delete(q); return null; }
        const a = await r.json();
        return typeof a?.lat === 'number' && typeof a?.lon === 'number' ? { lat: a.lat, lon: a.lon } : null;
      } catch { asked.delete(q); return null; }
    })());
  }
  const found = await asked.get(q);
  if (found) await library.change(store.eventPlace(e.key, found.lat, found.lon)).catch(() => {});
  return found ?? null;
}
