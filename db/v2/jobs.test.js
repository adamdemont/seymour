// Jobs (December 11; docs/modules/jobs.md): boards you follow and jobs you track sync, and a
// job's stage keeps its history and the day you applied.

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDevice } from './testing.js';
import { QUERIES } from './queries.js';
import { addJobBoard, addJobApplication, jobStage, jobNext, jobNotes, removeJobApplication, addJobSearch, jobSearchChecked, removeJobSearch } from './store-more.js';

const rows = (/** @type {any} */ d, /** @type {string} */ name) => { const q = /** @type {any} */ (QUERIES)[name]; return d.db.selectObjects(q.sql, q.bind({})); };

test('a followed board and a tracked job reach the other device; stages keep their history', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const T = 1_800_000_000_000;
  const board = addJobBoard({ company: 'Acme', ats: 'greenhouse', org: 'Acme', now: T });
  const job = addJobApplication({ title: 'Engineer', company: 'Acme', location: 'Remote', url: 'https://example.com/1', boardJob: 'greenhouse:acme:1', now: T });
  b.receive(a.make([...board.changes, ...job.changes]));
  assert.deepEqual(rows(b, 'jobs.boards').map((r) => [r.company, r.ats, r.org]), [['Acme', 'greenhouse', 'acme']]);
  let [j] = rows(b, 'jobs.tracked');
  assert.equal(j.stage, 'Saved');
  assert.equal(j.appliedAt, null);
  b.receive(a.make(jobStage(job.key, { stage: 'Saved', history: JSON.parse(j.history), appliedAt: null }, 'Applied', T + 10)));
  [j] = rows(b, 'jobs.tracked');
  assert.equal(j.appliedAt, T + 10);
  b.receive(a.make(jobStage(job.key, { stage: 'Applied', history: JSON.parse(j.history), appliedAt: j.appliedAt }, 'Interviewing', T + 20)));
  b.receive(a.make([...jobNext(job.key, 'Call with Sam', T + 99), ...jobNotes(job.key, 'Sam, recruiter', 'Liked the team')]));
  [j] = rows(b, 'jobs.tracked');
  assert.deepEqual(JSON.parse(j.history).map((h) => h.stage), ['Saved', 'Applied', 'Interviewing']);
  assert.equal(j.appliedAt, T + 10, 'the day you applied stays');
  assert.deepEqual([j.nextStep, j.nextAt, j.contact, j.notes], ['Call with Sam', T + 99, 'Sam, recruiter', 'Liked the team']);
  b.receive(a.make(removeJobApplication(job.key)));
  assert.deepEqual(rows(b, 'jobs.tracked'), []);
});

test('a product syncs; checks keep its history and lowest; a target is told once', async () => {
  const { addProduct, productChecked, productTarget, productTold } = await import('./store-more.js');
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const T = 1_800_000_000_000;
  const p = addProduct({ url: 'https://shop.example/k', title: 'Kettle', store: 'shop.example', price: 50, currency: 'USD', inStock: true, now: T });
  b.receive(a.make(p.changes));
  let [r] = rows(b, 'products.list');
  const was = () => ({ price: r.price, lowest: r.lowest, lowestAt: r.lowestAt, history: JSON.parse(r.history) });
  b.receive(a.make(productChecked(p.key, was(), { price: 50, currency: 'USD', inStock: true }, T + 1000)));
  [r] = rows(b, 'products.list');
  assert.equal(JSON.parse(r.history).length, 1, 'the same price the same day adds nothing');
  b.receive(a.make(productChecked(p.key, was(), { price: 40, currency: 'USD', inStock: false }, T + 2000)));
  [r] = rows(b, 'products.list');
  assert.deepEqual([r.price, r.lowest, r.lowestAt, r.inStock, JSON.parse(r.history).length], [40, 40, T + 2000, 0, 2]);
  b.receive(a.make(productChecked(p.key, was(), { price: 45 }, T + 3000)));
  [r] = rows(b, 'products.list');
  assert.deepEqual([r.price, r.lowest], [45, 40]);
  b.receive(a.make(productChecked(p.key, was(), { problem: 'no-price' }, T + 4000)));
  [r] = rows(b, 'products.list');
  assert.deepEqual([r.price, r.problem], [45, 'no-price']);
  b.receive(a.make([...productTarget(p.key, 42), ...productTold(p.key, T + 5000)]));
  [r] = rows(b, 'products.list');
  assert.deepEqual([r.target, r.toldAt], [42, T + 5000]);
});

test('a saved job search syncs; what it has told you syncs too, so another device doesn’t tell it again', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const T = 1_800_000_000_000;
  const s = addJobSearch({ name: 'engineer, Remote', query: { q: 'engineer', where: '', remote: true, board: null }, seen: ['greenhouse:acme:1'], now: T });
  b.receive(a.make(s.changes));
  let [r] = rows(b, 'jobs.searches');
  assert.equal(r.name, 'engineer, Remote');
  assert.deepEqual(JSON.parse(r.query), { q: 'engineer', where: '', remote: true, board: null });
  assert.deepEqual(JSON.parse(r.seen), ['greenhouse:acme:1']);
  b.receive(a.make(jobSearchChecked(s.key, ['greenhouse:acme:1', 'greenhouse:acme:2'], [{ at: T + 5, title: 'Engineer II', company: 'Acme', url: 'https://example.com/2' }], T + 5)));
  [r] = rows(b, 'jobs.searches');
  assert.deepEqual(JSON.parse(r.seen), ['greenhouse:acme:1', 'greenhouse:acme:2']);
  assert.equal(JSON.parse(r.hits)[0].title, 'Engineer II');
  assert.equal(r.checkedAt, T + 5);
  b.receive(a.make(removeJobSearch(s.key)));
  assert.deepEqual(rows(b, 'jobs.searches'), []);
});
