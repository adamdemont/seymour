// Open government data for the in-depth tools (relay/src/open-data.js): each keyed service says
// not_set_up until its key is there, keys go only upstream, and answers are cut to what tools show.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { trimArea, trimCarrier, trimFires, trimFlood, trimKev, trimRent, trimSolar, trimWater, countyOfZip, waterSystemsOf, openRequest } from '../src/open-data.js';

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
  assert.deepEqual(config.open, { movers: { ready: false }, solar: { ready: false }, fires: { ready: false }, parks: { ready: true }, kev: { ready: true }, flood: { ready: true }, water: { ready: true }, area: { ready: false }, rent: { ready: false }, bikes: { ready: true } });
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

test('the flood zone at a point comes from FEMA\'s map at about 100 yards, in FEMA\'s words, with no key', async () => {
  reply = () => Response.json({ features: [{ attributes: { FLD_ZONE: 'AE', ZONE_SUBTY: null, SFHA_TF: 'T', STATIC_BFE: 9, DFIRM_ID: '12071C' } }] });
  const r = await ask('/api/svc/flood?lat=26.64012&lon=-81.87055', base);
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.deepEqual(body.flood, { zone: 'AE', subtype: null, highRisk: true, baseFloodFeet: 9 });
  assert.match(seen[0], /^https:\/\/hazards\.fema\.gov\/arcgis\/rest\/services\/public\/NFHL\/MapServer\/28\/query\?geometry=-81\.871,26\.64&/);
  assert.equal(trimFlood({ features: [] }), null);
  assert.equal(trimFlood({ error: { code: 500 } }), undefined);
  assert.deepEqual(trimFlood({ features: [{ attributes: { FLD_ZONE: 'X', ZONE_SUBTY: 'AREA OF MINIMAL FLOOD HAZARD', SFHA_TF: 'F', STATIC_BFE: -9999 } }] }),
    { zone: 'X', subtype: 'AREA OF MINIMAL FLOOD HAZARD', highRisk: false, baseFloodFeet: null });
  assert.equal((await ask('/api/svc/flood?lat=north&lon=1', base)).status, 400);
});

test('a town\'s water systems come from EPA with ten years of violations, and no one\'s name', async () => {
  const year = new Date().getUTCFullYear();
  reply = (url) => {
    if (url.includes('geographic_area')) return Response.json([
      { pwsid: 'XX0000001', pws_type_code: 'CWS', pws_activity_code: 'A' }, { pwsid: 'XX0000002', pws_type_code: 'TNCWS', pws_activity_code: 'A' },
      { pwsid: 'XX0000003', pws_type_code: 'CWS', pws_activity_code: 'I' }, { pwsid: 'XX0000001', pws_type_code: 'CWS', pws_activity_code: 'A' },
    ]);
    if (url.includes('water_system')) return Response.json([{ pwsid: 'XX0000001', pws_name: 'SAMPLE CITY WATER', population_served_count: 5000, primary_source_code: 'SW', admin_name: 'PAT SAMPLE', phone_number: '555-0100' }]);
    return Response.json([
      { compl_per_begin_date: `${year - 1}-03-01 00:00:00`, is_health_based_ind: 'Y', compliance_status_code: 'R' },
      { compl_per_begin_date: `${year}-01-01 00:00:00`, is_health_based_ind: 'N', compliance_status_code: 'O' },
      { compl_per_begin_date: `${year - 20}-01-01 00:00:00`, is_health_based_ind: 'Y', compliance_status_code: 'R' },
    ]);
  };
  const r = await ask('/api/svc/water?city=Sample%20City&state=xx', base);
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.deepEqual(body.systems, [{ id: 'XX0000001', name: 'SAMPLE CITY WATER', people: 5000, source: 'surface', violations: 2, healthBased: 1, open: 1, last: `${year}-01-01`, lastHealth: `${year - 1}-03-01` }]);
  assert.equal(body.since, String(year - 10));
  assert.doesNotMatch(JSON.stringify(body), /PAT SAMPLE|555-0100/);
  assert.match(seen[0], /sdwis\.geographic_area\/city_served\/beginsWith\/SAMPLE%20CITY\/and\/state_served\/equals\/XX\//);
  assert.deepEqual(waterSystemsOf([{ pwsid: 'bad id', pws_type_code: 'CWS', pws_activity_code: 'A' }]), []);
  const at = (pwsid, city_served) => ({ pwsid, city_served, pws_type_code: 'CWS', pws_activity_code: 'A' });
  assert.deepEqual(waterSystemsOf([at('XX0000001', 'SAMPLE CITY (C)'), at('XX0000002', 'SAMPLE CITY HILLS'), at('XX0000003', 'SAMPLE CITY')], 'SAMPLE CITY'), ['XX0000001', 'XX0000003']);
  assert.equal(trimWater([], [], '2000'), null);
  assert.equal((await ask('/api/svc/water?city=x&state=Florida', base)).status, 400);
});

test('a ZIP code area\'s figures come from the Census with its key, and fair market rents from HUD with its token', async () => {
  const env = { ...base, CENSUS_API_KEY: ' ce-key\n', HUD_API_TOKEN: 'hud-token' };
  assert.equal((await ask('/api/svc/area?zip=12345', base)).status, 503);
  reply = () => Response.json([
    ['B01003_001E', 'B25064_001E', 'B25077_001E', 'B19013_001E', 'B25035_001E', 'B25003_001E', 'B25003_003E', 'zip code tabulation area'],
    ['20000', '1500', '350000', '72000', '1988', '8000', '3000', '12345'],
  ]);
  const r = await ask('/api/svc/area?zip=12345', env);
  assert.equal(r.status, 200);
  assert.deepEqual((await r.json()).area, { zip: '12345', people: 20000, rent: 1500, value: 350000, income: 72000, built: 1988, homes: 8000, rented: 3000, renterShare: 38, years: '2020-2024' });
  assert.match(seen[0], /^https:\/\/api\.census\.gov\/data\/2024\/acs\/acs5\?get=B01003_001E,.*&for=zip%20code%20tabulation%20area:12345&key=ce-key$/);
  // The Census marks a figure it can't give with a large negative number.
  assert.equal(trimArea([['B25064_001E'], ['-666666666']])?.rent, null);
  assert.equal(trimArea([]), null);
  reply = () => new Response(null, { status: 204 });
  assert.deepEqual((await (await ask('/api/svc/area?zip=00000', env)).json()).area, null);
  assert.equal((await ask('/api/svc/area?zip=1234', env)).status, 400);
  // A key the Census refuses (not activated yet) comes back as a redirect to a web page.
  reply = () => new Response(null, { status: 302, headers: { location: 'https://api.census.gov/data/invalid_key.html' } });
  const refused = await ask('/api/svc/area?zip=54321', env);
  assert.equal(refused.status, 503);
  assert.equal((await refused.json()).error, 'key_refused');

  /** @type {any[]} */ const auth = [];
  globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ url, /** @type {any} */ init) => {
    seen.push(String(url)); auth.push(init?.headers?.authorization);
    if (String(url).includes('/usps?')) return Response.json({ data: { results: [{ geoid: '99001', res_ratio: 0.2 }, { geoid: '99003', res_ratio: 0.8 }] } });
    return Response.json({ data: { metro_name: 'Sample City, XX MSA', smallarea_status: '1', basicdata: [
      { zip_code: 'MSA level', Efficiency: 1000, 'One-Bedroom': 1100, 'Two-Bedroom': 1300, 'Three-Bedroom': 1700, 'Four-Bedroom': 2000, year: '2026' },
      { zip_code: '12345', Efficiency: 1050, 'One-Bedroom': 1150, 'Two-Bedroom': 1400, 'Three-Bedroom': 1800, 'Four-Bedroom': 2100, year: '2026' },
    ] } });
  });
  seen = [];
  const h = await ask('/api/svc/rent?zip=12345', env);
  assert.equal(h.status, 200);
  const hb = await h.json();
  assert.deepEqual(hb.rent, { area: 'Sample City, XX MSA', byZip: true, year: '2026', studio: 1050, one: 1150, two: 1400, three: 1800, four: 2100 });
  assert.equal(hb.county, '99003');
  assert.deepEqual(seen, ['https://www.huduser.gov/hudapi/public/usps?type=2&query=12345', 'https://www.huduser.gov/hudapi/public/fmr/data/9900399999']);
  assert.deepEqual(auth, ['Bearer hud-token', 'Bearer hud-token']);
  assert.doesNotMatch(JSON.stringify(hb), /hud-token/);
  assert.equal(countyOfZip({ data: { results: [] } }), null);
  assert.deepEqual(trimRent({ data: { county_name: 'Sample County, XX', basicdata: { Efficiency: '700.0', 'One-Bedroom': '800.0', 'Two-Bedroom': '1000.0', 'Three-Bedroom': '1300.0', 'Four-Bedroom': '1500.0', year: '2026' } } }, '12345'),
    { area: 'Sample County, XX', byZip: false, year: '2026', studio: 700, one: 800, two: 1000, three: 1300, four: 1500 });
});
