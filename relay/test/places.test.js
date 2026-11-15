// Places by name (7.3.2): OpenStreetMap's search with Seymour named, the answer cut to
// places with a website, one per site, and credited; only Seymour may ask.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { PLACES, trimmedPlaces, OSM_CREDIT } from '../src/places.js';

const O = 'https://seymourfeeds.com';
const env = { ASSETS: { fetch: async () => new Response('asset 404', { status: 404 }) } };

let seen;
beforeEach(() => {
  seen = [];
  delete globalThis.caches;
  globalThis.fetch = async (url, init) => {
    seen.push({ url: String(url), h: new Headers(init?.headers) });
    return new Response(JSON.stringify([
      { name: 'Seattle Public Library - Central Library', type: 'library', extratags: { website: 'https://www.spl.org/hours-and-locations/central-library' }, address: { city: 'Seattle', state: 'Washington', country_code: 'us' } },
      { name: 'Seattle Public Library - Ballard Branch', type: 'library', extratags: { 'contact:website': 'spl.org/ballard' }, address: { city: 'Seattle', country_code: 'us' } },
      { name: 'A bench', type: 'bench', extratags: {} },
      { name: 'Seattle', type: 'city', extratags: { website: 'https://www.seattle.gov/; https://example.org' }, address: { state: 'Washington', country_code: 'us' } },
    ]), { headers: { 'content-type': 'application/json' } });
  };
});

const ask = (q, headers = { 'sec-fetch-site': 'same-origin', 'x-seymour-device': 'dev1' }) =>
  worker.fetch(new Request(`${O}/api/svc/places/search?q=${encodeURIComponent(q)}`, { headers }), env, { waitUntil() {} });

test('a search names Seymour, asks for each place\'s website, and keeps one place per site, credited', async () => {
  const res = await ask('Seattle Public Library');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { credit: OSM_CREDIT, results: [
    { name: 'Seattle Public Library - Central Library', url: 'https://www.spl.org/hours-and-locations/central-library', kind: 'library', where: 'Seattle, Washington, US' },
    { name: 'Seattle', url: 'https://www.seattle.gov/', kind: 'city', where: 'Washington, US' },
  ] });
  const call = new URL(seen[0].url);
  assert.equal(call.origin + call.pathname, PLACES.api);
  assert.equal(call.searchParams.get('q'), 'Seattle Public Library');
  assert.equal(call.searchParams.get('extratags'), '1');
  assert.match(seen[0].h.get('user-agent'), /^Seymour\//);
});

test('only Seymour may ask, and /api/config says it\'s ready', async () => {
  assert.equal((await ask('x', { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.deepEqual((await (await worker.fetch(new Request(`${O}/api/config`), env, {})).json()).places, { ready: true });
  assert.deepEqual(trimmedPlaces('nonsense').results, []);
});
