// Moving from the live app to this one: its own files, written by its own code, come in whole.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { Store } from '../app/core/store.js'; import { readText, guessTable, lineUp, bringIn, rowFrom } from '../app/core/importer.js'; import { asDay } from '../app/core/dates.js'; import { tasksCsv } from '../../core/task-io.js';
const tables = JSON.parse(readFileSync(new URL('../data/tables.json', import.meta.url)));

test('tasks keep their names, days, projects and whether they are finished', () => {
  const s = new Store(structuredClone(tables)); const done = Date.parse('2026-12-20T15:00:00Z');
  const text = tasksCsv([{ key: 'a', title: 'Renew the library card', status: 'Open', dueAt: Date.parse('2027-01-20T17:00:00Z'), priority: 4, project: 'House', notes: 'Bring ID' }, { key: 'b', title: 'Call the roofer', status: 'Done', project: 'House', completedAt: done }]);
  const { head, data } = readText(text, null); const table = guessTable(head); assert.equal(table, 'Tasks'); const map = lineUp(s, table, head, (t, n) => n, null, data); const r = bringIn(s, { table, map, head, data, fileName: 'tasks.csv' });
  assert.equal(r.added, 2); assert.deepEqual(r.skipped, []); const [a, b] = s.all('Tasks');
  assert.equal(a.Name, 'Renew the library card'); assert.equal(asDay(a.DueDate), '2027-01-20'); assert.equal(a.Priority, 'High'); assert.equal(a.Description, 'Bring ID'); assert.equal(a.Status, 'Not started');
  assert.equal(b.Status, 'Completed', 'a finished task never comes back as one to do'); assert.equal(asDay(b.CompletedAt), asDay(done)); assert.equal(s.all('Projects').length, 1); assert.equal(a.ProjectID, b.ProjectID);
  s.undo(); assert.equal(s.all('Tasks').length + s.all('Projects').length, 0, 'one undo takes it all out');
});

test('other apps\' words for how far along a task is', () => {
  const s = new Store(structuredClone(tables)); const word = (v) => rowFrom(s, 'Tasks', { 0: 'Status' }, [v]).Status;
  assert.deepEqual(['Done', 'Dropped', 'Cancel' + 'led', 'Doing', 'Waiting', 'completed'].map(word), ['Completed', 'Canceled', 'Canceled', 'In progress', 'On hold', 'Completed']); assert.equal(word('Open'), undefined);
});
