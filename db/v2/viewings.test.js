// Watched again (11.15): each time after the first, on its day; taken off and put back; on
// two devices the same.

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDevice, syncDevice } from './testing.js';
import * as store from './store.js';

const NOW = Date.UTC(2026, 10, 26, 12);
const DAY = 86_400_000;

test('watched again: listed newest first on its page, counted in Watched; taken off, then put back', async () => {
  const d = await syncDevice(0, { now: () => NOW });
  const movie = await store.addTitle({ id: 603, name: 'Quiet Water', special: false, runtime: 104, overview: null, poster: null, releaseDay: '2024-03-01', watchlist: false, watchedAt: NOW - 30 * DAY, now: NOW });
  d.change(movie.changes);
  const once = store.watchedAgain(movie.key, NOW - 10 * DAY, NOW);
  const twice = store.watchedAgain(movie.key, NOW, NOW);
  d.change([...once.changes, ...twice.changes]);
  const page = () => JSON.parse(d.ops.query('screen.title', { key: movie.key }).again);
  assert.deepEqual(page().map((/** @type {any} */ v) => v.at), [NOW, NOW - 10 * DAY]);
  assert.equal(d.ops.query('screen.watched', { limit: 5 }).find((/** @type {any} */ w) => w.key === movie.key).again, 2);
  d.change(store.removeViewing(once.key, NOW));
  assert.deepEqual(page().map((/** @type {any} */ v) => v.key), [twice.key]);
  assert.deepEqual(JSON.parse(d.ops.query('screen.titles', { which: 'watched' })[0].again), [NOW]);
  d.change(store.removeViewing(once.key, null));
  assert.equal(page().length, 2);
  d.close();
});

test('watched again on two devices: both times kept; one taken off on one is off on both', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const movie = await store.addTitle({ id: 604, name: 'Fog', special: false, runtime: 90, overview: null, poster: null, releaseDay: null, watchlist: false, watchedAt: NOW - DAY, now: NOW });
  b.receive(a.make(movie.changes));
  const fromA = a.make(store.watchedAgain(movie.key, NOW, NOW).changes);
  const onB = store.watchedAgain(movie.key, NOW + 1000, NOW);
  const fromB = b.make(onB.changes);
  a.receive(fromB);
  b.receive(fromA);
  a.receive(b.make(store.removeViewing(onB.key, NOW)));
  for (const d of [a, b]) assert.deepEqual(d.db.selectValues('SELECT WatchedAt FROM ItemViewings WHERE RemovedAt IS NULL'), [NOW]);
  assert.equal(JSON.stringify(a.dump()), JSON.stringify(b.dump()));
});
