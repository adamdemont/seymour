// The Watchlist routes (December 15): television from TVmaze, movies from Wikidata, no key,
// answers cut to what Seymour keeps. No TMDB anywhere.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { TITLES, trimFilms, trimShow, trimMovie, wikiDate, seriesStatus, titlesRoute, filmFor } from '../src/titles.js';

const O = 'https://seymourfeeds.com';
const env = { ASSETS: { fetch: async () => new Response('asset 404', { status: 404 }) } };

let seen;
let reply;
beforeEach(() => {
  seen = [];
  reply = () => ({});
  globalThis.fetch = async (url, init) => {
    seen.push({ url: String(url), h: new Headers(init?.headers) });
    const r = reply(String(url));
    if (r instanceof Response) return r;
    return new Response(JSON.stringify(r), { headers: { 'content-type': 'application/json' } });
  };
});

const ask = (path, { headers = { 'sec-fetch-site': 'same-origin', 'x-seymour-device': 'dev1' } } = {}) =>
  worker.fetch(new Request(`${O}${path}`, { headers }), env, { waitUntil() {} });

const tvSearch = [
  { score: 0.9, show: { id: 44933, name: 'The Quiet Hours', premiered: '2024-02-01', ended: null, status: 'Running', network: null, webChannel: { name: 'Streamline' }, averageRuntime: 52, externals: { imdb: 'tt1234567' }, summary: '<p>Night shift <b>nurses</b> &amp; friends.</p>', image: { medium: 'https://static.tvmaze.com/x.jpg' } } },
  { score: 0.2, show: { id: 'x', name: 'Broken' } },
];
const filmSearch = { search: [
  { id: 'Q20022969', label: 'Arrival', description: '2016 film by Denis Villeneuve' },
  { id: 'Q1', label: 'Arrival', description: 'album by ABBA' },
  { id: 'Q2', label: 'Arrival Films', description: 'film studio' },
  { id: 'Q3', label: 'Arrival', description: '1991 television film' },
] };

test('a search asks TVmaze and Wikidata at once and keeps shows and films only, with no images and no key', async () => {
  reply = (url) => (url.startsWith(TITLES.tvmaze) ? tvSearch : filmSearch);
  const res = await ask('/api/svc/titles/search?q=arrival');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(body.shows.map((s) => [s.id, s.name, s.year, s.network, s.status, s.imdb]), [[44933, 'The Quiet Hours', '2024', 'Streamline', 'Returning', 'tt1234567']]);
  assert.equal(body.shows[0].summary, 'Night shift nurses & friends.');
  assert.deepEqual(body.movies.map((m) => [m.id, m.year]), [['Q20022969', '2016'], ['Q3', '1991']]);
  assert.equal(body.partial, false);
  assert.ok(!JSON.stringify(body).includes('static.tvmaze.com'), 'no image addresses');
  assert.equal(seen.length, 2);
  for (const s of seen) { assert.equal(s.h.get('authorization'), null); assert.match(s.h.get('user-agent'), /Seymour/); }
});

test('one source down still answers with the other, marked partial', async () => {
  reply = (url) => (url.startsWith(TITLES.tvmaze) ? new Response('no', { status: 503 }) : filmSearch);
  const body = await (await ask('/api/svc/titles/search?q=arrival')).json();
  assert.equal(body.shows.length, 0);
  assert.equal(body.movies.length, 2);
  assert.equal(body.partial, true);
  reply = () => new Response('no', { status: 503 });
  assert.equal((await ask('/api/svc/titles/search?q=arrival')).status, 502);
});

test('a show comes with its regular episodes in order; specials and bad rows are left out', () => {
  const s = trimShow({ id: 7, name: 'Far Orbit', status: 'Ended', premiered: '2020-01-05', ended: '2022-03-01', _embedded: { episodes: [
    { id: 3, season: 1, number: 2, name: 'Two', airdate: '2020-01-12', airstamp: '2020-01-13T02:00:00+00:00', runtime: 45, type: 'regular' },
    { id: 1, season: 1, number: 1, name: 'One', airdate: '2020-01-05', runtime: 45, type: 'regular' },
    { id: 9, season: 1, number: null, name: 'Special', airdate: '2020-02-01', type: 'significant_special' },
    { id: 4, season: 2, number: 1, name: 'Back', airdate: '', type: 'regular' },
  ] } });
  assert.equal(s.status, 'Ended');
  assert.deepEqual(s.episodes.map((e) => [e.id, e.season, e.number, e.airdate]), [[1, 1, 1, '2020-01-05'], [3, 1, 2, '2020-01-12'], [4, 2, 1, null]]);
});

test('show and movie questions check their ids before anything goes out', async () => {
  assert.equal((await ask('/api/svc/titles/show?id=abc')).status, 400);
  assert.equal((await ask('/api/svc/titles/movie?id=42')).status, 400);
  assert.equal((await ask('/api/svc/titles/search?q=%20')).status, 400);
  assert.equal(seen.length, 0);
  assert.equal(titlesRoute('/api/svc/tmdb/search'), null, 'TMDB routes are gone');
  assert.equal((await ask('/api/svc/tmdb/search?q=x')).status, 404);
});

test('Wikidata dates keep only the precision they have', () => {
  assert.equal(wikiDate({ time: '+2016-11-11T00:00:00Z', precision: 11 }), '2016-11-11');
  assert.equal(wikiDate({ time: '+2027-06-00T00:00:00Z', precision: 10 }), '2027-06');
  assert.equal(wikiDate({ time: '+2027-00-00T00:00:00Z', precision: 9 }), '2027');
  assert.equal(wikiDate({ time: '+2027-01-01T00:00:00Z', precision: 8 }), null);
  assert.equal(seriesStatus('To Be Determined'), null, 'unknown stays empty');
});

test('a film keeps its releases by country (places not known as countries are left out), runtime in minutes and links', async () => {
  const claim = (p, value, extra = {}) => ({ rank: 'normal', mainsnak: { snaktype: 'value', property: p, datavalue: { value } }, ...extra });
  const place = (q) => ({ qualifiers: { P291: [{ datavalue: { value: { id: q } } }] } });
  const data = { entities: { Q20022969: {
    labels: { en: { value: 'Arrival' } }, descriptions: { en: { value: '2016 film by Denis Villeneuve' } }, sitelinks: { enwiki: { title: 'Arrival (film)' } },
    claims: {
      P577: [
        claim('P577', { time: '+2016-11-11T00:00:00Z', precision: 11 }, place('Q30')),
        claim('P577', { time: '+2016-09-01T00:00:00Z', precision: 11 }, place('Q4115189')),
        claim('P577', { time: '+2016-11-10T00:00:00Z', precision: 11 }, place('Q145')),
        { ...claim('P577', { time: '+2015-01-01T00:00:00Z', precision: 11 }), rank: 'deprecated' },
      ],
      P2047: [claim('P2047', { amount: '+116', unit: 'http://www.wikidata.org/entity/Q7727' })],
      P345: [claim('P345', 'tt2543164')],
      P856: [claim('P856', 'http://insecure.example')],
    },
  } } };
  const m = trimMovie(data, 'Q20022969');
  assert.deepEqual(m.releases, [{ date: '2016-11-10', country: 'GB' }, { date: '2016-11-11', country: 'US' }]);
  assert.equal(m.runtime, 116);
  assert.equal(m.imdb, 'tt2543164');
  assert.equal(m.site, null, 'only https links');
  assert.equal(m.wikipedia, 'Arrival_(film)');
  reply = () => data;
  const res = await ask('/api/svc/titles/movie?id=Q20022969');
  assert.equal((await res.json()).name, 'Arrival');
  assert.match(seen[0].url, /wbgetentities.*ids=Q20022969/);
  assert.equal(trimFilms({}).length, 0);
});

test('an import finds a show by its IMDb id on TVmaze, and a movie by its IMDb id on Wikidata, checked against the item', async () => {
  reply = (u) => {
    if (u.includes('/lookup/shows?imdb=tt1234567')) return { id: 44933, name: 'The Quiet Hours' };
    if (u.includes('/shows/44933?embed=episodes')) return { ...tvSearch[0].show, _embedded: { episodes: [{ id: 1, season: 1, number: 1, name: 'Pilot', airdate: '2024-02-01' }] } };
    if (u.includes('haswbstatement%3AP345%3Dtt2543164')) return { query: { search: [{ title: 'Q20022969' }] } };
    if (u.includes('wbgetentities') && u.includes('Q20022969')) return { entities: { Q20022969: { labels: { en: { value: 'Arrival' } }, claims: { P345: [{ rank: 'normal', mainsnak: { snaktype: 'value', datavalue: { value: 'tt2543164' } } }] } } } };
    if (u.includes('haswbstatement%3AP345%3Dtt0000001')) return { query: { search: [{ title: 'Q20022969' }] } };
    return new Response('{}', { status: 404 });
  };
  let r = await ask('/api/svc/titles/find?imdb=tt1234567&kind=tv');
  assert.equal(r.status, 200);
  let body = await r.json();
  assert.equal(body.type, 'tv');
  assert.equal(body.show.id, 44933);
  assert.equal(body.show.episodes.length, 1);
  r = await ask('/api/svc/titles/find?imdb=tt2543164&kind=movie');
  body = await r.json();
  assert.deepEqual([body.type, body.movie.id, body.movie.name, body.movie.imdb], ['movie', 'Q20022969', 'Arrival', 'tt2543164']);
  // A search hit whose item has another IMDb id is not that title.
  assert.equal((await ask('/api/svc/titles/find?imdb=tt0000001&kind=movie')).status, 404);
  assert.equal((await ask('/api/svc/titles/find?imdb=tt9999999&kind=tv')).status, 404);
  assert.ok(seen.every((x) => !/api_key|tmdb/i.test(x.url)), 'no key, no TMDB');
});

test('an import finds a movie by name and year only when both match; bad questions are refused before anything goes out', async () => {
  const films = trimFilms(filmSearch);
  assert.equal(filmFor(films, 'Arrival', '2016')?.id, 'Q20022969');
  assert.equal(filmFor(films, 'arrival', '2017')?.id, 'Q20022969', 'a year off still matches the same name');
  assert.equal(filmFor(films, 'Arrival', '2010'), null, 'never a guess by name alone');
  assert.equal(filmFor(films, 'Arrivals', '2016'), null);
  for (const q of ['find?name=Arrival', 'find?year=2016', 'find?name=Arrival&year=16', 'find?imdb=123', 'find?name=Arrival&year=2016&kind=tv']) {
    assert.equal((await ask(`/api/svc/titles/${q}`)).status, 400, q);
  }
  assert.equal(seen.length, 0);
  reply = (u) => {
    if (u.includes('wbsearchentities')) return filmSearch;
    if (u.includes('wbgetentities')) return { entities: { Q20022969: { labels: { en: { value: 'Arrival' } }, claims: {} } } };
    return new Response('{}', { status: 404 });
  };
  const r = await ask('/api/svc/titles/find?name=Arrival&year=2016');
  assert.equal((await r.json()).movie.id, 'Q20022969');
  assert.equal((await ask('/api/svc/titles/find?name=Arrival&year=1950')).status, 404);
});

test("a film whose name Wikidata keeps for every language (mul), not in English, still has its name", () => {
  const m = trimMovie({ entities: { Q109228991: { labels: { mul: { value: 'Dune: Part Two' } }, descriptions: { en: { value: '2024 film directed by Denis Villeneuve' } }, claims: {} } } }, 'Q109228991');
  assert.equal(m?.name, 'Dune: Part Two');
  const n = trimMovie({ entities: { Q1: { labels: {}, claims: {}, sitelinks: { enwiki: { title: 'Quiet Water (2026 film)' } } } } }, 'Q1');
  assert.equal(n?.name, 'Quiet Water', "else the English Wikipedia page's title");
});
