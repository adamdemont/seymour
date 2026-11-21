// Changed on two devices (R16, docs/r16-plan.md): two devices that change one thing before
// either has seen the other's change make one clash, the same on both, settled everywhere
// by one choice; a later decision, the same change on both, a group that isn't counted and
// a file read again make none.

import test from 'node:test';
import assert from 'node:assert/strict';
import { syncDevice } from './testing.js';
import { MemoryFolder } from '../../sync/testing.js';
import { LIMITS } from '../../sync/syncer.js';
import { clash, conflictKey } from './conflicts.js';
import * as store from './store.js';

const T0 = Date.UTC(2026, 10, 20, 15);
let clock = T0;
const now = () => clock;
const later = (ms = 60_000) => { clock += ms; };

Object.assign(LIMITS, { devicesEvery: 1 }); // each sync reads the other's device file, for its name

async function pair() {
  const folder = new MemoryFolder();
  const devices = [];
  for (const n of [0, 1]) {
    const d = await syncDevice(n, { now });
    const place = folder.view();
    const r = await d.ops.syncConnect(place, { provider: 'Test folder', deviceName: n ? 'Phone' : 'Desktop' });
    assert.equal(r.connected, true, JSON.stringify(r.error));
    devices.push(Object.assign(d, { sync: () => d.ops.sync(place), open: () => /** @type {any[]} */ (d.ops.query('conflicts.open', { now: clock })) }));
  }
  return devices;
}
const title = (/** @type {any} */ d, /** @type {string} */ key) => d.db.selectValue('SELECT Title FROM Tasks WHERE Key = ?', [key]);

test('which of two changes stays, and when there is no clash', () => {
  const mine = '00000000a00000aaaaaaaaaaaa';
  assert.equal(clash({ mine, incoming: '000000009z0000bbbbbbbbbbbb', isNew: true, seenMine: '' }), 'mine');
  assert.equal(clash({ mine, incoming: '000000009z0000bbbbbbbbbbbb', isNew: false, seenMine: '' }), null, 'a change applied before');
  assert.equal(clash({ mine, incoming: '000000009z0000bbbbbbbbbbbb', isNew: null, seenMine: '' }), null, 'a file that doesn\'t say');
  assert.equal(clash({ mine, incoming: '00000000b00000bbbbbbbbbbbb', isNew: true, seenMine: '' }), 'incoming', 'made before its writer saw mine');
  assert.equal(clash({ mine, incoming: '00000000b00000bbbbbbbbbbbb', isNew: true, seenMine: mine }), null, 'made after seeing mine: a later decision');
  assert.equal(clash({ mine, incoming: '00000000b00000bbbbbbbbbbbb', isNew: true, seenMine: null }), null, 'an older version\'s file');
  assert.equal(conflictKey('Tasks', 'k1', 'title', 'b', 'a'), conflictKey('Tasks', 'k1', 'title', 'a', 'b'));
});

test('two devices renaming one task make one clash, the same on both; changing it again settles it everywhere', async () => {
  clock = T0;
  const [a, b] = await pair();
  const task = store.addTask({ title: 'Weekly review', now: clock });
  a.change(task.changes);
  await a.sync(); await b.sync();
  // Both rename it before either syncs: the desktop first, the phone a minute later.
  later(); a.change(store.editTask(task.key, { title: 'Sunday review' }, clock));
  later(); b.change(store.editTask(task.key, { title: 'Weekly review and planning' }, clock));
  later(); await a.sync();
  later(); await b.sync();
  later(); await a.sync();
  later(); await b.sync();
  for (const d of [a, b]) {
    assert.equal(title(d, task.key), 'Weekly review and planning', `device ${d.n} keeps the later name`);
    const open = d.open();
    assert.equal(open.length, 1, `device ${d.n} shows one clash`);
    assert.equal(JSON.parse(open[0].keptValues).Title, 'Weekly review and planning');
    assert.equal(JSON.parse(open[0].otherValues).Title, 'Sunday review');
    assert.deepEqual([open[0].name, open[0].groupName], ['Weekly review and planning', 'title']);
    // Which device made each: the other one by its name, this one as here.
    assert.deepEqual(d.n === 0 ? [open[0].keptDevice, open[0].otherHere] : [open[0].otherDevice, open[0].keptHere], d.n === 0 ? ['Phone', 1] : ['Desktop', 1]);
  }
  assert.equal(a.db.selectValue('SELECT count(*) FROM Conflicts'), 1);
  assert.equal(b.db.selectValue('SELECT count(*) FROM Conflicts'), 1);
  // Renamed again on the desktop, having seen the phone's: a later decision, no new clash,
  // and the old one is settled on both.
  later(); a.change(store.editTask(task.key, { title: 'Sunday planning' }, clock));
  later(); await a.sync(); later(); await b.sync(); later(); await a.sync();
  for (const d of [a, b]) {
    assert.equal(title(d, task.key), 'Sunday planning');
    assert.deepEqual(d.open(), [], `device ${d.n}: settled`);
    assert.equal(d.db.selectValue('SELECT Resolution FROM Conflicts'), 'edited');
  }
  a.close(); b.close();
});

test('Keep this one instead puts the other version back everywhere; the same change on both, or one that isn\'t counted, makes no clash', async () => {
  clock = T0;
  const [a, b] = await pair();
  const task = store.addTask({ title: 'Renew passport', now: clock });
  a.change(task.changes);
  await a.sync(); await b.sync();
  later(); a.change(store.editTask(task.key, { title: 'Renew passport (form DS-82)' }, clock));
  later(); b.change(store.editTask(task.key, { title: 'Renew passport by March' }, clock));
  later(); await a.sync(); later(); await b.sync(); later(); await a.sync();
  const open = a.open();
  assert.equal(open.length, 1);
  const row = open[0];
  later(); a.change(store.settleClash({ key: row.key, table: row.tableName, rowKey: row.rowKey, group: row.groupName,
    keptValues: JSON.parse(row.keptValues), otherValues: JSON.parse(row.otherValues) }, 'other', clock));
  later(); await a.sync(); later(); await b.sync(); later(); await a.sync();
  for (const d of [a, b]) {
    assert.equal(title(d, task.key), 'Renew passport (form DS-82)', `device ${d.n} has the other version`);
    assert.deepEqual(d.open(), []);
    assert.equal(d.db.selectValue('SELECT Resolution FROM Conflicts'), 'other');
  }
  // The same new title on both, and a priority (not counted) changed on both: nothing.
  later(); a.change([...store.editTask(task.key, { title: 'Renew passports' }, clock), ...store.editTask(task.key, { priority: 3 }, clock)]);
  later(); b.change([...store.editTask(task.key, { title: 'Renew passports' }, clock), ...store.editTask(task.key, { priority: 1 }, clock)]);
  later(); await a.sync(); later(); await b.sync(); later(); await a.sync();
  for (const d of [a, b]) assert.deepEqual(d.open(), []);
  assert.equal(a.db.selectValue('SELECT count(*) FROM Conflicts'), 1, 'only the first clash');
  a.close(); b.close();
});

test('Keep both: a journal entry\'s other text becomes a draft for the same day; task notes keep both', async () => {
  clock = T0;
  const [a, b] = await pair();
  const entry = store.addJournalEntry({ body: 'Long day.', date: '2026-11-18', now: clock });
  const task = store.addTask({ title: 'Plan the trip', notes: 'Flights', now: clock });
  a.change([...entry.changes, ...task.changes]);
  await a.sync(); await b.sync();
  later(); a.change([...store.editJournalEntry(entry.key, { body: 'Long day. Finished the railing.' }), ...store.editTask(task.key, { notes: 'Flights: Tuesday' }, clock)]);
  later(); b.change([...store.editJournalEntry(entry.key, { body: 'Long day. Called Mom.' }), ...store.editTask(task.key, { notes: 'Flights, and a car' }, clock)]);
  later(); await a.sync(); later(); await b.sync(); later(); await a.sync();
  const open = a.open();
  assert.deepEqual(open.map((r) => r.tableName).sort(), ['JournalEntries', 'Tasks']);
  for (const row of open) {
    later(); a.change(store.settleClash({ key: row.key, table: row.tableName, rowKey: row.rowKey, group: row.groupName,
      keptValues: JSON.parse(row.keptValues), otherValues: JSON.parse(row.otherValues) }, 'both', clock, { date: row.entryDate }));
  }
  assert.deepEqual(a.db.selectValues("SELECT Body FROM JournalEntries WHERE EntryDate = '2026-11-18' ORDER BY Status, Body"),
    ['Long day. Finished the railing.', 'Long day. Called Mom.'], 'the other text is a draft beside it');
  assert.equal(a.db.selectValue("SELECT Status FROM JournalEntries WHERE Body = 'Long day. Finished the railing.'"), 'Draft');
  assert.equal(a.db.selectValue('SELECT Notes FROM Tasks WHERE Key = ?', [task.key]), 'Flights, and a car\n\nFlights: Tuesday');
  assert.deepEqual(a.open(), []);
  a.close(); b.close();
});

test('a file read again (a change applied before) and an older version\'s file (no header) make no clash; clashes older than 30 days aren\'t shown', async () => {
  clock = T0;
  const d = await syncDevice(0, { now });
  const task = store.addTask({ title: 'Mine', now: clock });
  d.change(task.changes);
  const other = 'bbbbbbbbbbbb';
  // Another device's earlier rename, applied, then this device renames after seeing it.
  const theirs = { h: `${(T0 + 1000).toString(36).padStart(9, '0')}00000${other}`, o: 'set', t: 'Tasks', k: task.key, v: { Title: 'Theirs' } };
  assert.equal(d.ops.applyLog(other, 1, [theirs], { first: 1, seen: {} }).applied, true);
  later(); d.change(store.editTask(task.key, { title: 'Mine again' }, clock));
  // The same change arrives again inside a longer file: applied before, so no clash.
  const next = { h: `${(T0 + 2000).toString(36).padStart(9, '0')}00000${other}`, o: 'set', t: 'Tasks', k: task.key, v: { Priority: 2 } };
  d.ops.applyLog(other, 2, [theirs, next], { first: 1, seen: {} });
  assert.equal(d.db.selectValue('SELECT count(*) FROM Conflicts'), 0);
  // An older version's file says nothing about what it had seen: no clash either.
  const old = { h: `${(T0 + 3000).toString(36).padStart(9, '0')}00000${other}`, o: 'set', t: 'Tasks', k: task.key, v: { Title: 'Old version' } };
  d.ops.applyLog(other, 3, [old], {});
  assert.equal(d.db.selectValue('SELECT count(*) FROM Conflicts'), 0);
  // A clash noticed 31 days ago isn't shown.
  later(); d.change(store.editTask(task.key, { title: 'Mine, later' }, clock));
  const late = { h: `${(T0 + 4000).toString(36).padStart(9, '0')}00000${other}`, o: 'set', t: 'Tasks', k: task.key, v: { Title: 'Theirs, late' } };
  d.ops.applyLog(other, 4, [late], { first: 4, seen: {} });
  assert.equal(d.db.selectValue('SELECT count(*) FROM Conflicts'), 1);
  assert.equal(/** @type {any[]} */ (d.ops.query('conflicts.open', { now: clock })).length, 1);
  assert.equal(/** @type {any[]} */ (d.ops.query('conflicts.open', { now: clock + 31 * 86_400_000 })).length, 0);
  d.close();
});
