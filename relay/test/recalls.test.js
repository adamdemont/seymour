// The Recalls routes (December 16): NHTSA for vehicles, CPSC for things, no key, answers cut
// to what Seymour shows, and nothing about the person in the question.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { RECALLS, nhtsaDate, trimVehicle, trimProduct, trimProducts, namesBrand, recallsRoute, recallsRequest } from '../src/recalls.js';

const O = 'https://seymourfeeds.com';
const env = { ASSETS: { fetch: async () => new Response('asset 404', { status: 404 }) } };

let seen;
let reply;
beforeEach(() => {
  seen = [];
  reply = () => ({});
  globalThis.fetch = async (url, init) => {
    seen.push({ url: String(url), h: new Headers(init?.headers) });
    const r = reply(String(url));
    if (r instanceof Response) return r;
    return new Response(JSON.stringify(r), { headers: { 'content-type': 'application/json' } });
  };
});

const ask = (path, { headers = { 'sec-fetch-site': 'same-origin', 'x-seymour-device': 'dev1' } } = {}) =>
  worker.fetch(new Request(`${O}${path}`, { headers }), env, { waitUntil() {} });

const nhtsa = { Count: 3, Message: 'Results returned successfully', results: [
  { Manufacturer: 'Example Motors', NHTSACampaignNumber: '21V123000', parkIt: false, parkOutSide: true, ReportReceivedDate: '15/02/2021', Component: 'ELECTRICAL SYSTEM', Summary: 'A  wire may\nchafe.', Consequence: 'A fire may start.', Remedy: 'Dealers will add a cover, free of charge.', ModelYear: '2019', Make: 'EXAMPLE', Model: 'WAGON' },
  { NHTSACampaignNumber: '23V001000', parkIt: true, ReportReceivedDate: '03/01/2023', Component: 'AIR BAGS', Summary: 'An inflator may rupture.' },
  { NHTSACampaignNumber: '21V123000', ReportReceivedDate: '15/02/2021' },
  { NHTSACampaignNumber: '<script>', Summary: 'bad' },
] };

const cpsc = (title, extra = {}) => ({
  RecallID: 9001, RecallNumber: '24123', RecallDate: '2024-03-14T00:00:00', Title: title, Description: 'This recall involves blenders.',
  URL: 'https://www.cpsc.gov/Recalls/2024/Acme-Recalls-Blenders', Products: [{ Name: 'Acme Pro Blender', Model: 'AB-200 and AB-210', NumberOfUnits: 'About 10,000', Type: '' }],
  Manufacturers: [{ Name: 'Acme Home Goods', CompanyID: '' }], Importers: [], Distributors: [], Retailers: [{ Name: 'Big Store' }],
  Hazards: [{ Name: 'The blade can break, posing a laceration hazard.' }], Remedies: [{ Name: 'Stop using the blender and contact Acme for a free replacement.' }],
  RemedyOptions: [{ Option: 'Replace' }], Images: [{ URL: 'https://www.cpsc.gov/x.jpg' }], ...extra,
});

test('the routes are vehicle, products and recent', () => {
  assert.equal(recallsRoute('/api/svc/recalls/vehicle'), 'vehicle');
  assert.equal(recallsRoute('/api/svc/recalls/products'), 'products');
  assert.equal(recallsRoute('/api/svc/recalls/recent'), 'recent');
  assert.equal(recallsRoute('/api/svc/recalls/other'), null);
});

test("NHTSA's day-first dates read as YYYY-MM-DD, and nothing is guessed", () => {
  assert.equal(nhtsaDate('15/02/2021'), '2021-02-15');
  assert.equal(nhtsaDate('03/01/2023'), '2023-01-03');
  assert.equal(nhtsaDate('02/28/2023'), '2023-02-28');
  assert.equal(nhtsaDate('2022-07-01T00:00:00'), '2022-07-01');
  assert.equal(nhtsaDate('31/31/2020'), null);
  assert.equal(nhtsaDate('soon'), null);
  assert.equal(nhtsaDate(undefined), null);
});

test('a vehicle answer keeps each campaign once, newest first, with a link to NHTSA', () => {
  const out = trimVehicle(nhtsa);
  assert.deepEqual(out.map((r) => r.campaign), ['23V001000', '21V123000']);
  assert.equal(out[0].parkIt, true);
  assert.equal(out[1].parkOutside, true);
  assert.equal(out[1].summary, 'A wire may chafe.');
  assert.equal(out[1].url, 'https://www.nhtsa.gov/recalls?nhtsaId=21V123000');
  assert.equal(out[0].consequence, null);
});

test('the vehicle route asks NHTSA with only the make, model and year, and refuses a bad year', async () => {
  reply = () => nhtsa;
  const res = await ask('/api/svc/recalls/vehicle?make=Example&model=Wagon&year=2019&vin=1HGCM82633A004352');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.recalls.length, 2);
  assert.equal(seen.length, 1);
  assert.ok(seen[0].url.startsWith(`${RECALLS.nhtsa}?make=Example&model=Wagon&modelYear=2019`));
  assert.ok(!seen[0].url.includes('1HGCM'), 'nothing but make, model and year goes out');
  assert.equal((await ask('/api/svc/recalls/vehicle?make=Example&model=Wagon&year=19')).status, 400);
  assert.equal((await ask('/api/svc/recalls/vehicle?make=&model=Wagon&year=2019')).status, 400);
});

test("NHTSA's 400 for a make it doesn't know is no recalls; a failure is a 502", async () => {
  reply = () => new Response('no', { status: 400 });
  assert.deepEqual(await (await ask('/api/svc/recalls/vehicle?make=Nope&model=X&year=2019')).json(), { recalls: [] });
  reply = () => new Response('down', { status: 503 });
  assert.equal((await ask('/api/svc/recalls/vehicle?make=Example&model=Wagon&year=2019')).status, 502);
});

test('a CPSC recall keeps what the card shows, and only cpsc.gov links', () => {
  const r = trimProduct(cpsc('Acme Recalls Blenders Due to Laceration Hazard'));
  assert.equal(r.id, 9001);
  assert.equal(r.date, '2024-03-14');
  assert.deepEqual(r.products, [{ name: 'Acme Pro Blender', model: 'AB-200 and AB-210', units: 'About 10,000' }]);
  assert.deepEqual(r.makers, ['Acme Home Goods']);
  assert.deepEqual(r.sellers, ['Big Store']);
  assert.match(r.hazard, /laceration/);
  assert.deepEqual(r.options, ['Replace']);
  assert.equal('Images' in r || 'images' in r, false);
  assert.equal(trimProduct(cpsc('x', { URL: 'https://evil.example/x' })).url, null);
});

test('a brand must appear as a whole word, so a short brand does not match inside other words', () => {
  const ge = trimProduct(cpsc('GE Appliances Recalls Ranges', { Manufacturers: [{ Name: 'GE Appliances' }] }));
  const gear = trimProduct(cpsc('Gear Company Recalls Tents', { Manufacturers: [{ Name: 'Gear Co' }], Products: [{ Name: 'Tent' }] }));
  assert.equal(namesBrand(ge, 'GE'), true);
  assert.equal(namesBrand(gear, 'GE'), false);
  assert.equal(namesBrand(trimProduct(cpsc('Recall of blenders')), 'acme'), true, 'a maker or product name counts');
});

test('the products route asks CPSC by title and by maker, merges by recall and keeps those naming the brand', async () => {
  reply = (url) => (url.includes('RecallTitle=') ? [cpsc('Acme Recalls Blenders'), cpsc('Gearbox Recalls Toys', { RecallID: 2, Manufacturers: [], Products: [] })] : [cpsc('Acme Recalls Blenders'), cpsc('Acme Recalls Kettles', { RecallID: 3, RecallDate: '2025-01-02T00:00:00' })]);
  const res = await ask('/api/svc/recalls/products?brand=Acme');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(body.recalls.map((r) => r.id), [3, 9001]);
  assert.equal(seen.length, 2);
  assert.ok(seen.every((s) => s.url.startsWith(`${RECALLS.cpsc}?format=json&RecallDateStart=`)));
  assert.equal((await ask('/api/svc/recalls/products?brand=a')).status, 400);
});

test('one CPSC question failing still answers, marked partial; both failing is a 502', async () => {
  reply = (url) => (url.includes('Manufacturer=') ? new Response('x', { status: 500 }) : [cpsc('Acme Recalls Blenders')]);
  const body = await (await ask('/api/svc/recalls/products?brand=Acme')).json();
  assert.equal(body.partial, true);
  assert.equal(body.recalls.length, 1);
  reply = () => new Response('x', { status: 500 });
  assert.equal((await ask('/api/svc/recalls/products?brand=Acme')).status, 502);
});

test('recent asks CPSC for the last 14 days only', () => {
  const now = Date.parse('2026-12-16T12:00:00Z');
  const r = recallsRequest('recent', new URL(`${O}/api/svc/recalls/recent`), now);
  assert.deepEqual(r.hrefs, [`${RECALLS.cpsc}?format=json&RecallDateStart=2026-12-02`]);
  assert.equal(trimProducts([[cpsc('A'), cpsc('B', { RecallID: 'x' })]], null).length, 1);
});

test('the relay refuses recalls from outside Seymour and anything but GET', async () => {
  assert.equal((await ask('/api/svc/recalls/recent', { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
  const post = await worker.fetch(new Request(`${O}/api/svc/recalls/recent`, { method: 'POST', headers: { 'sec-fetch-site': 'same-origin' } }), env, { waitUntil() {} });
  assert.equal(post.status, 405);
});
