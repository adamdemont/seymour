// Places near a ZIP or a saved place, from the maps that federal agencies publish. Shared by the health lookups; not a subject of its own.
import { NoAnswer } from './net.js';
import { num, round } from './keep.js';

/** The ZIP typed, or the one of your default place. */
export const zipOf = (s, typed) => /^\s*(\d{5})(?:-\d{4})?\s*$/.exec(String(typed ?? ''))?.[1] ?? (String(typed ?? '').trim() ? null : /^postal:US-(\d{5})$/.exec(home(s)?.PlaceKey ?? '')?.[1] ?? null);
export const home = (s) => s.where('SavedPlaces', { IsDefault: 1 })[0] ?? s.all('SavedPlaces')[0] ?? null;
/** Where to look: the middle of your default place, to about a mile. */
export const spot = (s) => { const p = home(s); const lat = num(p?.Latitude); const lon = num(p?.Longitude); return lat === null || lon === null ? null : { lat: round(lat, 2), lon: round(lon, 2), name: p.Name }; };
export const NO_PLACE = 'Save the town you live in under Weather first, so Seymour knows where to look.';
/** What the places data knows about a ZIP: county, state and the middle point. */
export const aboutZip = (net, zip) => net.relay('places', `About ZIP ${zip}`, `/api/svc/places/about?ref=postal:US-${zip}`);
const rad = (d) => (d * Math.PI) / 180;
export const miles = (a, b) => { const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2; return round(2 * 3958.8 * Math.asin(Math.min(1, Math.sqrt(h))), 1); };
/** One question to an ArcGIS map: everything inside a square around a point. */
export async function around(net, service, words, layer, at, { far = 10, where = '1=1', fields = '*', n = 100, shape = true, more = {} } = {}) {
  const up = far / 69; const side = up / Math.max(0.2, Math.cos(rad(at.lat))); const box = [at.lon - side, at.lat - up, at.lon + side, at.lat + up].map((x) => x.toFixed(4)).join(',');
  const q = new URLSearchParams({ where, geometry: box, geometryType: 'esriGeometryEnvelope', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', outFields: fields, returnGeometry: String(shape), outSR: '4326', resultRecordCount: String(n), f: 'json', ...more });
  const a = await net.json(service, words, `${layer}/query?${q}`); if (a.error || !Array.isArray(a.features)) throw new NoAnswer('failed', 'The map did not answer that. Try again later.'); return a.features;
}
export const titled = (t) => (typeof t === 'string' && t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Llc|Pllc|Pc|Md|Do|Dds|Dmd|Ii|Iii|Us|Va|Uhs|Ny|Inc)\b/g, (m) => (m === 'Inc' ? m : m.toUpperCase())) : t);
