import { test } from 'node:test';
import assert from 'node:assert/strict';
import { taskStats, dayOf, DAY } from './task-stats.js';

test('tasks\' stats: each day\'s count, by the due date (a day\'s due lasts the day), from posts, busiest projects, time by project', () => {
  const since = dayOf(new Date(2026, 10, 17, 12).getTime());
  const at = (/** @type {number} */ d, /** @type {number} */ h) => since + d * DAY + h * 3600_000;
  const done = [
    { at: at(0, 10), dueAt: since, dueHasTime: 0, project: 'Shed', fromPost: 0 }, // due that day, done that day: on time
    { at: at(2, 9), dueAt: at(1, 17), dueHasTime: 1, project: 'Shed', fromPost: 1 }, // due at 5 PM the day before: late
    { at: at(2, 11), dueAt: null, dueHasTime: 0, project: 'Garden', fromPost: 0 },
  ];
  const time = [{ at: at(0, 9), minutes: 25, project: 'Shed' }, { at: at(1, 9), minutes: 10, project: null }, { at: at(2, 9), minutes: 5, project: 'Shed' }];
  const s = taskStats(done, time, since, 7);
  assert.deepEqual(s.perDay.map((p) => p.n), [1, 0, 2, 0, 0, 0, 0]);
  assert.equal(s.done, 3);
  assert.deepEqual([s.onTime, s.due], [1, 2]);
  assert.equal(s.fromPosts, 1);
  assert.deepEqual(s.busiest, [['Shed', 2], ['Garden', 1]]);
  assert.equal(s.minutes, 40);
  assert.deepEqual(s.timeBy, [['Shed', 30], ['', 10]]);
});
