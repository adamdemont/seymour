// Everyday words typed into the Home and Health tools: an unknown food is never zero, a time nobody can read is never swapped for an old one, a warning sign has no end date.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { Store, loadSample } from '../app/core/store.js'; import { runTool, toolFields } from '../app/core/query.js'; import { check } from '../app/modules/food.js';
const json = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url))); const store = new Store(json('data/tables.json')); loadSample(store, readdirSync(new URL('../sample/', import.meta.url)).filter((f) => f.endsWith('.json')).map((f) => json(`sample/${f}`)), () => {});
const run = async (code, key, typed) => { const m = (await import(`../app/modules/${code}.js`)).default; const t = m.tools.find((x) => x.key === key); return runTool(store, t, { ...Object.fromEntries(toolFields(store, t).map((f) => [f.key, f.default ?? f.sample ?? null])), ...typed }); };
const value = (r, label) => r.lines?.find((l) => l.label === label)?.value;

test('a food nobody knows is not zero', async () => {
  for (const text of ['peanut butter sandwich', 'blob bread']) { const r = await run('F02', 'log-it', { text }); assert.equal(r.headline, 'Not counted yet', text); assert.equal(value(r, 'Carbohydrate'), undefined); }
  assert.match((await run('F02', 'log-it', { text: 'Chili, cornbread and a glass of milk' })).headline, /calories/);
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
test('the food guide answers for the food asked about, or says it is not in the guide', async () => {
  const ask = async (q) => run('F02', 'safe-food', { q }); const head = async (q) => (await ask(q)).headline;
  for (const [q, want] of [['cooked rice', /^Cooked rice: 3 to 4 days/], ['rice', /^Cooked rice/], ['my rice from tuesday', /^Cooked rice/], ['pasta', /^Cooked pasta/], ['milk', /^Milk: 1 week/], ['tofu', /^Tofu/], ['lasagna', /^Lasagna/], ['cooked chicken', /^Cooked meat or poultry: 3 to 4 days/], ['leftovers', /leftovers/i], ['leftover pizza', /^Pizza/], ['chicken soup', /^Soups/], ['hard boiled eggs', /^Hard-cooked eggs/], ['raw salmon', /^Fatty fish/], ['school lunch', /^Packed lunch/]]) assert.match(await head(q), want, q);
  for (const q of ['almond milk', 'peanut butter cookies', 'rice pudding', 'ice cream', 'quinoa', 'hummus', 'soup mix', 'potato chips', 'butter chicken', 'sushi', 'cooked bacon']) { const r = await ask(q); assert.match(r.headline, /^Not in the guide/, q); assert.equal(r.table, undefined, q); assert.match(JSON.stringify(r), /general rule/, q); }
  assert.match((await ask('cooked rice 6 days old')).warn, /past that/); assert.match(await head('rice left out all night'), /Throw it out/); assert.match(await head('cheese'), /Which one/);
  const rows = store.all('FoodKeeping').filter((k) => k.FridgeText || k.FreezerText || k.PantryDays); assert.ok(rows.length >= 60); assert.ok(rows.every((k) => k.SourceURL));
});
test('back pain with bladder, bowel or numbness signs means get care now', async () => {
  const back = store.all('Anatomy').find((a) => /lower back/i.test(a.Name)).ID; const plain = await run('F03', 'sore-spot', { part: back }); assert.match(plain.warn, /trouble peeing.*emergency room now/);
  for (const v of [{ part: back, nerve: true }, { part: 'limb', nerve: true }, { part: 'other', other: 'back hurts and I cant pee' }, { part: back, other: 'numb between my legs' }]) { const r = await run('F03', 'sore-spot', v); assert.match(r.headline, /care now/); assert.match(r.warn, /emergency room now/); assert.equal(r.save, undefined); }
  assert.doesNotMatch((await run('F03', 'sore-spot', { part: 'other', other: 'my back hurts, no trouble peeing' })).headline, /care now/);
});
test('round 8: old choices, doubles and units', async () => {
  const total = await run('G06', 'fair-price', { total: 780 }); assert.match(total.headline, /Too little/); assert.equal(total.table, undefined); assert.equal(total.lines.length, 1);
  const cost = await run('G06', 'real-cost', { car: store.byKey('Vehicles', 'car-christine').ID }); assert.match(value(cost, 'Insurance'), /\$742/);
  for (const p of store.where('FitnessPrograms', (x) => !x.PersonID)) { const r = await run('F03', 'start-a-program', { pg: p.ID }); assert.doesNotMatch(JSON.stringify(r.table?.rows ?? ''), /\b\d+:\d\d\b|[AP]M\b/, p.Name); }
  assert.equal(value(await run('F01', 'my-share', { fee: 900 }), 'The office guessed the plan pays'), undefined);
  const med = (await import('../app/modules/F05.js')).default.tools.find((t) => t.key === 'can-i-take-another').fields[0]; const names = med.options({ store }).map((o) => o.label); assert.equal(new Set(names).size, names.length); assert.ok(names.every((n) => /^\w+: /.test(n)));
  const morgan = store.all('People').find((p) => p.FirstName === 'Morgan').ID; assert.match((await run('F05', 'book-a-visit', { who: morgan, date: '2027-01-08' })).headline, /^Morgan/); assert.doesNotMatch((await run('F05', 'get-records', { who: morgan })).text, /records of Rowan/);
  assert.equal((await run('G06', 'papers', { car: store.byKey('Vehicles', 'car-christine').ID })).save?.rows.some((r) => r.set.VehicleID === 1), undefined);
  const other = await run('G06', 'roadside', { what: 'Something else', elseText: 'deer ran into us' }); assert.match(other.headline, /out of traffic/);
});
test('a runner\'s usual week is where the plan starts, when the days can hold it', async () => {
  const { racePlan } = await import('../app/modules/race.js'); const p = racePlan({ goal: 26.2, now: 14, per: 5, usual: 38, weeks: 20 }); assert.ok(p.weeks[0].total >= 36 && p.weeks[0].total <= 41.8);
});
test('round 9: papers say only what was typed, and small answers fit the words', async () => {
  const bill = await run('G06', 'bill-of-sale', { price: 15000 }); assert.match(bill.text, /claims on it: a loan from/); assert.doesNotMatch(bill.text, /no one else/);
  const fix = await run('G01', 'repair', { what: 'The sink leaks', home: null }); assert.doesNotMatch(fix.text, /most evenings|enclosed/); assert.match(fix.text, /first noticed it: _{5,}/);
  const seen = await run('F05', 'after-visit', { said: 'See cardiology in 10 days. Walk 5 minutes three times a day.' }); assert.match(seen.lines[0].value, /^Visit to book/); assert.equal(seen.lines[1].value, 'Home care');
  assert.match((await run('G02', 'change', { what: 'Moving', when: null })).table.rows[0][0], /before|day/);
});

test('a project someone else pays for in full shows no percent', async () => { const r = await run('G01', 'remodel', { cost: 700, help: 700, adds: 700 }); assert.doesNotMatch(JSON.stringify(r.lines), /Infinity|NaN|percent back/); assert.match(JSON.stringify((await run('G01', 'remodel', { cost: 1000, adds: 700 })).lines), /70 percent back/); });
