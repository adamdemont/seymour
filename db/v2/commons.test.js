// commons' tables in Seymour (December 15; docs/commons.md): a place's key in the places
// data, a product's prices and a job's statuses as rows. Each syncs.

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDevice } from './testing.js';
import { QUERIES } from './queries.js';
import { addPlace, placeKey, placeRef, removePlace, addProduct, productChecked, removeProduct, addJobApplication, jobStage, removeJobApplication } from './store-more.js';

const rows = (/** @type {any} */ d, /** @type {string} */ name) => { const q = /** @type {any} */ (QUERIES)[name]; return d.db.selectObjects(q.sql, q.bind({})); };
const T = 1_800_000_000_000;

test('a place found in commons keeps its key on every device; an older place gets one later', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const found = addPlace({ name: 'Home', label: 'Fort Myers, Florida, US', lat: 26.62, lon: -81.84, country: 'US', ref: 'locality:gn4155995', now: T });
  const older = addPlace({ name: 'Work', label: 'Tampa, Florida, US', lat: 27.95, lon: -82.46, country: 'US', now: T + 1 });
  assert.equal(older.changes.length, 1);
  b.receive(a.make([...found.changes, ...older.changes]));
  let list = rows(b, 'places.list');
  assert.deepEqual(list.map((p) => [p.name, p.ref, p.hasRefRow]), [['Home', 'locality:gn4155995', 1], ['Work', null, 0]]);
  b.receive(a.make(placeKey(older.key, 'locality:gn4174757')));
  list = rows(b, 'places.list');
  assert.equal(list[1].ref, 'locality:gn4174757');
  b.receive(a.make(removePlace(found.key)));
  assert.deepEqual(rows(b, 'places.list').map((p) => p.name), ['Work']);
  assert.equal(placeRef('postal:US-33901'), 'postal:US-33901');
  assert.equal(placeRef('javascript:alert(1)'), null);
  assert.equal(placeRef(42), null);
});

test('a product\'s prices are rows: one per price kept', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const p = addProduct({ url: 'https://shop.example/k', title: 'Kettle', price: 50, currency: 'usd', now: T });
  b.receive(a.make(p.changes));
  let [r] = rows(b, 'products.list');
  assert.deepEqual(JSON.parse(r.prices), [{ at: T, price: 50 }]);
  const was = () => ({ price: r.price, lowest: r.lowest, lowestAt: r.lowestAt, last: JSON.parse(r.prices).at(-1) ?? null });
  b.receive(a.make(productChecked(p.key, was(), { price: 50, currency: 'USD' }, T + 1000)));
  [r] = rows(b, 'products.list');
  assert.equal(r.priceRows, 1, 'the same price the same day adds no row');
  b.receive(a.make(productChecked(p.key, was(), { price: 40, currency: 'USD' }, T + 2000)));
  [r] = rows(b, 'products.list');
  assert.deepEqual(JSON.parse(r.prices), [{ at: T, price: 50 }, { at: T + 2000, price: 40 }]);
  assert.deepEqual(b.db.selectObject('SELECT CurrencyCode, PriceDate FROM ProductPrices ORDER BY CreatedAt LIMIT 1'), { CurrencyCode: 'USD', PriceDate: '2027-01-15' });

  b.receive(a.make(removeProduct(p.key)));
  assert.equal(b.db.selectValue('SELECT count(*) FROM ProductPrices'), 0, 'a product\'s prices go with it');
});

test('a tracked job\'s stages are rows', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const job = addJobApplication({ title: 'Engineer', company: 'Acme', now: T });
  b.receive(a.make(job.changes));
  let [j] = rows(b, 'jobs.tracked');
  b.receive(a.make(jobStage(job.key, { appliedAt: null }, 'Applied', T + 10)));
  [j] = rows(b, 'jobs.tracked');
  assert.deepEqual(JSON.parse(j.statuses), [{ stage: 'Saved', at: T }, { stage: 'Applied', at: T + 10 }]);

  b.receive(a.make(removeJobApplication(job.key)));
  assert.equal(b.db.selectValue('SELECT count(*) FROM ApplicationStatusHistory'), 0, 'a job\'s stages go with it');
});

test('a template from commons\' TaskTemplates and TaskTemplateItems reads back as the form wants it', async () => {
  const { addTemplate } = await import('./store.js');
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const t = addTemplate({ name: 'Trip to {where}', sections: ['Before'], tasks: [{ title: 'Pack', priority: 2, section: 'Before', dueAt: T + 86_400_000 }, { title: 'Go' }] }, T, T);
  b.receive(a.make(t.changes));
  const [r] = rows(b, 'projects.templates');
  assert.deepEqual(JSON.parse(r.body), { sections: ['Before'], tasks: [{ title: 'Pack', days: 1, priority: 2, section: 'Before' }, { title: 'Go', days: null, priority: 0, section: null }] });
});
