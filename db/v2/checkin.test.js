// A day's check-in (14.5; the module research, Health top idea 1): how the day went and your
// energy, 1 to 5, keyed by the day, so a check-in made on two devices is one row.

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDevice, syncDevice } from './testing.js';
import * as store from './store.js';

const NOW = Date.UTC(2026, 10, 26, 12);

test('a check-in: one tap makes the day\'s row; a second changes it; cleared, the day drops out of the month', async () => {
  const d = await syncDevice(0, { now: () => NOW });
  assert.equal(d.ops.query('checkins.day', { day: '2026-11-26' }), null);
  d.change(store.checkIn('2026-11-26', { mood: 1 }, false, NOW));
  assert.deepEqual(d.ops.query('checkins.day', { day: '2026-11-26' }), { day: '2026-11-26', mood: 1, energy: null, saved: 1 });
  d.change(store.checkIn('2026-11-26', { energy: 2 }, true, NOW));
  d.change(store.checkIn('2026-11-24', { mood: 4, energy: 5 }, false, NOW));
  assert.deepEqual(d.ops.query('checkins.range', { from: '2026-11-01', to: '2026-11-30' }).map((/** @type {any} */ r) => [r.day, r.mood, r.energy]), [['2026-11-24', 4, 5], ['2026-11-26', 1, 2]]);
  d.change(store.checkIn('2026-11-24', { mood: null, energy: null }, true, NOW));
  assert.deepEqual(d.ops.query('checkins.range', { from: '2026-11-01', to: '2026-11-30' }).map((/** @type {any} */ r) => r.day), ['2026-11-26']);
  assert.throws(() => store.checkIn('2026-11-26', { mood: 6 }, true, NOW), /1 to 5/);
  assert.throws(() => store.checkIn('Nov 26', { mood: 3 }, false, NOW), /Not a day/);
  assert.throws(() => store.checkIn('2026-11-26', { sleep: 3 }, true, NOW), /Not part of a check-in/);
  d.close();
});

test('the same day checked in on two devices at once is one row on both: the later tap for mood, energy from the one that set it', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const fromA = a.make(store.checkIn('2026-11-26', { mood: 2 }, false, NOW));
  const fromB = b.make(store.checkIn('2026-11-26', { mood: 4, energy: 3 }, false, NOW + 1));
  a.receive(fromB);
  b.receive(fromA);
  for (const d of [a, b]) {
    assert.deepEqual(d.db.selectObjects('SELECT Day AS day, Mood AS mood, Energy AS energy FROM DayCheckIns').map((/** @type {any} */ r) => ({ ...r })), [{ day: '2026-11-26', mood: 4, energy: 3 }]);
  }
  // Then each changes one part: both keep both.
  const moreA = a.make(store.checkIn('2026-11-26', { energy: 1 }, true, NOW));
  const moreB = b.make(store.checkIn('2026-11-26', { mood: 5 }, true, NOW));
  a.receive(moreB);
  b.receive(moreA);
  for (const d of [a, b]) {
    assert.deepEqual({ ...d.db.selectObject('SELECT Mood AS mood, Energy AS energy FROM DayCheckIns') }, { mood: 5, energy: 1 });
  }
  assert.equal(JSON.stringify(a.dump()), JSON.stringify(b.dump()));
});
