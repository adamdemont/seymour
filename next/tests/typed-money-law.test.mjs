// Finances, Government and Legal: what people really type into the boxes, and what must and must never come back. Friday, December 25, 2026, 9:00.
// typed-money-law.txt holds the wide list: tool | what is typed | words the answer must hold | "unknown" when it has to say it doesn't know. Each line was read by eye once; the list then keeps it that way.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { clock } from '../app/core/dates.js'; import { Store, loadSample } from '../app/core/store.js'; import { runTool, toolFields } from '../app/core/query.js';
const real = clock.now; clock.now = () => new Date(2026, 11, 25, 9, 0).getTime(); test.after(() => { clock.now = real; });
const dir = new URL('../', import.meta.url); const json = (p) => JSON.parse(readFileSync(new URL(p, dir))); const s = new Store(json('data/tables.json')); loadSample(s, readdirSync(new URL('sample/', dir)).filter((f) => f.endsWith('.json')).map((f) => json(`sample/${f}`)), () => {});
const run = async (id, v = {}) => { const [code, key] = id.split('/'); const m = (await import(`../app/modules/${code}.js`)).default; const t = m.tools.find((x) => x.key === key); assert.ok(t, `${id} exists`); return runTool(s, t, { ...Object.fromEntries(toolFields(s, t).map((f) => [f.key, f.default ?? f.sample ?? null])), ...v }); };
const all = (o) => [o.headline, o.warn, ...(o.lines ?? []).flatMap((l) => [`${l.label} ${l.value ?? ''}`, l.note]), ...(o.steps ?? []), JSON.stringify(o.table?.rows ?? ''), o.text].filter(Boolean).join('\n');
const other = (k, x) => ({ [k]: 'Something else', [`${k}_else`]: x }); const at = (n) => s.where('Organizations', (o) => o.Name === n)[0]?.ID;

const LIST = readFileSync(new URL('typed-money-law.txt', import.meta.url), 'utf8').split('\n').filter(Boolean).map((l) => l.split(' | '));
test('every box gives its own answer, or says it does not know', async () => {
  assert.ok(LIST.length >= 500); const bad = [];
  for (const [id, v, must, mark] of LIST) { const r = await run(id, JSON.parse(v)); const t = all(r).replace(/\n/g, ' '); const unknown = /I don't know this one/.test(t); const want = must.startsWith('Read as ') ? new RegExp(`Read as ${must.slice(8).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) : null;
    if (want ? !want.test(t) : !t.includes(must)) bad.push(`${id} ${v}: wanted "${must}", got "${r.headline}"`); if (/undefined|NaN|\[object|\u2014|null,/.test(t)) bad.push(`${id} ${v}: broken words`); if (unknown !== (mark === 'unknown')) bad.push(`${id} ${v}: ${unknown ? 'says it does not know' : 'no longer says it does not know'}`); if (unknown && !/Nearest in the list/.test(t)) bad.push(`${id} ${v}: no nearest choices`); }
  assert.deepEqual(bad, []);
});

/** [tool, boxes, must be in the answer, must never be in it] */
const ROWS = [
  ['D05/log', { other: 'Goodwill', how: 'Goods', amount: 320 }, /letter/i, /A receipt and a photo/], ['D05/log', { other: 'Goodwill', how: 'Card', amount: 320 }, /letter/i, /Proof A bank record/], ['D05/log', { other: 'Goodwill', how: 'Goods', amount: 700 }, /8283/], ['D05/log', { other: 'Goodwill', how: 'Goods', amount: 6000 }, /apprais/i], ['D05/log', { other: 'my cousin', how: 'Cash', amount: 300 }, /not (?:tax )?deductible|No/i],
  ['D06/covered', other('what', "my tree fell on the neighbor's fence"), /neighbor/i, /A tree fell on the house/], ['D06/covered', other('what', 'my son broke their window'), /someone else/i, /hail/i], ['D06/gaps', { home: 'I rent' }, /No renters insurance/, /build the house again/],
  ['D08/real', { site: 'arnazon-deals.shop' }, /Do not buy here/], ['D08/real', { site: 'amazon.com' }, /own address/, /Do not buy/], ['D08/real', { site: 'applegate.com' }, /Can't tell yet/, /Bad sign/], ['D08/borrow', { q: 'insulin pump' }, /Never borrow/],
  ['D01/first-aid', other('what', 'my deposited check bounced'), /takes the money back/], ['D01/hold', { kind: 'Something else', words: 'my paycheck direct deposit' }, /Direct deposit/, /personal or business check/i],
  ['D03/payoff', {}, /No extra goes to Morgan's nursing school loan/, /First one gone Morgan/], ['D02/what-if', {}, /Rent goes up/, /extra shift|Example/i],
  ['D09/refund', { status: 'refund approved' }, /^It is approved/], ['H02/immigration', { status: 'approved' }, /^They said yes/, /often won't take a second/], ['H02/immigration', { status: 'blah blah' }, /^I don't know what/],
  ['E03/who-paid', { name: 'some mailer with no name' }, /small print/, /Keep Bills Down/], ['E04/is-it-real', { t: 'http://irs-refund.com/pay' }, /Not the government/], ['E04/report', { where: 'Oak St', what: 'wires down in the street' }, /911/, /Send it to/],
  ['E05/situation', other('sit', 'filming the police'), /You can usually film/, /want to look in your phone/], ['E05/tenant', { what: 'Deposit', st: 'state:US-NY', on: '2026-12-15' }, /December 29, 2026/, /In most states|Find your state/i], ['E05/consumer', { what: 'Stop a subscription' }, /Cancel in writing/, /^A store refuses/],
  ['E06/screener', other('sit', 'cant afford food'), /SNAP/], ['E06/local', other('kind', 'dentist'), /dental school/, /Lions Club/],
  ['E07/can', { q: 'ride an electric bike on the sidewalk' }, /Not on file/, /^Allowed/], ['E07/can', { q: 'park a camper in my driveway' }, /Rule used/, /street parking/i], ['E07/can', { q: 'keep a tiger and burn leaves' }, /2 things/], ['E07/travel', { to: 'other' }, /not on file here yet/], ['E07/deadline', { day: '2026-12-20' }, /That is a Sunday.*January 15/],
  ['E07/deadline', other('t', 'sue the city'), /much shorter/], ['H02/safe', other('what', 'my boyfriend said he will kill himself if i leave'), /988/], ['H02/safe', other('what', 'someone shared my nude photo'), /Take It Down/, /your fault\?/], ['H03/sign', other('kind', 'power of attorny'), /one for money, one for health care/, /witnesses, no notary/],
];
for (const [id, v, must, not] of ROWS) test(`${id}: ${Object.values(v).join(', ') || 'nothing typed'}`, async () => { const t = all(await run(id, v)); assert.match(t, must); if (not) assert.doesNotMatch(t, not); });

test('returns: the picked thing is the title, the day and the button', async () => {
  const { returnable } = await import('../app/modules/shopping-after.js'); const list = returnable({ store: s, today: '2026-12-25' }).filter((o) => o.value); assert.ok(list.length > 1);
  for (const o of list) { const r = await run('D08/returns', { item: o.value, do: 'Start a return' }); const name = String(o.label).split(/[,:(]/)[0].trim(); assert.ok(r.headline.includes(name) || /never came/i.test(r.headline), `${o.label}: ${r.headline}`); if (r.save) assert.ok(JSON.stringify(r.save).includes(name), `${o.label}: ${r.save.label}`); }
  const none = await run('D08/returns'); assert.match(none.headline, /goes first/);
});
test('a pick that only the button uses is said in the title too', async () => { const r = await run('D01/lost-card', { how: 'The number was used' }); assert.match(r.headline, /The number was used/); assert.doesNotMatch((await run('D01/lost-card')).headline, /number was used/); });
test('a living husband or wife is in "Who died"', async () => { const m = (await import('../app/modules/H03.js')).default; const t = m.tools.find((x) => x.key === 'after-death'); const o = toolFields(s, t).find((f) => f.key === 'who').options; const l = typeof o === 'function' ? o({ store: s, today: '2026-12-25' }) : o; assert.ok(l.some((x) => /Morgan/.test(x.label))); });
