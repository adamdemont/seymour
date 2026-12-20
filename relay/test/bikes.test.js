// Bikes near me (relay/src/bikes.js): only listed systems are asked, only at addresses on their own
// host, and the answer is the nearest stations or free bikes, never the point sent on.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { feedUrl, nearFree, nearStations, systemsAt } from '../src/bikes.js';
import SYSTEMS from '../../core/lists/gbfs.js';

const O = 'https://seymourfeeds.com';
const env = { ASSETS: { fetch: async () => new Response('asset 404', { status: 404 }) } };

test('the bundled list holds only open US systems with an area, each at an https address', () => {
  assert.ok(SYSTEMS.length > 20);
  for (const s of SYSTEMS) {
    assert.match(s.url, /^https:\/\/[^\s"<>]+$/);
    assert.equal(s.box.length, 4);
    assert.ok(s.box[0] <= s.box[1] && s.box[2] <= s.box[3], s.id);
    assert.doesNotMatch(s.name, /car ?share/i);
    assert.ok(s.box[1] - s.box[0] <= 1.5 && s.box[3] - s.box[2] <= 1.5, `${s.id} covers too wide an area`);
  }
});

test('systems are picked by their area, nearest first, three at most', () => {
  const list = [
    { id: 'far', box: [40, 41, -75, -73], url: 'https://far.example/gbfs.json' },
    { id: 'near', box: [40.7, 40.8, -74.05, -73.95], url: 'https://near.example/gbfs.json' },
    { id: 'other', box: [30, 31, -98, -97], url: 'https://other.example/gbfs.json' },
  ];
  assert.deepEqual(systemsAt(40.75, -74, list).map((s) => s.id), ['near', 'far']);
  assert.deepEqual(systemsAt(10, 10, list), []);
});

test('feed addresses come from the index (version 2 or 3) and only on its own host', () => {
  const v2 = { data: { en: { feeds: [{ name: 'station_information', url: 'https://gbfs.example/en/station_information.json' }, { name: 'station_status', url: 'https://elsewhere.example/status.json' }] } } };
  assert.equal(feedUrl(v2, 'https://gbfs.example/gbfs.json', ['station_information']), 'https://gbfs.example/en/station_information.json');
  assert.equal(feedUrl(v2, 'https://gbfs.example/gbfs.json', ['station_status']), null, 'another host is refused');
  const lyft = { data: { en: { feeds: [{ name: 'station_status', url: 'https://gbfs.lyft.com/gbfs/2.3/bkn/en/station_status.json' }] } } };
  assert.equal(feedUrl(lyft, 'https://gbfs.citibikenyc.com/gbfs/2.3/gbfs.json', ['station_status']), 'https://gbfs.lyft.com/gbfs/2.3/bkn/en/station_status.json', 'Lyft\'s shared host is allowed');
  const v3 = { data: { feeds: [{ name: 'vehicle_status', url: 'https://gbfs.example/v3/vehicle_status' }] } };
  assert.equal(feedUrl(v3, 'https://gbfs.example/v3/gbfs', ['vehicle_status', 'free_bike_status']), 'https://gbfs.example/v3/vehicle_status');
  assert.equal(feedUrl({ data: { feeds: [{ name: 'station_status', url: 'http://gbfs.example/x' }] } }, 'https://gbfs.example/gbfs', ['station_status']), null, 'plain http is refused');
});

test('the nearest stations within a mile come with bikes, e-bikes and docks; free bikes are counted within a quarter mile', () => {
  const info = { data: { stations: [
    { station_id: 'a', name: 'Main St & 1st Ave', lat: 40.7501, lon: -74.0001 },
    { station_id: 'b', name: [{ text: 'Park Pl', language: 'en' }], lat: 40.755, lon: -74.0 },
    { station_id: 'c', name: 'Too far', lat: 40.9, lon: -74.0 },
  ] } };
  const status = { data: { stations: [
    { station_id: 'a', num_bikes_available: 4, num_ebikes_available: 1, num_docks_available: 9, is_renting: true },
    { station_id: 'b', num_vehicles_available: 0, num_docks_available: 12, is_renting: false },
  ] } };
  assert.deepEqual(nearStations(info, status, 40.75, -74), [
    { name: 'Main St & 1st Ave', miles: 0, bikes: 4, ebikes: 1, docks: 9, renting: true },
    { name: 'Park Pl', miles: 0.3, bikes: 0, ebikes: null, docks: 12, renting: false },
  ]);
  const free = { data: { vehicles: [{ lat: 40.751, lon: -74 }, { lat: 40.7502, lon: -74, is_reserved: true }, { lat: 40.8, lon: -74 }] } };
  assert.deepEqual(nearFree(free, 40.75, -74), { count: 1, nearest: 0.07 });
});

test('/api/svc/bikes asks the systems around a rounded point and sends the point nowhere', async () => {
  const s = SYSTEMS.find((x) => x.id === 'citibike_nyc') ?? SYSTEMS[0];
  const lat = Math.round(((s.box[0] + s.box[1]) / 2) * 1000) / 1000; const lon = Math.round(((s.box[2] + s.box[3]) / 2) * 1000) / 1000;
  const host = new URL(s.url).origin;
  /** @type {string[]} */ const seen = [];
  globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ u) => {
    const url = String(u); seen.push(url);
    if (url === s.url) return Response.json({ data: { en: { feeds: [{ name: 'station_information', url: `${host}/si.json` }, { name: 'station_status', url: `${host}/ss.json` }] } } });
    if (url.endsWith('/si.json')) return Response.json({ data: { stations: [{ station_id: '1', name: 'Sample Station', lat, lon }] } });
    if (url.endsWith('/ss.json')) return Response.json({ data: { stations: [{ station_id: '1', num_bikes_available: 7, num_docks_available: 3, is_renting: true }] } });
    return Response.json({});
  });
  const r = await worker.fetch(new Request(`${O}/api/svc/bikes?lat=${lat + 0.00004}&lon=${lon}`, { headers: { 'sec-fetch-site': 'same-origin', 'x-seymour-device': 'dev1' } }), env, { waitUntil() {} });
  assert.equal(r.status, 200);
  const body = await r.json();
  const mine = body.systems.find((/** @type {any} */ x) => x.name === s.name);
  assert.deepEqual(mine.stations, [{ name: 'Sample Station', miles: 0, bikes: 7, ebikes: null, docks: 3, renting: true }]);
  assert.match(body.credit, /CC BY 4\.0/);
  assert.ok(seen.every((u) => !u.includes(String(lat)) && !u.includes(String(lon))), 'the point is never sent on');
  assert.equal((await worker.fetch(new Request(`${O}/api/svc/bikes?lat=x&lon=1`, { headers: { 'sec-fetch-site': 'same-origin', 'x-seymour-device': 'dev1' } }), env, { waitUntil() {} })).status, 400);
});
