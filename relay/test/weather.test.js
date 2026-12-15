// The weather line (7.2.8) and where an event is (7.1.1): MET Norway's forecast and
// OpenStreetMap's best match, both asked with Seymour named, coordinates cut short, the
// answers trimmed to what the app shows, and only Seymour may ask.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { WEATHER, MET_CREDIT, trimmedForecast } from '../src/weather.js';
import { PLACES, OSM_CREDIT, COMMONS_PLACES, GEONAMES_CREDIT } from '../src/places.js';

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
    { at: Date.parse('2026-11-24T12:00:00Z'), temp: 18.4, symbol: 'partlycloudy_day', rain: 0, wind: null, gust: null, from: null, humid: null },
    { at: Date.parse('2026-11-25T18:00:00Z'), temp: 12, symbol: 'lightrain', rain: 1.2, wind: null, gust: null, from: null, humid: null },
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

test('weather warnings (December 11): the Weather Service asked for the point to two decimals, worst first, tests and cancels left out', async () => {
  const { ALERTS, NWS_CREDIT } = await import('../src/weather.js');
  globalThis.fetch = async (url, init) => {
    seen.push({ url: String(url), h: new Headers(init?.headers) });
    if (String(url).includes('point=0,0')) return new Response('{"title":"Invalid"}', { status: 400 });
    return Response.json({ features: [
      { properties: { id: 'a1', event: 'Heat Advisory', severity: 'Moderate', onset: '2026-12-11T15:00:00Z', ends: '2026-12-11T23:00:00Z', headline: 'Heat Advisory until 6 PM', areaDesc: 'Lee' } },
      { properties: { id: 'a2', event: 'Tornado Warning', severity: 'Extreme', instruction: 'Take shelter now.' } },
      { properties: { id: 'a3', event: 'Test Message', status: 'Test' } },
      { properties: { id: 'a2', event: 'Tornado Warning', severity: 'Extreme' } },
    ] });
  };
  const body = await (await get('/api/svc/weather/alerts?lat=26.6406&lon=-81.8723')).json();
  assert.deepEqual(body.alerts.map((a) => a.event), ['Tornado Warning', 'Heat Advisory']);
  assert.equal(body.alerts[1].ends, Date.parse('2026-12-11T23:00:00Z'));
  assert.equal(body.credit, NWS_CREDIT);
  const call = new URL(seen[0].url);
  assert.equal(call.origin + call.pathname, ALERTS.api);
  assert.equal(call.searchParams.get('point'), '26.64,-81.87');
  assert.match(seen[0].h.get('user-agent') ?? '', /^Seymour\//);
  assert.deepEqual((await (await get('/api/svc/weather/alerts?lat=0&lon=0')).json()).alerts, [], 'outside the US: no warnings, not a failure');
  assert.equal((await get('/api/svc/weather/alerts?lat=x&lon=1')).status, 400);
});

test('My places (December 11): a city or a ZIP by name, or the town at a point, each to two decimals with its country', async () => {
  globalThis.fetch = async (url, init) => {
    const u = new URL(String(url));
    // commons' places data is down here, so OpenStreetMap answers.
    if (u.hostname === 'data.adamdemont.com') return new Response('down', { status: 503 });
    seen.push({ url: String(url), h: new Headers(init?.headers) });
    if (u.pathname === '/reverse') return Response.json({ lat: '26.6406', lon: '-81.8723', name: 'Fort Myers', address: { city: 'Fort Myers', state: 'Florida', country: 'United States', country_code: 'us' } });
    return Response.json([
      { lat: '26.6406', lon: '-81.8723', name: 'Fort Myers', address: { city: 'Fort Myers', state: 'Florida', country: 'United States', country_code: 'us' } },
      { lat: '51.5072', lon: '-0.1276', name: 'London', address: { city: 'London', state: 'England', country: 'United Kingdom', country_code: 'gb' } },
      { lat: 'x', lon: '1' },
    ]);
  };
  const byName = await (await get('/api/svc/places/find?q=Fort%20Myers')).json();
  assert.deepEqual(byName.results, [
    { name: 'Fort Myers', label: 'Fort Myers, Florida, US', lat: 26.64, lon: -81.87, country: 'US' },
    { name: 'London', label: 'London, England, United Kingdom', lat: 51.51, lon: -0.13, country: 'GB' },
  ]);
  assert.equal(new URL(seen[0].url).searchParams.get('featureType'), 'settlement');
  const zip = await (await get('/api/svc/places/find?q=33901')).json();
  assert.equal(zip.results[0].label, '33901 · Fort Myers, Florida, US');
  assert.equal(new URL(seen[1].url).searchParams.get('postalcode'), '33901');
  assert.equal(new URL(seen[1].url).searchParams.get('countrycodes'), 'us');
  const here = await (await get('/api/svc/places/find?lat=26.612345&lon=-81.854321')).json();
  assert.deepEqual(here.results, [{ name: 'Fort Myers', label: 'Fort Myers, Florida, US', lat: 26.61, lon: -81.85, country: 'US' }]);
  const asked = new URL(seen[2].url);
  assert.deepEqual([asked.searchParams.get('lat'), asked.searchParams.get('lon')], ['26.61', '-81.85'], 'the point leaves Seymour rounded');
  assert.equal((await get('/api/svc/places/find')).status, 400);
});

test('My places from commons (December 15): towns and ZIP codes with their keys, resolved in one batch, the point rounded', async () => {
  const fortMyers = { key: 'locality:gn4155995', type: 'Locality', place: { Name: 'Fort Myers', Latitude: 26.62168, Longitude: -81.84059 },
    parents: { country: { Code: 'US', Name: 'United States' }, state: { Name: 'Florida' }, locality: null } };
  const london = { key: 'locality:gn2643743', type: 'Locality', place: { Name: 'London', Latitude: 51.50853, Longitude: -0.12574 },
    parents: { country: { Code: 'GB', Name: 'United Kingdom' }, state: { Name: 'England' }, locality: null } };
  const zip = { key: 'postal:US-33901', type: 'PostalCode', place: { Code: '33901', Latitude: 26.6201, Longitude: -81.8725 },
    parents: { country: { Code: 'US', Name: 'United States' }, state: { Name: 'Florida' }, locality: { Name: 'Fort Myers' } } };
  const all = { [fortMyers.key]: fortMyers, [london.key]: london, [zip.key]: zip };
  globalThis.fetch = async (url, init) => {
    seen.push({ url: String(url), h: new Headers(init?.headers), body: init?.body ? JSON.parse(String(init.body)) : null });
    const u = new URL(String(url));
    assert.equal(u.origin, COMMONS_PLACES.api, 'OpenStreetMap is not asked when commons answers');
    if (u.pathname === '/places/search') return Response.json(u.searchParams.get('q') === '33901' ? [{ key: zip.key }] : [{ key: fortMyers.key }, { key: london.key }, { name: 'no key' }]);
    if (u.pathname === '/places/near') return Response.json([{ key: fortMyers.key, miles: 1.2 }]);
    if (u.pathname === '/places/resolve') return Response.json(Object.fromEntries(JSON.parse(String(init?.body)).refs.map((r) => [r, all[r] ?? null])));
    return new Response('?', { status: 404 });
  };
  const byName = await (await get('/api/svc/places/find?q=Fort%20Myers')).json();
  assert.deepEqual(byName, { credit: GEONAMES_CREDIT, results: [
    { name: 'Fort Myers', label: 'Fort Myers, Florida, US', lat: 26.62, lon: -81.84, country: 'US', ref: 'locality:gn4155995' },
    { name: 'London', label: 'London, England, United Kingdom', lat: 51.51, lon: -0.13, country: 'GB', ref: 'locality:gn2643743' },
  ] });
  const search = new URL(seen[0].url);
  assert.equal(search.searchParams.get('types'), 'Locality,PostalCode');
  assert.match(seen[0].h.get('user-agent') ?? '', /^Seymour\//);
  assert.deepEqual(seen[1].body, { refs: ['locality:gn4155995', 'locality:gn2643743'] }, 'one batch for every result');
  assert.equal(seen[0].h.get('authorization'), null, 'no key unless one is set');

  const byZip = await (await get('/api/svc/places/find?q=33901')).json();
  assert.deepEqual(byZip.results, [{ name: 'Fort Myers', label: '33901 · Fort Myers, Florida, US', lat: 26.62, lon: -81.87, country: 'US', ref: 'postal:US-33901' }]);

  seen = [];
  const here = await (await get('/api/svc/places/find?lat=26.612345&lon=-81.854321')).json();
  assert.deepEqual(here.results, [{ name: 'Fort Myers', label: 'Fort Myers, Florida, US', lat: 26.61, lon: -81.85, country: 'US', ref: 'locality:gn4155995' }]);
  const asked = new URL(seen[0].url);
  assert.deepEqual([asked.pathname, asked.searchParams.get('lat'), asked.searchParams.get('lon')], ['/places/near', '26.61', '-81.85'], 'the point leaves Seymour rounded');

  seen = [];
  await worker.fetch(new Request(`${O}/api/svc/places/find?q=Tampa`, { headers: app }), { ...env, PLACES_DATA_KEY: 's3cret' }, { waitUntil() {} });
  assert.equal(seen[0].h.get('authorization'), 'Bearer s3cret', 'a key, when the API asks for one, is sent from the relay only');
});
