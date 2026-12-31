// Free public data that needs Seymour's key (the new app, December 25): the app asks for a path, the relay adds the key, and the answer
// comes back as the service sent it. The key never reaches a device, an address outside the list below is refused, and answers are held
// in the edge cache by question, so many devices asking the same thing cost one request.
//
//   GET /api/svc/keyed/<provider>?path=/v3/bill/119/hr/1?format=json   (path is URL-encoded, with its own query)
//
// Until a key is set in Cloudflare the answer is 503 no_key, and the app says so in plain words.

import { USER_AGENT } from './fetcher.js';

const DATA_GOV = 'DATA_GOV_API_KEY'; const HOUR = 3_600; const DAY = 86_400;
/** base: the only address asked. paths: what the app may ask there. key: how the key travels. keep: seconds in the edge cache. */
export const KEYED = {
  congress: { base: 'https://api.congress.gov', paths: /^\/v3\/(bill|summaries|law|amendment|member|committee|committee-report|hearing|nomination|treaty|house-vote|congress|daily-congressional-record|bound-congressional-record)(\/|\?|$)/, vars: [DATA_GOV], key: 'query:api_key', keep: 6 * HOUR },
  fec: { base: 'https://api.open.fec.gov', paths: /^\/v1\/(candidates?|committees?|elections?|totals|calendar-dates|election-dates)(\/|\?|$)/, vars: [DATA_GOV], key: 'query:api_key', keep: DAY },
  scorecard: { base: 'https://api.data.gov', paths: /^\/ed\/collegescorecard\/v1\/schools(\.json)?(\/|\?|$)/, vars: [DATA_GOV], key: 'query:api_key', keep: 30 * DAY },
  foods: { base: 'https://api.nal.usda.gov', paths: /^\/fdc\/v1\/(foods?|foods\/search|foods\/list)(\/|\?|$)/, vars: [DATA_GOV], key: 'query:api_key', keep: 30 * DAY },
  govinfo: { base: 'https://api.govinfo.gov', paths: /^\/(collections|packages|published|related)(\/|\?|$)/, vars: [DATA_GOV], key: 'query:api_key', keep: DAY },
  regulations: { base: 'https://api.regulations.gov', paths: /^\/v4\/(documents|dockets|comments)(\/|\?|$)/, vars: [DATA_GOV], key: 'query:api_key', keep: 6 * HOUR },
  openstates: { base: 'https://v3.openstates.org', paths: /^\/(jurisdictions|people|people\.geo|bills|committees|events)(\/|\?|$)/, vars: ['OPENSTATES_API_KEY'], key: 'header:x-api-key', keep: 12 * HOUR, personal: /^\/people\.geo/ },
  openfda: { base: 'https://api.fda.gov', paths: /^\/(drug|food|device|cosmetic|animalandveterinary)\/(label|enforcement|recall|ndc|event)\.json(\?|$)/, vars: ['OPENFDA_API_KEY'], key: 'query:api_key', keep: 12 * HOUR },
  // Polling places and ballots may be kept a day at most (Google's terms); an address is never cached.
  civic: { base: 'https://www.googleapis.com', paths: /^\/civicinfo\/v2\/(elections|voterinfo|divisionsByAddress)(\?|$)/, vars: ['GOOGLE_CIVIC_API_KEY'], key: 'query:key', keep: 6 * HOUR, personal: /[?&]address=/ },
  factcheck: { base: 'https://factchecktools.googleapis.com', paths: /^\/v1alpha1\/claims:search(\?|$)/, vars: ['GOOGLE_CIVIC_API_KEY'], key: 'query:key', keep: 6 * HOUR },
  // AirNow retired its older zipCode and latLong addresses on September 30, 2026 (they answer 410); these two replaced them.
  airnow: { base: 'https://www.airnowapi.org', paths: /^\/aq\/(forecast\/current|observation\/current\/ziplatlong)\/?(\?|$)/, vars: ['AIRNOW_API_KEY'], key: 'query:API_KEY', keep: HOUR },
  usajobs: { base: 'https://data.usajobs.gov', paths: /^\/api\/(search|codelist\/[a-z]+)(\/|\?|$)/i, vars: ['USAJOBS_API_KEY', 'USAJOBS_EMAIL'], key: 'usajobs', keep: 6 * HOUR },
  ridb: { base: 'https://ridb.recreation.gov', paths: /^\/api\/v1\/(facilities|recareas|campsites|activities|organizations|events)(\/|\?|$)/, vars: ['RIDB_API_KEY'], key: 'header:apikey', keep: DAY },
  openalex: { base: 'https://api.openalex.org', paths: /^\/(works|authors|sources|topics|institutions)(\/|\?|$)/, vars: ['OPENALEX_API_KEY'], key: 'query:api_key', keep: 7 * DAY },
  // {user} in the path becomes Seymour's user id there.
  careeronestop: { base: 'https://api.careeronestop.org', paths: /^\/v\d\/(occupation|training|certificationfinder|license|ajcfinder|scholarshipfinder|comparesalaries|skillsmatcher|lmi)\/\{user\}\//i, vars: ['CAREERONESTOP_API_TOKEN', 'CAREERONESTOP_USER_ID'], key: 'careeronestop', keep: 7 * DAY },
  // A person's own public Steam library, asked for by them; a profile is never cached.
  steam: { base: 'https://api.steampowered.com', paths: /^\/(ISteamUser\/ResolveVanityURL|IPlayerService\/GetOwnedGames|ISteamUserStats\/GetPlayerAchievements)\/v1\/?(\?|$)/, vars: ['STEAM_API_KEY'], key: 'query:key', keep: HOUR, personal: /[?&](steamid|vanityurl)=/ },
  nps: { base: 'https://developer.nps.gov', paths: /^\/api\/v1\/(parks|alerts|events|visitorcenters|campgrounds|thingstodo)(\/|\?|$)/, vars: ['NPS_API_KEY'], key: 'query:api_key', keep: 6 * HOUR },
  census: { base: 'https://api.census.gov', paths: /^\/data\/20\d\d\/acs\/acs5(\/profile)?(\?|$)/, vars: ['CENSUS_API_KEY'], key: 'query:key', keep: 30 * DAY },
  fuel: { base: 'https://developer.nlr.gov', paths: /^\/api\/alt-fuel-stations\/v1(\/nearest)?\.json(\?|$)/, vars: ['NREL_API_KEY'], key: 'query:api_key', keep: DAY },
};
const TIMEOUT = 15_000; const answer = (/** @type {any} */ body, /** @type {number} */ status) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const secret = (/** @type {any} */ env, /** @type {string} */ name) => String(env?.[name] ?? '').trim();

/** The provider a path names, or null. @param {string} pathname */
export function keyedRoute(pathname) { const m = /^\/api\/svc\/keyed\/([a-z]+)$/.exec(pathname); return m && Object.hasOwn(KEYED, m[1]) ? m[1] : null; }
/** Which of them have their key (never the key). @param {any} env */
export const keyedReady = (env) => Object.fromEntries(Object.entries(KEYED).map(([k, p]) => [k, { ready: p.vars.every((v) => Boolean(secret(env, v))) }]));

/** The address and headers for one question, or why it is refused. @param {string} who @param {string} path @param {any} env */
export function keyedRequest(who, path, env) {
  const p = /** @type {Record<string, any>} */ (KEYED)[who];
  if (typeof path !== 'string' || path.length > 1_500 || !p.paths.test(path) || /[\s\\#]|\/\.\.?(\/|\?|$)|%2e|%2f%2f/i.test(path)) return { refuse: 'That address is not on the list.' };
  if (/[?&](api_?key|key)=/i.test(path)) return { refuse: 'Send no key.' };
  if (!p.vars.every((/** @type {string} */ v) => secret(env, v))) return { noKey: true };
  const url = new URL(path.replace('{user}', encodeURIComponent(secret(env, 'CAREERONESTOP_USER_ID'))), p.base); if (url.origin !== p.base) return { refuse: 'That address is not on the list.' };
  /** @type {Record<string, string>} */ const headers = { 'user-agent': USER_AGENT, accept: 'application/json' }; const [way, name] = p.key.split(':'); const value = secret(env, p.vars[0]);
  if (way === 'query') url.searchParams.set(name, value); else if (way === 'header') headers[name] = value;
  else if (way === 'usajobs') { headers['authorization-key'] = value; headers['user-agent'] = secret(env, 'USAJOBS_EMAIL'); } else if (way === 'careeronestop') headers.authorization = `Bearer ${value}`;
  return { href: url.toString(), headers, keep: p.personal?.test(path) ? 0 : p.keep };
}

/** @param {Request} request @param {any} env @param {any} ctx @param {URL} url @param {string} who */
export async function keyed(request, env, ctx, url, who) {
  const path = url.searchParams.get('path') ?? ''; const ask = keyedRequest(who, path, env);
  if (ask.refuse) return answer({ error: 'invalid_request', error_description: ask.refuse }, 400);
  if (ask.noKey) return answer({ error: 'no_key', error_description: 'Seymour has no key for this yet.' }, 503);
  const cache = typeof caches !== 'undefined' ? /** @type {any} */ (caches).default : null; const key = new Request(`${url.origin}/api/svc/keyed/cache?v=1&who=${who}&path=${encodeURIComponent(path)}`);
  const kept = cache && ask.keep ? await cache.match(key) : null; if (kept) return new Response(kept.body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-seymour-cache': 'hit' } });
  let r; try { r = await fetch(/** @type {string} */ (ask.href), { headers: ask.headers, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT) }); } catch { return answer({ error: 'unavailable', error_description: "The service didn't answer." }, 502); }
  if (!r.ok) { r.body?.cancel(); return r.status === 404 ? answer({ error: 'not_found' }, 404) : r.status === 429 ? answer({ error: 'slow_down' }, 429) : r.status === 401 || r.status === 403 ? answer({ error: 'bad_key', error_description: 'The service refused the key.' }, 502) : answer({ error: 'unavailable', error_description: `The service answered ${r.status}.` }, 502); }
  // A service that repeats the question in its answer must not hand the key on, to a device or to the cache.
  let text = await r.text(); for (const v of KEYED[who].vars) { const k = secret(env, v); if (k.length > 5) for (const x of new Set([k, encodeURIComponent(k)])) text = text.replaceAll(x, ''); } if (cache && ask.keep) ctx?.waitUntil?.(cache.put(key, new Response(text, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': `public, max-age=${ask.keep}` } })));
  return new Response(text, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}
