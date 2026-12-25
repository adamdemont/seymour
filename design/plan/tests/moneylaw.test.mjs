// Money, government and law tools: no rule shown for the wrong state, no danger answered with an errand, nothing pre-answered.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { Store, loadSample } from '../app/core/store.js'; import { toolFields, runTool } from '../app/core/query.js'; import { findTools } from '../app/core/find.js';
const dir = new URL('../', import.meta.url); const json = (p) => JSON.parse(readFileSync(new URL(p, dir)));
const s = new Store(json('out/tables.json')); loadSample(s, readdirSync(new URL('sample/', dir)).filter((f) => f.endsWith('.json')).map((f) => json(`sample/${f}`)), () => {});
const run = async (c, k, v = {}) => { const m = (await import(`../app/modules/${c}.js`)).default; const t = m.tools.find((x) => x.key === k); const f = Object.fromEntries(toolFields(s, t).map((x) => [x.key, x.default ?? null])); return runTool(s, t, { ...f, ...v }); };
const all = (r) => JSON.stringify([r.headline, r.warn, r.lines, r.steps]);
const NY = 'state:US-NY'; const PA = 'state:US-PA'; const MI = 'state:US-MI'; const OH = 'state:US-OH';

test('sealing a record never shows Ohio\'s rule for another state', async () => { for (const st of [NY, PA, MI]) { const r = await run('H02', 'sealing', { st }); assert.match(r.headline, /no rule is listed/); assert.doesNotMatch(all(r), /Ohio Rev|looks finished/); assert.equal(r.save, undefined); } assert.match((await run('H02', 'sealing')).headline, /waiting time/); });
test('a state with no renter card says so', async () => {
  for (const st of [NY, PA, MI]) for (const what of ['Repairs', 'Eviction', 'Landlord coming in']) for (const side of ['The renter', 'The landlord']) { const r = await run('E05', 'tenant', { st, what, side }); assert.match(all(r), /own rule.*Not checked yet/, `${st} ${what} ${side}`); assert.doesNotMatch(r.headline, /Pick a topic/); }
  assert.doesNotMatch(all(await run('E05', 'tenant', { st: OH, what: 'Repairs' })), /Not checked yet"/);
  assert.match((await run('E05', 'situation', { st: NY, sit: 'Landlord entry' })).headline, /not on file/);
});
test('an unchecked voter ID rule never says you are set', async () => { assert.doesNotMatch((await run('E02', 'voter-id', { state: NY })).headline, /is set/); assert.match((await run('E02', 'voter-id', { state: OH })).headline, /is set/); });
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
  const w = (t) => run('D07', 'learn', { job: 'A word on my statement', terms_text: t }); assert.match((await w('guaranteed 20% return')).headline, /scam/); assert.match((await w('zzz')).headline, /None/); assert.equal((await w('your vested balance')).headline, 'Vested balance');
  const r = await run('D06', 'ask', { q: 'mole on my back' }); assert.match(r.headline, /No line/); assert.match(r.warn, /not the same as not covered/); assert.match((await run('D06', 'ask', { q: 'my dog bit someone' })).lines[1].label, /house/); assert.match((await run('D08', 'borrow', { q: 'crib' })).headline, /new/);
});
const mods = []; for (const f of readdirSync(new URL('app/modules/', dir)).sort()) if (/^[A-L]\d\d\.js$/.test(f)) mods.push([f.slice(0, 3), (await import(`../app/modules/${f}`)).default]);
for (const [q, to] of [['who represents me', 't-E01--find'], ['collect a judgment', 't-H02--small-claims'], ['wage garnishment', 't-D03--collections'], ['late payment on credit report', 't-D03--dispute'], ['why did my score drop', 't-D03--moves'], ['service dog denied', 't-E05--accommodation'], ['snap renewal', 't-E06--change'], ['medicaid cut off', 't-E06--appeal'], ['do i need renters insurance', 't-D06--gaps'], ['medicine on a plane', 't-E07--travel'], ['open a bank account', 't-D01--switch-banks'], ['earned income credit', 't-D09--credits'], ['letters of administration', 't-H03--executor'], ['cash envelopes', 't-D02--style'], ['irs letter', 't-D09--explain']]) test(`found: ${q}`, () => assert.ok(findTools(q, mods, {}).slice(0, 4).some((x) => x.to === to), findTools(q, mods, {}).slice(0, 4).map((x) => x.to).join(', ')));
