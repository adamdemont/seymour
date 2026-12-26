// The calm screens: tables on phones, recalls once, things without a day, official words, counts, and help written for a person.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { today, addTo } from '../app/core/dates.js'; import { Store } from '../app/core/store.js'; import { alerts, undated, forHome } from '../app/core/reminders.js'; import { billsUndated, watchBills } from '../app/core/bills.js';
import { plainCase, nameCase, recalled } from '../app/core/official.js'; import { partOf, moduleOf, wholeName } from '../app/core/kinds.js'; import { sayCounts } from '../app/core/rules.js'; import { str, asIs } from '../app/live/keep.js';
const { helpOf } = await import('../app/ui/record.js'); const { stacks } = await import('../app/ui/module.js');
const dir = new URL('../', import.meta.url); const tables = JSON.parse(readFileSync(new URL('data/tables.json', dir))); const lib = () => new Store(tables);

test('official capitals become ordinary letters; codes and brands stay', () => {
  assert.equal(plainCase('STEERING:LINKAGES'), 'Steering, linkages'); assert.equal(nameCase('ACME FAMILY CLINIC'), 'Acme Family Clinic'); assert.equal(plainCase('It may loosen.'), 'It may loosen.');
  for (const x of ['BMW', 'IKEA', 'USW00000001', 'iPhone']) { assert.equal(plainCase(x), x); assert.equal(nameCase(x), x); }
  assert.equal(recalled('STEERING:LINKAGES'), 'steering, linkages'); assert.equal(str('BINGHAMTON WATER WORKS'), 'Binghamton Water Works'); assert.equal(asIs('FREQ=WEEKLY;COUNT=4'), 'FREQ=WEEKLY;COUNT=4');
});
test('a recall shows once until it is seen or fixed, and several on one thing are one line', () => {
  const s = lib(); const car = s.save('Vehicles', { Nickname: 'Ecto', Status: 'Active' }); const add = (c) => { const r = s.save('Recalls', { RecallKind: 'Vehicle', Component: c, Summary: 'It may loosen.' }); return s.save('RecallMatches', { RecallID: r.ID, EntityType: 'Vehicles', EntityKey: car.Key, MatchedOn: 'Model', Confidence: 'Likely', Status: 'New' }); };
  const a = add('STEERING'); let l = alerts(s); assert.equal(l.length, 1); assert.equal(l[0].title, 'Recall: steering, Ecto'); assert.equal(forHome(s, { limit: 8 }).alerts.length, 1);
  const b = add('BRAKES'); l = alerts(s); assert.equal(l.length, 1); assert.equal(l[0].title, '2 recalls: Ecto'); assert.equal(l[0].rows.length, 2);
  s.save('RecallMatches', { Status: 'Fixed' }, { id: a.ID }); assert.equal(alerts(s)[0].title, 'Recall: brakes, Ecto'); s.save('RecordMarks', { EntityType: 'RecallMatches', EntityKey: b.Key, NoReminders: 1 }); assert.equal(alerts(s).length, 0);
});
test('a bill or a task without a day waits to be given one, and the day makes it due', () => {
  const s = lib(); watchBills(s); const bill = s.save('RecurringTransactions', { PayeeName: 'Internet', Amount: -60, Frequency: 'Monthly', RecurringType: 'Bill' }); s.save('RecurringTransactions', { PayeeName: 'Work', Amount: 900, Frequency: 'Monthly', RecurringType: 'Paycheck' }); s.save('RecurringTransactions', { PayeeName: 'Dog sitter', Frequency: 'Irregular', RecurringType: 'Bill' }); s.save('Tasks', { Name: 'Return the ladder' });
  assert.deepEqual(billsUndated(s).map((r) => r.PayeeName), ['Internet']); assert.deepEqual(undated(s).map((r) => r.Name), ['Return the ladder']);
  const day = addTo(today(), 3, 'day'); s.save('RecurringTransactions', { NextDueDate: day }, { id: bill.ID }); assert.equal(billsUndated(s).length, 0); assert.deepEqual(s.where('ExpectedPayments', { RecurringTransactionID: bill.ID }).map((x) => x.DueDate), [day]);
});
test('a shared list opened from a module shows that module\'s kinds', () => {
  assert.equal(partOf('Works', 'C04').name, 'Movies'); assert.equal(partOf('Works', 'C04').add.WorkType, 'Movie'); assert.equal(partOf('Tasks', 'C04'), null); assert.equal(wholeName('Works'), 'All titles');
  const s = lib(); assert.equal(moduleOf(s, 'Works', { WorkType: 'Book' }), 'C03'); const kinds = tables.find((t) => t.name === 'Works').columns.find((c) => c.name === 'WorkType').options; for (const c of ['C01', 'C03', 'C04', 'C05', 'C06', 'C07', 'C09', 'C10', 'C11']) for (const k of partOf('Works', c).where[0][2]) assert.ok(kinds.includes(k), k);
});
test('a question never counts nothing, and one of a thing is one', () => {
  const c = (o) => ({ row: {}, vars: Object.fromEntries(Object.entries(o).map(([k, n]) => [k, { table: null, row: { count: n } }])) }); const ask = 'Plan care for {a.count} pets, {b.count} plants and your mail?';
  assert.equal(sayCounts(c({ a: 0, b: 0 }), ask), 'Plan care for your mail?'); assert.equal(sayCounts(c({ a: 1, b: 0 }), ask), 'Plan care for 1 pet and your mail?'); assert.equal(sayCounts(c({ a: 2, b: 3 }), ask), 'Plan care for 2 pets, 3 plants and your mail?');
  assert.equal(sayCounts(c({ a: 0 }), 'Change that password first; {a.count} other accounts use the same email.'), 'Change that password first.');
});
test('the help under a field is for the person filling it in, not about the tables', () => {
  const bad = []; for (const t of tables) if (!t.meta.reference) for (const n of t.meta.basic ?? []) { const c = t.columns.find((x) => x.name === n); if (/places key|adamdemont|\bJSON\b|app's own user|carries the reminder|\bRooms rows\b|\bOrganizations row\b|Kept for speed|\bIDs? column\b/.test(helpOf(c?.note) ?? '')) bad.push(`${t.name}.${n}: ${helpOf(c.note)}`); } assert.deepEqual(bad, []);
});
test('nothing on screen says what each line holds in a sentence of its own', () => { for (const f of readdirSync(new URL('app/ui/', dir))) assert.ok(!/On each line:/.test(readFileSync(new URL(`app/ui/${f}`, dir), 'utf8')), f); });
test('a wide table is a labeled list on a phone, and a small one stays a table', () => {
  assert.ok(stacks({ cols: ['What', 'Who', 'When', 'Cost'], rows: [] })); assert.ok(stacks({ cols: ['Step', 'What to do', 'Done'], rows: [['1', 'Call the office and ask for the form', 'No']] })); assert.ok(!stacks({ cols: ['Day', 'High', 'Low'], rows: [['Mon', 40, 21]] })); assert.ok(!stacks({ cols: ['Year', 'Cost'], rows: [['2026', '$40']] }));
});
