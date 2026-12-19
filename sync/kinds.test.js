import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kindOf, knownKinds } from './kinds.js';

test('each change has its kind: tasks, journal, settings, your reading; the rest always syncs', () => {
  assert.equal(kindOf({ o: 'put', t: 'Tasks' }), 'tasks');
  assert.equal(kindOf({ o: 'set', t: 'ProjectOptions' }), 'tasks');
  assert.equal(kindOf({ o: 'put', t: 'JournalEntries' }), 'journal');
  assert.equal(kindOf({ o: 'set', t: 'JournalLinks' }), 'journal');
  assert.equal(kindOf({ o: 'set', t: 'Settings' }), 'settings');
  assert.equal(kindOf({ o: 'put', t: 'UpNext' }), 'reading');
  assert.equal(kindOf({ o: 'set', t: 'Posts', v: { ReadAt: 5 } }), 'reading');
  assert.equal(kindOf({ o: 'set', t: 'Posts', v: { Progress: 30, ProgressAt: 9 } }), 'reading');
  assert.equal(kindOf({ o: 'set', t: 'Posts', v: { ReadAt: 5, TrashedAt: 6 } }), null, 'a change that\'s partly something else syncs');
  assert.equal(kindOf({ o: 'put', t: 'Posts', v: { Name: 'x' } }), null);
  assert.equal(kindOf({ o: 'set', t: 'Feeds', v: { Name: 'x' } }), null);
  assert.equal(kindOf({ o: 'del', t: 'Highlights' }), null);
});

test('only the kinds this version knows', () => {
  assert.deepEqual(knownKinds(['journal', 'nonsense', 'tasks', 'journal']), ['tasks', 'journal']);
  assert.deepEqual(knownKinds(null), []);
});

test('reproductive health: the cycle log, and rows a reproductive tab keeps on a shared table, by the row\'s tab', () => {
  assert.equal(kindOf({ o: 'put', t: 'CycleLog' }), 'reproductive');
  assert.equal(kindOf({ o: 'put', t: 'Appointments', v: { RowTab: 'health.reproductive.screenings' } }), 'reproductive');
  assert.equal(kindOf({ o: 'set', t: 'PersonMedications', v: { Dosage: '1' } }, 'health.reproductive.contraception'), 'reproductive', 'a later change, by the tab the device has for the row');
  assert.equal(kindOf({ o: 'set', t: 'Appointments', v: { Status: 'Done' } }, 'health.vision.exams'), 'journal');
  assert.equal(kindOf({ o: 'set', t: 'Appointments', v: { Status: 'Done' } }, null), 'journal');
});
