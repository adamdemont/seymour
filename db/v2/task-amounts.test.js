// A task's amount (5.3.4; the module research, Money top ideas 1 to 3): a bill with what it
// costs, carried to each repeat, so the ones done are the payments made; synced.

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDevice, syncDevice } from './testing.js';
import * as store from './store.js';
import { nextRepeat } from '../../core/task-repeat.js';

const NOW = Date.UTC(2026, 10, 26, 12);
const DAY = 86_400_000;

test('a bill: its amount on the task row, changed, carried to the next when it repeats, cleared', async () => {
  const d = await syncDevice(0, { now: () => NOW });
  const bill = store.addTask({ title: 'Netflix', dueAt: NOW + 3 * DAY, now: NOW });
  d.change([...bill.changes, ...store.editTask(bill.key, { repeatRule: 'FREQ=MONTHLY' }, NOW).filter((c) => c.t === 'Tasks'), ...store.taskAmount(bill.key, { minor: 1549, currency: 'USD' }, false, NOW)]);
  let row = d.ops.query('tasks.item', { key: bill.key });
  assert.deepEqual([row.amount, row.currency, row.hasAmount], [1549, 'USD', 1]);
  d.change(store.taskAmount(bill.key, { minor: 1799, currency: 'USD' }, true, NOW));
  row = d.ops.query('tasks.item', { key: bill.key });
  assert.equal(row.amount, 1799);
  // Paid: done, and the next one has the same amount.
  const next = /** @type {any} */ (nextRepeat(row.repeat, row.dueAt, NOW));
  const r = store.repeatTask(row, next, { subtasks: [], tags: [], now: NOW });
  d.change([...store.taskStatus(bill.key, 'Done', NOW), ...r.changes]);
  const after = d.ops.query('tasks.item', { key: r.key });
  assert.deepEqual([after.title, after.amount, after.currency, after.repeat], ['Netflix', 1799, 'USD', 'FREQ=MONTHLY']);
  assert.equal(d.ops.query('tasks.item', { key: bill.key }).amount, 1799, 'the one paid keeps what it cost');
  // Cleared: no amount, the row kept.
  d.change(store.taskAmount(r.key, null, true, NOW));
  const cleared = d.ops.query('tasks.item', { key: r.key });
  assert.deepEqual([cleared.amount, cleared.currency, cleared.hasAmount], [null, null, 1]);
  assert.throws(() => store.taskAmount(r.key, { minor: -1, currency: 'USD' }, true, NOW), /Not an amount/);
  assert.throws(() => store.taskAmount(r.key, { minor: 100, currency: 'usd' }, true, NOW), /Not an amount/);
  d.close();
});

test('an amount set on two devices: the amount and its currency always go together', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const bill = store.addTask({ title: 'Rent', dueAt: NOW, now: NOW });
  b.receive(a.make([...bill.changes, ...store.taskAmount(bill.key, { minor: 150000, currency: 'USD' }, false, NOW)]));
  const fromA = a.make(store.taskAmount(bill.key, { minor: 1400, currency: 'EUR' }, true, NOW));
  const fromB = b.make(store.taskAmount(bill.key, { minor: 160000, currency: 'USD' }, true, NOW));
  a.receive(fromB);
  b.receive(fromA);
  for (const d of [a, b]) {
    assert.deepEqual({ ...d.db.selectObject('SELECT Amount AS amount, Currency AS currency FROM TaskAmounts') }, { amount: 160000, currency: 'USD' });
  }
  assert.equal(JSON.stringify(a.dump()), JSON.stringify(b.dump()));
});
