// Open government data for the in-depth tools (relay/src/open-data.js): each keyed service says
// not_set_up until its key is there, keys go only upstream, and answers are cut to what tools show.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { trimCarrier, trimFires, trimKev, trimSolar, openRequest } from '../src/open-data.js';

const O = 'https://seymourfeeds.com';
const KEYS = { FMCSA_WEBKEY: 'fm-key', NREL_API_KEY: 'nr-key', NASA_FIRMS_MAP_KEY: 'fi-key', NPS_API_KEY: 'np-key' };
const base = { ASSETS: { fetch: async () => new Response('asset 404', { status: 404 }) } };
/** @type {string[]} */ let seen;
/** @type {(url: string) => Response} */ let reply;
beforeEach(() => {
  seen = [];
  reply = () => new Response('{}', { headers: { 'content-type': 'application/json' } });
  globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ url) => { seen.push(String(url)); return reply(String(url)); });
});
const ask = (/** @type {string} */ path, env = { ...base, ...KEYS }) =>
  worker.fetch(new Request(`${O}${path}`, { headers: { 'sec-fetch-site': 'same-origin', 'x-seymour-device': 'dev1' } }), env, { waitUntil() {} });

test('a keyed service says it isn\'t set up until its key is added, and /api/config says which are ready', async () => {
  const r = await ask('/api/svc/movers/check?usdot=1234567', base);
  assert.equal(r.status, 503);
  assert.equal((await r.json()).error, 'not_set_up');
  assert.deepEqual(seen, []);
  const config = await (await worker.fetch(new Request(`${O}/api/config`), { ...base, NPS_API_KEY: 'x' }, { waitUntil() {} })).json();
  assert.deepEqual(config.open, { movers: { ready: false }, solar: { ready: false }, fires: { ready: false }, parks: { ready: true }, kev: { ready: true } });
  assert.doesNotMatch(JSON.stringify(config), /np-key|"x"/);
});

test('a mover is looked up by USDOT number with the web key, and only its registration comes back', async () => {
  reply = () => Response.json({ content: { carrier: { legalName: 'SAMPLE MOVING LLC', dotNumber: 1234567, allowToOperate: 'Y', outOfService: 'N', complaintCount: 2, phyCity: 'SAMPLETON', phyState: 'NY', telephone: '555-0100' } } });
  const r = await ask('/api/svc/movers/check?usdot=1234567');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('cache-control') ?? '', /no-store/);
  const body = await r.json();
  assert.deepEqual(body.carrier, { name: 'SAMPLE MOVING LLC', dba: null, dot: '1234567', mc: null, allowed: true, outOfService: false, outOfServiceDate: null, complaints: 2, city: 'SAMPLETON', state: 'NY' });
  assert.equal(seen[0], 'https://mobile.fmcsa.dot.gov/qc/services/carriers/1234567?webKey=fm-key');
  assert.equal((await ask('/api/svc/movers/check?usdot=abc')).status, 400);
});

test('solar, fires, parks and KEV ask only what they need and keep only what tools show', async () => {
  reply = () => Response.json({ outputs: { ac_annual: 6123.4, ac_monthly: [300, 350, 500, 560, 640, 650, 660, 620, 540, 450, 330, 280] } });
  const solar = await (await ask('/api/svc/solar?lat=40.71284&lon=-74.00601&kw=6')).json();
  assert.equal(solar.annual, 6123);
  assert.match(seen[0], /^https:\/\/developer\.nlr\.gov\/api\/pvwatts\/v8\.json\?api_key=nr-key&system_capacity=6&.*&lat=40\.71&lon=-74\.01$/);
  assert.equal(trimSolar({ outputs: { ac_annual: 1, ac_monthly: [1] } }), null);

  const csv = 'latitude,longitude,bright_ti4,acq_date,acq_time,confidence,frp\n40.80,-74.10,330,2026-12-18,0412,n,5.1\n42.00,-74.00,300,2026-12-18,0412,h,9\n';
  assert.deepEqual(trimFires(csv, 40.71, -74.01)?.map((f) => [f.miles, f.confidence]), [[8, 'nominal'], [89, 'high']]);
  // A bad or not-yet-active key answers in words, which is no answer, not "no fires".
  assert.equal(trimFires('Invalid MAP_KEY.', 40.71, -74.01), null);
  // A key pasted with a trailing space or line break still works.
  const spaced = openRequest('fires', new URL(`${O}/api/svc/fires?lat=40.71&lon=-74.01`), { ...KEYS, NASA_FIRMS_MAP_KEY: ' fi-key\n' });
  assert.match(/** @type {string} */ (spaced.href), /\/api\/area\/csv\/fi-key\/VIIRS_NOAA20_NRT\//);
  reply = () => new Response('Invalid MAP_KEY.');
  const badKey = await ask('/api/svc/fires?lat=40.71&lon=-74.01');
  assert.equal(badKey.status, 502);
  assert.equal((await badKey.json()).error, 'unavailable');
  const fireAsk = openRequest('fires', new URL(`${O}/api/svc/fires?lat=40.71&lon=-74.01`), KEYS);
  assert.match(/** @type {string} */ (fireAsk.href), /\/api\/area\/csv\/fi-key\/VIIRS_NOAA20_NRT\/-75\.\d\d,39\.81,-72\.\d\d,41\.61\/2$/);

  const kev = trimKev({ vulnerabilities: [
    { cveID: 'CVE-2026-0001', vendorProject: 'Sample', product: 'Router', vulnerabilityName: 'Sample Router flaw', dateAdded: '2026-11-01', requiredAction: 'Update.', knownRansomwareCampaignUse: 'Known' },
    { cveID: 'CVE-2026-0002', vendorProject: 'Other', product: 'Thing', vulnerabilityName: 'x', dateAdded: '2026-12-01', knownRansomwareCampaignUse: 'Unknown' },
  ] }, 'sample router');
  assert.deepEqual(kev.map((v) => [v.cve, v.ransomware]), [['CVE-2026-0001', true]]);
  assert.equal(trimCarrier({}), null);
});
