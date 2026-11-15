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
    const u = new URL(String(url));
    if (u.hostname === 'www.wikidata.org') {
      if (u.searchParams.get('action') === 'wbsearchentities') return Response.json({ search: [{ id: 'Q1' }, { id: 'Q2' }, { id: 'Q3' }] });
      return Response.json({ entities: {
        Q1: { labels: { en: { value: 'Redmond' } }, descriptions: { en: { value: 'city in King County, Washington, United States' } }, claims: { P856: [{ rank: 'normal', mainsnak: { datavalue: { value: 'https://www.redmond.gov/' } } }] } },
        Q2: { labels: { en: { value: 'Redmond' } }, descriptions: { en: { value: 'a surname' } }, claims: {} },
        Q3: { labels: { en: { value: 'Seattle' } }, claims: { P856: [{ rank: 'normal', mainsnak: { datavalue: { value: 'https://www.seattle.gov/' } } }] } },
      } });
    }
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
  // Wikidata's official sites first, then the map's, one per site.
  assert.deepEqual(await res.json(), { credit: OSM_CREDIT, results: [
    { name: 'Redmond', url: 'https://www.redmond.gov/', kind: null, where: 'city in King County, Washington, United States' },
    { name: 'Seattle', url: 'https://www.seattle.gov/', kind: null, where: null },
    { name: 'Seattle Public Library - Central Library', url: 'https://www.spl.org/hours-and-locations/central-library', kind: 'library', where: 'Seattle, Washington, US' },
  ] });
  const call = new URL(seen.find((x) => x.url.startsWith(PLACES.api))?.url ?? '');
  assert.equal(call.origin + call.pathname, PLACES.api);
  assert.equal(call.searchParams.get('q'), 'Seattle Public Library');
  assert.equal(call.searchParams.get('extratags'), '1');
  assert.ok(seen.every((x) => /^Seymour\//.test(x.h.get('user-agent') ?? '')), 'every request names Seymour');
});

test('only Seymour may ask, and /api/config says it\'s ready', async () => {
  assert.equal((await ask('x', { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.deepEqual((await (await worker.fetch(new Request(`${O}/api/config`), env, {})).json()).places, { ready: true });
  assert.deepEqual(trimmedPlaces('nonsense').results, []);
});
