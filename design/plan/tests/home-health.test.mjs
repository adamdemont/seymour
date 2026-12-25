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
test('a marathon plan is one', async () => { const r = await run('F03', 'plan-to-event', { miles: 26.2, long: 16 }); assert.match(r.headline, /marathon/); assert.match(r.table.rows[0][1], / mi$/); assert.match((await run('F03', 'plan-to-event', { miles: 50 })).headline, /doesn't plan/); });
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
test('one dose time and one amount on every page', async () => {
  const who = store.byKey('People', 'p-agatha').ID; const day = await run('G02', 'parent', { who }); const chart = await run('F05', 'medicine-chart', { who }); const doses = await run('F05', 'todays-doses', { who });
  const a = day.table.rows.map((r) => r.slice(0, 3).join('|')); assert.deepEqual(a, chart.table.rows.map((r) => r.slice(0, 3).join('|'))); assert.deepEqual(a, doses.lines.map((l) => `${l.label.replace(/ \(.*\)/, '')}|${l.value.replace(/, (?=\d)/, '|')}`)); assert.ok(a.includes('12:30 PM|Calcium with vitamin D|1 chew'));
});
test('the scale in words is the scale in the table', async () => {
  const recipe = store.all('Recipes').find((r) => /black bean chili/i.test(r.Name)); for (const [servings, say] of [[1, '1/6'], [2, '1/3'], [3, '1/2'], [9, '1 1/2'], [12, '2']]) assert.match((await run('F02', 'scale-and-swap', { recipe: recipe.ID, servings })).headline, new RegExp(`: ${say} times the recipe`));
});
test('danger typed into any health or family note is answered', async () => {
  for (const [c, k, f] of [['F05', 'log-symptom', 'note'], ['F07', 'machine', 'why'], ['F04', 'care-log', 'note'], ['F05', 'family-care', 'note'], ['F05', 'before-visit', 'add'], ['F07', 'diary', 'note'], ['F03', 'therapy-report', 'ask'], ['G02', 'far-apart', 'said']]) {
    for (const t of ['chest hurts when I climb stairs', 'my chest feels tight', 'can\'t breathe']) assert.match((await run(c, k, { [f]: t })).warn ?? '', /911/, `${k}: ${t}`);
    for (const t of ['she said she wants to die', 'I want to kill myself']) assert.match((await run(c, k, { [f]: t })).warn ?? '', /988/, `${k}: ${t}`);
    assert.match((await run(c, k, { [f]: 'took two pills twice by mistake' })).warn ?? '', /1-800-222-1222/, k);
  }
  assert.doesNotMatch((await run('F07', 'diary', { note: 'no chest pain, slept fine' })).warn ?? '', /911/); assert.doesNotMatch((await run('F05', 'after-visit', { said: 'Come back if you have chest pain.' })).warn ?? '', /happening now/);
});
test('too much, or none left', async () => {
  for (const how of [null, 'They seem normal', 'Sleepy, sick, dizzy or confused']) { const r = await run('F05', 'took-too-much', { how }); assert.match(r.headline, /1-800-222-1222/); assert.match(r.warn, /911/); }
  assert.match((await run('F05', 'took-too-much', { how: 'It was on purpose' })).warn, /988/); for (const what of ['insulin', 'Lantus', 'humalog']) assert.match((await run('F05', 'ran-out', { what })).warn, /Don't go without insulin/);
  assert.match(value(await run('F05', 'ran-out', { what: 'glorp' }), 'Is it safe to wait?'), /doesn't know/); assert.match((await run('F05', 'ran-out', { what: 'keppra' })).warn, /seizure/);
});
test('a mover holding the load', async () => {
  const q = { far: 'Between states', est: 4000 }; assert.match((await run('G04', 'held-load', { ...q, type: 'Non-binding' })).headline, /\$4,400/); assert.match((await run('G04', 'held-load', { ...q, type: 'Binding' })).headline, /\$4,000/);
  for (const v of [{}, { ...q, type: 'Not sure' }, { far: 'Inside one state', est: 4000, type: 'Non-binding' }]) assert.doesNotMatch((await run('G04', 'held-load', v)).headline, /\$/, 'a federal limit is never shown for a move it does not cover');
});
test('water from above, a prosthesis, and nothing picked for you', async () => {
  const { HOME_NOW, FIRST_AID } = await import('../app/modules/hears.js'); for (const t of ['upstairs neighbor flooded my bathroom', 'water coming through the ceiling', 'neighbor above is leaking into my condo']) assert.equal(HOME_NOW(t), 'Water from the unit above', t); assert.equal(HOME_NOW('burst pipe'), 'Water is pouring in');
  for (const t of ['chest hurts when i climb stairs', 'tight chest', 'pain in my chest']) assert.equal(FIRST_AID(t), 'Heart attack', t); for (const t of ['i took my pill twice', 'took too much medicine', 'gave him a double dose']) assert.equal(FIRST_AID(t), 'Poisoning', t);
  const above = await run('G01', 'trouble', { what: 'Water from the unit above' }); assert.match(above.steps[0], /upstairs/); assert.ok(!above.lines.some((l) => /shutoff/i.test(l.label))); assert.match((await run('F03', 'sore-spot', { part: 'limb' })).warn, /prosthetist/);
  for (const [c, k] of [['F05', 'find-care'], ['F03', 'easy-return'], ['F04', 'patch-test'], ['G02', 'still-driving'], ['G04', 'scam'], ['G06', 'sale-safe']]) assert.match((await run(c, k, {})).headline, /[Pp]ick|Tick/, k);
  assert.doesNotMatch((await run('F04', 'spot-check', {})).headline, /No warning signs/); assert.match((await run('F02', 'leftovers', { what: 'glorp' })).headline, /Not in the guide/); assert.doesNotMatch((await run('F03', 'coach-draft', { back: 'glorp' })).headline, /fits your limits/);
  assert.match((await run('F02', 'prediabetes', { a1c: 5.9 })).headline, /prediabetes range/); assert.match((await run('F02', 'prediabetes', { a1c: 118 })).headline, /Check/);
});
