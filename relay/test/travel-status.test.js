// Travel's public feeds (Round 2, December 16): the State Department's advisories and the FAA's
// airport status, read from their XML (shaped like each answer, checked live on Dec 16), kept in
// Cloudflare's cache, nothing about who asked sent along.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { advisoriesFrom, delaysFrom, KEEP } from '../src/travel-status.js';

const O = 'https://seymourfeeds.com';
const env = { ASSETS: { fetch: async () => new Response('asset 404', { status: 404 }) } };
const app = { 'sec-fetch-site': 'same-origin', 'x-seymour-device': 'dev1' };
const get = (path, headers = app) => worker.fetch(new Request(`${O}${path}`, { headers }), env, { waitUntil() {} });

const STATE = `<ArrayOfRss xmlns:i="http://www.w3.org/2001/XMLSchema-instance" xmlns="http://schemas.datacontract.org/2004/07/CADataAPI.Models">
<Rss><Category>XX</Category><Link>https://travel.state.gov/content/tsg_aem/us/en/home/international-travel/travel-advisories/destination.xxa.html</Link><Published>2026-12-10T19:00:00-05:00</Published>
<Summary>&lt;p&gt;Reconsider travel to &lt;b&gt;Examplia&lt;/b&gt;.&lt;/p&gt;</Summary><Title>Examplia - Level 3: Reconsider Travel</Title><Updated>2026-12-10T19:00:00-05:00</Updated><id>x</id></Rss>
<Rss><Category>YY</Category><Link>https://evil.example/x</Link><Published>2026-11-30T19:00:00-05:00</Published><Summary>ok</Summary><Title>Bermuda - Level 1: Exercise Normal Precautions</Title><Updated>2026-11-30T19:00:00-05:00</Updated><id>y</id></Rss>
<Rss><Title>Worldwide Caution</Title></Rss>
</ArrayOfRss>`;

const FAA = `<AIRPORT_STATUS_INFORMATION><Update_Time>Wed Dec 16 20:27:49 2026 GMT</Update_Time>
<Delay_type><Name>Ground Delay Programs</Name><Ground_Delay_List><Ground_Delay><ARPT>LGA</ARPT><Reason>wind</Reason><Avg>1 hour and 28 minutes</Avg><Max>3 hours and 48 minutes</Max></Ground_Delay></Ground_Delay_List></Delay_type>
<Delay_type><Name>Ground Stop Programs</Name><Ground_Stop_List><Program><ARPT>SFO</ARPT><Reason>low ceilings</Reason><End_Time>5:30 pm EST</End_Time></Program></Ground_Stop_List></Delay_type>
<Delay_type><Name>General Arrival/Departure Delay Info</Name><Arrival_Departure_Delay_List><Delay><ARPT>LGA</ARPT><Reason>TM Initiatives:SWAP:WX</Reason><Arrival_Departure Type="Departure"><Min>15 minutes</Min><Max>29 minutes</Max><Trend>Decreasing</Trend></Arrival_Departure></Delay></Arrival_Departure_Delay_List></Delay_type>
<Delay_type><Name>Airport Closures</Name><Airport_Closure_List>
<Airport><ARPT>SNA</ARPT><Reason>!SNA 12/044 SNA AD AP CLSD DLY 0730-1415 2612160730-2612181415</Reason><Start>Dec 16 at 07:30 UTC.</Start><Reopen>Dec 18 at 14:15 UTC.</Reopen></Airport>
<Airport><ARPT>LAX</ARPT><Reason>!LAX 05/277 LAX AD AP CLSD TO NON SKED TRANSIENT GA ACFT EXC 24HR PPR</Reason><Start>May 27 at 18:26 UTC.</Start><Reopen>May 28 at 16:00 UTC.</Reopen></Airport>
</Airport_Closure_List></Delay_type></AIRPORT_STATUS_INFORMATION>`;

let seen;
beforeEach(() => {
  seen = [];
  delete globalThis.caches;
  globalThis.fetch = async (url, init) => {
    seen.push({ url: String(url), h: new Headers(init?.headers) });
    const host = new URL(String(url)).hostname;
    return host === 'cadataapi.state.gov' ? new Response(STATE) : host === 'nasstatus.faa.gov' ? new Response(FAA) : new Response('nope', { status: 503 });
  };
});

test("advisories: each country's level and words; only travel.state.gov pages; items without a level left out", () => {
  assert.deepEqual(advisoriesFrom(STATE), [
    { country: 'Bermuda', level: 1, words: 'Exercise Normal Precautions', updated: '2026-11-30', link: null },
    { country: 'Examplia', level: 3, words: 'Reconsider Travel', updated: '2026-12-10', link: 'https://travel.state.gov/content/tsg_aem/us/en/home/international-travel/travel-advisories/destination.xxa.html' },
  ]);
  assert.deepEqual(advisoriesFrom('nope'), []);
});

test('delays: ground delays and stops, arrival and departure delays, and only full closures', () => {
  assert.deepEqual(delaysFrom(FAA), [
    { airport: 'LGA', kind: 'groundDelay', reason: 'wind', avg: '1 hour and 28 minutes', max: '3 hours and 48 minutes' },
    { airport: 'SFO', kind: 'groundStop', reason: 'low ceilings', until: '5:30 pm EST' },
    { airport: 'LGA', kind: 'departures', reason: 'TM Initiatives:SWAP:WX', min: '15 minutes', max: '29 minutes', trend: 'Decreasing' },
    { airport: 'SNA', kind: 'closed', reason: null, until: 'Dec 18 at 14:15 UTC.' },
  ]);
});

test('the relay answers both from the app, kept in the cache for 6 hours and 5 minutes', async () => {
  /** @type {Map<string, Response>} */ const store = new Map();
  globalThis.caches = { default: { match: async (r) => store.get(r.url)?.clone(), put: async (r, res) => { store.set(r.url, res); } } };
  const waits = [];
  const ctx = { waitUntil: (p) => waits.push(p) };
  const ask = (path) => worker.fetch(new Request(`${O}${path}`, { headers: app }), env, ctx);
  const a = await ask('/api/svc/travel/advisories');
  assert.equal(a.status, 200);
  assert.equal(a.headers.get('cache-control'), 'private, max-age=3600');
  assert.equal((await a.json()).advisories.length, 2);
  const d = await ask('/api/svc/travel/delays');
  assert.equal(d.headers.get('cache-control'), 'private, max-age=120');
  assert.equal((await d.json()).delays.length, 4);
  await Promise.all(waits);
  await ask('/api/svc/travel/advisories');
  await ask('/api/svc/travel/delays');
  assert.deepEqual(seen.map((x) => new URL(x.url).hostname), ['cadataapi.state.gov', 'nasstatus.faa.gov'], 'each asked once');
  assert.match(seen[0].h.get('user-agent'), /Seymour/);
  assert.deepEqual([...store.values()].map((r) => r.headers.get('cache-control')), [`public, max-age=${KEEP.advisories}`, `public, max-age=${KEEP.delays}`]);
  delete globalThis.caches;
});

test('a feed that fails, and only from the app', async () => {
  globalThis.fetch = async () => new Response('down', { status: 503 });
  const r = await get('/api/svc/travel/delays');
  assert.equal(r.status, 502);
  assert.match((await r.json()).error_description, /FAA/);
  assert.notEqual((await get('/api/svc/travel/advisories', {})).status, 200);
  assert.equal((await worker.fetch(new Request(`${O}/api/svc/travel/delays`, { method: 'POST', headers: app }), env, { waitUntil() {} })).status, 405);
});
