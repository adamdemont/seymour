// Everyday words typed into the Home and Health tools: an unknown food is never zero, a time nobody can read is never swapped for an old one, a warning sign has no end date.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { Store, loadSample } from '../app/core/store.js'; import { runTool, toolFields } from '../app/core/query.js'; import { check } from '../app/modules/food.js';
const json = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url))); const store = new Store(json('out/tables.json')); loadSample(store, readdirSync(new URL('../sample/', import.meta.url)).filter((f) => f.endsWith('.json')).map((f) => json(`sample/${f}`)), () => {});
const run = async (code, key, typed) => { const m = (await import(`../app/modules/${code}.js`)).default; const t = m.tools.find((x) => x.key === key); return runTool(store, t, { ...Object.fromEntries(toolFields(store, t).map((f) => [f.key, f.default])), ...typed }); };
const value = (r, label) => r.lines?.find((l) => l.label === label)?.value;

test('a food nobody knows is not zero', async () => {
  for (const text of ['spaghetti', 'peanut butter sandwich', 'blob bread']) { const r = await run('F02', 'log-it', { text }); assert.equal(r.headline, 'Not counted yet', text); assert.equal(value(r, 'Carbohydrate'), undefined); }
  assert.match((await run('F02', 'log-it', { text: 'Chili, cornbread and a glass of milk' })).headline, /^At least 122 calories. 2 foods not counted/);
  assert.match((await run('F02', 'log-it', { text: 'lemongrass tofu' })).headline, /^At least /, 'a recipe with parts nobody has numbers for');
});
test('discharge instructions', async () => {
  const r = await run('F05', 'after-visit', { said: 'Call if you gain 3 pounds in a day. See the cardiologist in 7 days. See Dr. Smith in 2 weeks. Take furosemide 40 mg.' }); const sign = r.save.rows.find((x) => x.table === 'VisitInstructions' && x.set.InstructionType === 'Call if');
  assert.equal(sign.set.DueDate, null); assert.match(value(r, 'See the cardiologist in 7 days'), /^Visit to book/); assert.equal(value(r, 'See Dr Smith in 2 weeks'), 'Visit to book with Dr. Smith'); assert.match(value(r, 'Take furosemide 40 mg'), /not on the list/);
});
test('times typed the everyday way', async () => {
  assert.match((await run('F07', 'bedtime', { by: '8am' })).headline, /^Lights out/); assert.match((await run('F07', 'bedtime', { by: 'whenever' })).headline, /isn't a time I can read/); assert.match((await run('F07', 'body-clock', { from: '11pm', to: '9' })).headline, /AM or PM/);
  assert.match((await run('F06', 'worry-time', { text: 'I want to die', at: 'whenever' })).warn, /988/, 'help comes before a time that can\'t be read');
});
test('food allergies', () => {
  const newt = store.byKey('People', 'p-newt').ID; const top = (text) => check(store, newt, { text })[0]?.level ?? 0;
  assert.equal(top('no peanuts added, peanut oil'), 3); assert.equal(top('may contain nuts'), 2); assert.equal(top('peanut-free cookies'), 0);
});
test('a marathon plan is one', async () => { const r = await run('F03', 'plan-to-event', { miles: 26.2, long: 16 }); assert.match(r.headline, /marathon/); assert.match(r.table.rows[0][1], /mi easy/); assert.match((await run('F03', 'plan-to-event', { miles: 50 })).headline, /doesn't plan/); });
test('allergens under other names, in dishes and on labels', async () => {
  const newt = store.byKey('People', 'p-newt').ID; const top = (text) => check(store, newt, { text })[0]?.level ?? 0;
  for (const t of ['groundnut oil', 'peanutbutter', 'monkey nuts', 'arachis oil', 'May contain peanuts', 'cannot guarantee peanut free']) assert.equal(top(t), 3, t);
  for (const t of ['chicken satay', 'pad thai']) assert.ok(top(t) >= 1, t);
  for (const text of ['carrots', 'glorp stew', 'chicken satay']) { const r = await run('F02', 'check-a-dish', { text }); assert.doesNotMatch(r.headline, /^No match|safe|fine|^Yes/i, text); }
});
test('an emergency never opens on someone else\'s answer', async () => {
  for (const [c, k, f] of [['G01', 'trouble'], ['F01', 'dental-emergency'], ['G06', 'roadside'], ['G06', 'light'], ['F05', 'first-aid'], ['F05', 'can-i-take-another']]) { const r = await run(c, k, {}); assert.match(r.headline, /[Pp]ick/, `${c} ${k}`); }
  const { TOOTH_NOW, HOME_NOW } = await import('../app/modules/hears.js'); assert.match(TOOTH_NOW('chipped tooth'), /chipped/i); assert.ok(HOME_NOW('i smell gas'));
});
test('pet poison by any spelling', async () => {
  for (const what of ['choclate', 'chocolate chip cookie', 'sugarfree gum', 'ibuprophen', 'raisins']) assert.match((await run('G05', 'safe', { what })).headline, /deadly|can be|never|not safe|harm|bad/i, what);
  assert.match((await run('G05', 'safe', { what: 'fern' })).headline, /^Unknown/);
});
test('medicine families and impossible readings', async () => {
  const rowan = store.byKey('People', 'p-rowan').ID; const agatha = store.byKey('People', 'p-agatha').ID;
  assert.match((await run('F05', 'add-a-medicine', { name: 'Bactrim', who: rowan })).warn, /Stop and ask/); assert.match((await run('F05', 'add-a-medicine', { name: 'Percocet', who: agatha })).warn, /Stop and ask/);
  assert.match(value(await run('F05', 'add-a-medicine', { name: 'ibuprofin' }), 'Did you mean'), /Ibuprofen/); assert.match((await run('F05', 'add-a-medicine', { name: 'Tylenol' })).text, /may start Tylenol/);
  assert.match((await run('F05', 'readings', { a: 1200, b: 80 })).headline, /Check those/); assert.match((await run('F05', 'log-symptom', { note: 'chest pain' })).warn, /911/);
  assert.equal((await run('F05', 'after-visit', { said: 'stop taking lisinopril, start metformin, come back if fever' })).lines.length >= 3, true);
});
test('a race plan tapers, and says when there is not enough time', async () => {
  const r = await run('F03', 'plan-to-event', { miles: 26.2, long: 16 }); assert.match(JSON.stringify(r), /taper|easier|rest/i);
  assert.match((await run('F03', 'plan-to-event', { miles: 26.2, long: 3 })).headline, /Not enough time/);
});
