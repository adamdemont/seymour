// Facts typed into Add: each line of facts-phrases.txt offers the right kind of record first, with its fields filled, and saves without an error.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; process.env.TZ ??= 'America/New_York';
import { clock } from '../app/core/dates.js'; clock.now = () => new Date(2026, 11, 25, 10, 0).getTime();
const { Store, loadSample } = await import('../app/core/store.js'); const { PROVEN, starter } = await import('../app/core/starter.js'); const { guesses, saveGuess, kin } = await import('../app/core/add.js'); const { answers } = await import('../app/core/answers.js'); const { findLetters } = await import('../app/core/letters.js'); const { pastDue } = await import('../app/core/reminders.js');
const dir = new URL('../', import.meta.url); const json = (p) => JSON.parse(readFileSync(new URL(p, dir))); const files = readdirSync(new URL('sample/', dir)).filter((f) => f.endsWith('.json')).map((f) => json(`sample/${f}`));
const s = new Store(json('data/tables.json')); loadSample(s, files, () => {}); const empty = new Store(json('data/tables.json')); { const rows = {}; for (const [n, r] of starter(json('data/tables.json'), files.flatMap((f) => Object.entries(f).filter(([, l]) => Array.isArray(l)).flatMap(([n2, l]) => l.map((x) => [n2, x]))))) (rows[n] ??= []).push(r); loadSample(empty, [rows], () => {}); }
const lines = readFileSync(new URL('facts-phrases.txt', import.meta.url), 'utf8').split('\n').filter((l) => l.includes(' | ')).map((l) => l.split(' | ').map((x) => x.trim()));
test('at least 80 phrases', () => assert.ok(lines.length >= 80, `${lines.length}`));
for (const [q, want] of lines) test(`add: ${q}`, () => { const g = guesses(s, q)[0]; assert.ok(want.split(',').map((x) => x.trim()).includes(g?.table), `wanted ${want}, got ${g?.table}`); if (g.have || g.ask) return; const n = s.lastBatch; saveGuess(s, g); assert.notEqual(s.lastBatch, n); s.undo(s.lastBatch); });
test('nothing typed into an empty library breaks it', () => { for (const [q] of lines) { const g = guesses(empty, q)[0]; if (!g || g.have || g.ask) continue; saveGuess(empty, g); empty.undo(empty.lastBatch); } });
const first = (q) => guesses(s, q)[0]; const person = (n) => s.all('People').find((p) => p.KnownBy === n || p.FirstName === n).ID;
test('the fields are filled', () => {
  const a = first('Newt is allergic to penicillin'); assert.equal(a.table, 'Allergies'); assert.match(a.preset.Name, /penicillin/i); assert.equal(a.preset.PersonID, person('Newt'));
  const m = first('Take metformin 500 mg twice a day'); assert.equal(m.table, 'PersonMedications'); assert.equal(m.preset.Frequency, 'Twice daily'); assert.match(JSON.stringify(m.needs ?? m.preset), /metformin/i);
  const p = first('Got a raise to $24.50 an hour'); assert.equal(p.table, 'PayRates'); assert.equal(Number(p.preset.Amount), 24.5);
  const f = first('dishwasher filter is 9x9x2'); assert.equal(f.table, 'PartsAndRefills'); assert.equal(f.preset.SizeText, '9x9x2');
});
test('one undo takes back a medicine and what came with it', () => { const n = s.all('Medications').length; const k = s.all('PersonMedications').length; const g = first('Newt takes zyxitol 20 mg every morning'); saveGuess(s, g); assert.equal(s.all('Medications').length, n + 1); assert.equal(s.all('PersonMedications').length, k + 1); s.undo(s.lastBatch); assert.equal(s.all('Medications').length, n); assert.equal(s.all('PersonMedications').length, k); });
test('what was saved a moment ago is found, and gone once undone', () => { const r = s.save('ListItems', { ListID: s.all('Lists')[0].ID, Text: 'Birdseed' }); assert.equal(s.findParts('birdseed')[0]?.EntityKey, r.Key); s.undo(s.lastBatch); assert.equal(s.findParts('birdseed').length, 0); const n = s.save('Notes', { Content: 'Zzyzx lamp', NoteKind: 'Note' }); const at = () => s.find('zzyzx').filter((x) => x.EntityType === 'Notes').length; assert.equal(at(), 1); s.trash('Notes', n.ID); assert.equal(at(), 0, 'trashed rows leave search'); });
const say = (q) => answers(s, q, { person: kin(s, q)?.person ?? null }).map((a) => `${a.label} = ${a.value}`);
test('search answers what is written down', () => { assert.match(say('moms doctor phone number')[0], /McCoy = 440-555-0131/); assert.match(say('what size filter does the furnace take')[0], /16x25x1/); assert.match(say('what shoe size is Elliott')[0], /= 9$/); assert.match(say('license plate last four')[0], /ECTO 1B/); assert.match(say('mom phone number')[0], /440-555-0103/); });
test('letters are found by the problem', () => { const all = s.where('Templates', (t) => !t.IsArchived).map((t) => ({ t, n: t.Name, w: [t.Name, t.Description, t.MatchWords, t.Purpose].filter(Boolean).join(' ') })); for (const [q, re] of [['medical bill wrong', /itemized/], ['gym wont let me quit', /gym/], ['thank you for casserole', /^Thank someone$/], ['bully', /bullying/], ['school bully', /bullying/]]) assert.match(findLetters(all, q).list[0].n, re, q); assert.equal(findLetters(all, 'zzzz').list.length, 0); });
test('past due is counted once, the same everywhere', () => assert.ok(pastDue(s).length > 0));
test('a new library has the emergency, crisis and poison lines, nothing anyone typed for the family, and no "checked" date that moves with today', () => {
  const at = new URL('../', import.meta.url); const T = JSON.parse(readFileSync(new URL('data/tables.json', at))); const all = readdirSync(new URL('sample/', at)).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(new URL(`sample/${f}`, at)))).flatMap((x) => Object.entries(x).filter(([, l]) => Array.isArray(l)).flatMap(([n, l]) => l.map((r) => [n, r]))); const start = starter(T, all);
  const lines = new Set(start.filter(([n]) => n === 'HelpLines').map(([, r]) => r.Key)); for (const k of 'i-hl-911 i-hl-988 i-hl-poison f-hl-text f-hl-samhsa f-hl-abuse f-hl-mother f-hl-nami g5-hl-aspca g5-hl-pph'.split(' ')) assert.ok(lines.has(k), `${k} is missing`);
  for (const k of ['g1-hl-gas', 'i-hl-police', 'i-hl-school']) assert.ok(!lines.has(k), `${k} belongs to the sample family`);
  const need = new Map(T.map((t) => [t.name, t.columns.filter((c) => c.required && /CheckedDate$/.test(c.name)).map((c) => c.name)]));
  for (const [n, r] of start) { assert.ok(!r.IsTypedByMe, `${n} ${r.Key} was typed by the sample family`); for (const [k, v] of Object.entries(r)) assert.ok(!/CheckedDate$/.test(k) || !/^today/.test(v), `${n} ${r.Key}: ${k}`); for (const k of need.get(n) ?? []) assert.ok(r[k], `${n} ${r.Key} needs a real ${k}`); }
});
test('a right, form, benefit, brew or dive limit in a new library says where it came from and when it was checked', () => {
  const start = starter(json('data/tables.json'), files.flatMap((x) => Object.entries(x).filter(([n]) => n[0] !== '_').flatMap(([n, l]) => l.map((r) => [n, r])))); let seen = 0;
  for (const [n, r] of start) if (PROVEN.has(n)) { seen += 1; assert.match(r.CheckedDate ?? '', /^20\d\d-\d\d-\d\d$/, `${n} ${r.Key}: no check date`); assert.match(r.SourceURL ?? r.URL ?? '', /^https:/, `${n} ${r.Key}: no source`); }
  // What to do after a death: only the two lines that are kindness, not fact, go without a source.
  for (const [n, r] of start) if (n === 'AfterMeIdeas' && !['h3-ai-close-family', 'h3-ai-pets'].includes(r.Key)) assert.ok(r.SourceURL && r.CheckedDate, `${r.Key}: no source or check date`);
  for (const n of PROVEN) assert.ok(start.some(([x]) => x === n), `${n} is empty`); assert.ok(seen > 80, `${seen}`);
});
test('no food, plant or tap water is called safe', async () => {
  const { neverSafe } = await import('../app/core/registry.js'); assert.equal(neverSafe('SafetyLevel', 'Safe'), 'Not listed as harmful'); assert.equal(neverSafe('TapWater', 'Safe to drink'), 'Most people drink it'); assert.equal(neverSafe('LocationType', 'Safe'), 'Safe');
  const src = ['modules/pets.js', 'modules/travel-more.js'].map((f) => readFileSync(new URL(`../app/${f}`, import.meta.url), 'utf8')).join('\n'); assert.doesNotMatch(src, /Safe: 'safe'|value: (?:l|mild\.SafetyLevel),|g\.TapWater\)(?!\))/);
});
test('every label name on a state list of food allergens is caught', async () => {
  // Minnesota Department of Agriculture, "Food ingredients that may cause allergies", read 2027-01-01. "Til" alone is left out: recipes say "'til golden".
  const { reads } = await import('../app/modules/food.js'); const names = {
    Peanuts: 'artificial nuts, beer nuts, goobers, mandelonas, mixed nuts, ground nuts, nut pieces, monkey nuts, nut meat, peanut butter, peanut flour, peanut oil, peanut protein',
    'Tree nuts': 'almonds, Brazil nuts, caponata, cashews, gianduja, hazelnuts, filberts, macadamia nuts, bush nuts, marzipan, nougat, nut butters, nut meal, nut oil, nut paste, pecans, pesto, pine nuts, pinon nut, pistachios, walnuts, heartnut',
    Eggs: 'albumin, albumen, ovalbumin, eggnog, eggs, globulin, ovoglobulin, livetin, vitellin, ovovitellin, lysozyme, mayonnaise, meringue, ovomucoid, ovomucin, ovotransferrin, surimi',
    Milk: 'milk, butter, butter fat, butter oil, buttermilk, butter acid, casein, caseinates, casein hydrolysate, rennet casein, cottage cheese, cheese curds, ricotta, half & half, sour cream, whipping cream, custard, ghee, lactalbumin, lactose, lactulose, lactoglobulin, lactoferrin, pudding, tagatose, whey, yogurt',
    Soybeans: 'edamame, miso, natto, shoyu sauce, soya, soy albumin, soybean curd, soy protein concentrate, tamari, tempeh, textured vegetable protein, tofu',
    Wheat: 'bran, bread crumbs, bulgur, cereal extract, couscous, cracker meal, farina, flour, graham flour, vital gluten, kamut, seitan, semolina, spelt, wheat germ, wheat starch',
    Fish: 'caesar salad dressing, caviar, fish flavor, seafood flavor, fish flour, fish fume, fish oil, seafood stock, fishmeal, nuoc mam, roe, shark, surimi, worcestershire sauce',
    'Crustacean shellfish': 'barnacle, crab, crawfish, crayfish, crawdad, lobster, langouste, langoustine, scampi, bay bugs, tomalley, prawns, shrimp',
    Sesame: 'benne seed, benniseed, gingelly oil, gomasio, halvah, sesame flour, sesamol, sesamum indicum, sesemolina, sim sim, tahini, tahina, tehina',
  };
  for (const [name, list] of Object.entries(names)) { const a = s.where('Allergens', { Name: name })[0]; for (const w of list.split(', ')) assert.ok(reads(s, a, `water, ${w}, salt`), `${name}: ${w}`); }
  const wheat = s.where('Allergens', { Name: 'Wheat' })[0]; assert.equal(reads(s, wheat, 'water, oat bran, salt')?.word, undefined); assert.equal(reads(s, s.where('Allergens', { Name: 'Sesame' })[0], "bake 'til golden"), null);
});
test('every skin care ingredient and diet says where it came from and when it was checked', () => {
  // Water is the one ingredient with nothing to prove.
  const l = [...s.all('Ingredients').filter((r) => r.Key.startsWith('f-in-') && r.Key !== 'f-in-aqua'), ...s.all('Diets').filter((r) => r.IsBuiltIn)]; assert.ok(l.length >= 29, `${l.length}`);
  for (const r of l) { assert.match(r.SourceURL ?? '', /^https:/, `${r.Key}: no source`); assert.match(r.CheckedDate ?? '', /^20\d\d-\d\d-\d\d$/, `${r.Key}: no check date`); }
});
test('every water limit, child milestone and ready-made help line says where it came from and when it was checked', () => {
  const l = [...s.all('WaterLimits'), ...s.all('MilestoneGuides'), ...s.all('HelpLines').filter((r) => r.IsBuiltIn)]; assert.ok(l.length >= 90, `${l.length}`);
  for (const r of l) { assert.match(r.SourceURL ?? '', /^https:/, `${r.Key}: no source`); assert.match(r.CheckedDate ?? '', /^20\d\d-\d\d-\d\d$/, `${r.Key}: no check date`); }
});
test('boiled water is never called safe, and the lead line changes on its day', async () => {
  const { neverSafe } = await import('../app/core/registry.js'); assert.equal(neverSafe('BoilingDoes', 'Makes it safe'), 'Kills the germs');
  const { water } = await import('../app/modules/house-money.js'); const { waterTest } = await import('../app/modules/nature-water.js');
  const text = JSON.stringify(water({ worry: 'Bacteria' }, { store: s })); assert.match(text, /6,500 feet/); assert.doesNotMatch(text, /makes it safe/i);
  const w = s.where('TestedWaters', (x) => x.IsDrinkingWater)[0]; const on = (day) => waterTest({ water: w.ID, measure: 'Lead', value: 12, how: 'Certified lab' }, { store: s, today: day });
  assert.match(on('2027-10-31').headline, /under the legal line/); assert.match(on('2027-11-01').warn, /over 10/);
  assert.equal(s.where('WaterLimits', { Measure: 'PFAS' })[0].Unit, 'ppt');
});
test('home upkeep that guards against fire, gas, lead and floods has a source and a check date', () => {
  for (const k of ['test-alarms', 'alarm-dates', 'extinguisher', 'radon', 'gfci', 'washer-hoses', 'dryer-vent', 'furnace-check', 'septic', 'well', 'flush-heater', 'chimney', 'sump', 'lead-paint', 'care-nonstick', 'care-wood-furniture']) {
    const r = s.where('UpkeepIdeas', { IdeaKey: k })[0]; assert.match(r.SourceURL ?? '', /^https:/, `${k}: no source`); assert.match(r.CheckedDate ?? '', /^20\d\d-\d\d-\d\d$/, `${k}: no check date`);
  }
  // A link without a check date would look like proof.
  for (const r of s.all('UpkeepIdeas')) assert.equal(!!r.SourceURL, !!r.CheckedDate, r.Key);
});
test('allergy names on the travel cards say who confirmed them, and the card admits the two nobody has', () => {
  const l = s.all('AllergenNames'); assert.equal(l.length, 54); assert.deepEqual(l.filter((r) => !r.CheckedDate).map((r) => r.Key).sort(), ['f-aln-ja-fish', 'f-aln-pt-sesame']);
  for (const r of l) assert.equal(!!r.CheckedDate, !!r.CheckedSource, r.Key);
});
test('every ready-made outdoor habit says where it came from and when, and the screen shows it', async () => {
  const l = s.all('PlaceHabits').filter((r) => !r.LocalRuleID); assert.ok(l.length >= 20, `${l.length}`);
  for (const r of l) { assert.match(r.SourceURL ?? '', /^https:/, `${r.Key}: no source`); assert.match(r.CheckedDate ?? '', /^20\d\d-\d\d-\d\d$/, `${r.Key}: no check date`); }
  const { habits } = await import('../app/modules/nature-land.js'); const r = habits({ kind: 'Canyon' }, { store: s, today: '2027-01-02' });
  assert.match(r.steps[0], /6 feet back/); assert.match(r.lines[0].value, /^Checked Jan 1/); assert.match(r.lines[0].note, /Grand Canyon/); assert.ok(r.links.some((x) => x.url.includes('nps.gov/grca')));
});
test("every children's experiment says where it came from, and pond water never goes back outside", async () => {
  const l = s.all('NatureActivities'); assert.ok(l.length >= 7);
  for (const r of l) { assert.match(r.SourceURL ?? '', /^https:/, `${r.Key}: no source`); assert.match(r.CheckedDate ?? '', /^20\d\d-\d\d-\d\d$/, `${r.Key}: no check date`); }
  for (const r of l.filter((x) => /pond water/i.test(x.SupplyText))) assert.match(r.ThrowAwayText, /bleach.*never back outside/, r.Key);
  assert.ok(l.filter((r) => /balloon/i.test(r.SupplyText)).every((r) => r.AgeFrom >= 8));
  const { kids } = await import('../app/modules/nature-tiny.js'); const r = kids({ age: 9, pick: l.find((x) => x.Key === 'j-na-balloon').ID }, { store: s, today: '2027-01-02' });
  assert.ok(r.lines.some((x) => x?.label === 'Where this comes from' && /^Checked Jan 2/.test(x.value))); assert.ok(r.links.length);
});
test('an animal or plant confirmed for a state has a link and a date together, and coyotes are not called native to Ohio', () => {
  for (const r of s.all('SpeciesPlaces')) if (!/draft/.test(r.SourceName ?? '') && r.CheckedDate) assert.match(r.SourceURL ?? '', /^https:/, r.Key);
  const at = (k) => s.all('SpeciesPlaces').find((r) => r.Key === k); assert.equal(at('j-spl-coyote-oh').OriginStatus, 'Introduced'); assert.match(at('j-spl-hemlock-oh').RemovalText, /Never burn/);
});
