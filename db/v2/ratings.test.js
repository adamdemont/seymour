// Your rating of a movie or special (11.14; the module research, Library top idea 11): half
// stars, 1 to 10, on its page and in Watched; synced; cleared without losing the row.

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDevice } from './testing.js';
import * as store from './store.js';

const NOW = Date.UTC(2026, 10, 26, 12);

test('a rating: made, changed on two devices at once, both end the same; cleared; bounds kept', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const movie = await store.addTitle({ id: 603, name: 'Quiet Water', special: false, runtime: 104, overview: null, poster: null, releaseDay: null, watchlist: false, watchedAt: NOW, now: NOW });
  const key = movie.key;
  b.receive(a.make([...movie.changes, ...store.rate(key, 8, false, NOW)]));
  const stars = (/** @type {any} */ d) => d.db.selectValue('SELECT r.Stars FROM ItemRatings r JOIN Posts i ON i.ID = r.PostID WHERE i.Key = ?', [key]);
  assert.equal(stars(b), 8);
  const fromA = a.make(store.rate(key, 7, true, NOW));
  const fromB = b.make(store.rate(key, 10, true, NOW));
  a.receive(fromB);
  b.receive(fromA);
  assert.equal(stars(a), stars(b));
  assert.equal(JSON.stringify(a.dump()), JSON.stringify(b.dump()));
  a.receive(b.make(store.rate(key, null, true, NOW)));
  assert.equal(stars(a), null);
  assert.equal(a.db.selectValue('SELECT count(*) FROM ItemRatings'), 1, 'the row stays, cleared');
  for (const bad of [0, 11, 3.5]) assert.throws(() => store.rate(key, bad, true, NOW), /1 to 10/);
});
