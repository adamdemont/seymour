// The shell's later fixes: what counts as money, plain names, finishing a repeating task, locks, search and private words.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { Store } from '../app/core/store.js'; import { moneyColumn, plainText } from '../app/core/registry.js'; import { oneOf, aOne } from '../app/core/names.js'; import { finishTask, reopenTask, watchDates } from '../app/core/reminders.js'; import { today, addTo, dayOf } from '../app/core/dates.js';
const tables = JSON.parse(readFileSync(new URL('../data/tables.json', import.meta.url)));
const make = () => { const s = new Store(structuredClone(tables)); watchDates(s); s.save('People', { FirstName: 'Ellen', IsMe: true }); return s; };
test('counts and scores are not money, prices are', () => {
  const by = new Map(tables.map((t) => [t.name, t])); const is = (t, c, row) => !!moneyColumn(by.get(t), by.get(t).columns.find((x) => x.name === c), row);
  assert.equal(is('HabitTaps', 'Amount'), false);
  for (const c of ['CurrentValue', 'TargetValue', 'StartValue']) { assert.equal(is('Goals', c), false); assert.equal(is('Goals', c, { Unit: 'dollars' }), true); }
  assert.equal(is('GoalCheckIns', 'Value'), false); let after = 0;
  for (const t of tables) for (const c of t.columns) if (/^PriceAfter\w+/.test(c.name) && /^DECIMAL/.test(c.type)) { after++; assert.equal(!!moneyColumn(t, c), true, `${t.name}.${c.name}`); }
  assert.ok(after > 0);
});
test('one of a list reads like a person wrote it', () => { assert.equal(oneOf('Species'), 'species'); assert.match(aOne('EventAttendance') ?? '', /^an? /); assert.equal(oneOf('Tasks'), 'task'); });
test('finishing a repeating task logs it and moves it on, and Undo takes both back', () => {
  const s = make(); const t = s.save('Tasks', { Name: 'Trash out', DueDate: today(), RecurrenceRule: 'FREQ=WEEKLY' }); const was = dayOf('Tasks', t, 'DueDate');
  finishTask(s, t); assert.equal(s.all('TaskCompletions').length, 1); assert.equal(dayOf('Tasks', s.get('Tasks', t.ID), 'DueDate'), addTo(was, 7, 'day'));
  s.undo(); assert.equal(s.all('TaskCompletions').length, 0); assert.equal(dayOf('Tasks', s.get('Tasks', t.ID), 'DueDate'), was);
});
test('a one-time task opens again', () => { const s = make(); const t = s.save('Tasks', { Name: 'Call the bank' }); finishTask(s, t); assert.ok(s.get('Tasks', t.ID).CompletedAt); reopenTask(s, s.get('Tasks', t.ID)); assert.equal(s.get('Tasks', t.ID).CompletedAt, null); });
test('search leaves out hidden and locked records', () => {
  const s = make(); const hits = () => s.find('zanzibar').filter((h) => h.EntityType === 'Tasks').length; const n = s.save('Tasks', { Name: 'Zanzibar tickets' }); assert.equal(hits(), 1);
  const m = s.save('RecordMarks', { EntityType: 'Tasks', EntityKey: n.Key, IsHiddenFromSearch: true }); assert.equal(hits(), 0);
  s.save('RecordMarks', { IsHiddenFromSearch: false, IsLocked: true }, { id: m.ID }); assert.equal(hits(), 0);
  s.hideLocked = true; assert.equal(s.title('Tasks', n), 'A locked record'); s.opened = { [`Tasks|${n.Key}`]: Date.now() + 6e4 }; assert.equal(s.title('Tasks', n), 'Zanzibar tickets'); assert.equal(hits(), 1);
});
test('private words never show', () => assert.equal(plainText('Code is {{private:gate}}.'), 'Code is [private].'));

test('everyday words find a tool, and a near-miss word does not', async () => {
  const { toolsFor } = await import('../app/core/goals.js'); const G06 = (await import('../app/modules/G06.js')).default; const F07 = (await import('../app/modules/F07.js')).default; const mods = [['G06', G06], ['F07', F07]];
  assert.ok(toolsFor('flat tire', mods).some((t) => t.code === 'G06')); assert.ok(!toolsFor('tires', mods).some((t) => t.code === 'F07')); assert.deepEqual(toolsFor('the and', mods), []);
});
