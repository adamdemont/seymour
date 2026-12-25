// Rows, forms, Add and Search: what a person sees first, and what never gets in the way.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
process.env.TZ ??= 'America/New_York';
import { clock } from '../app/core/dates.js'; import { Store, loadSample } from '../app/core/store.js'; import { starter } from '../app/core/starter.js';
import { guesses, saveGuess } from '../app/core/add.js'; import { medical, readyMade } from '../app/core/yours.js'; import { getting } from '../app/ui/live.js'; import { helpOf, makeOne } from '../app/ui/record.js';
const dir = new URL('../', import.meta.url); const json = (p) => JSON.parse(readFileSync(new URL(p, dir))); clock.now = () => new Date(2026, 11, 25, 10, 0).getTime();
const files = readdirSync(new URL('sample/', dir)).filter((f) => f.endsWith('.json')).map((f) => json(`sample/${f}`)); const tables = () => json('data/tables.json');
const family = () => { const s = new Store(tables()); loadSample(s, files, () => {}); return s; };
const fresh = () => { const s = new Store(tables()); const f = {}; for (const [n, r] of starter(tables(), files.flatMap((x) => Object.entries(x).filter(([, l]) => Array.isArray(l)).flatMap(([n, l]) => l.map((r) => [n, r]))))) (f[n] ??= []).push(r); loadSample(s, [f], () => {}); for (const t of s.tables.keys()) { const d = s.data.get(t); if (d && 'next' in d) d.next = Math.max(d.next, 100001); } return s; };

test('Add drops the words that only ask for a reminder', () => {
  const s = fresh(); for (const [q, name] of [['Remind me to call the bank', 'Call the bank'], ['I need to buy stamps', /buy stamps/i]]) { const g = guesses(s, q)[0]; assert.equal(g.table === 'Tasks' || g.table === 'ListItems', true, q); const t = g.preset.Name ?? g.preset.Text ?? g.many?.[0]?.Text; if (typeof name === 'string') assert.equal(t, name); else assert.match(String(t), name.source === 'buy stamps' ? /stamps/i : name); }
});
test('"add a car" opens the short vehicle form and saves nothing by itself', () => { const g = guesses(fresh(), 'add a car')[0]; assert.deepEqual([g.table, g.form, g.ask, g.preset], ['Vehicles', true, true, {}]); });
test('a bill without a day asks which day, and one with a day does not', () => {
  const s = fresh(); const g = guesses(s, 'electric bill 80 dollars')[0]; assert.equal(g.table, 'RecurringTransactions'); assert.equal(g.preset.Amount, -80); assert.equal(g.asks.label, 'What day is it due?');
  assert.ok(!guesses(s, 'rent is 1100 due the 1st')[0].asks);
});
test('a doctor with a number becomes a doctor, and nobody else\'s number changes', () => {
  const s = family(); const was = JSON.stringify(s.all('Establishments').map((r) => r.Phone)); const g = guesses(s, 'Dr. Patel 607-555-0142')[0]; assert.equal(g.table, 'PatientDoctors'); saveGuess(s, g);
  const p = s.all('People').find((r) => r.LastName === 'Patel' && s.where('PersonPhones', { PersonID: r.ID }).some((x) => /607.*555.*0142/.test(x.Phone))); assert.ok(p, 'the number is on the doctor'); assert.ok(s.where('Doctors', { PersonID: p.ID }).length); assert.equal(JSON.stringify(s.all('Establishments').map((r) => r.Phone)), was); s.undo(); assert.ok(!s.all('PersonPhones').some((x) => /607.*555.*0142/.test(x.Phone)), 'one undo takes it all back');
});
test('search counts only your own records as yours', () => {
  const s = fresh(); const t = (n) => s.t(n); for (const n of ['Templates', 'JournalPrompts', 'TaskTemplates']) { const r = s.all(n)[0]; assert.ok(r, n); assert.equal(readyMade(t(n), r), true, n); }
  for (const n of ['People', 'Calendars']) assert.equal(readyMade(t(n), s.all(n)[0]), false, n); assert.equal(readyMade(t('Rules'), { ID: 100004, Name: 'Mine' }), false, 'a rule you added is yours');
});
test('"doctor" finds medical people and places, whatever they are called', () => {
  const s = family(); const l = medical(s, 'doctor'); const kinds = new Set(l.map((r) => r.EntityType)); assert.ok(kinds.has('Doctors') && kinds.has('Establishments')); assert.ok(l.some((r) => !/doctor/i.test(r.Title)));
  assert.ok(medical(s, 'my dentist').length); assert.ok(medical(s, 'vet').every((r) => s.byKey(r.EntityType, r.EntityKey).EstablishmentType === 'Vet clinic')); assert.deepEqual(medical(s, 'doctor strange'), []); assert.deepEqual(medical(fresh(), 'doctor'), []);
});
test('help says something or stays out', () => { assert.equal(helpOf('Empty = you.'), 'Leave it empty if it is you.'); assert.equal(helpOf('The day it starts.'), null); assert.equal(helpOf('e.g. Honda Civic'), null); assert.equal(helpOf(null), null); });
test('a person or doctor named in a form is added without a second form', () => { const s = fresh(); const d = makeOne(s, 'Doctors', 'Rosa Bloom'); assert.match(s.title('Doctors', d), /Rosa Bloom/); s.undo(); assert.equal(s.all('Doctors').length, 0); assert.equal(s.all('People').filter((p) => p.LastName === 'Bloom').length, 0); });
test('waiting names what is on its way', () => { assert.equal(getting([{ id: 'forecast', name: 'Forecast' }], null), 'Getting your forecast...'); assert.equal(getting([{ id: 'x', name: 'Tides' }], null), 'Getting tides...'); assert.equal(getting([{ id: 'nfl', name: 'NFL games' }], 5), 'Checking again...'); });
