// Field help travels behind the app. Taken out and put back, the tables must be the same.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { splitHelp, joinHelp, MINE } from '../app/core/fieldhelp.js';
const tables = () => JSON.parse(readFileSync(new URL('../data/tables.json', import.meta.url), 'utf8'));

test('every note comes back to its own field', () => {
  const t = tables(); const { slim, help } = splitHelp(t); assert.deepEqual(t, tables(), 'splitting changes nothing it was given');
  const left = slim.flatMap((x) => x.columns).filter((c) => c.note); assert.ok(left.length > 10 && left.every((c) => MINE.test(c.note)));
  joinHelp(slim, help); const sorted = (l) => l.map((x) => ({ ...x, columns: x.columns.map((c) => Object.fromEntries(Object.entries(c).sort())) })); assert.deepEqual(sorted(slim), sorted(t));
});
test('the notes are worth sending apart', () => { const { slim } = splitHelp(tables()); assert.ok(JSON.stringify(slim).length < JSON.stringify(tables()).length * 0.85); });
