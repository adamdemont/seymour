// Open government data for the in-depth tools (December 19): free services, four of them with a free
// key that is a Cloudflare secret and never leaves the relay. A service whose key isn't set answers
// 503 not_set_up, and /api/config says which are ready, so a tool says so instead of failing. Every
// answer is cut to what the tool shows and kept in the edge cache, so many devices asking the same
// question cost the service one request. Only what the tool needs is sent: a USDOT or MC number, a
// location rounded to about a kilometer, a park code, a product name. Nothing about the person.
//
//   /api/svc/movers/check?usdot=|mc=      FMCSA QCMobile: a mover's registration (FMCSA_WEBKEY)
//   /api/svc/solar?lat=&lon=&kw=          PVWatts v8: a year of solar output (NREL_API_KEY, developer.nlr.gov)
//   /api/svc/fires?lat=&lon=              NASA FIRMS: fire detections within about 60 miles, 2 days (NASA_FIRMS_MAP_KEY)
//   /api/svc/parks/alerts?park=           NPS: a park's alerts, or parks matching words (NPS_API_KEY)
//   /api/svc/security/kev?q=              CISA Known Exploited Vulnerabilities naming a product (no key)
//   /api/svc/flood?lat=&lon=              FEMA's flood map (NFHL): the flood zone at a point (no key)
//   /api/svc/water?city=&state=           EPA SDWIS: the community water systems serving a town, with their violations (no key)
//   /api/svc/area?zip=                    Census ACS 5-year: a ZIP code area's rent, home value, income and homes (CENSUS_API_KEY)
//   /api/svc/rent?zip=                    HUD: the fair market rent where a ZIP code is, by bedrooms (HUD_API_TOKEN)
//
// Each service's own documentation, checked December 19, 2026: mobile.fmcsa.dot.gov/QCDevsite/docs/qcApi
// and apiElements; developer.nlr.gov/docs/solar/pvwatts/v8 (developer.nrel.gov stopped working May 29,
// 2026); firms.modaps.eosdis.nasa.gov/api/area; nps.gov/subjects/developer; cisa.gov's KEV feed.
// December 19 (late): FEMA's NFHL map service (hazards.fema.gov/arcgis/rest/services/public/NFHL, layer 28,
// Flood Hazard Zones) and EPA's Envirofacts data service (epa.gov/node/293012: data.epa.gov/dmapservice,
// column/operator/value paths), both tried from here that night. The Census Data API (api.census.gov/data/2024/acs/acs5,
// variables checked in its variables pages; it wants a key since 2026) and HUD User's API (huduser.gov/portal/dataset/
// fmr-api.html: fmr/data/{state+county FIPS}99999 with a Bearer token; usps?type=2 is the ZIP-to-county crosswalk).

import { USER_AGENT } from './fetcher.js';
import { bikesNear } from './bikes.js';

export const OPEN = {
  fmcsa: 'https://mobile.fmcsa.dot.gov/qc/services/carriers',
  pvwatts: 'https://developer.nlr.gov/api/pvwatts/v8.json',
  firms: 'https://firms.modaps.eosdis.nasa.gov/api/area/csv',
  nps: 'https://developer.nps.gov/api/v1',
  kev: 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json',
  flood: 'https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28/query',
  sdwis: 'https://data.epa.gov/dmapservice/sdwis',
  // The newest ACS 5-year estimates (2020-2024, out December 2025); the 2021-2025 set comes out in a December.
  acs: 'https://api.census.gov/data/2024/acs/acs5',
  hud: 'https://www.huduser.gov/hudapi/public',
  timeoutMs: 12_000,
};
/** Seconds each answer is kept at the edge. */
const KEEP = { movers: 7 * 86_400, solar: 30 * 86_400, fires: 3 * 3_600, parks: 6 * 3_600, kev: 12 * 3_600, flood: 30 * 86_400, water: 7 * 86_400, area: 30 * 86_400, rent: 30 * 86_400, bikes: 60 };
/** The key each service needs (none for KEV). */
export const OPEN_KEYS = { movers: ['FMCSA_WEBKEY'], solar: ['NREL_API_KEY'], fires: ['NASA_FIRMS_MAP_KEY'], parks: ['NPS_API_KEY'], kev: [], flood: [], water: [], area: ['CENSUS_API_KEY'], rent: ['HUD_API_TOKEN'], bikes: [] };

const answer = (/** @type {any} */ body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
});
const refuse = (/** @type {number} */ status, /** @type {string} */ error, /** @type {string} */ why) => answer({ error, error_description: why }, status);
/** @param {unknown} v */
const str = (v, max = 300) => (typeof v === 'string' && v.replace(/\s+/g, ' ').trim() ? v.replace(/\s+/g, ' ').trim().slice(0, max) : null);
/** @param {unknown} v */
const https = (v) => (typeof v === 'string' && /^https:\/\/[^\s"<>]{1,490}$/.test(v) ? v : null);
/** @param {unknown} v */
const yes = (v) => v === true || v === 'Y' || v === 'y' || v === 'true';

/** A key as pasted into Cloudflare, without the space or line break a copy from an email can carry. @param {any} env @param {string} name */
const keyOf = (env, name) => String(env?.[name] ?? '').trim();

/** Which service a path asks, or null. @param {string} pathname */
export function openRoute(pathname) {
  if (pathname === '/api/svc/movers/check') return 'movers';
  if (pathname === '/api/svc/solar') return 'solar';
  if (pathname === '/api/svc/fires') return 'fires';
  if (pathname === '/api/svc/parks/alerts') return 'parks';
  if (pathname === '/api/svc/security/kev') return 'kev';
  if (pathname === '/api/svc/flood') return 'flood';
  if (pathname === '/api/svc/water') return 'water';
  if (pathname === '/api/svc/area') return 'area';
  if (pathname === '/api/svc/rent') return 'rent';
  if (pathname === '/api/svc/bikes') return 'bikes';
  return null;
}

/** Whether each service's key is set (never the key). @param {any} env */
export const openReady = (env) => Object.fromEntries(Object.entries(OPEN_KEYS).map(([k, vars]) => [k, { ready: vars.every((v) => Boolean(env?.[v])) }]));

/** A number rounded to two places (about a kilometer), or null outside its range. @param {string | null} v @param {number} max */
const coord = (v, max) => { const n = Number(v); return v != null && v !== '' && Number.isFinite(n) && Math.abs(n) <= max ? Math.round(n * 100) / 100 : null; };
/** The same to three places (about 100 yards), for a flood zone. @param {string | null} v @param {number} max */
const coord3 = (v, max) => { const n = Number(v); return v != null && v !== '' && Number.isFinite(n) && Math.abs(n) <= max ? Math.round(n * 1000) / 1000 : null; };

/**
 * What a question asks, checked: the upstream address (with the key, never logged), the cache key
 * (without it), or why it was refused.
 * @param {string} q @param {URL} url @param {any} env
 * @returns {{ refuse?: string, href?: string, cacheKey?: string, words?: string }}
 */
export function openRequest(q, url, env) {
  const p = url.searchParams;
  if (q === 'movers') {
    const dot = (p.get('usdot') ?? '').replace(/\D/g, '');
    const mc = (p.get('mc') ?? '').replace(/^MC-?/i, '').replace(/\D/g, '');
    if (dot && /^\d{1,8}$/.test(dot)) return { href: `${OPEN.fmcsa}/${dot}?webKey=${encodeURIComponent(keyOf(env, 'FMCSA_WEBKEY'))}`, cacheKey: `dot:${dot}` };
    if (mc && /^\d{1,8}$/.test(mc)) return { href: `${OPEN.fmcsa}/docket-number/${mc}?webKey=${encodeURIComponent(keyOf(env, 'FMCSA_WEBKEY'))}`, cacheKey: `mc:${mc}` };
    return { refuse: 'Give a USDOT number or an MC number (digits).' };
  }
  if (q === 'solar') {
    const lat = coord(p.get('lat'), 90); const lon = coord(p.get('lon'), 180);
    const kw = Number(p.get('kw') ?? 5);
    const tilt = Number(p.get('tilt') ?? 20); const azimuth = Number(p.get('azimuth') ?? 180);
    if (lat == null || lon == null) return { refuse: 'Give a latitude and longitude.' };
    if (!(kw >= 0.05 && kw <= 500) || !(tilt >= 0 && tilt <= 90) || !(azimuth >= 0 && azimuth < 360)) return { refuse: 'Size is 0.05 to 500 kW, tilt 0 to 90, facing 0 to 359.' };
    const k = Math.round(kw * 10) / 10;
    const args = `system_capacity=${k}&module_type=0&losses=14&array_type=1&tilt=${Math.round(tilt)}&azimuth=${Math.round(azimuth)}&lat=${lat}&lon=${lon}`;
    return { href: `${OPEN.pvwatts}?api_key=${encodeURIComponent(keyOf(env, 'NREL_API_KEY'))}&${args}`, cacheKey: args };
  }
  if (q === 'fires') {
    const lat = coord(p.get('lat'), 90); const lon = coord(p.get('lon'), 180);
    if (lat == null || lon == null) return { refuse: 'Give a latitude and longitude.' };
    // About 60 miles each way: a degree of latitude is 69 miles; longitude shrinks toward the poles.
    const dLat = 0.9; const dLon = Math.min(10, 0.9 / Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
    const box = [lon - dLon, lat - dLat, lon + dLon, lat + dLat].map((n) => n.toFixed(2)).join(',');
    // NOAA-20: Suomi NPP stopped sending data on November 2, 2026 (earthdata.nasa.gov, "Transitioning from
    // S-NPP VIIRS"), so VIIRS_SNPP_NRT answers with no fires anywhere.
    return { href: `${OPEN.firms}/${encodeURIComponent(keyOf(env, 'NASA_FIRMS_MAP_KEY'))}/VIIRS_NOAA20_NRT/${box}/2`, cacheKey: `${lat},${lon}` };
  }
  if (q === 'parks') {
    const park = (p.get('park') ?? '').trim().toLowerCase();
    const words = str(p.get('q'), 80);
    if (/^[a-z]{4,10}$/.test(park)) return { href: `${OPEN.nps}/alerts?parkCode=${park}&limit=50&api_key=${encodeURIComponent(keyOf(env, 'NPS_API_KEY'))}`, cacheKey: `alerts:${park}` };
    if (words) return { href: `${OPEN.nps}/parks?q=${encodeURIComponent(words)}&limit=10&fields=&api_key=${encodeURIComponent(keyOf(env, 'NPS_API_KEY'))}`, cacheKey: `parks:${words.toLowerCase()}` };
    return { refuse: 'Give a park code (four to ten letters) or words to find a park.' };
  }
  if (q === 'flood') {
    // Three places (about 100 yards): a flood zone can change within a street, and that's still not an address.
    const lat = coord3(p.get('lat'), 90); const lon = coord3(p.get('lon'), 180);
    if (lat == null || lon == null) return { refuse: 'Give a latitude and longitude.' };
    const args = `geometry=${lon},${lat}&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=FLD_ZONE,ZONE_SUBTY,SFHA_TF,STATIC_BFE&returnGeometry=false&f=json`;
    return { href: `${OPEN.flood}?${args}`, cacheKey: `${lat},${lon}` };
  }
  if (q === 'water') {
    const city = (str(p.get('city'), 60) ?? '').toUpperCase();
    const state = (p.get('state') ?? '').trim().toUpperCase();
    if (!/^[A-Z][A-Z .'-]{1,59}$/.test(city) || !/^[A-Z]{2}$/.test(state)) return { refuse: 'Give a town and a two-letter state.' };
    return { href: `${OPEN.sdwis}.geographic_area/city_served/beginsWith/${encodeURIComponent(city)}/and/state_served/equals/${state}/1:200/json`, cacheKey: `begins:${state}:${city}`, words: city };
  }
  if (q === 'area' || q === 'rent') {
    const zip = (p.get('zip') ?? '').trim();
    if (!/^\d{5}$/.test(zip)) return { refuse: 'Give a five-digit ZIP code.' };
    if (q === 'area') return { href: `${OPEN.acs}?get=${ACS.map((x) => x[1]).join(',')}&for=zip%20code%20tabulation%20area:${zip}&key=${encodeURIComponent(keyOf(env, 'CENSUS_API_KEY'))}`, cacheKey: zip };
    return { href: `${OPEN.hud}/usps?type=2&query=${zip}`, cacheKey: zip };
  }
  if (q === 'bikes') {
    const lat = coord3(p.get('lat'), 90); const lon = coord3(p.get('lon'), 180);
    if (lat == null || lon == null) return { refuse: 'Give a latitude and longitude.' };
    return { href: 'gbfs', cacheKey: `${lat},${lon}` };
  }
  if (q === 'kev') {
    const words = str(p.get('q'), 80);
    if (!words || words.length < 2) return { refuse: 'Give a product or company name.' };
    return { href: OPEN.kev, cacheKey: 'all', words: words.toLowerCase() };
  }
  return { refuse: 'Unknown question.' };
}

/** FMCSA's carrier, cut to what the mover check shows. @param {any} data */
export function trimCarrier(data) {
  const c = data?.content?.carrier ?? (Array.isArray(data?.content) ? data.content[0]?.carrier : null);
  if (!c || typeof c !== 'object') return null;
  return {
    name: str(c.legalName, 200), dba: str(c.dbaName, 200), dot: str(String(c.dotNumber ?? ''), 12), mc: str(String(c.mcNumber ?? ''), 12),
    allowed: c.allowToOperate == null ? null : yes(c.allowToOperate), outOfService: c.outOfService == null ? null : yes(c.outOfService),
    outOfServiceDate: str(c.outOfServiceDate, 30), complaints: Number.isFinite(Number(c.complaintCount)) ? Number(c.complaintCount) : null,
    city: str(c.phyCity, 80), state: str(c.phyState, 4),
  };
}

/** PVWatts' year, cut to the annual and monthly AC output (kWh). @param {any} data */
export function trimSolar(data) {
  const o = data?.outputs;
  const annual = Number(o?.ac_annual);
  const monthly = Array.isArray(o?.ac_monthly) ? o.ac_monthly.map(Number) : [];
  if (!Number.isFinite(annual) || monthly.length !== 12 || monthly.some((n) => !Number.isFinite(n))) return null;
  return { annual: Math.round(annual), monthly: monthly.map((n) => Math.round(n)) };
}

/**
 * FIRMS' CSV, as detections near the point: each with where, when and how sure, nearest first.
 * Columns are found by their header names; null when the answer isn't FIRMS CSV (a bad key answers in words).
 * @param {string} csv @param {number} lat @param {number} lon
 */
export function trimFires(csv, lat, lon) {
  const lines = String(csv).trim().split(/\r?\n/);
  const head = (lines.shift() ?? '').split(',').map((h) => h.trim().toLowerCase());
  const at = (/** @type {string} */ n) => head.indexOf(n);
  const [iLat, iLon, iDate, iTime, iConf] = ['latitude', 'longitude', 'acq_date', 'acq_time', 'confidence'].map(at);
  // FIRMS answers a bad key or request with a line of text, not CSV: that's no answer, not "no fires".
  if (iLat < 0 || iLon < 0) return null;
  const r = (/** @type {number} */ d) => (d * Math.PI) / 180;
  const out = [];
  for (const line of lines.slice(0, 5000)) {
    const v = line.split(',');
    const y = Number(v[iLat]); const x = Number(v[iLon]);
    if (!Number.isFinite(y) || !Number.isFinite(x)) continue;
    const a = Math.sin(r(y - lat) / 2) ** 2 + Math.cos(r(lat)) * Math.cos(r(y)) * Math.sin(r(x - lon) / 2) ** 2;
    const miles = Math.round(3958.8 * 2 * Math.asin(Math.min(1, Math.sqrt(a))));
    const conf = str(v[iConf], 12);
    out.push({ lat: Math.round(y * 100) / 100, lon: Math.round(x * 100) / 100, miles, date: str(v[iDate], 10), time: str(v[iTime], 4), confidence: conf === 'h' ? 'high' : conf === 'n' ? 'nominal' : conf === 'l' ? 'low' : conf });
  }
  return out.sort((a, b) => a.miles - b.miles).slice(0, 100);
}

/** NPS's alerts or parks, cut to what the tool shows. @param {any} data @param {'alerts' | 'parks'} kind */
export function trimParks(data, kind) {
  const list = Array.isArray(data?.data) ? data.data : [];
  if (kind === 'parks') return list.slice(0, 10).map((/** @type {any} */ p) => ({ code: str(p.parkCode, 10), name: str(p.fullName, 200), states: str(p.states, 60), url: https(p.url) })).filter((p) => p.code && p.name);
  return list.slice(0, 50).map((/** @type {any} */ a) => ({ title: str(a.title, 300), category: str(a.category, 60), text: str(a.description, 1500), url: https(a.url), date: str(a.lastIndexedDate, 30) })).filter((a) => a.title);
}

/** The KEV entries naming the words (vendor, product or name), newest first. @param {any} data @param {string} words */
export function trimKev(data, words) {
  const list = Array.isArray(data?.vulnerabilities) ? data.vulnerabilities : [];
  const parts = words.split(/\s+/).filter(Boolean);
  const out = [];
  for (const v of list) {
    const hay = `${v?.vendorProject ?? ''} ${v?.product ?? ''} ${v?.vulnerabilityName ?? ''}`.toLowerCase();
    if (!parts.every((w) => hay.includes(w))) continue;
    out.push({ cve: str(v.cveID, 30), vendor: str(v.vendorProject, 100), product: str(v.product, 100), name: str(v.vulnerabilityName, 300), added: str(v.dateAdded, 10),
      action: str(v.requiredAction, 600), ransomware: str(v.knownRansomwareCampaignUse, 20) === 'Known' });
  }
  return out.sort((a, b) => String(b.added).localeCompare(String(a.added))).slice(0, 50);
}

/** The ACS figures the compare shows: the answer's name for each, and the Census variable. */
const ACS = /** @type {const} */ ([
  ['people', 'B01003_001E'], ['rent', 'B25064_001E'], ['value', 'B25077_001E'], ['income', 'B19013_001E'],
  ['built', 'B25035_001E'], ['homes', 'B25003_001E'], ['rented', 'B25003_003E'],
]);

/** The Census answer for one ZIP code area (a header row, then a row), as numbers; null when there's no row. @param {any} data */
export function trimArea(data) {
  if (!Array.isArray(data) || data.length < 2 || !Array.isArray(data[0]) || !Array.isArray(data[1])) return null;
  const head = data[0].map(String); const row = data[1];
  /** @param {string} v */
  const n = (v) => { const i = head.indexOf(v); const x = i < 0 ? NaN : Number(row[i]); return Number.isFinite(x) && x >= 0 ? x : null; };
  const out = Object.fromEntries(ACS.map(([k, v]) => [k, n(v)]));
  const zi = head.indexOf('zip code tabulation area');
  return { zip: zi < 0 ? null : str(String(row[zi]), 5), ...out, renterShare: out.homes && out.rented != null ? Math.round((out.rented / out.homes) * 100) : null, years: '2020-2024' };
}

/** The county a ZIP code is mostly in, from HUD's crosswalk (the most homes), as its five-digit FIPS. @param {any} data */
export function countyOfZip(data) {
  const list = Array.isArray(data?.data?.results) ? data.data.results : Array.isArray(data?.data) ? data.data : [];
  const best = list.filter((r) => /^\d{5}$/.test(String(r?.geoid ?? r?.county ?? ''))).sort((a, b) => Number(b.res_ratio ?? 0) - Number(a.res_ratio ?? 0))[0];
  return best ? String(best.geoid ?? best.county) : null;
}

/** HUD's fair market rents for the area, by bedrooms: the ZIP's own row where HUD sets them by ZIP. @param {any} data @param {string} zip */
export function trimRent(data, zip) {
  const d = data?.data;
  if (!d || typeof d !== 'object') return null;
  const rows = Array.isArray(d.basicdata) ? d.basicdata : d.basicdata ? [d.basicdata] : [];
  const row = rows.find((r) => String(r?.zip_code ?? '') === zip) ?? rows.find((r) => /msa/i.test(String(r?.zip_code ?? ''))) ?? rows[0];
  if (!row) return null;
  /** @param {unknown} v */
  const n = (v) => { const x = Number(v); return Number.isFinite(x) && x > 0 ? Math.round(x) : null; };
  const rent = { studio: n(row.Efficiency), one: n(row['One-Bedroom']), two: n(row['Two-Bedroom']), three: n(row['Three-Bedroom']), four: n(row['Four-Bedroom']) };
  if (Object.values(rent).every((x) => x == null)) return null;
  return { area: str(d.metro_name || d.county_name || d.area_name, 200), byZip: String(row.zip_code ?? '') === zip, year: str(String(row.year ?? d.year ?? ''), 4), ...rent };
}

/** FEMA's flood zone at the point, in FEMA's own words; null when the map has none there. @param {any} data */
export function trimFlood(data) {
  if (!data || !Array.isArray(data.features)) return undefined;
  const a = data.features[0]?.attributes;
  if (!a) return null;
  const bfe = Number(a.STATIC_BFE);
  return { zone: str(a.FLD_ZONE, 20), subtype: str(a.ZONE_SUBTY, 120), highRisk: a.SFHA_TF === 'T', baseFloodFeet: Number.isFinite(bfe) && bfe > -9000 ? bfe : null };
}

/** The active community water systems among a town's (SDWIS geographic areas), largest last asked. @param {any} rows */
export function waterSystemsOf(rows, city = '') {
  if (!Array.isArray(rows)) return null;
  // Some states write "BINGHAMTON (C)" for the city and "(T)" for the town around it; "ROCHESTER HILLS" is another place.
  const town = (/** @type {unknown} */ v) => String(v ?? '').toUpperCase().replace(/\s*\([A-Z]{1,3}\)$/, '').trim();
  const ids = rows.filter((r) => (!city || !r?.city_served || town(r.city_served) === city) && r?.pws_type_code === 'CWS' && r?.pws_activity_code === 'A' && /^[A-Z0-9]{9}$/.test(String(r?.pwsid ?? ''))).map((r) => String(r.pwsid));
  return [...new Set(ids)].slice(0, 4);
}

/** One water system and its violations since the year given, cut to what the tool shows (no names of people). @param {any} sys @param {any} viol @param {string} since */
export function trimWater(sys, viol, since) {
  const s = Array.isArray(sys) ? sys[0] : null;
  if (!s) return null;
  const list = (Array.isArray(viol) ? viol : []).filter((v) => String(v?.compl_per_begin_date ?? '') >= since);
  const health = list.filter((v) => v?.is_health_based_ind === 'Y');
  const open = list.filter((v) => v?.compliance_status_code === 'O' || v?.compliance_status_code === 'U');
  const last = list.map((v) => String(v.compl_per_begin_date ?? '').slice(0, 10)).sort().pop() ?? null;
  const lastHealth = health.map((v) => String(v.compl_per_begin_date ?? '').slice(0, 10)).sort().pop() ?? null;
  const source = s.primary_source_code === 'GW' || s.primary_source_code === 'GWP' ? 'ground' : s.primary_source_code === 'SW' || s.primary_source_code === 'SWP' ? 'surface' : s.primary_source_code === 'GU' || s.primary_source_code === 'GUP' ? 'mixed' : null;
  return {
    id: str(s.pwsid, 12), name: str(s.pws_name, 200), people: Number.isFinite(Number(s.population_served_count)) ? Number(s.population_served_count) : null, source,
    violations: list.length, healthBased: health.length, open: open.length, last, lastHealth,
  };
}

const CREDIT = {
  movers: 'Federal Motor Carrier Safety Administration (QCMobile)', solar: 'PVWatts, National Laboratory of the Rockies', fires: 'NASA FIRMS (VIIRS NOAA-20, near real time)',
  parks: 'National Park Service', kev: 'CISA Known Exploited Vulnerabilities catalog',
  flood: 'FEMA National Flood Hazard Layer', water: 'EPA Safe Drinking Water Information System (Envirofacts)',
  bikes: 'Each system’s open GBFS feed (CC BY 4.0), found through the Mobility Database.',
  area: 'US Census Bureau, American Community Survey 5-year estimates (2020-2024). This product uses the Census Bureau Data API but is not endorsed or certified by the Census Bureau.',
  rent: 'HUD Fair Market Rents (HUD User)',
};

/** @param {string} href @param {boolean} text */
async function get(href, text, ms = OPEN.timeoutMs, auth = '', redirect = /** @type {RequestRedirect} */ ('follow')) {
  try {
    const r = await fetch(href, { headers: { 'user-agent': USER_AGENT, accept: text ? 'text/csv' : 'application/json', ...(auth ? { authorization: `Bearer ${auth}` } : {}) }, signal: AbortSignal.timeout(ms), redirect, cf: { cacheTtl: 3_600 } });
    if (!r.ok || r.status === 204) { r.body?.cancel(); return { status: r.status, location: r.headers.get('location') ?? '' }; }
    return { status: 200, data: text ? await r.text() : await r.json() };
  } catch {
    return { status: 502 };
  }
}

/**
 * One question to one service: from the edge cache, else asked and kept.
 * @param {Request} _request @param {any} env @param {any} ctx @param {URL} url @param {string} q
 */
export async function openData(_request, env, ctx, url, q) {
  const vars = /** @type {Record<string, string[]>} */ (OPEN_KEYS)[q];
  if (!vars) return refuse(404, 'not_found', 'Unknown question.');
  if (!vars.every((v) => Boolean(env?.[v]))) return refuse(503, 'not_set_up', 'This service needs its free key, which Seymour hasn’t added yet.');
  const ask = openRequest(q, url, env);
  if (ask.refuse) return refuse(400, 'invalid_request', ask.refuse);
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(`${url.origin}/api/svc/open/cache?v=3&q=${q}&k=${encodeURIComponent(/** @type {string} */ (ask.cacheKey))}${ask.words ? `&w=${encodeURIComponent(ask.words)}` : ''}`);
  const kept = cache ? await cache.match(key) : null;
  if (kept) return new Response(kept.body, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-seymour-cache': 'hit' } });
  if (q === 'bikes') {
    const [lat, lon] = /** @type {string} */ (ask.cacheKey).split(',').map(Number);
    const body = /** @type {any} */ (await bikesNear(lat, lon));
    body.credit = CREDIT.bikes;
    // Kept a minute: docks and bikes change by the minute, and a system that didn't answer is asked again soon.
    if (cache) ctx?.waitUntil?.(cache.put(key, answer(body, 200, `public, max-age=${KEEP.bikes}`)));
    return answer(body);
  }
  const hudKey = q === 'rent' ? keyOf(env, 'HUD_API_TOKEN') : '';
  // The Census API sends a refused key to a web page (missing_key.html or invalid_key.html), so its
  // redirects are read, not followed: a key that isn't activated yet says so instead of "didn't answer".
  const r = await get(/** @type {string} */ (ask.href), q === 'fires', q === 'water' || q === 'flood' ? 20_000 : OPEN.timeoutMs, hudKey, q === 'area' ? 'manual' : 'follow');
  if (q === 'area' && r.status >= 300 && r.status < 400) return refuse(503, 'key_refused', /_key\.html/.test(r.location ?? '') ? 'The Census refused Seymour’s key (it may not be activated yet).' : "The service didn't answer.");
  if (q === 'rent' && r.status === 401) return refuse(503, 'key_refused', 'HUD refused Seymour’s token.');
  // The Census API answers a ZIP code with no area with 204 and nothing (some ZIP codes are only post office boxes).
  if (q === 'area' && r.status === 204) return answer({ area: null, credit: CREDIT.area });
  if (r.status === 404 && (q === 'movers')) return answer({ carrier: null, credit: CREDIT.movers });
  if (r.status === 429) return refuse(429, 'slow_down', 'The service asked to slow down.');
  if (r.status !== 200) return refuse(502, 'unavailable', "The service didn't answer.");
  /** @type {any} */ let body;
  if (q === 'movers') body = { carrier: trimCarrier(r.data) };
  else if (q === 'solar') { const s = trimSolar(r.data); if (!s) return refuse(502, 'unavailable', 'PVWatts sent no estimate for that place.'); body = s; }
  else if (q === 'fires') {
    const fires = trimFires(String(r.data), Number(url.searchParams.get('lat')), Number(url.searchParams.get('lon')));
    if (!fires) return refuse(502, 'unavailable', 'NASA FIRMS sent no fire list (its key may not be active yet).');
    body = { fires };
  }
  else if (q === 'flood') {
    const f = trimFlood(r.data);
    if (f === undefined) return refuse(502, 'unavailable', "FEMA's flood map sent no answer for that point.");
    body = { flood: f };
  }
  else if (q === 'water') {
    const ids = waterSystemsOf(r.data, ask.words);
    if (!ids) return refuse(502, 'unavailable', "EPA's drinking water records sent no answer.");
    // Violations in the last ten years, each system asked once (a town has one to four).
    const since = `${new Date().getUTCFullYear() - 10}-01-01`;
    const systems = await Promise.all(ids.map(async (id) => {
      const [sys, viol] = await Promise.all([get(`${OPEN.sdwis}.water_system/pwsid/equals/${id}/json`, false, 20_000), get(`${OPEN.sdwis}.violation/pwsid/equals/${id}/1:2000/json`, false, 20_000)]);
      return sys.status === 200 && viol.status === 200 ? trimWater(sys.data, viol.data, since) : null;
    }));
    if (ids.length && systems.every((x) => !x)) return refuse(502, 'unavailable', "EPA's drinking water records didn't answer.");
    body = { systems: systems.filter(Boolean).sort((a, b) => (b?.people ?? 0) - (a?.people ?? 0)), since: since.slice(0, 4) };
  }
  else if (q === 'area') {
    const a = trimArea(r.data);
    body = { area: a };
  }
  else if (q === 'rent') {
    const zip = /** @type {string} */ (ask.cacheKey);
    const county = countyOfZip(r.data);
    if (!county) body = { rent: null };
    else {
      const f = await get(`${OPEN.hud}/fmr/data/${county}99999`, false, OPEN.timeoutMs, hudKey);
      if (f.status !== 200) return refuse(502, 'unavailable', "HUD's fair market rents didn't answer.");
      body = { rent: trimRent(f.data, zip), county };
    }
  }
  else if (q === 'parks') body = url.searchParams.get('park') ? { alerts: trimParks(r.data, 'alerts') } : { parks: trimParks(r.data, 'parks') };
  else body = { vulnerabilities: trimKev(r.data, /** @type {string} */ (ask.words)) };
  body.credit = /** @type {Record<string, string>} */ (CREDIT)[q];
  if (cache) ctx?.waitUntil?.(cache.put(key, answer(body, 200, `public, max-age=${/** @type {Record<string, number>} */ (KEEP)[q]}`)));
  return answer(body);
}
