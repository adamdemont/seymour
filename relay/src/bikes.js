// Bikes near me (Local > Transit, December 20, 2026): docks and bikes at the nearest bike-share stations,
// or free-floating bikes and scooters near a point, from each system's open GBFS feed (CC BY 4.0, listed
// by the Mobility Database: core/lists/gbfs.js). Only systems on that list are asked, and only at the
// addresses their own feed index gives on the same host, so the relay can't be pointed anywhere else.
// The point comes rounded to about 100 yards and is never sent on: the feeds are whole-system lists.

import SYSTEMS from '../../core/lists/gbfs.js';
import { USER_AGENT } from './fetcher.js';

const MILE = 1609.344;
/** Distance in miles between two points (haversine). @param {number} a1 @param {number} o1 @param {number} a2 @param {number} o2 */
export const miles = (a1, o1, a2, o2) => {
  const r = Math.PI / 180;
  const h = Math.sin(((a2 - a1) * r) / 2) ** 2 + Math.cos(a1 * r) * Math.cos(a2 * r) * Math.sin(((o2 - o1) * r) / 2) ** 2;
  return (2 * 6_371_000 * Math.asin(Math.sqrt(h))) / MILE;
};

/** The listed systems whose area (with a mile to spare) holds the point, nearest middle first, at most three. @param {number} lat @param {number} lon @param {any[]} [list] */
export function systemsAt(lat, lon, list = SYSTEMS) {
  const pad = 0.015;
  return list
    .filter((s) => lat >= s.box[0] - pad && lat <= s.box[1] + pad && lon >= s.box[2] - pad && lon <= s.box[3] + pad)
    .map((s) => ({ s, d: miles(lat, lon, (s.box[0] + s.box[1]) / 2, (s.box[2] + s.box[3]) / 2) }))
    .sort((a, b) => a.d - b.d).slice(0, 3).map((x) => x.s);
}

// Lyft runs Citi Bike, Divvy, Capital Bikeshare, Bay Wheels and others: each system's index lives on
// its own domain and lists feeds on Lyft's shared host.
const SHARED_HOSTS = new Set(['gbfs.lyft.com']);

/** A feed's address from a GBFS index (version 2: data.<language>.feeds; version 3: data.feeds), only on the index's own host. @param {any} index @param {string} from @param {string[]} names */
export function feedUrl(index, from, names) {
  const d = index?.data;
  const feeds = Array.isArray(d?.feeds) ? d.feeds : (d?.en?.feeds ?? Object.values(d ?? {}).find((x) => Array.isArray(/** @type {any} */ (x)?.feeds))?.feeds ?? []);
  const host = new URL(from).host;
  for (const n of names) {
    const f = feeds.find((/** @type {any} */ x) => x?.name === n);
    if (typeof f?.url !== 'string') continue;
    try { const u = new URL(f.url); if (u.protocol === 'https:' && (u.host === host || SHARED_HOSTS.has(u.host))) return u.href; } catch { /* not an address */ }
  }
  return null;
}

/** A GBFS name: a string (version 2) or a list of { text, language } (version 3). @param {unknown} v */
const nameOf = (v) => {
  const s = typeof v === 'string' ? v : Array.isArray(v) ? (v.find((x) => x?.language?.startsWith?.('en')) ?? v[0])?.text : null;
  return typeof s === 'string' && s.trim() ? s.replace(/\s+/g, ' ').trim().slice(0, 120) : null;
};
const count = (/** @type {unknown} */ v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null);

/** The five nearest stations within a mile, with what each has now. @param {any} info @param {any} status @param {number} lat @param {number} lon */
export function nearStations(info, status, lat, lon) {
  const now = new Map((status?.data?.stations ?? []).map((/** @type {any} */ x) => [String(x.station_id), x]));
  return (info?.data?.stations ?? [])
    .filter((/** @type {any} */ x) => Number.isFinite(x?.lat) && Number.isFinite(x?.lon))
    .map((/** @type {any} */ x) => ({ x, d: miles(lat, lon, x.lat, x.lon) }))
    .filter((/** @type {any} */ y) => y.d <= 1)
    .sort((/** @type {any} */ a, /** @type {any} */ b) => a.d - b.d).slice(0, 5)
    .map(({ x, d }) => {
      const s = /** @type {any} */ (now.get(String(x.station_id)) ?? {});
      return { name: nameOf(x.name) ?? '?', miles: Math.round(d * 10) / 10, bikes: count(s.num_vehicles_available ?? s.num_bikes_available), ebikes: count(s.num_ebikes_available), docks: count(s.num_docks_available), renting: s.is_renting !== false && s.is_renting !== 0 };
    });
}

/** Free-floating bikes and scooters within a quarter mile: how many, and the nearest. @param {any} free @param {number} lat @param {number} lon */
export function nearFree(free, lat, lon) {
  const list = free?.data?.vehicles ?? free?.data?.bikes ?? [];
  const ds = list.filter((/** @type {any} */ v) => Number.isFinite(v?.lat) && Number.isFinite(v?.lon) && !v.is_reserved && !v.is_disabled)
    .map((/** @type {any} */ v) => miles(lat, lon, v.lat, v.lon)).filter((/** @type {number} */ d) => d <= 0.25);
  return { count: ds.length, nearest: ds.length ? Math.round(Math.min(...ds) * 100) / 100 : null };
}

/** @param {string} href @param {number} keep seconds Cloudflare may keep it */
async function json(href, keep) {
  try {
    const r = await fetch(href, { headers: { 'user-agent': USER_AGENT, accept: 'application/json' }, signal: AbortSignal.timeout(10_000), cf: { cacheTtl: keep } });
    if (!r.ok) { r.body?.cancel(); return null; }
    return await r.json();
  } catch { return null; }
}

/** What each system near the point has now. @param {number} lat @param {number} lon */
export async function bikesNear(lat, lon) {
  const systems = systemsAt(lat, lon);
  const out = await Promise.all(systems.map(async (s) => {
    const index = await json(s.url, 3_600);
    if (!index) return { name: s.name, city: s.city, ok: false, why: 'index' };
    const infoUrl = feedUrl(index, s.url, ['station_information']);
    const statusUrl = feedUrl(index, s.url, ['station_status']);
    const freeUrl = feedUrl(index, s.url, ['vehicle_status', 'free_bike_status']);
    const [info, status, free] = await Promise.all([infoUrl ? json(infoUrl, 86_400) : null, statusUrl ? json(statusUrl, 60) : null, freeUrl ? json(freeUrl, 60) : null]);
    const stations = info && status ? nearStations(info, status, lat, lon) : [];
    return { name: s.name, city: s.city, ok: Boolean(info || free), ...(info || free ? {} : { why: infoUrl || freeUrl ? 'feeds' : 'no feeds' }), stations, free: free ? nearFree(free, lat, lon) : null };
  }));
  return { systems: out };
}
