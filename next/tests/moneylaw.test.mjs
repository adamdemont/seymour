// Money, government and law tools: no rule shown for the wrong state, no danger answered with an errand, nothing pre-answered.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { Store, loadSample } from '../app/core/store.js'; import { toolFields, runTool } from '../app/core/query.js'; import { findTools } from '../app/core/find.js'; import { clock } from '../app/core/dates.js';
const dir = new URL('../', import.meta.url); const json = (p) => JSON.parse(readFileSync(new URL(p, dir)));
const s = new Store(json('data/tables.json')); loadSample(s, readdirSync(new URL('sample/', dir)).filter((f) => f.endsWith('.json')).map((f) => json(`sample/${f}`)), () => {});
const run = async (c, k, v = {}) => { const m = (await import(`../app/modules/${c}.js`)).default; const t = m.tools.find((x) => x.key === k); const f = Object.fromEntries(toolFields(s, t).map((x) => [x.key, x.default ?? x.sample ?? null])); return runTool(s, t, { ...f, ...v }); };
const all = (r) => JSON.stringify([r.headline, r.warn, r.lines, r.steps]);
const NY = 'state:US-NY'; const PA = 'state:US-PA'; const MI = 'state:US-MI'; const OH = 'state:US-OH';

test('sealing a record never shows Ohio\'s rule for another state', async () => { for (const st of [NY, PA, MI]) { const r = await run('H02', 'sealing', { st }); assert.match(r.headline, /no rule is listed/); assert.doesNotMatch(all(r), /Ohio Rev|looks finished/); assert.equal(r.save, undefined); } assert.match((await run('H02', 'sealing')).headline, /waiting time/); });
test('a state with no renter card says so', async () => {
  for (const st of [NY, PA, MI]) for (const what of ['Repairs', 'Eviction', 'Landlord coming in']) for (const side of ['The renter', 'The landlord']) { const r = await run('E05', 'tenant', { st, what, side }); assert.match(all(r), /own rule.*Not checked yet/, `${st} ${what} ${side}`); assert.doesNotMatch(r.headline, /Pick a topic/); }
  assert.doesNotMatch(all(await run('E05', 'tenant', { st: OH, what: 'Repairs' })), /Not checked yet"/);
  assert.match((await run('E05', 'situation', { st: NY, sit: 'Landlord entry' })).headline, /not on file/);
});
test('an unchecked voter ID rule never says you are set', async () => { const ny = s.where('StateVotingRules', { StateKey: NY })[0]; const was = ny.CheckedDate; assert.match((await run('E02', 'voter-id', { state: NY })).headline, /is set/); ny.CheckedDate = null; try { assert.match((await run('E02', 'voter-id', { state: NY })).headline, /not checked yet/); } finally { ny.CheckedDate = was; } assert.match((await run('E02', 'voter-id', { state: OH })).headline, /is set/); });
test('a rumor with no answer on file is not called true or false', async () => { for (const q of ['ICE will be at the polls', 'you need a passport to vote', 'my polling place closed', 'zzz']) assert.match(all(await run('E02', 'rumor', { q })), /Not true and not false/, q); });
test('nothing is answered before you answer', async () => {
  assert.match((await run('D06', 'crash')).headline, /Is anyone hurt/); assert.match((await run('D06', 'crash', { hurt: 'Not sure' })).headline, /911 now/);
  for (const [c, k] of [['E07', 'deadline'], ['H02', 'work'], ['E05', 'worker']]) assert.match((await run(c, k)).headline, /Pick the day it happened/, k);
  assert.match((await run('D01', 'first-aid')).headline, /Pick what happened/); assert.match((await run('D05', 'real')).headline, /Pick a charity/); assert.match((await run('H01', 'change-mind')).headline, /Pick an agreement/);
  const r = await run('E06', 'scam', { says: 'Social Security', how: 'Letter' }); assert.doesNotMatch(r.headline, /scam/); assert.match(r.warn, /can be real/);
  assert.match(all(await run('D06', 'gaps')), /Not checked yet/);
});
test('danger comes before the errand', async () => {
  for (const q of ['my husband hit me', 'domestic violence', 'my ex is threatening me', 'afraid of my boyfriend']) assert.match(all(await run('E04', 'who-handles', { q })), /799-7233/, q);
  for (const q of ['my son overdosed', 'she is not breathing', 'dad has chest pain']) assert.match((await run('E04', 'who-handles', { q })).headline, /911/, q);
  assert.match((await run('E04', 'who-handles', { q: 'my kid is being bullied at school' })).headline, /school/); assert.doesNotMatch((await run('E04', 'who-handles', { q: 'someone hit my car' })).headline, /911/);
  assert.match((await run('H01', 'who-fixes', { problem: 'gas smell' })).headline, /Get out/); assert.match((await run('H01', 'who-fixes', { problem: 'smoke detector' })).headline, /warranty/i);
});
test('real mail is not called a scam, and a scam is', async () => {
  const say = async (t) => (await run('E04', 'is-it-real', { t })).headline;
  for (const t of ['You got a letter for jury duty on January 12', 'Your Medicaid coverage will end unless you renew', 'IRS letter: refund by direct deposit']) assert.doesNotMatch(await say(t), /scam/, t);
  for (const t of ['You missed jury duty, pay now', 'FEMA inspector wants a fee', 'Medicare card is expiring, call now']) assert.match(await say(t), /scam/, t);
});
test('a tax letter: what it means first, scams and levies loudly', async () => {
  const h = async (text) => (await run('D09', 'explain', { text })).headline; assert.match(await h('Pay with gift cards today'), /Stop/); assert.match(await h('Final notice of intent to levy LT11'), /urgent/); assert.match(await h('CP2000 we propose changes'), /^CP2000/); assert.doesNotMatch(await h('You did not report crypto income'), /Stop/);
  assert.doesNotMatch(all(await run('D09', 'notice', { code: 'CP14' })), /Reply by|38\.40/);
});
test('words that match nothing do not get someone else\'s answer', async () => {
  const w = (t) => run('D07', 'learn', { job: 'A word on my statement', terms_text: t }); assert.match((await w('guaranteed 20% return')).headline, /scam/); assert.match((await w('zzz')).headline, /I don't know "zzz"/); assert.equal((await w('your vested balance')).headline, 'Vested balance');
  const r = await run('D06', 'ask', { q: 'mole on my back' }); assert.match(r.headline, /No line/); assert.match(r.warn, /not the same as not covered/); assert.match((await run('D06', 'ask', { q: 'my dog bit someone' })).lines[1].label, /house/); assert.match((await run('D08', 'borrow', { q: 'crib' })).headline, /new/);
});
const mods = []; for (const f of readdirSync(new URL('app/modules/', dir)).sort()) if (/^[A-L]\d\d\.js$/.test(f)) mods.push([f.slice(0, 3), (await import(`../app/modules/${f}`)).default]);
for (const [q, to] of [['wages garnished', 't-D03--collections'], ['chargeback', 't-D08--letter'], ['stimulus check', 't-D09--refund'], ['return without a receipt', 't-D08--returns'], ['identity theft', 't-D03--theft'], ['who represents me', 't-E01--find'], ['collect a judgment', 't-H02--small-claims'], ['wage garnishment', 't-D03--collections'], ['late payment on credit report', 't-D03--dispute'], ['why did my score drop', 't-D03--moves'], ['service dog denied', 't-E05--accommodation'], ['snap renewal', 't-E06--change'], ['medicaid cut off', 't-E06--appeal'], ['do i need renters insurance', 't-D06--gaps'], ['medicine on a plane', 't-E07--travel'], ['open a bank account', 't-D01--switch-banks'], ['earned income credit', 't-D09--credits'], ['letters of administration', 't-H03--executor'], ['cash envelopes', 't-D02--style'], ['irs letter', 't-D09--explain']]) test(`found: ${q}`, () => assert.ok(findTools(q, mods, {}).slice(0, 4).some((x) => x.to === to), findTools(q, mods, {}).slice(0, 4).map((x) => x.to).join(', ')));
const can = async (q, more = {}) => (await run('E07', 'can', { q, ...more })).headline;
test('"Can I do this here?" answers the thing typed, and a ban is a no', async () => {
  for (const q of ['smoke weed in the park', 'drink a beer on the sidewalk', 'text while driving', 'drive drunk']) assert.match(await can(q), /^No\b/, q);
  for (const q of ['smoke weed in the park', 'drink a beer on the sidewalk', 'have a fire pit', 'build a fence', 'keep hens', 'shoot fireworks', 'zzz', 'keep a tiger']) assert.doesNotMatch(await can(q), /yes, with limits/i, q);
  for (const q of ['have a fire pit', 'build a fence']) assert.match(await can(q), /allowed if/i, q);
});
test('money is short: home, heat, food, medicine and work come before cards, and late bills count', async () => {
  const r = await run('D02', 'short', { have: 1500, food: 200 }); const t = JSON.stringify(r); assert.match(t, /late bill/i);
  const rows = r.table.rows.map((x) => x.join(' ')); const at = (re) => rows.findIndex((x) => re.test(x)); const card = at(/card|visa/i); const power = at(/light and gas|water|electric/i); assert.ok(power >= 0); if (card >= 0) assert.ok(power < card);
  assert.match(JSON.stringify(await run('D02', 'short', { have: 1500, food: null })), /food, medicine/i);
});
test('what you typed is what is answered', async () => {
  assert.match((await run('D02', 'safe', { want: 100 })).headline, /^That fits/); assert.match((await run('D02', 'safe', { want: 50000 })).headline, /^Not before payday/); assert.match((await run('D02', 'negotiate', { ask: 500 })).headline, /already pay less/); assert.match((await run('D02', 'pay-bill', { amount: 99999 })).headline, /more than the bill/);
  assert.match((await run('D02', 'habit', { name: 'insulin', cost: 35, times: 1 })).steps[0], /need, not a habit/);
  for (const what of ['they filed my taxes', 'someone opened a card in my name', 'zzz']) assert.match((await run('D03', 'theft', { what })).headline, /^Start here/, what);
  assert.match((await run('D03', 'collections', { debt: null })).headline, /Did one write or call/);
});
test('shopping: safety items are not borrowed, caps are kept, fakes are named', async () => {
  const b = async (q) => (await run('D08', 'borrow', { q })).headline; for (const q of ['car seat', 'crib', 'bike helmet', 'smoke detector', 'breast pump']) assert.match(await b(q), /new/, q); assert.match(await b('insulin'), /Never borrow/); assert.match(await b('drill'), /already have/); assert.match(await b('wheelchair'), /Nothing on your lists/);
  const r = await run('D08', 'coupons', { spend: 1000 }); assert.doesNotMatch(all(r), /\$250/); assert.match(JSON.stringify(r.table.rows), /\$20\.00/);
  for (const site of ['irs.gov.refund-help.com', 'http://192.168.1.4/pay']) assert.match((await run('D08', 'real', { site })).headline, /Do not buy/, site); assert.doesNotMatch((await run('D08', 'real', { site: 'shop.com.mx' })).headline, /Do not buy/);
  assert.match((await run('D04', 'too-good', { what: 'gift card for my grandson in jail' })).warn, /Call that person/); assert.doesNotMatch((await run('D04', 'too-good', { what: 'government grant $9000' })).headline, /No warning/);
  assert.match((await run('D05', 'blood', { log: true, felt: 'Fainted' })).headline, /Lie down/);
});
test('polls and issues: ties are ties, bad numbers are not answered, a near match says so', async () => {
  assert.match((await run('E03', 'poll', { n: 600, a: 45, b: 45 })).headline, /Tied/); assert.match((await run('E03', 'poll', { n: 800, a: 80, b: 60 })).headline, /Check the numbers/); assert.match((await run('E03', 'both-sides', { q: 'gun control' })).warn, /closest issue/); assert.match((await run('E03', 'both-sides', { q: 'zzz' })).headline, /Nothing on file/);
});
test('Tax dates and Quarterly payments agree', async () => { const q = await run('D09', 'quarterly'); const d = s.where('TaxDeadlines', (x) => /Estimated tax/.test(x.Name) && x.Status !== 'Not for me' && x.Status !== 'Done'); if (/^No quarterly/.test(q.headline)) assert.equal(d.length, 0); });
test('an Ohio gym contract: three business days, seven from opening if it was not open, and never Ohio\'s rule for New York', async () => {
  const g = async (state, more) => (await run('H01', 'change-mind', { c: null, kind: 'Gym or club', state, ...more })).headline;
  assert.match(await g(OH, { signed: '2026-12-22' }), /December 26, 2026/); assert.match(await g(OH, { signed: '2026-12-01' }), /ended December 4.*may not be too late/); assert.match(await g(OH, { signed: '2026-12-01', first: '2026-12-22' }), /December 31, 2026/); assert.match(await g(NY, { signed: '2026-12-22' }), /Not on file for New York/);
});
const text = async (c, k, v) => (await run(c, k, v)).text ?? '';
test('a letter to someone else keeps nothing from the old record', async () => {
  const mine = await text('H02', 'letter', { kind: 'Pay my invoice' }); assert.match(mine, /1021/);
  const other = await text('H02', 'letter', { kind: 'Pay my invoice', to: 'Dana Barrett' }); assert.match(other, /Dana Barrett/); assert.doesNotMatch(other, /Corry|1021/);
  assert.match(await text('H02', 'letter', { kind: 'Prove this debt' }), /Soylent Recovery/); assert.doesNotMatch(await text('H02', 'letter', { kind: 'Prove this debt' }), /Usher/);
});
test('a letter never claims a day you did not give', async () => {
  assert.match(await text('E06', 'change', { type: 'Moved' }), /On _{5,}: moved/); assert.match(await text('E05', 'trip', { what: 'Flight canceled' }), /flight on \[/);
});
test('something else takes your words and still helps', async () => {
  for (const [c, k, f] of [['D01', 'first-aid', 'what'], ['D06', 'covered', 'what'], ['E05', 'situation', 'sit'], ['E05', 'worker', 'what'], ['E06', 'appeal', 'c'], ['E07', 'deadline', 't'], ['H02', 'find-help', 'need'], ['H03', 'sign', 'kind']]) { const r = await run(c, k, { [f]: 'Something else', [`${f}_else`]: 'purple zebra matter' }); assert.ok(r.steps?.length >= 2, `${c} ${k}`); assert.match(all(r), /purple zebra matter/); }
  assert.match(all(await run('E05', 'situation', { sit: 'Something else', sit_else: 'cops are knocking' })), /Police at (the|your) door/);
  assert.match(all(await run('D01', 'first-aid', { what: 'Something else', what_else: 'someone stole my wallet' })), /card is lost or stolen/);
});
test('the other half of a couple follows the person picked', async () => { const me = s.byKey('People', 'p-rowan').ID; assert.match(all(await run('D07', 'social-security', { who: me })), /For the one left/); });
test('round 9: the tax credit limit matches the household typed, by children and filing', async () => {
  // The limits below are 2026's, so the day is one in 2026.
  const real = clock.now; clock.now = () => new Date(2026, 11, 25, 10).getTime(); try {
  const row = async (o) => (await run('E06', 'screener', o)).table.rows; const eitc = async (o) => (await row(o)).find((r) => r[0] === 'Earned Income Tax Credit');
  const alone = await row({ n: 1, inc: 1900 }); assert.ok(!alone.some((r) => /school meals|child care|WIC|Head Start/i.test(r[0]))); const e = await eitc({ n: 1, inc: 1900 }); assert.equal(e[1], 'Not likely'); assert.match(e[2], /\$19,540, the 2026 limit with no children/);
  const top = { 0: [19540, 26820], 1: [51593, 58863], 2: [58629, 65899], 3: [62974, 70244] };
  for (const [k, l] of Object.entries(top)) for (const [i, file] of ['Not with a spouse', 'With my spouse'].entries()) { const o = { n: Number(k) + 1 + i, kids: Number(k), file }; const say = l[i].toLocaleString('en-US'); const under = await eitc({ ...o, inc: Math.floor(l[i] / 12) }); assert.match(under[2], new RegExp(`under \\$${say}`)); assert.equal(under[1], 'Likely'); const over = await eitc({ ...o, inc: Math.ceil(l[i] / 12) + 1 }); assert.equal(over[1], 'Not likely'); assert.match(over[2], new RegExp(say)); }
  assert.match((await eitc({ n: 3, inc: 4400 }))[2], /Depends on the children/);
  } finally { clock.now = real; }
  assert.match((await run('E06', 'screener', { n: 1, inc: 1900 })).table.rows.find((r) => r[0] === 'Earned Income Tax Credit')[2], /, the \d{4} limit with no children/);
});
test('round 9: no statement date, no fraud deadline', async () => {
  for (const what of ['Someone used my card number', 'A check was forged or changed']) { const r = await run('D01', 'first-aid', { what }); assert.match(all(r), /Needs the statement date/); assert.equal(r.save.rows[0].set.ReportByDate, null); assert.ok((await run('D01', 'first-aid', { what, statement: '2026-11-15' })).save.rows[0].set.ReportByDate); }
});
test('round 9: a service dog letter names no condition and offers no papers', async () => {
  const r = await run('E05', 'accommodation', { where: 'Service dog in a business', to: 'A diner' }); assert.match(r.text, /two questions/); assert.match(r.text, /____/); assert.doesNotMatch(r.text, /health condition|note from a doctor|I have a|told the dog/);
});
