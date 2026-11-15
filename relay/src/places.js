// Places by name (modules/events.md, Follow a place; 7.3.2): a library, venue, park or
// city found in OpenStreetMap through its Nominatim search, with the website its map entry
// lists, so Add can look on that site for the calendar it publishes. No key; Nominatim's
// usage policy asks for an application that says who it is, light use and cached answers:
// the same words are answered from Cloudflare's cache for a week, a device may search 30
// times a minute (LIMIT_SERVICE), and each search is one request. OpenStreetMap's data is
// © OpenStreetMap contributors (ODbL), and Add credits it beside the results.
//
//   GET /api/svc/places/search?q=words  →  { results: [{ name, url, kind, where }], credit }

import { USER_AGENT } from './fetcher.js';

export const PLACES = { api: 'https://nominatim.openstreetmap.org/search', limit: 15, keep: 8, cacheSeconds: 7 * 86_400, timeoutMs: 10_000 };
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

export async function placesSearch(request, env, ctx, url) {
  const q = (url.searchParams.get('q') || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!q) return answer({ error: 'invalid_request', error_description: 'Send the words to search for as q.' }, 400);
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(`${url.origin}/api/svc/places/search?v=1&q=${encodeURIComponent(q.toLowerCase())}`);
  const kept = cache ? await cache.match(key) : null;
  if (kept) return new Response(kept.body, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-seymour-cache': 'hit' } });
  let r;
  try {
    r = await fetch(`${PLACES.api}?q=${encodeURIComponent(q)}&format=jsonv2&extratags=1&addressdetails=1&limit=${PLACES.limit}`, {
      headers: { 'user-agent': USER_AGENT, accept: 'application/json', 'accept-language': 'en', referer: 'https://seymourfeeds.com/' },
      signal: AbortSignal.timeout(PLACES.timeoutMs),
    });
  } catch {
    return answer({ error: 'unavailable', error_description: "OpenStreetMap's search didn't answer." }, 502);
  }
  if (!r.ok) {
    r.body?.cancel();
    return answer({ error: r.status === 429 ? 'slow_down' : 'unavailable', error_description: `OpenStreetMap's search answered ${r.status}.` }, r.status === 429 ? 429 : 502);
  }
  let data;
  try { data = await r.json(); } catch { return answer({ error: 'unavailable', error_description: 'OpenStreetMap sent an unreadable answer.' }, 502); }
  const body = trimmedPlaces(data);
  if (cache) ctx?.waitUntil?.(cache.put(key, answer(body, 200, `public, max-age=${PLACES.cacheSeconds}`)));
  return answer(body);
}
