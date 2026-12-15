// Remember this (3.5.4): a highlight remembered comes back on its own day, not at random;
// answers space it out; stopped, it's gone from both; two devices agree.

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDevice, syncDevice } from './testing.js';
import * as store from './store.js';
import { nextReview, dayAfter } from '../../core/recall.js';

process.env.TZ = 'America/New_York';
const DAY = 86_400_000;
const NOW = new Date(2026, 10, 26, 9).getTime();

test('remembered: out of the random few, back on its day at most so many, the soonest first; answered, later; stopped, gone', async () => {
  const d = await syncDevice(0, { now: () => NOW });
  const ms = ['One', 'Two', 'Three'].map((note, i) => store.addMoment({ kind: 'Note', note, now: NOW - (10 + i) * DAY }));
  d.change(ms.flatMap((m) => m.changes));
  const tomorrow = dayAfter(NOW, 1);
  d.change([...store.rememberMoment(ms[0].key, tomorrow, NOW), ...store.rememberMoment(ms[1].key, dayAfter(NOW, 3), NOW)]);
  const few = d.ops.query('notes.lookAgain', { seed: 1, before: NOW, limit: 10 }).map((/** @type {any} */ r) => r.note);
  assert.deepEqual(few, ['Three'], 'the ones remembered wait for their day');
  assert.deepEqual(d.ops.query('cards.due', { before: dayAfter(NOW, 1), limit: 10 }), [], 'none due today');
  // Tomorrow: the first is back.
  const due = d.ops.query('cards.due', { before: dayAfter(tomorrow, 1), limit: 10 });
  assert.deepEqual(due.map((/** @type {any} */ r) => [r.note, r.gapDays, r.reps, r.card]), [['One', 0, 0, 1]]);
  // Got it: three days on from then.
  const r = nextReview(due[0], 'good', tomorrow + 9 * 3600_000);
  d.change(store.reviewMoment(ms[0].key, r));
  assert.deepEqual(d.ops.query('cards.due', { before: dayAfter(tomorrow, 1), limit: 10 }), []);
  assert.deepEqual(d.ops.query('cards.due', { before: dayAfter(NOW, 10), limit: 1 }).map((/** @type {any} */ x) => x.note), ['Two'], 'the soonest first, at most the cap');
  d.change(store.pauseMoment(ms[1].key, NOW));
  assert.deepEqual(d.ops.query('cards.due', { before: dayAfter(NOW, 10), limit: 10 }).map((/** @type {any} */ x) => x.note), ['One']);
  assert.ok(d.ops.query('notes.lookAgain', { seed: 1, before: NOW, limit: 10 }).some((/** @type {any} */ x) => x.note === 'Two'), 'stopped, it can turn up at random again');
  d.close();
});

test('remembered on two devices: an answer on each, the review fields from one answer, never mixed', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const m = store.addMoment({ kind: 'Highlight', quote: 'Dark skies start an hour after sunset', now: NOW - 20 * DAY });
  b.receive(a.make([...m.changes, ...store.rememberMoment(m.key, NOW, NOW)]));
  const fromA = a.make(store.reviewMoment(m.key, nextReview({}, 'easy', NOW)));
  const fromB = b.make(store.reviewMoment(m.key, nextReview({}, 'forgot', NOW + 1000)));
  a.receive(fromB);
  b.receive(fromA);
  const row = (/** @type {any} */ d) => ({ ...d.db.selectObject('SELECT GapDays AS gap, Lapses AS lapses FROM HighlightCards') });
  assert.deepEqual(row(a), row(b));
  assert.ok([JSON.stringify({ gap: 7, lapses: 0 }), JSON.stringify({ gap: 1, lapses: 1 })].includes(JSON.stringify(row(a))));
  assert.equal(JSON.stringify(a.dump()), JSON.stringify(b.dump()));
});
