// Goals (4.6; the module research, Task Manager top idea 2): what your projects add up to.
// A goal's progress is its projects' tasks, and the tasks of the projects inside them, each
// counted once; a project is under one goal at most; both reach your other devices.

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDevice, syncDevice } from './testing.js';
import * as store from './store.js';

const NOW = Date.UTC(2026, 10, 26, 12);
const DAY = 86_400_000;

test('a goal: its projects, the projects inside them, and progress counted as a project\'s is', async () => {
  const d = await syncDevice(0, { now: () => NOW });
  const goal = store.addGoal({ name: '  Run a  half marathon ', why: 'Feel strong at 40', area: 'Health', dueAt: NOW + 120 * DAY, now: NOW });
  const other = store.addGoal({ name: 'Learn Spanish', now: NOW });
  const training = store.addProject({ name: 'Training plan', now: NOW });
  const gear = store.addProject({ name: 'Gear', now: NOW });
  const shoes = store.addProject({ name: 'Shoes', now: NOW }); // inside Gear
  const loose = store.addProject({ name: 'Taxes', now: NOW });
  d.change([...goal.changes, ...other.changes, ...training.changes, ...gear.changes, ...shoes.changes, ...loose.changes]);
  d.change([
    ...store.projectGoal(training.key, goal.key, false, NOW),
    ...store.projectGoal(gear.key, goal.key, false, NOW),
    // Shoes is inside Gear and under the goal itself: counted once.
    ...store.projectGoal(shoes.key, goal.key, false, NOW),
    ...store.projectOptions(shoes.key, { parentKey: gear.key }, false, NOW),
  ]);
  const task = (/** @type {string} */ title, /** @type {string} */ projectKey, status = 'Open', dueAt = /** @type {number | null} */ (null)) => {
    const made = store.addTask({ title, projectKey, dueAt, now: NOW });
    d.change([...made.changes, ...(status === 'Open' ? [] : store.taskStatus(made.key, status, NOW))]);
    return made.key;
  };
  task('Run 5K', training.key, 'Done');
  task('Run 10K', training.key, 'Open', NOW - DAY);
  task('Pick a race', training.key, 'Dropped');
  task('Buy a watch', gear.key, 'Done');
  task('Try on three pairs', shoes.key);
  task('File them', loose.key, 'Done'); // not under a goal
  const rows = d.ops.query('goals.list', { today: NOW });
  assert.deepEqual(rows.map((/** @type {any} */ g) => g.name), ['Run a half marathon', 'Learn Spanish']);
  const g = rows[0];
  assert.deepEqual([g.why, g.area, g.dueAt, g.status, g.total, g.done, g.open, g.overdue], ['Feel strong at 40', 'Health', NOW + 120 * DAY, 'Active', 5, 3, 2, 1]);
  assert.deepEqual(JSON.parse(g.projects).map((/** @type {any} */ p) => p.name), ['Gear', 'Shoes', 'Training plan']);
  assert.deepEqual([rows[1].total, JSON.parse(rows[1].projects)], [0, []]);
  assert.deepEqual(d.ops.query('projects.item', { key: training.key }), { ...d.ops.query('projects.item', { key: training.key }), hasGoal: 1, goalKey: goal.key, goalName: 'Run a half marathon' });

  // Moved to another goal, then to none: the row stays, its goal changes.
  d.change(store.projectGoal(training.key, other.key, true, NOW));
  assert.equal(d.ops.query('projects.item', { key: training.key }).goalKey, other.key);
  assert.deepEqual(d.ops.query('goals.list', { today: NOW }).map((/** @type {any} */ x) => [x.name, x.total]), [['Run a half marathon', 2], ['Learn Spanish', 3]]);
  d.change(store.projectGoal(training.key, null, true, NOW));
  const none = d.ops.query('projects.item', { key: training.key });
  assert.deepEqual([none.hasGoal, none.goalKey], [1, null]);

  // Done: only with done ones shown. Then to the Trash: off its projects' pages, in the Trash.
  d.change(store.editGoal(goal.key, { status: 'Done', why: '  ' }));
  assert.deepEqual(d.ops.query('goals.list', { today: NOW }).map((/** @type {any} */ x) => x.name), ['Learn Spanish']);
  const done = d.ops.query('goals.list', { today: NOW, done: true }).at(-1);
  assert.deepEqual([done.name, done.status, done.why], ['Run a half marathon', 'Done', null]);
  d.change(store.trash('Goals', goal.key, NOW));
  assert.equal(d.ops.query('projects.item', { key: gear.key }).goalKey, null);
  assert.deepEqual(d.ops.query('frame.trash').filter((/** @type {any} */ r) => r.kind === 'Goals').map((/** @type {any} */ r) => r.name), ['Run a half marathon']);
  assert.throws(() => store.editGoal(goal.key, { color: 'red' }), /Not a goal field/);
  d.close();
});

test('a goal and the projects under it reach the other device; changes made on both end the same', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const goal = store.addGoal({ name: 'Move to Denver', dueAt: NOW + 200 * DAY, now: NOW });
  const boxes = store.addProject({ name: 'Pack', now: NOW });
  const job = store.addProject({ name: 'Find work', now: NOW });
  b.receive(a.make([...goal.changes, ...boxes.changes, ...job.changes, ...store.projectGoal(boxes.key, goal.key, false, NOW)]));
  // At the same time: A renames the goal and puts Find work under it; B pauses it and takes Pack out.
  const fromA = a.make([...store.editGoal(goal.key, { name: 'Move to Colorado' }), ...store.projectGoal(job.key, goal.key, false, NOW)]);
  const fromB = b.make([...store.editGoal(goal.key, { status: 'Paused' }), ...store.projectGoal(boxes.key, null, true, NOW)]);
  a.receive(fromB);
  b.receive(fromA);
  for (const d of [a, b]) {
    assert.deepEqual(d.db.selectObject('SELECT Name AS name, Status AS status, DueAt AS dueAt FROM Goals WHERE Key = ?', [goal.key]), { name: 'Move to Colorado', status: 'Paused', dueAt: NOW + 200 * DAY });
    const under = d.db.selectValues('SELECT p.Name FROM ProjectGoals pg JOIN Projects p ON p.ID = pg.ProjectID JOIN Goals g ON g.ID = pg.GoalID WHERE g.Key = ? ORDER BY p.Name', [goal.key]);
    assert.deepEqual(under, ['Find work']);
  }
  assert.equal(JSON.stringify(a.dump()), JSON.stringify(b.dump()));
});
