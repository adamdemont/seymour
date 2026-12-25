// What people really type into Search and Add: the right place, or a plain "not sure" with a few choices. Never one confident wrong answer.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { Store, loadSample } from '../app/core/store.js'; import { starter } from '../app/core/empty.js'; import { guesses, saveGuess } from '../app/core/add.js';
import { findTools, tossUp } from '../app/core/find.js'; import { startHere } from '../app/core/goals.js'; import { dangerIn } from '../app/core/danger.js'; import { nearWord } from '../app/core/answers.js'; import { byMonth } from '../app/core/memories.js';
const at = (p) => new URL(`../${p}`, import.meta.url); const lines = (f) => readFileSync(new URL(f, import.meta.url), 'utf8').split('\n').filter((l) => l.includes(' | ') && !l.startsWith('#'));
const files = readdirSync(at('sample/')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(at(`sample/${f}`)))); const flat = files.flatMap((f) => Object.entries(f).filter(([n]) => n[0] !== '_').flatMap(([n, l]) => l.map((r) => [n, r])));
const library = () => { const T = JSON.parse(readFileSync(at('out/tables.json'))); const s = new Store(T); const o = {}; for (const [n, r] of starter(T, flat)) (o[n] ??= []).push({ ...r }); loadSample(s, [o], () => {}); return s; };
const mods = []; for (const f of readdirSync(at('app/modules/')).sort()) if (/^[A-L]\d\d\.js$/.test(f)) mods.push([f.slice(0, 3), (await import(at(`app/modules/${f}`))).default]);
const names = Object.fromEntries(Object.entries(JSON.parse(readFileSync(at('plan.json'))).mods).map(([c, m]) => [c, m.name])); const top = (q) => startHere(q, mods, { names });
const fits = (to, w) => (w.startsWith('x-') ? to === w : w.includes('/') ? to === `t-${w.replace('/', '--')}` : new RegExp(`^[mt]-${w}(--|$)`).test(to));

test('Search: the words people used have the right place in the first three', () => { const bad = []; for (const l of lines('typed-shared-search.txt')) { const [q, w] = l.split(' | '); const g = top(q); if (!g.some((x) => w.split(',').some((z) => fits(x.to, z.trim())))) bad.push(`${q} -> ${g.map((x) => x.to)}`); } assert.deepEqual(bad, []); });
test('Search: a weak match says so, and two near ones are a choice', () => {
  for (const q of ['purple monkey pajamas', 'the thing with the stuff on tuesdays', 'zebra crossing invoice', 'left handed smoke shifter', 'banana phone warranty song', 'my cousin says hi']) { const g = findTools(q, mods, { names }); assert.ok(!g.length || g[0].low || tossUp(g), `${q} -> ${g[0]?.to} ${g[0]?.n}`); }
  assert.ok(tossUp([{ n: 60 }, { n: 56 }])); assert.ok(!tossUp([{ n: 60 }, { n: 40 }])); assert.ok(!tossUp([{ n: 60 }]));
});
test('Search: a name nobody here has never turns into another word', () => { const s = library(); s.save('Notes', { Name: 'Ruin of the old barn', Content: 'x' }); s.save('People', { FirstName: 'John', LastName: 'Hart' }); assert.equal(nearWord(s, 'ruiz'), null); assert.equal(nearWord(s, 'jhon'), 'john'); });
test('danger: a hurt pet is for the vet, moldy bread for Poison Help, a pulled tooth for dental first aid', () => {
  const vet = { name: 'the vet', phone: '440-555-0100' }; for (const q of ['off leash dog attacked my dog', 'my dog was attacked by another dog', 'dog bit my cat', 'my cat got bit by a dog']) { const r = dangerIn(q, { vet }); assert.equal(r.call[0].label, 'Call the vet', q); assert.ok(!r.call.some((c) => c.to === 'tel:911'), q); }
  const none = dangerIn('off leash dog attacked my dog'); assert.equal(none.lead.to, 't-G05--emergency'); assert.deepEqual(none.call, []); assert.match(none.line, /emergency vet/);
  for (const q of ['toddler ate moldy bread', 'my son ate a crayon', 'baby licked shampoo']) assert.match(dangerIn(q).call[0].label, /Poison Help/, q);
  for (const q of ['tooth pulled bleeding wont stop', 'wisdom teeth out still bleeding']) { const r = dangerIn(q); assert.equal(r.lead.to, 't-F01--dental-emergency', q); assert.match(r.line, /911/); }
  for (const q of ['shirt has blood on it', 'can i cut the mold off cheese', 'kid ate all the plant based nuggets']) assert.equal(dangerIn(q), null, q);
});
test('Add: every line goes to the right table, with the right value', () => {
  const s = library(); const bad = []; for (const l of lines('typed-shared-add.txt')) { const [q, t, c = ''] = l.split(' |').map((x) => x.trim()); const g = guesses(s, q)[0]; const all = JSON.stringify([...(g?.many ?? [g?.preset]), ...(g?.needs ?? []).map((x) => x.preset), ...(g?.then ?? []).map((x) => x.preset)]); if (!t.split(',').includes(g?.table) || (c && !all.toLowerCase().includes(c.toLowerCase()))) bad.push(`${q} -> ${g?.table} ${all.slice(0, 140)}`); }
  assert.deepEqual(bad, []);
});
test('Add: a whole sentence is never the payee', () => { const s = library(); for (const q of ['paid 60 for parking', 'dropped 200 on new shoes', 'gave my brother 40 dollars for gas', 'electric bill was 143 this month', 'tipped the hairdresser 15', 'spent 30 on school pictures']) { const g = guesses(s, q)[0]; assert.equal(g.table, 'Transactions', q); assert.ok(!g.preset.PayeeName || g.preset.PayeeName.split(' ').length < 4, `${q}: ${g.preset.PayeeName}`); } assert.equal(guesses(s, 'spent 23.50 at walgreens')[0].preset.PayeeName.toLowerCase(), 'walgreens'); });
test('Add: a daily medicine has times, so it is due today', () => { const s = library(); const g = guesses(s, 'lisinopril 10 mg every morning')[0]; saveGuess(s, g); assert.equal(s.all('PersonMedications').length, 1); assert.equal(s.all('MedicationSchedules').length, 1); });
test('Add: "tomorrow" is a date and not part of the name', () => { const s = library(); const g = guesses(s, 'buy blue paint tomorrow'); assert.equal(g[0].table, 'Tasks'); assert.ok(g[0].preset.DueDate); for (const x of g.slice(0, 2)) assert.ok(!/tomorrow/i.test(x.preset.Name ?? x.preset.Text), JSON.stringify(x.preset)); });
test('Year in review: an untouched library has nothing in it', () => { assert.equal(Object.keys(byMonth(library(), new Date().getFullYear())).length, 0); });
