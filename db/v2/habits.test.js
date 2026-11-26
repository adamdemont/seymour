// Gentle habits (5.3.6): a task made a habit is in the Habits list with its days; checking
// a day twice on two devices is one row; a break and the way back; not a habit, gone.

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDevice, syncDevice } from './testing.js';
import * as store from './store.js';

process.env.TZ = 'America/New_York';
const NOW = new Date(2026, 10, 26, 9).getTime();

test('a habit: in the Habits list with the days marked in range, a mark changed in place, a break and back, then not a habit', async () => {
  const d = await syncDevice(0, { now: () => NOW });
  const a = store.addTask({ title: 'Walk', now: NOW });
  const b = store.addTask({ title: 'Stretch', now: NOW });
  d.change([...a.changes, ...b.changes, ...store.taskHabit(a.key, 3, false, NOW)]);
  const list = () => d.ops.query('habits.list', { from: '2026-11-01', to: '2026-11-30' }).map((/** @type {any} */ r) => ({ ...r, marks: r.marks && JSON.parse(r.marks) }));
  assert.deepEqual(list().map((r) => [r.title, r.perWeek, r.marks]), [['Walk', 3, {}]]);
  assert.equal(d.ops.query('tasks.counts', { today: NOW, tomorrow: NOW + 86_400_000, week: NOW + 7 * 86_400_000 }).habits, 1);
  d.change([...store.markHabit(a.key, '2026-11-24', 'Done', false, NOW), ...store.markHabit(a.key, '2026-11-25', 'Rest', false, NOW), ...store.markHabit(a.key, '2026-10-01', 'Done', false, NOW)]);
  assert.deepEqual(list()[0].marks, { '2026-11-24': 'Done', '2026-11-25': 'Rest' }, 'only the days in range');
  d.change(store.markHabit(a.key, '2026-11-25', 'Skip', true, NOW));
  d.change(store.markHabit(a.key, '2026-11-24', null, true, NOW));
  assert.deepEqual(list()[0].marks, { '2026-11-25': 'Skip' }, 'changed and cleared in place');
  assert.deepEqual({ ...d.ops.query('habits.mark', { key: a.key, day: '2026-11-25' }) }, { kind: 'Skip', saved: 1 });
  d.change(store.pauseHabit(a.key, true, NOW + 1000));
  assert.equal(list()[0].pausedAt, NOW + 1000);
  d.change(store.pauseHabit(a.key, false, NOW + 5000));
  assert.deepEqual([list()[0].pausedAt, list()[0].since], [null, NOW + 5000], 'back: its weeks count from now');
  assert.equal(d.ops.query('tasks.list', { today: NOW, tomorrow: NOW + 86_400_000, week: NOW + 7 * 86_400_000, list: 'open', limit: 10 }).find((/** @type {any} */ r) => r.key === a.key).perWeek, 3);
  d.change(store.taskHabit(a.key, null, true, NOW));
  assert.deepEqual(list(), [], 'not a habit now');
  assert.throws(() => store.taskHabit(b.key, 9, false, NOW));
  assert.throws(() => store.markHabit(b.key, 'today', 'Done', false, NOW));
  d.close();
});

test('the same day marked on two devices is one row, one mark', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const x = store.addTask({ title: 'Read', now: NOW });
  b.receive(a.make([...x.changes, ...store.taskHabit(x.key, 4, false, NOW)]));
  const fromA = a.make(store.markHabit(x.key, '2026-11-26', 'Done', false, NOW));
  const fromB = b.make(store.markHabit(x.key, '2026-11-26', 'Rest', false, NOW + 1000));
  a.receive(fromB);
  b.receive(fromA);
  const rows = (/** @type {any} */ d) => d.db.selectObjects('SELECT Day, Kind FROM HabitDays').map((/** @type {any} */ r) => ({ ...r }));
  assert.equal(rows(a).length, 1);
  assert.deepEqual(rows(a), rows(b));
  assert.equal(JSON.stringify(a.dump()), JSON.stringify(b.dump()));
});
