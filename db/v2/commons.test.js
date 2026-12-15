// commons' tables in Seymour (December 15; docs/commons.md): a place's key in the places
// data, and a product's prices as rows. Each syncs, and copying older data is safe to run on
// every device: the same rows come out.

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDevice } from './testing.js';
import { QUERIES } from './queries.js';
import { addPlace, placeKey, placeRef, removePlace, addProduct, productChecked, productPricesFrom, removeProduct, addJobApplication, jobStage, jobStatusesFrom, removeJobApplication } from './store-more.js';

const rows = (/** @type {any} */ d, /** @type {string} */ name) => { const q = /** @type {any} */ (QUERIES)[name]; return d.db.selectObjects(q.sql, q.bind({})); };
const T = 1_800_000_000_000;

test('a place found in commons keeps its key on every device; an older place gets one later', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const found = addPlace({ name: 'Home', label: 'Fort Myers, Florida, US', lat: 26.62, lon: -81.84, country: 'US', ref: 'locality:gn4155995', now: T });
  const older = addPlace({ name: 'Work', label: 'Tampa, Florida, US', lat: 27.95, lon: -82.46, country: 'US', now: T + 1 });
  assert.equal(older.changes.length, 1, 'no key, no PlaceKeys row');
  b.receive(a.make([...found.changes, ...older.changes]));
  let list = rows(b, 'places.list');
  assert.deepEqual(list.map((p) => [p.name, p.ref, p.hasRefRow]), [['Home', 'locality:gn4155995', 1], ['Work', null, 0]]);
  b.receive(a.make(placeKey(older.key, 'locality:gn4174757', false, T + 2)));
  list = rows(b, 'places.list');
  assert.equal(list[1].ref, 'locality:gn4174757');
  b.receive(a.make(removePlace(found.key)));
  assert.deepEqual(rows(b, 'places.list').map((p) => p.name), ['Work']);
  assert.equal(b.db.selectValue('SELECT count(*) FROM PlaceKeys'), 1, 'its key went with it');
  assert.equal(placeRef('postal:US-33901'), 'postal:US-33901');
  assert.equal(placeRef('javascript:alert(1)'), null);
  assert.equal(placeRef(42), null);
});

test('a product\'s prices are rows: one per price kept, and an older product\'s History copies to the same rows anywhere', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const p = addProduct({ url: 'https://shop.example/k', title: 'Kettle', price: 50, currency: 'usd', now: T });
  b.receive(a.make(p.changes));
  let [r] = rows(b, 'products.list');
  assert.deepEqual(JSON.parse(r.prices), [{ at: T, price: 50 }]);
  const was = () => ({ price: r.price, lowest: r.lowest, lowestAt: r.lowestAt, history: JSON.parse(r.history) });
  b.receive(a.make(productChecked(p.key, was(), { price: 50, currency: 'USD' }, T + 1000)));
  [r] = rows(b, 'products.list');
  assert.equal(r.priceRows, 1, 'the same price the same day adds no row');
  b.receive(a.make(productChecked(p.key, was(), { price: 40, currency: 'USD' }, T + 2000)));
  [r] = rows(b, 'products.list');
  assert.deepEqual(JSON.parse(r.prices), [{ at: T, price: 50 }, { at: T + 2000, price: 40 }]);
  assert.equal(JSON.parse(r.history).length, 2, 'History is still kept for devices on the older version');
  assert.deepEqual(b.db.selectObject('SELECT CurrencyCode, PriceDate FROM ProductPrices ORDER BY CreatedAt LIMIT 1'), { CurrencyCode: 'USD', PriceDate: '2027-01-15' });

  // A product from before December 15: History only. Both devices copy it; one set of rows.
  const old = a.make([{ o: 'put', t: 'Products', k: 'OLD', v: { Url: 'https://shop.example/o', Title: 'Old', Price: 9, Currency: 'USD', History: JSON.stringify([{ at: T, price: 10 }, { at: T + 5, price: 9 }]), Position: T, CreatedAt: T } }]);
  b.receive(old);
  const fromA = a.make(productPricesFrom('OLD', [{ at: T, price: 10 }, { at: T + 5, price: 9 }], 'USD'));
  const fromB = b.make(productPricesFrom('OLD', [{ at: T, price: 10 }, { at: T + 5, price: 9 }, /** @type {any} */ ({ at: 'x' })], 'USD'));
  a.receive(fromB);
  b.receive(fromA);
  for (const d of [a, b]) {
    const o = rows(d, 'products.list').find((x) => x.key === 'OLD');
    assert.deepEqual(JSON.parse(o.prices), [{ at: T, price: 10 }, { at: T + 5, price: 9 }]);
    assert.equal(o.priceRows, 2);
  }
  b.receive(a.make(removeProduct(p.key)));
  assert.equal(b.db.selectValue('SELECT count(*) FROM ProductPrices'), 2, 'a product\'s prices go with it');
});

test('a tracked job\'s stages are rows; an older job\'s History copies to the same rows anywhere', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const job = addJobApplication({ title: 'Engineer', company: 'Acme', now: T });
  b.receive(a.make(job.changes));
  let [j] = rows(b, 'jobs.tracked');
  b.receive(a.make(jobStage(job.key, { stage: 'Saved', history: JSON.parse(j.history), appliedAt: null }, 'Applied', T + 10)));
  [j] = rows(b, 'jobs.tracked');
  assert.deepEqual(JSON.parse(j.statuses), [{ stage: 'Saved', at: T }, { stage: 'Applied', at: T + 10 }]);
  assert.equal(JSON.parse(j.history).length, 2, 'History is still kept for devices on the older version');

  const old = a.make([{ o: 'put', t: 'JobApplications', k: 'OLDJOB', v: { Title: 'Writer', Stage: 'Interviewing', StageAt: T + 2, History: JSON.stringify([{ stage: 'Saved', at: T }, { stage: 'Interviewing', at: T + 2 }]), CreatedAt: T } }]);
  b.receive(old);
  const history = [{ stage: 'Saved', at: T }, { stage: 'Interviewing', at: T + 2 }];
  const fromA = a.make(jobStatusesFrom('OLDJOB', history));
  const fromB = b.make(jobStatusesFrom('OLDJOB', [...history, /** @type {any} */ ({ stage: 7 })]));
  a.receive(fromB);
  b.receive(fromA);
  for (const d of [a, b]) {
    const o = rows(d, 'jobs.tracked').find((x) => x.key === 'OLDJOB');
    assert.deepEqual(JSON.parse(o.statuses), history);
    assert.equal(o.statusRows, 2);
  }
  b.receive(a.make(removeJobApplication(job.key)));
  assert.equal(b.db.selectValue('SELECT count(*) FROM ApplicationStatusHistory'), 2, 'a job\'s stages go with it');
});
