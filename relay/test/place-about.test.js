// Places (December 16): what commons' places data knows about one of your places, asked
// with only its places key; a town's ZIP gives its districts; unknown stays empty.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { aboutOf, climateOf } from '../src/places.js';

const O = 'https://seymourfeeds.com';
const env = { ASSETS: { fetch: async () => new Response('asset 404', { status: 404 }) } };
let seen;
let reply;
beforeEach(() => {
  seen = [];
  reply = () => ({});
  globalThis.fetch = async (url, init) => {
    seen.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : null });
    const r = reply(String(url), init);
    if (r instanceof Response) return r;
    return new Response(JSON.stringify(r), { headers: { 'content-type': 'application/json' } });
  };
});
const ask = (path) => worker.fetch(new Request(`${O}${path}`, { headers: { 'sec-fetch-site': 'same-origin', 'x-seymour-device': 'dev1' } }), env, { waitUntil() {} });

const town = {
  key: 'locality:gn1', type: 'Locality', place: { Name: 'Sampleton' }, defaultPostalCode: '99999',
  parents: { country: { Code: 'US', Name: 'United States' }, state: { Code: 'US-ZZ', Abbreviation: 'ZZ', Name: 'Samplestate' }, county: { FullName: 'Sample County' } },
  metroArea: { Name: 'Sampleton metro area' }, timeZone: 'America/New_York',
  profile: { AvgHighF: 80.1, AvgLowF: 61.2, LastSpringFreeze: '02-10', FirstFallFreeze: '12-20', FreezeFreeDays: 312, Population: 1000 },
};
const zip = { key: 'postal:US-99999', type: 'PostalCode', place: { Code: '99999' }, congressionalDistricts: [{ key: 'district:cd1', name: "Samplestate's 9th", shortName: 'ZZ-9', share: 0.8, isPrimary: true }, { key: 'district:cd2', name: "Samplestate's 4th", shortName: 'ZZ-4', share: 0.2, isPrimary: false }] };

test('a place keeps what Places shows: county, state, metro, time zone, climate and districts', () => {
  const a = aboutOf(town, zip, null, [], Date.UTC(2026, 11, 16));
  assert.equal(a.name, 'Sampleton');
  assert.equal(a.zip, '99999');
  assert.equal(a.county, 'Sample County');
  assert.deepEqual(a.state, { code: 'ZZ', name: 'Samplestate' });
  assert.equal(a.metro, 'Sampleton metro area');
  assert.equal(a.timeZone, 'America/New_York');
  assert.equal(a.climate.lastFreeze, '02-10');
  assert.equal(a.climate.avgHigh, 80.1);
  assert.deepEqual(a.districts.map((d) => d.shortName), ['ZZ-9', 'ZZ-4']);
});

test('no climate in the data means none, not a guess', () => {
  assert.equal(climateOf({ Population: 5 }), null);
  assert.equal(climateOf(null), null);
  assert.equal(aboutOf({ ...town, profile: undefined }, null, null, [], Date.now()).climate, null);
});

test('holidays are the next year of them, for the whole country or this state only', () => {
  const hols = [
    { name: 'Past day', date: '2026-01-01', observed: '2026-01-01', type: 'Public', state: null },
    { name: 'Country day', date: '2026-12-25', observed: '2026-12-25', type: 'Public', state: null },
    { name: 'Our state day', date: '2027-03-01', observed: '2027-03-01', type: 'State', state: 'ZZ' },
    { name: 'Other state day', date: '2027-03-02', observed: '2027-03-02', type: 'State', state: 'YY' },
  ];
  assert.deepEqual(aboutOf(town, null, null, hols, Date.UTC(2026, 11, 16)).holidays.map((h) => h.name), ['Country day', 'Our state day']);
});

test('the relay asks with only the place key, then its ZIP, and refuses anything else', async () => {
  reply = (url, init) => {
    if (url.includes('/places/holidays')) return [];
    const refs = init?.body ? JSON.parse(String(init.body)).refs : [];
    return refs[0] === 'locality:gn1' ? { 'locality:gn1': town } : { '99999': zip };
  };
  const r = await ask('/api/svc/places/about?ref=locality:gn1');
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.districts[0].shortName, 'ZZ-9');
  assert.deepEqual(seen.filter((s) => s.body).map((s) => s.body.refs), [['locality:gn1'], ['99999']]);
  assert.equal((await ask('/api/svc/places/about?ref=1600%20Main%20St')).status, 400);
});

test('a ZIP brings its hardiness zone and its electric utilities with their rates (December 20)', () => {
  const z = { ...zip, place: { Code: '99999', HardinessZone: '10a', HardinessRangeF: '30 to 35' }, electricUtilities: [{ eiaId: 1, name: 'Sample Power and Light', ownership: 'Investor Owned', serviceType: 'Bundled', residentialRate: 0.1412, commercialRate: 0.1, industrialRate: 0.08, rateYear: 2023 }, { name: '' }] };
  const a = aboutOf(town, z, null, [], Date.UTC(2026, 11, 20));
  assert.deepEqual(a.hardiness, { zone: '10a', rangeF: '30 to 35' });
  assert.deepEqual(a.electricUtilities, [{ eiaId: 1, name: 'Sample Power and Light', ownership: 'Investor Owned', residentialRate: 0.1412, rateYear: 2023 }]);
  const none = aboutOf(town, { ...zip, place: { Code: '99999', HardinessZone: 'tropical' } }, null, [], Date.now());
  assert.equal(none.hardiness, null, 'only a real zone');
  assert.deepEqual(none.electricUtilities, []);
});
