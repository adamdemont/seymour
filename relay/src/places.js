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

/**
 * A place for My places (December 11): a city, town or ZIP code by name, with where it is
 * to two decimals and its country; or, for "Use my location", the town at a point (sent
 * to two decimals, about a kilometer). Five-digit numbers are US ZIP codes. Kept a month.
 * commons' places data answers first (with each place's key as ref); OpenStreetMap when it can't.
 *
 *   GET /api/svc/places/find?q=words  →  { results: [{ name, label, lat, lon, country, ref? }], credit }
 *   GET /api/svc/places/find?lat=..&lon=..  →  the same, one result at most
 */
export function trimmedTowns(data) {
  const out = [];
  const seen = new Set();
  for (const p of Array.isArray(data) ? data : data?.lat ? [data] : []) {
    const lat = Number(p?.lat);
    const lon = Number(p?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    const a = p.address ?? {};
    const town = str(a.city ?? a.town ?? a.village ?? a.hamlet ?? a.municipality ?? a.suburb ?? a.county, 80);
    const country = typeof a.country_code === 'string' && /^[a-z]{2}$/i.test(a.country_code) ? a.country_code.toUpperCase() : null;
    const name = town ?? str(p.name, 80) ?? str(a.postcode, 20) ?? str(a.state, 80);
    if (!name) continue;
    const label = [name, str(a.state, 80), country === 'US' ? 'US' : str(a.country, 80)].filter(Boolean).join(', ');
    const r = { name, label, lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100, country };
    const k = `${r.label}|${r.lat}|${r.lon}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
  }
  return out.slice(0, 6);
}

// commons' places data (docs/commons.md): GeoNames' towns and ZIP codes with stable keys
// (locality:gn4174757, postal:US-33901), served by Adam's own API. Asked first for My places;
// OpenStreetMap's search answers when it can't. PLACES_DATA_KEY, a secret, is sent if the
// API ever asks for one.
export const COMMONS_PLACES = { api: 'https://data.adamdemont.com', timeoutMs: 6_000, limit: 6 };
export const GEONAMES_CREDIT = 'GeoNames (CC BY 4.0)';

/** @param {any} env @param {string} path @param {RequestInit} [init] */
async function commonsAsk(env, path, init = {}) {
  const headers = { accept: 'application/json', 'user-agent': USER_AGENT, ...(init.body ? { 'content-type': 'application/json' } : {}) };
  if (env?.PLACES_DATA_KEY) headers.authorization = `Bearer ${env.PLACES_DATA_KEY}`;
  const r = await fetch(`${env?.PLACES_DATA_URL || COMMONS_PLACES.api}${path}`, { ...init, headers, signal: AbortSignal.timeout(COMMONS_PLACES.timeoutMs) });
  if (!r.ok) { r.body?.cancel(); throw new Error(`places data: ${r.status}`); }
  return r.json();
}

/**
 * My places from commons: the search's towns and ZIP codes (or the town nearest a point),
 * each resolved in one batch for its state and country. Returns null when the API can't
 * answer, so OpenStreetMap is asked instead; [] when it answered with nothing.
 * @param {any} env @param {{ q?: string, lat?: number, lon?: number }} ask
 */
export async function commonsTowns(env, ask) {
  try {
    const near = ask.q ? null : await commonsAsk(env, `/places/near?lat=${ask.lat}&lon=${ask.lon}&limit=1`);
    const hits = near ?? await commonsAsk(env, `/places/search?q=${encodeURIComponent(/** @type {string} */ (ask.q))}&types=Locality,PostalCode&limit=${COMMONS_PLACES.limit}`);
    if (!Array.isArray(hits)) return null;
    const refs = hits.map((h) => (typeof h?.key === 'string' ? h.key : null)).filter(Boolean).slice(0, COMMONS_PLACES.limit);
    if (!refs.length) return [];
    const full = await commonsAsk(env, '/places/resolve', { method: 'POST', body: JSON.stringify({ refs }) });
    const out = [];
    for (const ref of refs) {
      const r = full?.[/** @type {string} */ (ref)];
      const p = r?.place ?? {};
      const lat = Number(p.Latitude);
      const lon = Number(p.Longitude);
      if (!r || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
      const code = str(r.parents?.country?.Code, 2);
      const country = code && /^[A-Z]{2}$/i.test(code) ? code.toUpperCase() : null;
      const zip = r.type === 'PostalCode' ? str(p.Code, 20) : null;
      const name = zip ? (str(r.parents?.locality?.Name, 80) ?? zip) : (str(p.Name, 80) ?? str(p.DisplayName, 80));
      if (!name) continue;
      const where = [name, str(r.parents?.state?.Name, 80), country === 'US' ? 'US' : str(r.parents?.country?.Name, 80)].filter(Boolean).join(', ');
      out.push({ name, label: zip ? `${zip} · ${where}` : where, lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100, country, ref });
    }
    return out;
  } catch { return null; }
}

export async function placesFind(request, env, ctx, url) {
  const q = (url.searchParams.get('q') || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  const rawLat = url.searchParams.get('lat');
  const rawLon = url.searchParams.get('lon');
  const lat = rawLat !== null && rawLat.trim() !== '' && Math.abs(Number(rawLat)) <= 90 ? Math.round(Number(rawLat) * 100) / 100 : null;
  const lon = rawLon !== null && rawLon.trim() !== '' && Math.abs(Number(rawLon)) <= 180 ? Math.round(Number(rawLon) * 100) / 100 : null;
  const near = !q && lat !== null && lon !== null && Number.isFinite(lat) && Number.isFinite(lon);
  if (!q && !near) return answer({ error: 'invalid_request', error_description: 'Send a city, town or ZIP code as q, or lat and lon.' }, 400);
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(`${url.origin}/api/svc/places/find?v=2&${near ? `lat=${lat}&lon=${lon}` : `q=${encodeURIComponent(q.toLowerCase())}`}`);
  const kept = cache ? await cache.match(key) : null;
  if (kept) return new Response(kept.body, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-seymour-cache': 'hit' } });
  const fromCommons = await commonsTowns(env, near ? { lat: /** @type {number} */ (lat), lon: /** @type {number} */ (lon) } : { q });
  if (fromCommons?.length) {
    // A point stays the point you're at, not the town's middle.
    const results = near ? fromCommons.slice(0, 1).map((r) => ({ ...r, lat, lon })) : fromCommons;
    const body = { results, credit: GEONAMES_CREDIT };
    if (cache) ctx?.waitUntil?.(cache.put(key, answer(body, 200, `public, max-age=${30 * 86_400}`)));
    return answer(body);
  }
  const zip = /^\d{5}$/.test(q);
  const ask = near
    ? `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&zoom=10&format=jsonv2&addressdetails=1`
    : zip ? `${PLACES.api}?postalcode=${q}&countrycodes=us&format=jsonv2&addressdetails=1&limit=3`
      : `${PLACES.api}?q=${encodeURIComponent(q)}&featureType=settlement&format=jsonv2&addressdetails=1&limit=8`;
  let data;
  try {
    const r = await fetch(ask, {
      headers: { 'user-agent': USER_AGENT, accept: 'application/json', 'accept-language': 'en', referer: 'https://seymourfeeds.com/' },
      signal: AbortSignal.timeout(PLACES.timeoutMs),
    });
    if (!r.ok) { r.body?.cancel(); return answer({ error: 'unavailable', error_description: "OpenStreetMap's search didn't answer." }, 502); }
    data = await r.json();
  } catch { return answer({ error: 'unavailable', error_description: "OpenStreetMap's search didn't answer." }, 502); }
  let results = trimmedTowns(data);
  // A reverse look-up names the point; keep the point you're at, not the town's middle.
  if (near) results = results.slice(0, 1).map((r) => ({ ...r, lat, lon }));
  if (zip) results = results.map((r) => ({ ...r, label: `${q} · ${r.label}` }));
  const body = { results, credit: OSM_CREDIT };
  if (cache) ctx?.waitUntil?.(cache.put(key, answer(body, 200, `public, max-age=${30 * 86_400}`)));
  return answer(body);
}

// Civic (modules redesign, December 16): who represents a place in Congress, from commons'
// places data (members of Congress from @unitedstates congress-legislators, CC0): a state's
// two senators and, for a congressional district, its representative. The question carries a
// state and a district number only. A day in the edge cache, since members change rarely.
const https = (/** @type {unknown} */ v) => (typeof v === 'string' && /^https:\/\/[^\s"<>]{1,490}$/.test(v) ? v : null);

/** A member of Congress as Civic shows them. @param {any} m */
export function trimMember(m) {
  const phone = typeof m?.phone === 'string' && /^[\d\s().+-]{7,24}$/.test(m.phone) ? m.phone.trim() : null;
  return {
    name: str(m?.name, 120), title: str(m?.title, 80), chamber: m?.chamber === 'Senate' || m?.chamber === 'House' ? m.chamber : null, party: str(m?.party, 40),
    termEnd: typeof m?.termEnd === 'string' && /^\d{4}-\d{2}-\d{2}/.test(m.termEnd) ? m.termEnd.slice(0, 10) : null, rank: m?.stateRank === 'senior' || m?.stateRank === 'junior' ? m.stateRank : null,
    website: https(m?.website), pressFeed: https(m?.pressFeed), contactForm: https(m?.contactForm), phone, office: str(m?.office, 200),
  };
}

/** What to ask for, or a refusal. @param {URL} url */
export function officialsRequest(url) {
  const state = (url.searchParams.get('state') || '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(state)) return { refuse: 'Send a US state as state, like FL.' };
  const raw = (url.searchParams.get('district') || '').toUpperCase();
  const district = raw === 'AL' ? 'AL' : /^\d{1,3}$/.test(raw) && Number(raw) > 0 && Number(raw) < 100 ? String(Number(raw)) : raw ? null : '';
  if (district === null) return { refuse: 'Send the district as a number, or AL for at-large.' };
  return { state, district };
}

export async function placesOfficials(request, env, ctx, url) {
  const ask = officialsRequest(url);
  if (ask.refuse) return answer({ error: 'invalid_request', error_description: ask.refuse }, 400);
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(`${url.origin}/api/svc/places/officials?v=1&state=${ask.state}&district=${ask.district}`);
  const kept = cache ? await cache.match(key) : null;
  if (kept) return new Response(kept.body, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-seymour-cache': 'hit' } });
  try {
    const stateKey = `state:US-${ask.state}`;
    const refs = [stateKey];
    let districtKey = null;
    let districtName = null;
    if (ask.district) {
      const hits = await commonsAsk(env, `/places/search?q=${encodeURIComponent(`${ask.state}-${ask.district}`)}&types=District&state=US-${ask.state}&limit=5`);
      // "Florida's 14th Congressional District", or "…'s At-large Congressional District": the number must match, never a near one.
      const n = Number(ask.district);
      const nth = n % 100 >= 11 && n % 100 <= 13 ? `${n}th` : `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' })[n % 10] ?? 'th'}`;
      const want = ask.district === 'AL' ? /at-large|delegate district/i : new RegExp(`(^|\\s)${nth}\\s`, 'i');
      const hit = (Array.isArray(hits) ? hits : []).find((h) => typeof h?.key === 'string' && h.key.startsWith('district:cd') && typeof h.name === 'string' && want.test(h.name));
      if (hit) { districtKey = hit.key; refs.push(hit.key); }
    }
    const full = await commonsAsk(env, '/places/resolve', { method: 'POST', body: JSON.stringify({ refs }) });
    const st = full?.[stateKey];
    if (!st) return answer({ error: 'not_found', error_description: 'No US state by that code.' }, 404);
    const d = districtKey ? full?.[districtKey] : null;
    districtName = str(d?.place?.Name ?? d?.place?.DisplayName, 120);
    const body = {
      state: str(st.place?.Name, 80), senators: (Array.isArray(st.senators) ? st.senators : []).map(trimMember).filter((m) => m.name).slice(0, 2),
      district: ask.district ? { asked: `${ask.state}-${ask.district}`, name: districtName, found: Boolean(d), representative: d?.representative ? trimMember(d.representative) : null } : null,
      delegates: (Array.isArray(st.representatives) ? st.representatives : []).map(trimMember).filter((m) => m.name).slice(0, 2),
      credit: 'Members of Congress from the @unitedstates project (CC0), through commons places data',
    };
    if (cache) ctx?.waitUntil?.(cache.put(key, answer(body, 200, 'public, max-age=86400')));
    return answer(body);
  } catch {
    return answer({ error: 'unavailable', error_description: "The places data didn't answer." }, 502);
  }
}

// Places (modules redesign, December 16; prototype "Places"): what commons' places data knows
// about one of your places, by its places key (postal:US-33901, locality:gn4155995): its
// county, state, metro area and time zone, its climate (NOAA normals: freeze dates, highs and
// lows), the congressional districts its ZIP code reaches (commons 1.23.0), and the holidays
// ahead. The question carries only the place's key. A week in the edge cache: places change
// with releases, not by the hour. Unknown stays empty.
const num = (/** @type {unknown} */ v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const point = (/** @type {unknown} */ v) => (v !== null && v !== '' && Number.isFinite(Number(v ?? NaN)) ? Math.round(Number(v) * 100) / 100 : null);
const mmdd = (/** @type {unknown} */ v) => (typeof v === 'string' && /^\d{2}-\d{2}$/.test(v) ? v : null);
const placeKeyOk = (/** @type {string} */ k) => /^[a-z]+:[A-Za-z0-9._-]{1,60}$/.test(k);

/** A place's climate from its statistics profile, or null when it has none. @param {any} p */
export function climateOf(p) {
  if (!p || typeof p !== 'object') return null;
  const c = {
    avgHigh: num(p.AvgHighF), avgLow: num(p.AvgLowF), summerHigh: num(p.SummerHighF), winterLow: num(p.WinterLowF), rain: num(p.AnnualPrecipIn), snow: num(p.AnnualSnowIn),
    lastFreeze: mmdd(p.LastSpringFreeze), firstFreeze: mmdd(p.FirstFallFreeze), freezeFree: num(p.FreezeFreeDays), from: str(p.ClimateFrom, 120), period: str(p.ClimatePeriod, 20),
  };
  return Object.entries(c).some(([k, v]) => v !== null && k !== 'period' && k !== 'from') ? c : null;
}

/** The answer for a place from its resolve answers (the place, then its ZIP's, its town's), and holidays. @param {any} r @param {any} zipR @param {any} townR @param {any[]} hols @param {number} now */
export function aboutOf(r, zipR, townR, hols, now) {
  const p = r?.place ?? {};
  const parents = r?.parents ?? {};
  const stateCode = str(parents.state?.Abbreviation, 4) ?? (typeof parents.state?.Code === 'string' ? parents.state.Code.replace(/^[A-Z]{2}-/, '').slice(0, 4) : null);
  const zip = r?.type === 'PostalCode' ? str(p.Code, 10) : str(r?.defaultPostalCode, 10);
  const districts = (zipR ?? r)?.congressionalDistricts;
  const today = new Date(now).toISOString().slice(0, 10);
  const until = new Date(now + 366 * 86_400_000).toISOString().slice(0, 10);
  return {
    ref: str(r?.key, 80), type: str(r?.type, 20), name: str(p.Name ?? p.DisplayName ?? p.Code, 120), zip,
    town: r?.type === 'Locality' ? str(p.Name, 120) : str(parents.locality?.Name, 120), townKey: r?.type === 'Locality' ? str(r.key, 80) : str(parents.locality?.Key, 80),
    county: str(parents.county?.FullName ?? parents.county?.Name, 120), state: stateCode ? { code: stateCode, name: str(parents.state?.Name, 80) } : null,
    countyKey: str(parents.county?.Key, 80), stateKey: str(parents.state?.Key, 80), metroKey: str(r?.metroArea?.Key, 80),
    // The middle of the place, to about a mile, for its weather; never an address.
    lat: point(p.Latitude), lon: point(p.Longitude),
    country: str(parents.country?.Code, 2), metro: str(r?.metroArea?.Name ?? r?.metroArea?.DisplayName, 160), timeZone: str(r?.timeZone, 60),
    climate: climateOf(r?.profile) ?? climateOf(townR?.profile),
    districts: (Array.isArray(districts) ? districts : []).map((d) => ({ shortName: str(d?.shortName, 12), name: str(d?.name, 120), share: num(d?.share), isPrimary: Boolean(d?.isPrimary) })).filter((d) => d.shortName).slice(0, 4),
    holidays: (Array.isArray(hols) ? hols : [])
      .filter((h) => typeof h?.date === 'string' && (!h.state || h.state === stateCode) && (h.observed ?? h.date) >= today && (h.observed ?? h.date) <= until)
      .map((h) => ({ name: str(h.name, 120), date: str(h.date, 10), observed: str(h.observed, 10), type: str(h.type, 40), state: str(h.state, 4) }))
      .filter((h) => h.name).slice(0, 24),
    // A ZIP's USDA plant hardiness zone (2023 map, PRISM Climate Group, Oregon State University) and the
    // electric utilities that serve it with their average rates (NREL from EIA-861, CC BY 4.0), December 20.
    hardiness: hardinessOf(zipR ?? r),
    electricUtilities: (Array.isArray((zipR ?? r)?.electricUtilities) ? (zipR ?? r).electricUtilities : [])
      .map((u) => ({ eiaId: num(u?.eiaId), name: str(u?.name, 120), ownership: str(u?.ownership, 40), residentialRate: num(u?.residentialRate), rateYear: num(u?.rateYear) }))
      .filter((u) => u.name).slice(0, 8),
    credit: 'GeoNames (CC BY 4.0), US Census, NOAA climate normals, @unitedstates (CC0), the USDA Plant Hardiness Zone Map (PRISM Climate Group, Oregon State University) and NREL utility rates from EIA-861 (CC BY 4.0), through commons places data',
  };
}

/** A ZIP's hardiness zone ("10a") and its coldest-night range in °F ("30 to 35"), or null. @param {any} r */
function hardinessOf(r) {
  const zone = typeof r?.place?.HardinessZone === 'string' && /^\d{1,2}[ab]$/.test(r.place.HardinessZone) ? r.place.HardinessZone : null;
  if (!zone) return null;
  const range = typeof r.place.HardinessRangeF === 'string' && /^-?\d{1,3} to -?\d{1,3}$/.test(r.place.HardinessRangeF) ? r.place.HardinessRangeF : null;
  return { zone, rangeF: range };
}

export async function placesAbout(request, env, ctx, url) {
  const ref = (url.searchParams.get('ref') || '').trim();
  if (!placeKeyOk(ref)) return answer({ error: 'invalid_request', error_description: 'Send a places key as ref, like postal:US-33901.' }, 400);
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(`${url.origin}/api/svc/places/about?v=3&ref=${encodeURIComponent(ref)}`);
  const kept = cache ? await cache.match(key) : null;
  if (kept) return new Response(kept.body, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-seymour-cache': 'hit' } });
  try {
    const first = await commonsAsk(env, '/places/resolve', { method: 'POST', body: JSON.stringify({ refs: [ref] }) });
    const r = first?.[ref];
    if (!r) return answer({ error: 'not_found', error_description: 'No place by that key.' }, 404);
    const more = [];
    const zip = r.type === 'Locality' && typeof r.defaultPostalCode === 'string' && /^\d{5}$/.test(r.defaultPostalCode) && r.parents?.country?.Code === 'US' ? r.defaultPostalCode : null;
    const town = r.type === 'PostalCode' && typeof r.parents?.locality?.Key === 'string' ? r.parents.locality.Key : null;
    if (zip) more.push(zip);
    if (town && !r.profile) more.push(town);
    const second = more.length ? await commonsAsk(env, '/places/resolve', { method: 'POST', body: JSON.stringify({ refs: more }) }).catch(() => ({})) : {};
    const cc = typeof r.parents?.country?.Code === 'string' ? r.parents.country.Code : (r.type === 'Country' ? r.place?.Code : null);
    const year = new Date().getUTCFullYear();
    const hols = cc && /^[A-Z]{2}$/.test(cc)
      ? (await Promise.all([year, year + 1].map((y) => commonsAsk(env, `/places/holidays?country=${cc}&year=${y}`).catch(() => [])))).flat()
      : [];
    const body = aboutOf(r, zip ? second?.[zip] : null, town ? second?.[town] : null, hols, Date.now());
    if (cache) ctx?.waitUntil?.(cache.put(key, answer(body, 200, `public, max-age=${7 * 86_400}`)));
    return answer(body);
  } catch {
    return answer({ error: 'unavailable', error_description: "The places data didn't answer." }, 502);
  }
}
