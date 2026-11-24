// MapLibre for Seymour's maps (7.1.1 Events' Map view, 7.2 an event's map): loaded only
// when a map is shown, under Seymour's own Trusted Types policies, its worker from
// Seymour's own site (security/csp.js allows nothing else). The map pictures come from
// OpenFreeMap: no key, no account, no cookies; OpenStreetMap's data, credited on the map.

import { scriptURL } from '@core/trusted.js';
import { inertHTML } from './inert.js';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

/** OpenFreeMap's style. */
export const STYLE = 'https://tiles.openfreemap.org/styles/liberty';

/** @type {Promise<any> | null} */
let loading = null;

/** MapLibre, set up once for every map on the page. */
export function mapLibre() {
  loading ??= import('maplibre-gl').then((m) => {
    m.setTrustedTypesPolicy({ createHTML: inertHTML, createScriptURL: scriptURL });
    m.setWorkerUrl(new URL(workerUrl, location.href).href);
    return m;
  }).catch((e) => { loading = null; throw e; });
  return loading;
}
