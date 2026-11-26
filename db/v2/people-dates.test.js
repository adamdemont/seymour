// People's dates and Keep in touch (the module research, Contacts): a birthday on a person's
// page is a yearly all-day event tied to them; reaching out every so often is a repeating
// task tied to them, still tied after each repeat.

import test from 'node:test';
import assert from 'node:assert/strict';
import { syncDevice } from './testing.js';
import * as store from './store.js';
import { occurrences } from '../../core/recurrence.js';
import { nextRepeat } from '../../core/task-repeat.js';

process.env.TZ = 'America/New_York';
const DAY = 86_400_000;
// 10 PM on November 25 in New York (the 26th in UTC).
const NOW = Date.UTC(2026, 10, 26, 3);

test('a person\'s birthday: yearly, all day, listed on their page with its next date by the day here; not another person\'s', async () => {
  const d = await syncDevice(0, { now: () => NOW });
  // Keys can hold _ and -, and differ only by case: the match is exact.
  const sam = { key: 'Sam_Rivera-key_0001', changes: [{ o: 'put', t: 'People', k: 'Sam_Rivera-key_0001', v: { Name: 'Sam Rivera', CreatedAt: NOW } }] };
  const ana = { key: 'sam_rivera-key_0001', changes: [{ o: 'put', t: 'People', k: 'sam_rivera-key_0001', v: { Name: 'Ana Ruiz', CreatedAt: NOW } }] };
  d.change([...sam.changes, ...ana.changes]);
  const birthday = await store.addPersonDate({ personKey: sam.key, title: 'Sam Rivera’s birthday', date: '1990-11-25', now: NOW });
  const hers = await store.addPersonDate({ personKey: ana.key, title: 'Ana Ruiz’s birthday', date: '1988-03-14', now: NOW });
  d.change([...birthday.changes, ...hers.changes]);
  const dates = (/** @type {any} */ x) => occurrences({ startsAt: x.startsAt, endsAt: null, allDay: true, zone: null, recurrence: 'RRULE:FREQ=YEARLY' }, NOW - 400 * DAY, NOW + 400 * DAY);
  // Given with the year they were born: kept from this year, so its dates are there.
  const first = d.ops.query('events.item', { key: birthday.key }).firstStartsAt;
  assert.equal(first, Date.UTC(2026, 10, 25));
  d.ops.eventDates('dates-1', [{ item: birthday.key, dates: dates({ startsAt: first }) }, { item: hers.key, dates: dates({ startsAt: d.ops.query('events.item', { key: hers.key }).firstStartsAt }) }]);
  const rows = d.ops.query('people.dates', { key: sam.key, now: NOW });
  assert.deepEqual(rows.map((/** @type {any} */ r) => [r.title, r.allDay]), [['Sam Rivera’s birthday', 1]]);
  // At 10 PM on the 25th here, today's birthday is still today's, not next year's.
  assert.equal(rows[0].next, Date.UTC(2026, 10, 25));
  const row = d.ops.query('events.item', { key: birthday.key });
  assert.deepEqual([row.recurrence, row.addedBy, row.url, row.externalId.startsWith(`person:${sam.key}:`)], ['RRULE:FREQ=YEARLY', 'You', null, true]);
  d.close();
});

test('keep in touch: a task to reach out, every two weeks from when you did; still theirs after it repeats; when you last did', async () => {
  const d = await syncDevice(0, { now: () => NOW });
  const sam = store.addPerson({ name: 'Sam Rivera', now: NOW });
  d.change(sam.changes);
  const rule = 'FREQ=WEEKLY;INTERVAL=2;X-FROM=COMPLETION';
  const touch = store.keepInTouch({ personKey: sam.key, name: 'Sam Rivera', title: 'Reach out to Sam Rivera', rule, dueAt: NOW + 14 * DAY, now: NOW });
  d.change(touch.changes);
  let t = d.ops.query('people.touch', { key: sam.key });
  assert.deepEqual([t.key, t.title, t.dueAt, t.rule, t.lastAt], [touch.key, 'Reach out to Sam Rivera', NOW + 14 * DAY, rule, null]);
  // Done three days early: the next one, two weeks from then, is still theirs.
  const doneAt = NOW + 11 * DAY;
  const full = d.ops.query('tasks.item', { key: touch.key });
  const next = /** @type {any} */ (nextRepeat(rule, full.dueAt, doneAt));
  const r = store.repeatTask(full, next, { subtasks: [], tags: [], now: doneAt });
  d.change([...store.taskStatus(touch.key, 'Done', doneAt), ...r.changes]);
  t = d.ops.query('people.touch', { key: sam.key });
  assert.deepEqual([t.key, t.dueAt, t.lastAt], [r.key, next.dueAt, doneAt]);
  assert.ok(Math.abs(next.dueAt - (doneAt + 14 * DAY)) <= DAY, 'two weeks from when it was done');
  assert.equal(d.ops.query('people.touch', { key: 'someone-else' }).key, null);
  d.close();
});
