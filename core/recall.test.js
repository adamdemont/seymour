// Remember this (3.5.4): the spacing, plain and capped.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextReview, dayAfter, gapFor, MAX_GAP } from './recall.js';

process.env.TZ = 'America/New_York';
// 9:30 PM on November 26 here.
const NOW = new Date(2026, 10, 26, 21, 30).getTime();

test('a first answer: Forgot and Hard tomorrow, Got it in three days, Easy in a week, each at the start of that day here', () => {
  assert.deepEqual(['forgot', 'hard', 'good', 'easy'].map((g) => gapFor({}, /** @type {any} */ (g))), [1, 1, 3, 7]);
  const r = nextReview({}, 'good', NOW);
  assert.equal(r.dueAt, new Date(2026, 10, 29).getTime());
  assert.deepEqual([r.reps, r.lapses, r.lastAt], [1, 0, NOW]);
});

test('later answers grow the gap; Forgot starts it over and counts a lapse; never past a year', () => {
  assert.equal(gapFor({ gapDays: 3 }, 'good'), 8);
  assert.equal(gapFor({ gapDays: 3 }, 'hard'), 4);
  assert.equal(gapFor({ gapDays: 3 }, 'easy'), 12);
  assert.equal(gapFor({ gapDays: 1 }, 'hard'), 2, 'always at least a day more');
  const lapsed = nextReview({ gapDays: 40, reps: 5, lapses: 1 }, 'forgot', NOW);
  assert.deepEqual([lapsed.gapDays, lapsed.reps, lapsed.lapses], [1, 6, 2]);
  assert.equal(gapFor({ gapDays: 200 }, 'easy'), MAX_GAP);
  assert.throws(() => nextReview({}, /** @type {any} */ ('meh'), NOW), /Not an answer/);
});

test('days are this device\'s, across the change of clocks', () => {
  // March 7, 2027, the night before clocks spring forward: a week later is still midnight.
  const at = new Date(2027, 2, 7, 23).getTime();
  assert.equal(dayAfter(at, 7), new Date(2027, 2, 14).getTime());
});
