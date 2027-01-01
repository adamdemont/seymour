// Your day on one page: it says what the library knows, adds up what it says, and keeps quiet about what is private or switched off.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { Store, loadSample } from '../app/core/store.js'; import { addTo, today } from '../app/core/dates.js'; import { billsSoon, plainDay, yourDay } from '../app/core/day.js'; import { watchDates } from '../app/core/reminders.js'; import { watchBills, billsAhead } from '../app/core/bills.js'; import { fromLink, isSample } from '../app/core/starter.js';
const json = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url))); const tables = json('data/tables.json');
const empty = () => { const s = new Store(structuredClone(tables)); watchDates(s); watchBills(s); return s; };
const add = (s, t, o) => { for (;;) { try { return s.save(t, o); } catch (x) { if (!/^This one is needed|^Fill at least one/.test(x.message)) throw x; const c = s.t(t).byName.get(x.field); o = { ...o, [x.field]: c.references ? add(s, c.references, {}).ID : c.options ? c.options[0] : c.type === 'TEXT' ? 'Something' : 1 }; } } };
const family = () => { const s = new Store(structuredClone(tables)); loadSample(s, readdirSync(new URL('../sample/', import.meta.url)).filter((f) => f.endsWith('.json')).map((f) => json(`sample/${f}`)), () => {}); watchDates(s); watchBills(s); billsAhead(s); return s; };
const part = (d, name) => d.sections.find((x) => x.name === name); const said = (x) => x.lines.map((l) => l.map((p) => (typeof p === 'string' ? p : p.text)).join(''));

test('an empty library says nothing it does not know', () => { const d = yourDay(empty()); assert.deepEqual(d.sections.map((x) => x.name), ['Today']); assert.match(plainDay(d), /Nothing is on your calendar\./); assert.doesNotMatch(plainDay(d), /undefined|null|NaN/); });
test('the sample family gets weather, warnings, plans and posts, each leading to its own record', () => {
  const s = family(); const d = yourDay(s); const names = d.sections.map((x) => x.name); for (const n of ['Today', 'Look at this first', 'From what you follow']) assert.ok(names.includes(n), `${n} in ${names}`); const all = plainDay(d); assert.doesNotMatch(all, /undefined|null|NaN|\.\.(?!\.)|\[object/); assert.doesNotMatch(all, /[—–]/);
  for (const x of d.sections) for (const l of x.lines) for (const p of l) if (p.to) assert.ok(s.get(p.to[0], p.to[1].ID), `${p.text} opens`); assert.ok(d.sections.reduce((n, x) => n + x.lines.length, 0) <= 26, 'it stays one page');
});
test('the bills line adds up to the bills below it, and only the next seven days count', () => {
  const s = empty(); add(s, 'ExpectedPayments', { Name: 'Power', DueDate: addTo(today(), 2, 'day'), AmountDue: -80.25, Status: 'Upcoming' }); add(s, 'ExpectedPayments', { Name: 'Water', DueDate: addTo(today(), 5, 'day'), AmountDue: -40, Status: 'Scheduled' }); add(s, 'ExpectedPayments', { Name: 'Pay', DueDate: addTo(today(), 3, 'day'), AmountDue: 900, Status: 'Upcoming' }); add(s, 'ExpectedPayments', { Name: 'Rent', DueDate: addTo(today(), 12, 'day'), AmountDue: -900, Status: 'Upcoming' });
  assert.deepEqual(billsSoon(s).map((x) => x.amount), [80.25, 40]); const l = said(part(yourDay(s), 'Money this week')); assert.match(l[0], /^Two bills due in the next seven days, \$120\.25 in all\.$/); assert.match(l[1], /^Power, \$80\.25, /); assert.match(l[2], /^Water, \$40(\.00)?, .*It pays itself\.$/); assert.equal(l.length, 3);
  const f = billsSoon(family()).map((x) => `${x.l.date} ${x.amount.toFixed(2)} ${x.l.table}`); assert.ok(f.length > 3); for (const x of f) assert.ok(!f.some((y) => y !== x && y.split(' ').slice(0, 2).join() === x.split(' ').slice(0, 2).join()), `${x} is counted once`);
});
test('a birthday says the age, and a bill of a hidden module stays out', () => {
  const s = empty(); const when = addTo(today(), 3, 'day'); add(s, 'People', { FirstName: 'Marsha', Birthdate: `${Number(when.slice(0, 4)) - 40}${when.slice(4)}` }); const l = said(part(yourDay(s), 'Birthdays')); assert.match(l[0], /Marsha.*turning 40\.$/);
  add(s, 'ExpectedPayments', { Name: 'Power', DueDate: addTo(today(), 2, 'day'), AmountDue: -80, Status: 'Upcoming' }); const code = billsSoon(s)[0].l.code; assert.equal(part(yourDay(s, { hide: (c) => c === code }), 'Money this week'), undefined);
});
test('a quiet reminder never shows its name', () => { const s = empty(); const t = add(s, 'Tasks', { Name: 'Ring for the test results', DueDate: today(), Priority: 'High' }); s.save('RecordMarks', { EntityType: 'Tasks', EntityKey: t.Key, IsQuiet: 1 }); const all = plainDay(yourDay(s)); assert.match(all, /A private reminder/); assert.doesNotMatch(all, /test results/); });
test('the link to the sample family marks this tab only, and leaves the address', () => {
  const kept = new Map(); globalThis.sessionStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }; let now = null; const past = { replaceState: (a, b, to) => { now = to; } };
  assert.equal(fromLink({ search: '', pathname: '/next/', hash: '' }, past), false); assert.equal(isSample(), false); assert.equal(fromLink({ search: '?family', pathname: '/next/', hash: '#x-day' }, past), true); assert.equal(isSample(), true); assert.equal(now, '/next/#x-day'); delete globalThis.sessionStorage;
});
