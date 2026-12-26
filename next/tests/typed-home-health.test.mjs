// Health, home, pets and cars: what people really type into the boxes, and what must and must never come back. Friday, December 25, 2026, 9:00.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { clock } from '../app/core/dates.js'; import { Store, loadSample } from '../app/core/store.js'; import { runTool, toolFields } from '../app/core/query.js';
const real = clock.now; clock.now = () => new Date(2026, 11, 25, 9, 0).getTime(); test.after(() => { clock.now = real; });
const dir = new URL('../', import.meta.url); const json = (p) => JSON.parse(readFileSync(new URL(p, dir))); const s = new Store(json('data/tables.json')); loadSample(s, readdirSync(new URL('sample/', dir)).filter((f) => f.endsWith('.json')).map((f) => json(`sample/${f}`)), () => {});
const run = async (id, v = {}) => { const [code, key] = id.split('/'); const m = (await import(`../app/modules/${code}.js`)).default; const t = m.tools.find((x) => x.key === key); assert.ok(t, `${id} exists`); return runTool(s, t, { ...Object.fromEntries(toolFields(s, t).map((f) => [f.key, f.default ?? f.sample ?? null])), ...v }); };
const all = (o) => JSON.stringify([o.headline, o.warn, o.lines, o.steps, o.table?.rows, o.text, o.save]);

/** [tool, box, what is typed, must be in the answer, must never be in it] */
const ROWS = [
  // Teeth
  ['F01/one-tooth', 'tooth', 'back molar', /Which one/], ['F01/one-tooth', 'tooth', '33', /no tooth 33/], ['F01/what-was-that-code', 'code', 'scaling and x rays', /X-ray/, /not in the list/], ['F01/what-was-that-code', 'code', 'D9999', /will not guess/],
  ['F01/comfort-card', 'hard', 'needles', /numbing gel/, /headphones, and ask to hear/], ['F01/comfort-card', 'hard', 'gag reflex', /Gagging/], ['F01/comfort-card', 'hard', 'money', /price in writing/], ['F01/comfort-card', 'hard', 'ptsd', /don't have to say why/],
  // Food
  ['F02/log-it', 'text', 'spaghetti', /calories/i, /Not counted yet/], ['F02/log-it', 'text', '2% milk', /calories/i], ['F02/log-it', 'text', 'blob bread', /Not counted yet/], ['F02/log-it', 'text', '20 oz bottle of coke', /25\d calories/],
  ['F02/safe-food', 'q', 'honey for baby', /botulism/], ['F02/safe-food', 'q', 'is sushi ok for my 1 year old', /Raw or runny fish/, /3 to 4 days/], ['F02/safe-food', 'q', 'raw cookie dough', /isn't safe to eat/], ['F02/safe-food', 'q', 'chikcen left out 5 hours', /Throw it out/],
  ['F02/leftovers', 'what', 'sushi', /today/, /3 to 4 days/], ['F02/leftovers', 'what', 'rice from sunday', /Throw it out/],
  ['F02/pregnancy-and-baby', 'q', 'can i have a glass of wine', /not in pregnancy/, /fine with care/], ['F02/pregnancy-and-baby', 'q', 'ibuprofen', /That is a medicine/], ['F02/pregnancy-and-baby', 'q', 'deli turkey and soft cheese', /cheese.*(?:lunch|deli)|(?:lunch|deli).*cheese/is],
  ['F02/elimination', 'foods', 'dairy and wheat', /2 foods/], ['F02/elimination', 'foods', 'insulin', /Don't stop insulin/, /Bring back/], ['F02/elimination', 'foods', 'everything spicy', /one food at a time/],
  ['F02/carbs-and-sugar', 'meal', 'pizza', /About \d+ g of carbs.*Never set an insulin dose/s], ['F02/carbs-and-sugar', 'meal', 'insulin 5 units', /isn't a meal/, /"FoodLog"/], ['F02/carbs-and-sugar', 'meal', 'nothing yet', /./, /"Name":"nothing yet"/],
  // Moving
  ['F03/find-exercise', 'q', 'bad knees', /knee alone/, /Jump|Lunge/], ['F03/find-exercise', 'q', 'lose belly fat', /No move burns fat in one place/], ['F03/find-exercise', 'q', 'pushup', /Push-up/], ['F03/find-exercise', 'q', 'something for my shoulders', /Shoulder/],
  // Medicines, visits and labels
  ['F04/check-a-label', 'text', 'is retinol ok when pregnant', /Skip retinoids/, /None of yours/], ['F04/check-a-label', 'text', 'unscented lotion', /not its list/], ['F04/house-nudge', 'own', 'tell her shes disgusting', /not the person/, /"CareRoutines"/],
  ['F05/add-a-medicine', 'name', 'water pill', /Find its name first/, /"PersonMedications"/], ['F05/add-a-medicine', 'name', 'lisinipril 10', /Lisinopril/],
  ['F05/book-a-visit', 'why', 'physical', /checkup/i, /imaging/i], ['F05/book-a-visit', 'why', 'kid needs shots', /vaccination/i, /imaging/i], ['F05/book-a-visit', 'why', 'rash wont go away', /rash/, /imaging/i], ['F05/book-a-visit', 'why', 'chest tightness', /call 911/, /imaging/i], ['F05/questions-to-ask', 'add', 'kids fever 104', /Call now/],
  // Feelings
  ['F06/reflect', 'text', 'mom died last week', /I'm sorry/, /Good news/], ['F06/reflect', 'text', 'got the job!', /Good news/], ['F06/reflect', 'text', 'i feel nothing lately', /988/], ['F06/reflect', 'text', 'everyone would be better off without me', /988/], ['F06/thought-record', 'th', 'i want to disappear', /988/, /"ThoughtRecords"/],
  ['F07/bedtime', 'by', 'after work', /isn't a time/, /Lights out by/], ['F07/bedtime', 'by', '0530', /4:45 AM/],
  // Home
  ['G01/manual', 'model', 'LG', /isn't a model number/, /Sulaco/], ['G01/manual', 'model', 'WTW5000DW1', /WTW5000DW1/, /Sulaco/], ['G01/manual', 'model', 'the furnace', /SG-80/], ['G01/ask', 'q', 'how old is my roof', /Roof/, /bookshelf/], ['G01/ask', 'q', 'sewer smell in basement', /gas leak.*drain/s], ['G01/repair', 'what', 'smells like gas', /911/],
  ['G03/where', 'q', 'drll', /Cordless drill/], ['G03/parts', 'q', 'furnace filter size', /16x25x1/], ['G03/theft', 'list', 'my car', /plate and the VIN/, /Carcassonne/], ['G03/theft', 'list', 'laptop and my camera', /laptop.*camera/is], ['G03/theft', 'list', 'wallet with cards', /Cards first/],
  ['G03/sell-many', 'things', 'old guns', /licensed dealer/, /Tag it/], ['G03/sell-many', 'things', 'medicine', /drop box/, /Tag it/], ['G03/claim', 'only', 'tv', /Television/], ['G03/claim', 'only', 'dads watch', /Not in your list/, /cribbage/], ['G03/recall', 'lot', 'dont know', /Can't tell/, /Not in the range/],
  ['G04/lighten', 'what', 'propane tank', /don't put it on the truck/], ['G04/listing', 'paste', '$900 3 bedroom, owner is overseas, send deposit by zelle', /scams/],
  // Pets
  ['G05/safe', 'what', 'lilly', /deadly/], ['G05/safe', 'what', 'he ate something in the yard', /888-426-4435/], ['G05/recalls', 'lot', 'smudged', /treat the bag as recalled/, /not your lot|Not mine/], ['G05/recalls', 'lot', 'A123', /not your lot/], ['G05/found', 'secret', 'white paw', /chip/, /"text":"[^"]*white paw/i],
  // Cars
  ['G06/repair-or-replace', 'what', 'head gasket $2200', /a year/, /Type what the repair costs/], ['G06/parked', 'place', 'forgot', /find the car/, /Parked at forgot/], ['G06/parked', 'place', 'by the red door', /Parked by the red door/], ['G06/tires', 'code', '5219 and 0120', /week 52 of 2019/], ['G06/vin', 'vin', '1HGCM82633A00435', /17 characters/, /checks out/],
];
for (const [id, box, x, must, never] of ROWS) test(`${id}: "${x}"`, async () => { const r = all(await run(id, { [box]: x, ...(id === 'F05/book-a-visit' ? { date: '2027-01-08' } : {}) })); assert.match(r, must); if (never) assert.doesNotMatch(r, never); });
test('a sore place in plain words: danger first, and no harder swap', async () => {
  for (const [part, want] of [['Neck', /./], ['Shoulder', /./], ['Upper arm', /./], ['Upper back', /./]]) { const m = (await import('../app/modules/F03.js')).default.tools.find((t) => t.key === 'sore-spot'); const f = toolFields(s, m).find((x) => /^(?:where|part|spot|place|sore)$/.test(x.key)); const id = (s.all('Anatomy').find((a) => a.Name === part) ?? {}).ID; assert.ok(id && f, part); const r = await run('F03/sore-spot', { [f.key]: id }); assert.match(r.headline, want); assert.doesNotMatch(r.headline, /get help first/i, part); assert.doesNotMatch(JSON.stringify(r.lines), /"value":"[^"]*shoulder press/i, part); }
});
