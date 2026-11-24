// The weather line (7.2.8) and where an event is (7.1.1): MET Norway's forecast and
// OpenStreetMap's best match, both asked with Seymour named, coordinates cut short, the
// answers trimmed to what the app shows, and only Seymour may ask.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { WEATHER, MET_CREDIT, trimmedForecast } from '../src/weather.js';
import { PLACES, OSM_CREDIT } from '../src/places.js';

const O = 'https://seymourfeeds.com';
const env = { ASSETS: { fetch: async () => new Response('asset 404', { status: 404 }) } };
const app = { 'sec-fetch-site': 'same-origin', 'x-seymour-device': 'dev1' };

let seen;
beforeEach(() => {
  seen = [];
  delete globalThis.caches;
  globalThis.fetch = async (url, init) => {
    seen.push({ url: String(url), h: new Headers(init?.headers) });
    const u = new URL(String(url));
    if (u.hostname === 'api.met.no') {
      return Response.json({ properties: { meta: { updated_at: '2026-11-24T10:00:00Z' }, timeseries: [
        { time: '2026-11-24T12:00:00Z', data: { instant: { details: { air_temperature: 18.4 } }, next_1_hours: { summary: { symbol_code: 'partlycloudy_day' }, details: { precipitation_amount: 0 } } } },
        { time: '2026-11-25T18:00:00Z', data: { instant: { details: { air_temperature: 12 } }, next_6_hours: { summary: { symbol_code: 'lightrain' }, details: { precipitation_amount: 1.2 } } } },
        { time: 'not a time', data: {} },
      ] } }, { headers: { expires: new Date(Date.now() + 3600_000).toUTCString() } });
    }
    if (u.searchParams.get('q') === 'Nowhere at all') return Response.json([]);
    return Response.json([{ lat: '27.9506123', lon: '-82.4571776', display_name: 'Tampa, Florida' }]);
  };
});

const get = (path, headers = app) => worker.fetch(new Request(`${O}${path}`, { headers }), env, { waitUntil() {} });

test('the forecast: coordinates to two decimals, Seymour named, each time\'s temperature, sky and rain, credited', async () => {
  const res = await get('/api/svc/weather?lat=27.950612&lon=-82.457177');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { updated: Date.parse('2026-11-24T10:00:00Z'), credit: MET_CREDIT, series: [
    { at: Date.parse('2026-11-24T12:00:00Z'), temp: 18.4, symbol: 'partlycloudy_day', rain: 0 },
    { at: Date.parse('2026-11-25T18:00:00Z'), temp: 12, symbol: 'lightrain', rain: 1.2 },
  ] });
  const call = new URL(seen[0].url);
  assert.equal(call.origin + call.pathname, WEATHER.api);
  assert.deepEqual([call.searchParams.get('lat'), call.searchParams.get('lon')], ['27.95', '-82.46'], 'no exact address leaves Seymour');
  assert.match(seen[0].h.get('user-agent') ?? '', /^Seymour\//);
  assert.equal((await get('/api/svc/weather?lat=91&lon=0')).status, 400);
  assert.equal((await get('/api/svc/weather?lat=&lon=4')).status, 400);
  assert.deepEqual(trimmedForecast(null).series, []);
});

test('where an event is: OpenStreetMap\'s best match for its address, or nothing', async () => {
  const res = await get(`/api/svc/places/locate?q=${encodeURIComponent('Tampa Theatre, 711 N Franklin St, Tampa, FL')}`);
  assert.deepEqual(await res.json(), { lat: 27.95061, lon: -82.45718, credit: OSM_CREDIT });
  const call = new URL(seen[0].url);
  assert.equal(call.origin + call.pathname, PLACES.api);
  assert.equal(call.searchParams.get('limit'), '1');
  assert.match(seen[0].h.get('user-agent') ?? '', /^Seymour\//);
  assert.deepEqual(await (await get('/api/svc/places/locate?q=Nowhere%20at%20all')).json(), { lat: null, lon: null, credit: null });
  assert.equal((await get('/api/svc/places/locate?q=')).status, 400);
});

test('only Seymour may ask, and /api/config says weather is ready', async () => {
  const outside = { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' };
  assert.equal((await get('/api/svc/weather?lat=1&lon=1', outside)).status, 403);
  assert.equal((await get('/api/svc/places/locate?q=x', outside)).status, 403);
  assert.deepEqual((await (await worker.fetch(new Request(`${O}/api/config`), env, {})).json()).weather, { ready: true });
});
