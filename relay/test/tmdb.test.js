// The TMDB routes (R13): Seymour's token goes on each request and never reaches the page;
// /api/config says whether it's set; answers are cut to what Seymour shows.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { TMDB, trimTitle, trimPerson, tmdbRoute, providersFor } from '../src/tmdb.js';

const O = 'https://seymourfeeds.com';
const base = { ASSETS: { fetch: async () => new Response('asset 404', { status: 404 }) } };
const env = { ...base, TMDB_READ_TOKEN: 'tmdb-token' };

let seen;
let reply;
beforeEach(() => {
  seen = [];
  reply = () => ({});
  globalThis.fetch = async (url, init) => {
    seen.push({ url: String(url), h: new Headers(init?.headers) });
    return new Response(JSON.stringify(reply(String(url))), { headers: { 'content-type': 'application/json' } });
  };
});

const ask = (path, { e = env, headers = { 'sec-fetch-site': 'same-origin', 'x-seymour-device': 'dev1' } } = {}) =>
  worker.fetch(new Request(`${O}${path}`, { headers }), e, { waitUntil() {} });

test('a search goes out with Seymour\'s token and comes back as movies, shows and people, trimmed', async () => {
  reply = () => ({ results: [
    { media_type: 'tv', id: 1, name: 'Comet Season', first_air_date: '2025-03-01', overview: 'Amateur astronomers.', poster_path: '/a.jpg', popularity: 9 },
    { media_type: 'movie', id: 2, title: 'Quiet Water', release_date: '2024-05-02', poster_path: null },
    { media_type: 'person', id: 3, name: 'Mae Okafor', known_for_department: 'Acting', known_for: [{ title: 'Second Shift' }] },
    { media_type: 'collection', id: 4, name: 'Skipped' },
  ] });
  const res = await ask('/api/svc/tmdb/search?q=Comet%20season');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(body.results.map((r) => [r.type, r.id, r.name, r.year]), [['tv', 1, 'Comet Season', '2025'], ['movie', 2, 'Quiet Water', '2024'], ['person', 3, 'Mae Okafor', null]]);
  assert.equal(body.results[0].poster, `${TMDB.images}w342/a.jpg`);
  assert.deepEqual(body.results[2].known, ['Second Shift']);
  assert.equal(seen[0].h.get('authorization'), 'Bearer tmdb-token');
  assert.match(seen[0].url, /\/search\/multi\?query=Comet%20season&include_adult=false/);
  assert.ok(!JSON.stringify(body).includes('tmdb-token'));
});

test('without the token the service says it isn\'t set up, and /api/config says the same', async () => {
  const res = await ask('/api/svc/tmdb/search?q=x', { e: base });
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, 'not_configured');
  assert.equal((await (await ask('/api/config', { e: base })).json()).tmdb.ready, false);
  assert.equal((await (await ask('/api/config')).json()).tmdb.ready, true);
  assert.equal(seen.length, 0);
});

test('bad questions are refused before TMDB is asked', async () => {
  for (const path of ['/api/svc/tmdb/search?q=', '/api/svc/tmdb/find?imdb=123', '/api/svc/tmdb/title?type=book&id=1', '/api/svc/tmdb/title?type=tv&id=abc', '/api/svc/tmdb/season?id=1']) {
    assert.equal((await ask(path)).status, 400, path);
  }
  assert.equal(seen.length, 0);
  assert.equal(tmdbRoute('/api/svc/tmdb/other'), null);
});

test('a show: its seasons, next and last episodes, network, creators, cast and where to watch in one country', () => {
  const t = trimTitle('tv', {
    id: 7, name: 'The Lighthouse Keepers', first_air_date: '2023-01-04', in_production: true, status: 'Returning Series', networks: [{ name: 'PBS' }],
    episode_run_time: [52], poster_path: '/p.jpg', genres: [{ name: 'Drama' }], external_ids: { imdb_id: 'tt0000007' },
    seasons: [{ season_number: 0, episode_count: 3 }, { season_number: 1, episode_count: 8, air_date: '2023-01-04' }, { season_number: 2, episode_count: 8, air_date: '2025-02-01' }],
    next_episode_to_air: { season_number: 2, episode_number: 4, name: 'Fog Signal', air_date: '2025-02-22', runtime: 50 },
    created_by: [{ id: 11, name: 'Ruth Calloway' }],
    credits: { cast: [{ id: 21, name: 'Daniel Osei', character: 'Tom' }] },
    'watch/providers': { results: { US: { link: 'https://tmdb.example/w', flatrate: [{ provider_name: 'Prime Video', display_priority: 2 }, { provider_name: 'PBS Passport', display_priority: 1 }], rent: [{ provider_name: 'Apple TV' }] }, GB: { flatrate: [{ provider_name: 'BBC iPlayer' }] } } },
  }, 'US');
  assert.equal(t.name, 'The Lighthouse Keepers');
  assert.equal(t.imdb, 'tt0000007');
  assert.deepEqual(t.seasons, [{ n: 1, episodes: 8, airDate: '2023-01-04' }, { n: 2, episodes: 8, airDate: '2025-02-01' }], 'specials (season 0) left out');
  assert.deepEqual(t.next, { season: 2, episode: 4, title: 'Fog Signal', airDate: '2025-02-22', runtime: 50 });
  assert.equal(t.network, 'PBS');
  assert.deepEqual(t.crew, [{ id: 11, name: 'Ruth Calloway', role: 'Creator' }]);
  assert.deepEqual(t.providers.stream, ['PBS Passport', 'Prime Video'], 'in TMDB\'s order');
  assert.deepEqual(t.providers.rent, ['Apple TV']);
  assert.equal(providersFor({ results: {} }, 'US'), null);
});

test('a movie: its release day where you are, a stand-up special known by its keywords, the director', () => {
  const m = trimTitle('movie', {
    id: 9, title: 'Mae Okafor: Small Talk', release_date: '2026-01-10', runtime: 62, genres: [{ name: 'Comedy' }],
    keywords: { keywords: [{ name: 'stand-up comedy' }] }, credits: { crew: [{ id: 31, name: 'Ana Ruiz', job: 'Director' }, { id: 32, name: 'X', job: 'Editor' }] },
    release_dates: { results: [{ iso_3166_1: 'US', release_dates: [{ type: 4, release_date: '2026-02-01T00:00:00.000Z' }, { type: 3, release_date: '2026-01-20T00:00:00.000Z' }] }] },
  }, 'US');
  assert.equal(m.special, true);
  assert.equal(m.releaseDay, '2026-01-20', 'theatrical first');
  assert.deepEqual(m.crew, [{ id: 31, name: 'Ana Ruiz', role: 'Director' }]);
  assert.equal(trimTitle('movie', { id: 1, title: 'Quiet Water', genres: [{ name: 'Drama' }] }, 'US').special, false);
});

test('a person: movies and shows once each with every role, newest first', () => {
  const p = trimPerson({ id: 3, name: 'Mae Okafor', known_for_department: 'Acting', combined_credits: {
    cast: [{ media_type: 'tv', id: 1, name: 'Harbor Nights', first_air_date: '2021-02-01', character: 'June', episode_count: 20 }, { media_type: 'movie', id: 2, title: 'Small Talk', release_date: '2026-01-10' }],
    crew: [{ media_type: 'movie', id: 2, title: 'Small Talk', release_date: '2026-01-10', job: 'Writer' }],
  } });
  assert.deepEqual(p.credits.map((c) => [c.type, c.name, c.roles]), [['movie', 'Small Talk', ['Writer']], ['tv', 'Harbor Nights', ['June']]]);
});
