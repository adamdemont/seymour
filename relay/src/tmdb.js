// Movies and shows from TMDB (R13; docs/r13-plan.md, docs/api-access.md 7), asked with
// Seymour's API Read Access Token (TMDB_READ_TOKEN, a Cloudflare secret) that never leaves
// the relay. Each answer is cut to what Seymour shows and cached by Cloudflare: searches an
// hour, titles, seasons and people a day.
//
//   search  ?q=words                        → { results: [{ type, id, name, year, overview, poster, known }] }
//   find    ?imdb=tt1234567                 → { results: [...] } (the same shape)
//   title   ?type=movie|tv&id=N&country=US  → a movie's or show's details, credits and where to watch
//   season  ?id=N&n=S                       → { n, episodes: [{ n, title, airDate, runtime, overview, still }] }
//   person  ?id=N                           → { id, name, known, image, credits: [...] }
//
// Images are TMDB's paths made whole (image.tmdb.org); the device loads them itself, with
// no referrer. Where to watch is JustWatch's, through TMDB, for one country.

import { USER_AGENT } from './fetcher.js';

export const TMDB = { api: 'https://api.themoviedb.org/3', images: 'https://image.tmdb.org/t/p/', timeoutMs: 10_000, maxResults: 20, maxCast: 15, maxCredits: 80 };
const CACHE = { search: 3600, find: 86400, title: 86400, season: 86400, person: 86400 };

const answer = (body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
});
const refuse = (status, error, why) => answer({ error, error_description: why }, status);

/** @param {unknown} v */
const str = (v, max = 500) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
/** @param {unknown} v */
const num = (v) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
/** A day as TMDB writes it, or null. @param {unknown} v */
const day = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const year = (/** @type {unknown} */ v) => day(v)?.slice(0, 4) ?? null;
/** A whole image address from TMDB's path. @param {unknown} path @param {string} size */
const image = (path, size = 'w342') => (typeof path === 'string' && /^\/[\w.-]+$/.test(path) ? `${TMDB.images}${size}${path}` : null);

/** Whether Seymour's token is set on this relay (/api/config says so to the app). */
export const tmdbReady = (env) => Boolean(env.TMDB_READ_TOKEN);

/** Which question a path asks, or null. @param {string} pathname */
export const tmdbRoute = (pathname) => {
  const m = /^\/api\/svc\/tmdb\/(search|find|title|season|person)$/.exec(pathname);
  return m ? m[1] : null;
};

/** One search result, a movie, a show or a person. @param {any} r @param {string} [type] */
function result(r, type = r?.media_type) {
  if (type === 'person') {
    return { type: 'person', id: num(r.id), name: str(r.name, 200), year: null, overview: null, poster: image(r.profile_path, 'w185'),
      known: (Array.isArray(r.known_for) ? r.known_for : []).slice(0, 3).map((k) => str(k.title ?? k.name, 120)).filter(Boolean), dept: str(r.known_for_department, 40) };
  }
  if (type !== 'movie' && type !== 'tv') return null;
  return { type, id: num(r.id), name: str(type === 'movie' ? r.title : r.name, 200), year: year(type === 'movie' ? r.release_date : r.first_air_date),
    overview: str(r.overview, 300), poster: image(r.poster_path), known: null, dept: null };
}

/** A search's answer, trimmed. @param {any} data */
export function trimSearch(data) {
  const all = Array.isArray(data?.results) ? data.results : [];
  return { results: all.map((r) => result(r)).filter((r) => r && r.id != null && r.name).slice(0, TMDB.maxResults) };
}

/** Find by an IMDb id: whatever it is. @param {any} data */
export function trimFind(data) {
  const out = [
    ...(data?.movie_results ?? []).map((/** @type {any} */ r) => result(r, 'movie')),
    ...(data?.tv_results ?? []).map((/** @type {any} */ r) => result(r, 'tv')),
    ...(data?.person_results ?? []).map((/** @type {any} */ r) => result(r, 'person')),
  ];
  return { results: out.filter((r) => r && r.id != null && r.name) };
}

/** Where to watch in one country, by how. @param {any} wp @param {string} country */
export function providersFor(wp, country) {
  const c = wp?.results?.[country];
  if (!c) return null;
  const names = (/** @type {any} */ list) => (Array.isArray(list) ? list : []).sort((a, b) => (a.display_priority ?? 99) - (b.display_priority ?? 99)).map((p) => str(p.provider_name, 80)).filter(Boolean).slice(0, 12);
  return { link: str(c.link, 500), stream: names(c.flatrate), free: names(c.free), ads: names(c.ads), rent: names(c.rent), buy: names(c.buy) };
}

/** A movie's release day in a country: theatrical first, then digital, else its first. @param {any} m @param {string} country */
function releaseDay(m, country) {
  const dates = (m?.release_dates?.results ?? []).find((/** @type {any} */ r) => r.iso_3166_1 === country)?.release_dates ?? [];
  const pick = (/** @type {number} */ t) => dates.find((/** @type {any} */ d) => d.type === t)?.release_date?.slice(0, 10);
  return day(pick(3) ?? pick(2) ?? pick(4) ?? m?.release_date);
}

const STANDUP = /stand[- ]?up comedy|stand[- ]?up special/i;

/** A movie or a show, trimmed. @param {'movie' | 'tv'} type @param {any} d @param {string} country */
export function trimTitle(type, d, country) {
  const credits = d?.credits ?? {};
  const cast = (credits.cast ?? []).slice(0, TMDB.maxCast).map((/** @type {any} */ c) => ({ id: num(c.id), name: str(c.name, 120), role: str(c.character, 120) })).filter((c) => c.id != null && c.name);
  const crew = (/** @type {string[]} */ jobs) => (credits.crew ?? []).filter((/** @type {any} */ c) => jobs.includes(c.job)).slice(0, 4).map((/** @type {any} */ c) => ({ id: num(c.id), name: str(c.name, 120), role: str(c.job, 60) })).filter((c) => c.id != null && c.name);
  const genres = (d?.genres ?? []).map((/** @type {any} */ g) => str(g.name, 40)).filter(Boolean);
  const base = {
    type, id: num(d?.id), imdb: str(d?.external_ids?.imdb_id ?? d?.imdb_id, 20), overview: str(d?.overview, 1200), poster: image(d?.poster_path), backdrop: image(d?.backdrop_path, 'w780'),
    genres, cast, providers: providersFor(d?.['watch/providers'], country), status: str(d?.status, 40),
  };
  if (type === 'movie') {
    const words = (d?.keywords?.keywords ?? []).map((/** @type {any} */ k) => String(k.name ?? ''));
    return { ...base, name: str(d?.title, 200), year: year(d?.release_date), runtime: num(d?.runtime), releaseDay: releaseDay(d, country),
      special: words.some((w) => STANDUP.test(w)) || (genres.includes('Comedy') && STANDUP.test(String(d?.overview ?? ''))), crew: crew(['Director']) };
  }
  const ep = (/** @type {any} */ e) => (e ? { season: num(e.season_number), episode: num(e.episode_number), title: str(e.name, 200), airDate: day(e.air_date), runtime: num(e.runtime) } : null);
  return {
    ...base, name: str(d?.name, 200), year: year(d?.first_air_date), lastYear: d?.in_production ? null : year(d?.last_air_date),
    network: str(d?.networks?.[0]?.name, 80), runtime: num(d?.episode_run_time?.[0]),
    seasons: (d?.seasons ?? []).filter((/** @type {any} */ s) => num(s.season_number) > 0).map((/** @type {any} */ s) => ({ n: num(s.season_number), episodes: num(s.episode_count) ?? 0, airDate: day(s.air_date) })),
    next: ep(d?.next_episode_to_air), last: ep(d?.last_episode_to_air),
    crew: (d?.created_by ?? []).slice(0, 4).map((/** @type {any} */ c) => ({ id: num(c.id), name: str(c.name, 120), role: 'Creator' })).filter((/** @type {any} */ c) => c.id != null && c.name),
  };
}

/** A season's episodes, trimmed. @param {any} d */
export function trimSeason(d) {
  return {
    n: num(d?.season_number),
    episodes: (d?.episodes ?? []).map((/** @type {any} */ e) => ({ n: num(e.episode_number), title: str(e.name, 200), airDate: day(e.air_date), runtime: num(e.runtime), overview: str(e.overview, 600), still: image(e.still_path, 'w300') }))
      .filter((/** @type {any} */ e) => e.n != null),
  };
}

/** A person and their credits, newest first. @param {any} d */
export function trimPerson(d) {
  const all = [...(d?.combined_credits?.cast ?? []), ...(d?.combined_credits?.crew ?? [])];
  /** @type {Map<string, any>} */ const by = new Map();
  for (const c of all) {
    const type = c.media_type;
    if (type !== 'movie' && type !== 'tv') continue;
    const k = `${type}:${c.id}`;
    const role = str(c.character ?? c.job, 120);
    const was = by.get(k);
    if (was) { if (role && !was.roles.includes(role)) was.roles.push(role); continue; }
    by.set(k, { type, id: num(c.id), name: str(type === 'movie' ? c.title : c.name, 200), day: day(type === 'movie' ? c.release_date : c.first_air_date), poster: image(c.poster_path), roles: role ? [role] : [], count: num(c.episode_count) });
  }
  const credits = [...by.values()].filter((c) => c.id != null && c.name).sort((a, b) => (b.day ?? '9999') .localeCompare(a.day ?? '9999')).slice(0, TMDB.maxCredits);
  return { id: num(d?.id), name: str(d?.name, 200), known: str(d?.known_for_department, 40), image: image(d?.profile_path, 'w185'), credits };
}

/** What to ask TMDB for a question, or a refusal. @param {string} q @param {URL} url */
export function tmdbRequest(q, url) {
  const p = url.searchParams;
  const id = /^\d{1,10}$/.test(p.get('id') ?? '') ? p.get('id') : null;
  const country = /^[A-Z]{2}$/.test(p.get('country') ?? '') ? /** @type {string} */ (p.get('country')) : 'US';
  if (q === 'search') {
    const words = (p.get('q') || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!words) return { refuse: 'Send the words to search for as q.' };
    return { path: `/search/multi?query=${encodeURIComponent(words)}&include_adult=false&language=en-US&page=1`, cacheKey: `search/${words.toLowerCase()}` };
  }
  if (q === 'find') {
    const imdb = /^tt\d{5,10}$/.test(p.get('imdb') ?? '') ? p.get('imdb') : null;
    if (!imdb) return { refuse: 'Send an IMDb id like tt1234567 as imdb.' };
    return { path: `/find/${imdb}?external_source=imdb_id&language=en-US`, cacheKey: `find/${imdb}` };
  }
  if (!id) return { refuse: 'Send TMDB\'s number for it as id.' };
  if (q === 'title') {
    const type = p.get('type');
    if (type !== 'movie' && type !== 'tv') return { refuse: 'Send type=movie or type=tv.' };
    const extra = type === 'movie' ? 'credits,external_ids,watch/providers,release_dates,keywords' : 'credits,external_ids,watch/providers';
    return { path: `/${type}/${id}?append_to_response=${extra}&language=en-US`, cacheKey: `title/${type}/${id}/${country}`, type, country };
  }
  if (q === 'season') {
    const n = /^\d{1,3}$/.test(p.get('n') ?? '') ? p.get('n') : null;
    if (!n) return { refuse: 'Send the season\'s number as n.' };
    return { path: `/tv/${id}/season/${n}?language=en-US`, cacheKey: `season/${id}/${n}` };
  }
  return { path: `/person/${id}?append_to_response=combined_credits&language=en-US`, cacheKey: `person/${id}` };
}

/** The relay's answer to one question. */
export async function tmdb(request, env, ctx, url, q) {
  if (!tmdbReady(env)) return refuse(503, 'not_configured', "TMDB isn't set up on this relay.");
  const ask = tmdbRequest(q, url);
  if (ask.refuse) return refuse(400, 'invalid_request', ask.refuse);
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(`${url.origin}/api/svc/tmdb/cache?v=1&k=${encodeURIComponent(ask.cacheKey)}`);
  const kept = cache ? await cache.match(key) : null;
  if (kept) return new Response(kept.body, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-seymour-cache': 'hit' } });
  let r;
  try {
    r = await fetch(`${TMDB.api}${ask.path}`, {
      headers: { 'user-agent': USER_AGENT, accept: 'application/json', authorization: `Bearer ${env.TMDB_READ_TOKEN}` },
      signal: AbortSignal.timeout(TMDB.timeoutMs),
    });
  } catch {
    return refuse(502, 'unavailable', "TMDB didn't answer.");
  }
  if (!r.ok) {
    r.body?.cancel();
    if (r.status === 404) return refuse(404, 'not_found', 'TMDB has nothing by that number.');
    if (r.status === 429) return refuse(429, 'slow_down', 'TMDB asked to slow down.');
    return refuse(r.status === 401 ? 503 : 502, r.status === 401 ? 'not_configured' : 'unavailable', `TMDB answered ${r.status}.`);
  }
  let data;
  try { data = await r.json(); } catch { return refuse(502, 'unavailable', 'TMDB sent an unreadable answer.'); }
  const body = q === 'search' ? trimSearch(data) : q === 'find' ? trimFind(data) : q === 'title' ? trimTitle(/** @type {any} */ (ask.type), data, /** @type {string} */ (ask.country))
    : q === 'season' ? trimSeason(data) : trimPerson(data);
  if (cache) ctx?.waitUntil?.(cache.put(key, answer(body, 200, `public, max-age=${CACHE[/** @type {keyof typeof CACHE} */ (q)]}`)));
  return answer(body);
}
