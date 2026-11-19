// An import's ledger and Undo (R15 step 1): what an import made, and only that, goes to the
// Trash on Undo; rows that were here before, and changes made since, stay.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { syncDevice } from './testing.js';
import * as store from '../db/v2/store.js';

test('an import keeps what it made; Undo moves exactly that to the Trash, once; Recent imports lists it for 30 days', async () => {
  let clock = 1_800_000_000_000;
  const a = await syncDevice(0, { now: () => clock });
  const before = await store.followSource({ section: 'Articles', kind: 'Site', name: 'Here already', address: 'https://here.example/feed', format: 'RSS', now: clock });
  a.ops.change('first', before.changes);
  const again = await store.followSource({ section: 'Articles', kind: 'Site', name: 'Here already', address: 'https://here.example/feed', format: 'RSS', now: clock });
  const fresh = await store.followSource({ section: 'Articles', kind: 'Site', name: 'New one', address: 'https://new.example/feed', format: 'RSS', now: clock });
  const project = store.addProject({ name: 'Home', now: clock });
  const t1 = store.addTask({ title: 'Renew the passport', projectKey: project.key, now: clock });
  const t2 = store.addTask({ title: 'Plant the garlic', projectKey: project.key, status: 'Done', now: clock });
  const r = a.ops.importRun('import-1', { app: 'Todoist', what: '2 tasks in 1 project, 2 sources', file: 'todoist.zip', changes: [...again.changes, ...fresh.changes, ...project.changes, ...t1.changes, ...t2.changes] });
  assert.equal(r.applied, true);
  assert.equal(r.made, 4, 'the source that was here already isn\'t counted as made');
  const recent = a.ops.query('imports.recent', { now: clock });
  assert.deepEqual(recent.map((x) => [x.app, x.what, x.file]), [['Todoist', '2 tasks in 1 project, 2 sources', 'todoist.zip']]);
  assert.equal(a.ops.importRun('import-1', { app: 'Todoist', what: 'again', changes: t1.changes }).applied, false, 'a request sent twice applies once');

  clock += 60_000;
  a.ops.change('since', store.editTask(t1.key, { title: 'Renew the passport, soon' }, clock));
  const u = a.ops.importUndo('undo-1', recent[0].id);
  assert.equal(u.trashed, 4);
  const trashed = (t, k) => a.db.selectValue(`SELECT TrashedAt FROM ${t} WHERE Key = ?`, [k]);
  assert.ok(trashed('Tasks', t1.key) && trashed('Tasks', t2.key) && trashed('Projects', project.key) && trashed('Sources', fresh.key), 'what it made is in the Trash');
  assert.equal(trashed('Sources', before.key), null, 'what was here before stays');
  assert.equal(a.db.selectValue('SELECT Title FROM Tasks WHERE Key = ?', [t1.key]), 'Renew the passport, soon', 'and restoring brings back what you changed since');
  assert.equal(a.ops.importUndo('undo-2', recent[0].id).applied, false, 'once');
  assert.ok(a.ops.query('imports.recent', { now: clock })[0].undoneAt);
  assert.ok(a.db.selectValue("SELECT count(*) FROM Logs WHERE Code = 'import.undone'"));

  clock += 31 * 86_400_000;
  assert.deepEqual(a.ops.query('imports.recent', { now: clock }), [], 'gone after 30 days');
  a.close();
});
