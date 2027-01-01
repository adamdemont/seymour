// Every answer in money, government and law that could mislead someone in trouble, tried with low, high, blank, odd and opposite values.
import test from 'node:test'; import assert from 'node:assert/strict';
import { readContract } from '../app/core/contractread.js'; import { addTo, today as clockDay } from '../app/core/dates.js'; import { REPAIR_DAYS, howBad } from '../app/core/repairdays.js'; import { planLoanCap } from '../app/modules/in-trouble.js'; import { PAPERS } from './contracts-both-sides.mjs';
const MARK = { R: 'Red flag', A: 'Ask about it', F: 'Fine' };
const holds = (clauses, want, name) => { for (const [m, l] of Object.entries(want ?? {})) for (const w of l) { const hit = clauses.some((c) => c.concern === MARK[m.replace('!', '')] && new RegExp(w, 'i').test(c.name)); assert.equal(hit, m[0] !== '!', `${name}: ${m} ${w}\n  ${clauses.map((c) => `[${c.concern}] ${c.name}`).join('; ')}`); } };
test('40 contracts, each read from both sides', () => { assert.equal(PAPERS.length, 40); for (const [name, text, who, asks, a, b] of PAPERS) { const r = readContract(text); assert.equal(r.asks, asks, `${name}: asks`); if (who) assert.deepEqual([r.parties.a, r.parties.b].map((x) => x.toLowerCase()), who.map((x) => x.toLowerCase()), name); holds(readContract(text, { side: 'a' }).clauses, a, `${name}, side a`); holds(readContract(text, { side: 'b' }).clauses, b, `${name}, side b`); } });

import { readFileSync, readdirSync } from 'node:fs'; import { Store, loadSample } from '../app/core/store.js'; import { toolFields, runTool } from '../app/core/query.js'; import { findTools } from '../app/core/find.js';
const dir = new URL('../', import.meta.url); const json = (p) => JSON.parse(readFileSync(new URL(p, dir)));
const s = new Store(json('data/tables.json')); loadSample(s, readdirSync(new URL('sample/', dir)).filter((f) => f.endsWith('.json')).map((f) => json(`sample/${f}`)), () => {});
const run = async (c, k, v = {}) => { const m = (await import(`../app/modules/${c}.js`)).default; const t = m.tools.find((x) => x.key === k); const f = Object.fromEntries(toolFields(s, t).map((x) => [x.key, x.default ?? x.sample ?? null])); return runTool(s, t, { ...f, ...v }); };
const all = (r) => JSON.stringify([r.headline, r.warn, r.lines, r.steps, r.table, r.save]); const id = (t, k) => s.all(t).find((r) => r.Key === k || r.key === k)?.ID;
test('a private loan or sale asks, a bank or dealer does not', () => {
  for (const [t, asks] of [['PROMISSORY NOTE\nBorrower will repay Lender $5,000 by bank transfer to the bank account of Lender.', true], ['BILL OF SALE\nSeller is not a dealer. Seller sells the car to Buyer for $4,000 as is.', true], ['LOAN AGREEMENT\nBorrower shall pay First Bank a late charge of $35 on the principal.', false], ['VEHICLE PURCHASE AGREEMENT\nBuyer agrees to pay the Dealer $15,000. The vehicle is sold as is.', false]]) assert.equal(readContract(t).asks, asks, t);
});
test('the tool marks nothing until the side is known, whatever it is saved with', async () => {
  const kinds = [null, 'Lease or rental', 'Contractor or repair', 'Employment', 'Freelance or side work', 'Gym or club'];
  for (const [name, text, , asks] of PAPERS) for (const k of kinds) { const c = k ? s.all('Contracts').find((x) => x.ContractType === k)?.ID ?? null : null; const r = await run('H01', 'read-it', { text, c }); if (asks && !(c && /^As if you are/.test(r.lines[0]?.note))) { assert.match(r.headline, /Which side are you|can't tell who/, `${name} with ${k}`); assert.equal(r.save, undefined); assert.doesNotMatch(r.headline, /No red flag/); } }
  const t2 = 'ROOF AGREEMENT\nContractor shall indemnify Client from all claims. Client may terminate this agreement at any time without notice.'; assert.match((await run('H01', 'read-it', { text: t2, c: s.all('Contracts').find((x) => x.ContractType === 'Contractor or repair').ID })).headline, /Which side are you/);
});

test('no heat gets one short date everywhere; an ordinary repair does not', async () => {
  const T = clockDay(); const words = [['No heat since Sunday', 3], ['no hot water', 3], ['the furnace is broken', 3], ['the radiator is cold', 3], ['gas smell in the kitchen', 1], ['sparks from the outlet', 1], ['the front door won\'t lock', 1], ['sewage in the tub', 1], ['dripping tap', 14], ['the gas stove light is out', 14]];
  for (const [fix, n] of words) for (const st of ['state:US-OH', 'state:US-NY']) {
    const r = await run('E05', 'tenant', { what: 'Repairs', side: 'The renter', st, fix }); assert.match(r.headline, new RegExp(n === 1 ? 'tomorrow' : `in ${n} days`), `${fix} ${st}`); assert.equal(howBad(fix), Object.keys(REPAIR_DAYS).find((k) => REPAIR_DAYS[k] === n), fix); assert.equal(r.save.rows[0].set.ReplyDueDate, addTo(T, n, 'days'));
    if (fix) { const g = await run('G01', 'repair', { what: fix, how: 'Go by my words' }); assert.match(JSON.stringify(g.lines), new RegExp(`asks for ${n} days?\\.`), `G01 ${fix}`); }
    if (n === 1) assert.match(r.warn, /911/, fix);
  }
  const blank = await run('E05', 'tenant', { what: 'Repairs', side: 'The renter', fix: '', st: 'state:US-OH' }); assert.doesNotMatch(blank.headline, /Example/);
  const o = await run('E05', 'tenant', { what: 'Repairs', side: 'The landlord', st: 'state:US-OH', fix: 'No heat' }); assert.match(all(o), /3 days at most/); assert.match(all(await run('E05', 'situation', { sit: 'Repairs not made', st: 'state:US-OH' })), /Three days/);
});
test('police and your phone: a warrant, the code, and nothing promised', async () => { for (const [c, k] of [['situation', 'situation'], ['police', 'police']]) { const r = await run('E05', k, { sit: 'Police and my phone' }); assert.match(all(r), /warrant/, c); assert.match(all(r), /code/); assert.match(all(r), /Courts disagree/); assert.match(all(r), /Checked \w+ \d+, 20\d\d|Not checked yet/); } for (const sit of ['Traffic stop', 'Police at the door', 'Questioned or arrested']) assert.match(all(await run('E05', 'police', { sit })), /warrant to look in it/); });
test('a loan you can\'t pay never offers a new loan', async () => {
  const T = clockDay(); for (const kind of ['Payday loan', 'Car loan', 'Car title loan', 'Another loan']) for (const court of ['No', 'Yes']) for (const taken of ['No', 'Yes']) for (const due of [null, addTo(T, 5, 'days'), addTo(T, -9, 'days')]) for (const can of [null, 0, -5, 40]) {
    const r = await run('D03', 'cant-pay', { kind, court, taken, due, can }); const x = all(r); if (court === 'Yes') assert.match(r.headline, /Answer the court papers first/); else { assert.match(r.warn, /new loan/); if (taken === 'Yes' && /Car/.test(kind)) assert.match(r.headline, /get the car back/); else assert.doesNotMatch(r.headline, /get the car back/); }
    assert.equal(/What to offer/.test(x), can === 40); if (due && due < T) { assert.match(x, /9 days ago/); assert.doesNotMatch(r.headline, /before Dec/); } assert.ok(!r.links.some((l) => /D03--(loan|ready|refinance)/.test(l.url))); if (kind === 'Payday loan') assert.match(x, /Never skip a court date/);
  }
});
test('bankruptcy: the later of two days, and no promise', async () => {
  const T = clockDay(); const go = (v) => run('D03', 'bankruptcy', v); const re = { topic: 'Keeping a car: reaffirmation' }; assert.match((await go(re)).headline, /Ask a lawyer before you sign/);
  assert.match((await go({ ...re, filed: addTo(T, -10, 'days') })).headline, /until at least/); assert.match((await go({ ...re, filed: addTo(T, -90, 'days') })).headline, /may still/); assert.match((await go({ ...re, filed: addTo(T, -90, 'days'), done: addTo(T, -5, 'days') })).headline, /ended/); assert.match((await go({ ...re, filed: addTo(T, -10, 'days'), done: addTo(T, -5, 'days') })).headline, /take it back until/); assert.match((await go({ ...re, filed: addTo(T, 3, 'days') })).headline, /has not come/);
  assert.match((await go({ soon: 'A home sale by the lender', on: addTo(T, 4, 'days') })).headline, /well before/); assert.match((await go({ soon: 'A home sale by the lender', on: addTo(T, -4, 'days') })).headline, /has passed/); assert.match((await go({ topic: 'What it does not clear' })).headline, /usually stay/);
});
test('401(k) loan limits match the IRS examples', async () => {
  assert.equal(planLoanCap(40000), 20000); assert.equal(planLoanCap(100000, 33322, 40000), 10000); assert.equal(planLoanCap(80000, 18000, 27000), 22000); assert.equal(planLoanCap(300000), 50000); assert.equal(planLoanCap(12000), 10000); assert.equal(planLoanCap(6000), 6000); assert.equal(planLoanCap(0), 0); assert.equal(planLoanCap(200000, 50000, 50000), 0);
  for (const [v, re] of [[{ vested: null }, /Type your vested/], [{ vested: -1 }, /zero or more/], [{ vested: 0 }, /no room/], [{ vested: 40000, want: 25000 }, /over the most/], [{ vested: 40000, want: 20000 }, /within the law/], [{ vested: 40000, owed: 9000, high: 3000 }, /Check the two/], [{ vested: 5000, owed: 9000 }, /Check your balance/]]) assert.match((await run('D07', 'plan-loan', { want: null, owed: null, high: null, rate: null, ...v })).headline, re, JSON.stringify(v));
  assert.match((await run('D07', 'plan-loan', { vested: 40000, leaving: 'Yes' })).warn, /come due/);
});
test('a judgment: paid, part paid, blank, too much, appealed', async () => {
  for (const [v, re] of [[{ won: null }, /court won't collect/], [{ won: 1000 }, /still owe \$1,000/], [{ won: 1000, got: 400.5 }, /\$599\.50/], [{ won: 1000, got: 1000 }, /paid in full/], [{ won: 1000, got: 1200 }, /more than the judgment/], [{ won: -5 }, /zero or more/], [{ won: 1000, on: addTo(clockDay(), 5, 'days') }, /has not come/], [{ won: 1000, appeal: 'Yes' }, /Wait for the appeal/]]) assert.match((await run('H02', 'collect', { got: null, on: null, ...v })).headline, re, JSON.stringify(v));
  for (const know of ['Nothing yet', 'Where they work', 'Where they bank', 'A home or land they own']) { const r = await run('H02', 'collect', { won: 500, know }); assert.match(all(r), /Social Security/); assert.match(r.warn, /Don't take their things/); }
});
test('1099s I must send, at and around each limit', async () => {
  const go = (v) => run('D09', 'send-1099', { year: '2026', paid: 2500, who: 'A person or a one-person business', how: 'Cash, check or bank transfer', for: 'Work for my business', ...v });
  for (const [v, re] of [[{}, /Yes\. Send Form 1099-NEC by Feb(?:ruary)? 1, 2027/], [{ paid: 2000 }, /^Yes/], [{ paid: 1999.99 }, /No 1099 is needed/], [{ year: '2025', paid: 600 }, /^Yes.*Feb(?:ruary)? 2, 2026/], [{ year: '2025', paid: 599 }, /No 1099/], [{ year: 'Another year' }, /not on file/], [{ paid: null }, /Type what/], [{ paid: -3 }, /zero or more/], [{ for: 'Rent for my business' }, /1099-MISC/], [{ for: 'Something for my home or family' }, /personal/], [{ who: 'My employee' }, /W-2/], [{ who: 'A corporation' }, /Usually no/], [{ who: 'A lawyer' }, /^Yes/], [{ who: 'An LLC, or I\'m not sure' }, /W-9 first/], [{ how: 'Card or a payment app' }, /No 1099 from you/]]) assert.match((await go(v)).headline, re, JSON.stringify(v));
  assert.match((await go({ year: '2025', paid: 900 })).warn, /passed/);
});
test('a landlord is not sent to the landlord', async () => { for (const q of ['tenant playing loud music', 'my tenant is too loud']) { const x = all(await run('E04', 'who-handles', { q })); assert.match(x, /You are the landlord/, q); assert.doesNotMatch(x, /"The landlord or the board/); } assert.match(all(await run('E04', 'who-handles', { q: 'loud music next door' })), /The landlord or the board/); assert.match((await run('E04', 'who-handles', { q: 'pothole on the highway' })).headline, /state/i); });
