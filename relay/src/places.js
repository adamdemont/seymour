// Places by name (modules/events.md, Follow a place; 7.3.2): a library, venue, park or
// city found in OpenStreetMap through its Nominatim search, with the website its map entry
// lists, so Add can look on that site for the calendar it publishes. No key; Nominatim's
// usage policy asks for an application that says who it is, light use and cached answers:
// the same words are answered from Cloudflare's cache for a week, a device may search 30
// times a minute (LIMIT_SERVICE), and each search is one request. OpenStreetMap's data is
// © OpenStreetMap contributors (ODbL), and Add credits it beside the results. Wikidata is
// asked too, for the official website it records for a city, library or venue (CC0; the
// map often has no website for a city): one search and one look-up of its top matches.
//
//   GET /api/svc/places/search?q=words  →  { results: [{ name, url, kind, where }], credit }

import { USER_AGENT } from './fetcher.js';

export const PLACES = { api: 'https://nominatim.openstreetmap.org/search', wikidata: 'https://www.wikidata.org/w/api.php', limit: 15, keep: 8, cacheSeconds: 7 * 86_400, timeoutMs: 10_000 };
export const OSM_CREDIT = '© OpenStreetMap contributors';

const answer = (body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
});
const str = (v, max = 300) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

/** A website as an address, from what a map entry says. @param {any} tags */
function websiteOf(tags) {
  const raw = str(tags?.website, 2000) ?? str(tags?.['contact:website'], 2000) ?? str(tags?.url, 2000);
  if (!raw) return null;
  const s = raw.split(';')[0].trim();
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch { return null; }
}

/** Nominatim's answer, cut to places with a website, one per site. @param {any} data */
export function trimmedPlaces(data) {
  const seen = new Set();
  const results = [];
  for (const p of Array.isArray(data) ? data : []) {
    const url = websiteOf(p?.extratags);
    if (!url) continue;
    const host = new URL(url).hostname.replace(/^www\./, '');
    if (seen.has(host)) continue;
    seen.add(host);
    const a = p.address ?? {};
    const where = [a.city ?? a.town ?? a.village ?? a.municipality ?? a.county, a.state, a.country_code?.toUpperCase()].map((x) => str(x, 80)).filter(Boolean).join(', ');
    results.push({ name: str(p.name, 200) ?? str(p.display_name, 200) ?? host, url, kind: str(p.type, 40), where: where || null });
  }
  return { results: results.slice(0, PLACES.keep), credit: OSM_CREDIT };
}

/** Wikidata's matches for a name with the official website each records (P856). @param {string} q */
export async function wikidataPlaces(q) {
  const headers = { 'user-agent': USER_AGENT, accept: 'application/json' };
  const ask = async (/** @type {Record<string, string>} */ params) => {
    const u = new URL(PLACES.wikidata);
    for (const [k, v] of Object.entries({ format: 'json', origin: '*', ...params })) u.searchParams.set(k, v);
    const r = await fetch(u.href, { headers, signal: AbortSignal.timeout(PLACES.timeoutMs) });
    return r.ok ? r.json() : null;
  };
  try {
    const found = await ask({ action: 'wbsearchentities', search: q, language: 'en', uselang: 'en', type: 'item', limit: '8' });
    const ids = (found?.search ?? []).map((x) => x.id).filter((id) => /^Q\d+$/.test(id));
    if (!ids.length) return [];
    const got = await ask({ action: 'wbgetentities', ids: ids.join('|'), props: 'labels|descriptions|claims', languages: 'en' });
    const out = [];
    for (const id of ids) {
      const e = got?.entities?.[id];
      const site = e?.claims?.P856?.find((c) => c?.rank !== 'deprecated')?.mainsnak?.datavalue?.value;
      const url = websiteOf({ website: site });
      if (!url) continue;
      out.push({ name: str(e.labels?.en?.value, 200) ?? id, url, kind: null, where: str(e.descriptions?.en?.value, 120) });
    }
    return out;
  } catch { return []; }
}

/**
 * Where an event is, from its address or venue (7.1.1's map, 7.2.8's weather): Nominatim's
 * best match, for an event whose calendar gives words but no coordinates. Kept a month in
 * Cloudflare's cache, so each address is asked once.
 *
 *   GET /api/svc/places/locate?q=words  →  { lat, lon, credit } or { lat: null, lon: null }
 */
export async function placesLocate(request, env, ctx, url) {
  const q = (url.searchParams.get('q') || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!q) return answer({ error: 'invalid_request', error_description: 'Send the address or place as q.' }, 400);
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(`${url.origin}/api/svc/places/locate?v=1&q=${encodeURIComponent(q.toLowerCase())}`);
  const kept = cache ? await cache.match(key) : null;
  if (kept) return new Response(kept.body, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-seymour-cache': 'hit' } });
  let data;
  try {
    const r = await fetch(`${PLACES.api}?q=${encodeURIComponent(q)}&format=jsonv2&limit=1`, {
      headers: { 'user-agent': USER_AGENT, accept: 'application/json', 'accept-language': 'en', referer: 'https://seymourfeeds.com/' },
      signal: AbortSignal.timeout(PLACES.timeoutMs),
    });
    if (!r.ok) { r.body?.cancel(); return answer({ error: 'unavailable', error_description: "OpenStreetMap's search didn't answer." }, 502); }
    data = await r.json();
  } catch { return answer({ error: 'unavailable', error_description: "OpenStreetMap's search didn't answer." }, 502); }
  const p = Array.isArray(data) ? data[0] : null;
  const lat = Number(p?.lat);
  const lon = Number(p?.lon);
  const found = Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  const body = found ? { lat: Math.round(lat * 1e5) / 1e5, lon: Math.round(lon * 1e5) / 1e5, credit: OSM_CREDIT } : { lat: null, lon: null, credit: null };
  if (cache) ctx?.waitUntil?.(cache.put(key, answer(body, 200, `public, max-age=${30 * 86_400}`)));
  return answer(body);
}

export async function placesSearch(request, env, ctx, url) {
  const q = (url.searchParams.get('q') || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!q) return answer({ error: 'invalid_request', error_description: 'Send the words to search for as q.' }, 400);
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(`${url.origin}/api/svc/places/search?v=1&q=${encodeURIComponent(q.toLowerCase())}`);
  const kept = cache ? await cache.match(key) : null;
  if (kept) return new Response(kept.body, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-seymour-cache': 'hit' } });
  const map = (async () => {
    try {
      const r = await fetch(`${PLACES.api}?q=${encodeURIComponent(q)}&format=jsonv2&extratags=1&addressdetails=1&limit=${PLACES.limit}`, {
        headers: { 'user-agent': USER_AGENT, accept: 'application/json', 'accept-language': 'en', referer: 'https://seymourfeeds.com/' },
        signal: AbortSignal.timeout(PLACES.timeoutMs),
      });
      if (!r.ok) { r.body?.cancel(); return null; }
      return await r.json();
    } catch { return null; }
  })();
  const [data, wiki] = await Promise.all([map, wikidataPlaces(q)]);
  if (data === null && !wiki.length) return answer({ error: 'unavailable', error_description: "Neither OpenStreetMap's search nor Wikidata answered." }, 502);
  // Wikidata's first (a city's or a library's official site), then the map's, one per site.
  const fromMap = trimmedPlaces(data ?? []).results;
  const seen = new Set();
  const results = [];
  for (const p of [...wiki, ...fromMap]) {
    const host = new URL(p.url).hostname.replace(/^www\./, '');
    if (seen.has(host)) continue;
    seen.add(host);
    results.push(p);
  }
  const body = { results: results.slice(0, PLACES.keep), credit: fromMap.length ? OSM_CREDIT : null };
  if (cache) ctx?.waitUntil?.(cache.put(key, answer(body, 200, `public, max-age=${PLACES.cacheSeconds}`)));
  return answer(body);
}
