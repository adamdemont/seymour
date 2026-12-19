// Civic (December 16): members of Congress for a state and district, from commons' places
// data, asked with only a state and a district number; the district must match exactly.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { trimMember, officialsRequest } from '../src/places.js';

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

const sen = (name, rank) => ({ key: `leg:${name}`, name, title: 'Senator', chamber: 'Senate', party: 'Independent', termEnd: '2029-01-03', stateRank: rank, website: 'https://example.senate.gov', pressFeed: 'https://example.senate.gov/rss', contactForm: 'https://example.senate.gov/contact', phone: '202-224-0000', office: '1 Senate Office Building' });
const rep = { key: 'leg:rep', name: 'Dana Ruiz', title: 'Representative', chamber: 'House', party: 'Independent', termEnd: '2027-01-03', website: 'http://not-https.example', phone: 'call me' };

test('a member keeps what Civic shows, https links only, a phone only when it is one', () => {
  const m = trimMember(rep);
  assert.equal(m.name, 'Dana Ruiz');
  assert.equal(m.website, null);
  assert.equal(m.phone, null);
  assert.equal(trimMember(sen('Ana Whitcomb', 'senior')).rank, 'senior');
});

test('the question is a state and a district number or AL, nothing else', () => {
  assert.deepEqual(officialsRequest(new URL(`${O}/x?state=fl&district=014`)), { state: 'FL', district: '14' });
  assert.deepEqual(officialsRequest(new URL(`${O}/x?state=WY&district=al`)), { state: 'WY', district: 'AL' });
  assert.deepEqual(officialsRequest(new URL(`${O}/x?state=FL`)), { state: 'FL', district: '' });
  assert.ok(officialsRequest(new URL(`${O}/x?state=Florida`)).refuse);
  assert.ok(officialsRequest(new URL(`${O}/x?state=FL&district=0`)).refuse);
});

test('senators come from the state and the representative from the district whose number matches', async () => {
  reply = (url) => {
    if (url.includes('/places/search')) return [
      { key: 'district:cd119-1215', type: 'District', name: "Florida's 15th Congressional District" },
      { key: 'district:cd119-1214', type: 'District', name: "Florida's 14th Congressional District" },
    ];
    return { 'state:US-FL': { place: { Name: 'Florida' }, senators: [sen('Ana Whitcomb', 'senior'), sen('Miles Okafor', 'junior')] }, 'district:cd119-1214': { place: { Name: "Florida's 14th Congressional District" }, representative: rep } };
  };
  const body = await (await ask('/api/svc/places/officials?state=FL&district=14')).json();
  assert.deepEqual(body.senators.map((m) => m.name), ['Ana Whitcomb', 'Miles Okafor']);
  assert.equal(body.district.representative.name, 'Dana Ruiz');
  assert.equal(body.district.found, true);
  assert.deepEqual(seen.at(-1).body, { refs: ['state:US-FL', 'district:cd119-1214'] });
});

test('a district the data does not have is said so, never a near one', async () => {
  reply = (url) => (url.includes('/places/search') ? [{ key: 'district:cd119-1215', type: 'District', name: "Florida's 15th Congressional District" }]
    : { 'state:US-FL': { place: { Name: 'Florida' }, senators: [sen('Ana Whitcomb', 'senior')] } });
  const body = await (await ask('/api/svc/places/officials?state=FL&district=1')).json();
  assert.deepEqual([body.district.found, body.district.representative], [false, null]);
  assert.deepEqual(seen.at(-1).body, { refs: ['state:US-FL'] });
});

test('the places data down is a 502', async () => {
  reply = () => new Response('x', { status: 500 });
  assert.equal((await ask('/api/svc/places/officials?state=FL&district=14')).status, 502);
  assert.equal((await ask('/api/svc/places/officials?state=XX1')).status, 400);
});
