// Movies and television for Watchlist (modules redesign, December 15; Adam chose no TMDB):
// television from TVmaze (free, no key, CC BY-SA: credited in the app) and movies from
// Wikidata (free, no key, CC0). Neither needs a secret, so nothing here can leak one. Answers
// are cut to what Seymour keeps and held in the edge cache, so many devices asking about the
// same show cost TVmaze and Wikidata one request. No images: they'd load from a third party
// with each person's address, and the cards don't need them.
//
//   /api/svc/titles/search?q=        shows (TVmaze) and movies (Wikidata) by name
//   /api/svc/titles/show?id=         a TVmaze show with every regular episode and the next one
//   /api/svc/titles/movie?id=Q123    a Wikidata film: release dates, runtime, links

import { USER_AGENT } from './fetcher.js';

export const TITLES = {
  tvmaze: 'https://api.tvmaze.com',
  wikidata: 'https://www.wikidata.org/w/api.php',
  timeoutMs: 10_000,
  maxResults: 10,
  maxEpisodes: 3000,
  maxReleases: 20,
};
const CACHE = { search: 86_400, show: 21_600, movie: 86_400, find: 86_400 };

/**
 * Countries a Wikidata release names as its place, by their Wikidata item. A release in a
 * place not listed here (a festival, a city, a country not listed) is left out rather than
 * guessed at; one with no place stays, with no country ("worldwide or not known").
 */
export const COUNTRY_ITEMS = {
  Q30: 'US', Q145: 'GB', Q16: 'CA', Q408: 'AU', Q664: 'NZ', Q27: 'IE', Q183: 'DE', Q142: 'FR', Q38: 'IT', Q29: 'ES',
  Q17: 'JP', Q884: 'KR', Q148: 'CN', Q668: 'IN', Q96: 'MX', Q155: 'BR',
};

const answer = (body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
});
const refuse = (status, error, why) => answer({ error, error_description: why }, status);

/** @param {unknown} v */
const str = (v, max = 500) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
/** @param {unknown} v */
const num = (v) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
/** @param {unknown} v */
const day = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
/** Plain text from TVmaze's short HTML summaries. @param {unknown} v */
const plain = (v, max = 1200) => str(typeof v === 'string' ? v.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ') : null, max);
const https = (/** @type {unknown} */ v) => (typeof v === 'string' && /^https:\/\/[^\s]{1,490}$/.test(v) ? v : null);

/** TVmaze's show status, in commons' TVSeriesDetails words, or null when it doesn't say. @param {unknown} s */
export const seriesStatus = (s) => ({ Running: 'Returning', Ended: 'Ended', 'In Development': 'In Production' })[/** @type {string} */ (s)] ?? null;

/** Which question a path asks, or null. @param {string} pathname */
export const titlesRoute = (pathname) => {
  const m = /^\/api\/svc\/titles\/(search|show|movie|find)$/.exec(pathname);
  return m ? m[1] : null;
};

/** A TVmaze show, trimmed for a search result or a card. @param {any} s */
function show(s) {
  return {
    type: 'tv', id: num(s?.id), name: str(s?.name, 200), year: day(s?.premiered)?.slice(0, 4) ?? null, premiered: day(s?.premiered), ended: day(s?.ended),
    status: seriesStatus(s?.status), network: str(s?.network?.name ?? s?.webChannel?.name, 80), runtime: num(s?.averageRuntime ?? s?.runtime),
    imdb: /^tt\d{5,10}$/.test(s?.externals?.imdb ?? '') ? s.externals.imdb : null, site: https(s?.officialSite), summary: plain(s?.summary, 600),
  };
}

/** TVmaze's search answer. @param {any} data */
export const trimShows = (data) => (Array.isArray(data) ? data : []).map((r) => show(r?.show)).filter((s) => s.id != null && s.name).slice(0, TITLES.maxResults);

/** Wikidata's search answer, films only (their description says so: "2016 film by …"). @param {any} data */
export function trimFilms(data) {
  const all = Array.isArray(data?.search) ? data.search : [];
  return all.filter((r) => /^Q\d{1,12}$/.test(r?.id ?? '') && /\bfilm\b/i.test(r?.description ?? '') && !/\bfilm (series|director|producer|actor|actress|festival|award|studio|company|critic|editor)\b|\bfilmmaker\b/i.test(r?.description ?? ''))
    .map((r) => ({ type: 'movie', id: r.id, name: str(r.label ?? r.match?.text, 200), year: /\b(1[89]|20)\d{2}\b/.exec(r.description ?? '')?.[0] ?? null, note: str(r.description, 200) }))
    .filter((r) => r.name).slice(0, TITLES.maxResults);
}

/** A show with its regular episodes, in order. @param {any} data */
export function trimShow(data) {
  const eps = Array.isArray(data?._embedded?.episodes) ? data._embedded.episodes : [];
  const episodes = eps.filter((e) => (e?.type ?? 'regular') === 'regular' && num(e?.season) != null && num(e?.number) != null).slice(0, TITLES.maxEpisodes)
    .map((e) => ({ id: num(e.id), season: num(e.season), number: num(e.number), name: str(e.name, 200), airdate: day(e.airdate), airstamp: str(e.airstamp, 40), runtime: num(e.runtime) }))
    .filter((e) => e.id != null)
    .sort((a, b) => /** @type {number} */ (a.season) - /** @type {number} */ (b.season) || /** @type {number} */ (a.number) - /** @type {number} */ (b.number));
  return { ...show(data), episodes };
}

/** A Wikidata time value as a partial date, by its precision (9 year, 10 month, 11 day). @param {any} v */
export function wikiDate(v) {
  const m = /^\+(\d{4})-(\d{2})-(\d{2})T/.exec(v?.time ?? '');
  if (!m) return null;
  if (v.precision >= 11 && m[3] !== '00') return `${m[1]}-${m[2]}-${m[3]}`;
  if (v.precision >= 10 && m[2] !== '00') return `${m[1]}-${m[2]}`;
  return v.precision >= 9 ? m[1] : null;
}

/** The value of each of a claim list's statements that isn't deprecated. @param {any} claims @param {string} p */
const values = (claims, p) => (Array.isArray(claims?.[p]) ? claims[p] : []).filter((c) => c?.rank !== 'deprecated' && c?.mainsnak?.snaktype === 'value');

/** A Wikidata film, trimmed. @param {any} data @param {string} id */
export function trimMovie(data, id) {
  const e = data?.entities?.[id];
  if (!e || e.missing !== undefined) return null;
  const claims = e.claims ?? {};
  /** @type {{ date: string, country: string | null }[]} */
  const releases = [];
  for (const c of values(claims, 'P577')) {
    const date = wikiDate(c.mainsnak.datavalue?.value);
    if (!date) continue;
    const places = (c.qualifiers?.P291 ?? []).map((/** @type {any} */ q) => q?.datavalue?.value?.id).filter(Boolean);
    if (!places.length) { releases.push({ date, country: null }); continue; }
    for (const p of places) if (COUNTRY_ITEMS[/** @type {keyof typeof COUNTRY_ITEMS} */ (p)]) releases.push({ date, country: COUNTRY_ITEMS[/** @type {keyof typeof COUNTRY_ITEMS} */ (p)] });
  }
  const seen = new Set();
  const unique = releases.filter((r) => { const k = `${r.date} ${r.country}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => a.date.localeCompare(b.date)).slice(0, TITLES.maxReleases);
  // Runtime in minutes, only when Wikidata gives it in minutes (Q7727).
  const dur = values(claims, 'P2047').map((c) => c.mainsnak.datavalue?.value).find((v) => v?.unit === 'http://www.wikidata.org/entity/Q7727');
  const imdb = values(claims, 'P345').map((c) => c.mainsnak.datavalue?.value).find((v) => /^tt\d{5,10}$/.test(v ?? ''));
  const site = values(claims, 'P856').map((c) => https(c.mainsnak.datavalue?.value)).find(Boolean) ?? null;
  const wiki = str(e.sitelinks?.enwiki?.title, 200);
  return {
    type: 'movie', id,
    // Wikidata now keeps many names once for every language ("mul") rather than in English.
    name: str(e.labels?.en?.value, 200) ?? str(e.labels?.mul?.value, 200) ?? (wiki ? wiki.replace(/_/g, ' ').replace(/ \((\d{4} )?film\)$/, '') : null),
    description: str(e.descriptions?.en?.value, 300) ?? str(e.descriptions?.mul?.value, 300),
    releases: unique, runtime: dur ? Math.round(Math.abs(Number(dur.amount))) || null : null, imdb: imdb ?? null, site,
    wikipedia: wiki ? wiki.replace(/ /g, '_') : null,
  };
}

/** What to ask for a question, or a refusal. @param {string} q @param {URL} url */
export function titlesRequest(q, url) {
  const p = url.searchParams;
  if (q === 'search') {
    const words = (p.get('q') || '').replace(/\s+/g, ' ').trim().slice(0, 100);
    if (!words) return { refuse: 'Send the words to search for as q.' };
    return { cacheKey: `search/${words.toLowerCase()}`, words };
  }
  if (q === 'show') {
    const id = /^\d{1,9}$/.test(p.get('id') ?? '') ? p.get('id') : null;
    if (!id) return { refuse: "Send TVmaze's number for the show as id." };
    return { cacheKey: `show/${id}`, id };
  }
  if (q === 'find') {
    // One title from another app's export: by its IMDb id (with tv or movie, as the export says),
    // or a movie by its name and year (Letterboxd's exports have no IMDb id).
    const kind = p.get('kind') === 'tv' ? 'tv' : 'movie';
    const imdb = /^tt\d{5,10}$/.test(p.get('imdb') ?? '') ? p.get('imdb') : null;
    if (imdb) return { cacheKey: `find/${kind}/${imdb}`, kind, imdb };
    const name = (p.get('name') || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    const year = /^(1[89]|20)\d{2}$/.test(p.get('year') ?? '') ? p.get('year') : null;
    if (!name || !year || kind === 'tv') return { refuse: 'Send an IMDb id as imdb (like tt0111161), or a movie as name and year.' };
    return { cacheKey: `find/name/${name.toLowerCase()}/${year}`, kind, name, year };
  }
  const id = /^Q\d{1,12}$/.test(p.get('id') ?? '') ? p.get('id') : null;
  if (!id) return { refuse: "Send the movie's Wikidata item as id, like Q42." };
  return { cacheKey: `movie/${id}`, id };
}

/** Words compared loosely: "Amélie" is "amelie", "Se7en: Director's Cut" keeps its letters. @param {string} s */
const loose = (s) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');

/**
 * The film a name and year mean among Wikidata's matches: the same name in that year, else the
 * same name a year off (a festival year against a release year), else none. Never a guess by
 * name alone. @param {{ id: string, name: string | null, year: string | null }[]} films @param {string} name @param {string} year
 */
export function filmFor(films, name, year) {
  const same = films.filter((f) => f.name && loose(f.name) === loose(name));
  return same.find((f) => f.year === year) ?? same.find((f) => f.year && Math.abs(Number(f.year) - Number(year)) === 1) ?? null;
}

const wikidataByImdb = (imdb) => `${TITLES.wikidata}?action=query&format=json&list=search&srlimit=3&srsearch=${encodeURIComponent(`haswbstatement:P345=${imdb}`)}`;

/** One title for an import: { type: 'tv', show } or { type: 'movie', movie }, or a refusal's status. @param {any} ask */
async function findTitle(ask) {
  if (ask.kind === 'tv') {
    const hit = await get(`${TITLES.tvmaze}/lookup/shows?imdb=${ask.imdb}`);
    if (hit.status !== 200) return { status: hit.status === 404 ? 404 : hit.status === 429 ? 429 : 502 };
    const id = num(hit.data?.id);
    if (id == null) return { status: 404 };
    const r = await get(`${TITLES.tvmaze}/shows/${id}?embed=episodes`);
    return r.status === 200 ? { body: { type: 'tv', show: trimShow(r.data) } } : { status: r.status === 429 ? 429 : 502 };
  }
  let id = null;
  if (ask.imdb) {
    const r = await get(wikidataByImdb(ask.imdb));
    if (r.status !== 200) return { status: 502 };
    id = (Array.isArray(r.data?.query?.search) ? r.data.query.search : []).map((x) => x?.title).find((x) => /^Q\d{1,12}$/.test(x ?? '')) ?? null;
  } else {
    const r = await get(wikidataSearch(`${ask.name}`));
    if (r.status !== 200) return { status: 502 };
    id = filmFor(trimFilms(r.data), ask.name, ask.year)?.id ?? null;
  }
  if (!id) return { status: 404 };
  const e = await get(wikidataEntity(id));
  if (e.status !== 200) return { status: 502 };
  const movie = trimMovie(e.data, id);
  // An IMDb id's item must say it has that id (a search can match a page that only mentions it).
  if (!movie || (ask.imdb && movie.imdb !== ask.imdb)) return { status: 404 };
  return { body: { type: 'movie', movie } };
}

/** One request out, JSON back, or null. @param {string} href */
async function get(href) {
  try {
    const r = await fetch(href, { headers: { 'user-agent': USER_AGENT, accept: 'application/json' }, signal: AbortSignal.timeout(TITLES.timeoutMs) });
    if (!r.ok) { r.body?.cancel(); return { status: r.status }; }
    return { status: 200, data: await r.json() };
  } catch {
    return { status: 502 };
  }
}

const wikidataSearch = (words) => `${TITLES.wikidata}?action=wbsearchentities&format=json&language=en&uselang=en&type=item&limit=20&search=${encodeURIComponent(words)}`;
const wikidataEntity = (id) => `${TITLES.wikidata}?action=wbgetentities&format=json&languages=en%7Cmul&sitefilter=enwiki&props=labels%7Cdescriptions%7Cclaims%7Csitelinks&ids=${id}`;

/** The relay's answer to one question. */
export async function titles(request, env, ctx, url, q) {
  const ask = titlesRequest(q, url);
  if (ask.refuse) return refuse(400, 'invalid_request', ask.refuse);
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(`${url.origin}/api/svc/titles/cache?v=2&k=${encodeURIComponent(ask.cacheKey)}`);
  const kept = cache ? await cache.match(key) : null;
  if (kept) return new Response(kept.body, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-seymour-cache': 'hit' } });
  let body;
  if (q === 'search') {
    // Both at once; one that fails still leaves the other's results.
    const [tv, film] = await Promise.all([get(`${TITLES.tvmaze}/search/shows?q=${encodeURIComponent(/** @type {string} */ (ask.words))}`), get(wikidataSearch(ask.words))]);
    if (tv.status !== 200 && film.status !== 200) return refuse(502, 'unavailable', "TVmaze and Wikidata didn't answer.");
    body = { shows: tv.status === 200 ? trimShows(tv.data) : [], movies: film.status === 200 ? trimFilms(film.data) : [], partial: tv.status !== 200 || film.status !== 200 };
  } else if (q === 'show') {
    const r = await get(`${TITLES.tvmaze}/shows/${ask.id}?embed=episodes`);
    if (r.status === 404) return refuse(404, 'not_found', 'TVmaze has no show by that number.');
    if (r.status === 429) return refuse(429, 'slow_down', 'TVmaze asked to slow down.');
    if (r.status !== 200) return refuse(502, 'unavailable', "TVmaze didn't answer.");
    body = trimShow(r.data);
  } else if (q === 'find') {
    const r = await findTitle(ask);
    if (r.status === 404) return refuse(404, 'not_found', 'No title by that id or name and year.');
    if (r.status === 429) return refuse(429, 'slow_down', 'TVmaze asked to slow down.');
    if (!r.body) return refuse(502, 'unavailable', "TVmaze or Wikidata didn't answer.");
    body = r.body;
  } else {
    const r = await get(wikidataEntity(ask.id));
    if (r.status !== 200) return refuse(502, 'unavailable', "Wikidata didn't answer.");
    body = trimMovie(r.data, /** @type {string} */ (ask.id));
    if (!body) return refuse(404, 'not_found', 'Wikidata has no item by that id.');
  }
  if (cache && !body.partial) ctx?.waitUntil?.(cache.put(key, answer(body, 200, `public, max-age=${CACHE[/** @type {keyof typeof CACHE} */ (q)]}`)));
  return answer(body);
}
