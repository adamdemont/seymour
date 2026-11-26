// Gentle habits (5.3.6): weeks, skips and rests, and how it's going without a streak.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekOf, tally, keptWeeks } from './habit.js';

test('a week starts on the day you start weeks on', () => {
  assert.deepEqual(weekOf('2026-11-26', 1), ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29']);
  assert.equal(weekOf('2026-11-26', 0)[0], '2026-11-22');
  assert.equal(weekOf('2026-11-28', 6)[0], '2026-11-28');
  assert.equal(weekOf('2027-01-01', 1)[0], '2026-12-28', 'across the year');
});

test('a skip or a rest lowers the week\'s target by one, never below one', () => {
  const week = weekOf('2026-11-26', 1);
  assert.deepEqual(tally(week, { '2026-11-23': 'Done', '2026-11-25': 'Done' }, 3), { done: 2, need: 3, kept: false });
  assert.deepEqual(tally(week, { '2026-11-23': 'Done', '2026-11-25': 'Done', '2026-11-27': 'Rest' }, 3), { done: 2, need: 2, kept: true });
  assert.deepEqual(tally(week, { '2026-11-23': 'Skip', '2026-11-24': 'Rest', '2026-11-25': 'Skip' }, 2), { done: 0, need: 1, kept: false });
});

test('how it\'s going: kept weeks of the whole weeks since it began; a bad week is one week', () => {
  const marks = /** @type {Record<string, string>} */ ({});
  // Three times a week, Mondays, Wednesdays and Fridays, for six weeks, but one bad week.
  for (const monday of ['2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16']) {
    if (monday === '2026-11-02') { marks[monday] = 'Done'; continue; }
    const [y, m, d] = monday.split('-').map(Number);
    for (const add of [0, 2, 4]) { const x = new Date(y, m - 1, d + add); marks[`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`] = 'Done'; }
  }
  assert.deepEqual(keptWeeks({ today: '2026-11-26', weekStart: 1, perWeek: 3, since: '2026-10-12', marks }), { kept: 5, of: 6 });
  assert.equal(keptWeeks({ today: '2026-11-26', weekStart: 1, perWeek: 3, since: '2026-11-24', marks }), null, 'not a whole week yet');
  assert.deepEqual(keptWeeks({ today: '2026-11-26', weekStart: 1, perWeek: 3, since: '2026-01-01', marks, weeks: 8 }).of, 8, 'the last eight at most');
});
