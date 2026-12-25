// Finding and adding in a new library: what search calls yours, what a typed line becomes, and what a form asks.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; process.env.TZ ??= 'America/New_York';
const { clock, nice, utcDay, dayOf } = await import('../app/core/dates.js'); const { Store, loadSample } = await import('../app/core/store.js'); const { starter } = await import('../app/core/starter.js'); const { guesses, saveGuess } = await import('../app/core/add.js'); const { doseSlots, slotCount } = await import('../app/core/facts.js'); const { isYours, mineFirst, shoppingLists } = await import('../app/core/yours.js'); const { pageNamed } = await import('../app/core/find.js'); const { startHere } = await import('../app/core/goals.js'); const { rowsFor, phoneOf, toolFields, saveFrom } = await import('../app/core/query.js'); const { tipSplit } = await import('../app/core/budget.js'); const { default: D02 } = await import('../app/modules/D02.js'); const { app } = await import('../app/ui/base.js'); const { dayInName, exampleOf, yearOk, fitsFor } = await import('../app/ui/record.js');
const dir = new URL('../', import.meta.url); const json = (p) => JSON.parse(readFileSync(new URL(p, dir))); clock.now = () => new Date(2026, 11, 25, 10, 0).getTime();
const files = readdirSync(new URL('sample/', dir)).filter((f) => f.endsWith('.json')).map((f) => json(`sample/${f}`)); const tables = () => json('data/tables.json');
const family = () => { const s = new Store(tables()); loadSample(s, files, () => {}); return s; };
const fresh = () => { const s = new Store(tables()); const f = {}; for (const [n, r] of starter(tables(), files.flatMap((x) => Object.entries(x).filter(([, l]) => Array.isArray(l)).flatMap(([n, l]) => l.map((r) => [n, r]))))) (f[n] ??= []).push(r); loadSample(s, [f], () => {}); for (const t of s.tables.keys()) { const d = s.data.get(t); if (d && 'next' in d) d.next = Math.max(d.next, 100001); } return s; };
const first = (s, q) => guesses(s, q)[0]; const tool = (k) => D02.tools.find((x) => x.key === k); const ctx = (store) => ({ store, today: '2026-12-25' });

test('a new library has nothing of yours but you, whatever came ready-made', () => {
  const s = fresh(); const mine = [...s.tables.values()].flatMap((t) => s.all(t.name).filter((r) => isYours(s, t, r)).map(() => t.name)); assert.deepEqual([...new Set(mine)], ['People']);
  const task = s.save('Tasks', { Name: 'Network cable' }); const note = s.save('Notes', { Content: 'network password hint' }); const l = mineFirst(s, s.find('network', 400), 'network'); assert.deepEqual(new Set(l.map((r) => r.EntityKey)), new Set([task.Key, note.Key])); assert.equal(l[0].EntityType, 'Tasks', 'a task comes before a note');
});
test('settings words name their page', () => { for (const [q, to] of [['backup', 'x-backup'], ['bigger text', 'x-settings'], ['text size', 'x-settings'], ['dark mode', 'x-themes'], ['trash', 'x-trash']]) assert.equal(pageNamed(q), to, q); assert.equal(pageNamed('take out the trash'), null); });
test('a starter list is yours once it holds your things', () => {
  const s = fresh(); const t = s.t('Lists'); const g = s.byKey('Lists', 'my-groceries'); assert.equal(isYours(s, t, g), false); saveGuess(s, first(s, 'milk')); assert.equal(isYours(s, t, g), true);
  for (const q of ['shopping list', 'groceries']) assert.ok(shoppingLists(s, q).some((r) => r.EntityKey === 'my-groceries'), q);
});
test('"mom\'s doctor Susan Chen" is a doctor, with a number to call', () => {
  const s = fresh(); for (const q of ["mom's doctor Susan Chen", 'Dr. Susan Chen', 'my dentist Bob Hale']) assert.equal(first(s, q).table, 'PatientDoctors', q); assert.equal(first(s, 'Dr. Chen Tuesday').table, 'CalendarEvents');
  const r = saveGuess(s, first(s, "mom's doctor Susan Chen 607-555-0142")); assert.match(phoneOf(s, 'PatientDoctors', r).phone, /607.555.0142/); assert.match(phoneOf(s, 'Doctors', s.get('Doctors', r.DoctorID)).phone, /607.555.0142/);
});
test('a bill is a bill, with or without how often, a day or an amount', () => {
  const s = fresh(); for (const [q, name, often, day] of [['electric bill', 'Electric bill', 'Monthly'], ['monthly electric bill', 'Electric bill', 'Monthly'], ['electric bill every month', 'Electric bill', 'Monthly'], ['electric bill monthly 90', 'Electric bill', 'Monthly'], ['rent', 'Rent', 'Monthly'], ['electric bill every month on the 15th', 'Electric bill', 'Monthly', '2027-01-15'], ['netflix every month on the 28th 15.49', 'Netflix', 'Monthly', '2026-12-28']]) { const g = first(s, q); assert.deepEqual([g.table, g.preset.PayeeName, g.preset.Frequency, g.preset.NextDueDate], ['RecurringTransactions', name, often, day], q); }
  for (const q of ['pay electric bill', 'Uncle Bill', 'electric bill was high', 'call about the phone bill']) assert.notEqual(first(s, q).table, 'RecurringTransactions', q);
  saveGuess(s, first(s, 'electric bill')); assert.equal(first(s, 'electric bill').have, true, 'the second time it opens the one you have');
});
test('a bill with no day can be marked paid, and the choice only shows when there is one', () => {
  const s = fresh(); const pay = tool('pay-bill'); const f = () => toolFields(s, pay).find((x) => x.key === 'noday'); assert.equal(f().when({}, ctx(s)), false); const r = saveGuess(s, first(s, 'electric bill')); assert.equal(f().when({}, ctx(s)), true); assert.ok(f().options.some((o) => o.label === 'Electric bill'));
  assert.equal(pay.run({ noday: String(r.ID) }, ctx(s)).save, undefined, 'no amount, nothing to save'); const o = pay.run({ noday: String(r.ID), amount: 90 }, ctx(s)); saveFrom(s, pay, o.save.rows); const [e] = s.where('ExpectedPayments', { RecurringTransactionID: r.ID }); assert.deepEqual([e.Status, e.PaidDate], ['Paid', '2026-12-25']); const [x] = s.where('Transactions', { ExpectedPaymentID: e.ID }); assert.equal(Number(x.Amount), -90);
});
test('"note:" and "remind me" are left out of the words that are kept', () => {
  const s = fresh(); for (const [q, name, day] of [['remind me to call mom tomorrow', 'Call mom', '2026-12-26'], ['remind me tomorrow to call mom', 'Call mom', '2026-12-26'], ['remind me: call mom', 'Call mom'], ['Reminder: call mom', 'Call mom']]) { const g = first(s, q); assert.deepEqual([g.table, g.preset.Name, g.preset.DueDate ? utcDay(g.preset.DueDate) : undefined], ['Tasks', name, day], q); }
  for (const [q, x] of [['note: plumber came by', 'Plumber came by'], ['Note to self: buy stamps', 'Buy stamps']]) assert.deepEqual([first(s, q).table, first(s, q).preset.Content], ['Notes', x], q); assert.equal(first(s, 'note: Rosa is allergic to nuts').table, 'Allergies');
});
test('a birthday with no year comes back every year and never shows a made-up year', () => {
  for (const q of ["Mom's birthday May 3", 'birthday mom may 3']) { const s = fresh(); const g = first(s, q); assert.deepEqual([g.table, g.ask, g.preset.RecurrenceRule], ['CalendarEvents', undefined, 'FREQ=YEARLY'], q); assert.doesNotMatch(`${g.why} ${g.says}`, /20\d\d/); const e = saveGuess(s, g); assert.equal(e.Title, "Mom's birthday"); assert.equal(utcDay(e.StartAt), '2027-05-03'); const mom = s.get('People', e.ForPersonID); assert.deepEqual([mom.FirstName, mom.Birthdate ?? null], ['Mom', null]); assert.equal(s.where('FamilyMembers', { PersonID: mom.ID })[0].IsChild, 0); assert.equal(first(s, "Mom's birthday May 3").have, true); }
  const s = fresh(); const g = first(s, "Mom's birthday May 3 1950"); assert.deepEqual([g.table, g.ask, g.preset.FirstName, g.preset.Birthdate], ['People', undefined, 'Mom', '1950-05-03']);
});
test('a day or time in a task\'s name becomes its due date', () => {
  const a = dayInName('call the dentist Tuesday'); assert.deepEqual([a.Name, dayOf('Tasks', a, 'DueDate'), a.HasDueTime], ['Call the dentist', '2026-12-29', 0]); const b = dayInName('call the dentist Tuesday at 3pm'); assert.deepEqual([b.Name, new Date(b.DueDate).getHours(), b.HasDueTime], ['Call the dentist', 15, 1]);
  for (const q of ['Call the dentist', 'May', '', null, 'Read about Friday Night Lights']) { const r = dayInName(q); if (r) assert.fail(`${q}: ${nice(utcDay(r.DueDate))}`); }
});
test('dose times: as many as the day needs, saved as the schedule', () => {
  assert.deepEqual(['Daily', 'Twice daily', 'Three times daily', 'As needed', null].map(slotCount), [1, 2, 3, 0, 0]); assert.deepEqual(doseSlots('Twice daily', ['20:00', '08:00'], '2026-12-25').map((x) => [x.TimeText, x.RecurrenceRule]), [['08:00', 'FREQ=DAILY'], ['20:00', 'FREQ=DAILY']]); assert.deepEqual(doseSlots('Daily', ['', undefined], '2026-12-25'), [], 'no time typed, none made up');
});
test('a school picker offers schools, a bank picker banks, and another only when it was used before', () => {
  const s = fresh(); app.store = s; const org = (Name, OrganizationType) => s.save('Organizations', { Name, OrganizationType }); const [school, bank, shop] = [org('Dillon High', 'School'), org('Bedford Falls Building and Loan', 'Bank or credit union'), org('Night Vale Radio', 'Radio station')]; const f = (t, c) => fitsFor(s.t(t), s.t(t).byName.get(c)); const kinds = (g) => [school, bank, shop].map((r) => g(r));
  assert.deepEqual(kinds(f('SchoolApplications', 'OrganizationID')), [true, false, false]); assert.deepEqual(kinds(f('Accounts', 'OrganizationID')), [false, true, false]); assert.equal(f('PersonOrganizations', 'OrganizationID'), null); assert.deepEqual(f('SchoolApplications', 'OrganizationID').type, { OrganizationType: 'School' });
});
test('a year alone is offered for a birthday, never for a day something is due', () => {
  const s = fresh(); const ok = (t, c) => yearOk(s.t(t), s.t(t).byName.get(c)); assert.ok(ok('People', 'Birthdate')); assert.ok(ok('Belongings', 'PurchaseDate')); for (const [t, c] of [['RecurringTransactions', 'NextDueDate'], ['ServiceSubscriptions', 'RenewalDate'], ['ExpectedPayments', 'DueDate'], ['JobApplications', 'AppliedDate'], ['Contracts', 'EndDate']]) assert.ok(!s.t(t).byName.get(c) || !ok(t, c), `${t}.${c}`);
  assert.equal(exampleOf('e.g. Netflix, YMCA'), 'Such as Netflix, YMCA'); assert.equal(exampleOf('e.g. Netflix,'), 'Such as Netflix');
});
test('a list shows what is due soonest first and what is over last, unless you picked an order', () => {
  const s = fresh(); const add = (Name, Status, RenewalDate) => s.save('ServiceSubscriptions', { Name, Status, RenewalDate, Cost: 5 }); add('Gone', 'Canceled', '2026-12-26'); add('Later', 'Active', '2027-03-01'); add('No day', 'Active', null); add('Soon', 'Active', '2026-12-28'); const b = { table: 'ServiceSubscriptions', view: 'list' }; const n = (x) => rowsFor(s, x).map((r) => r.Name);
  assert.deepEqual(n(b), ['Soon', 'Later', 'No day', 'Gone']); assert.deepEqual(n({ ...b, sort: 'Name', picked: true }), ['Gone', 'Later', 'No day', 'Soon']);
});
test('the tip tool says nothing until a bill is typed, and a split is never short', () => {
  assert.equal(tipSplit({ pct: '20%' }).lines, undefined); assert.equal(tipSplit({ bill: 60, pct: '20%' }).headline, '$72.00 with the tip'); const r = tipSplit({ bill: 100, pct: 'No tip', ways: 3 }); assert.equal(r.headline, '$33.34 each'); assert.match(r.lines.at(-1).note, /2 cents more/); assert.match(tipSplit({ bill: 10, ways: 0 }).headline, /between 1 and 100/);
  const live = [['D02', D02]]; for (const q of ['tip', 'split the bill']) assert.match(JSON.stringify(startHere(q, live, {})[0] ?? null), /D02--tip/, q);
});
test('a doctor typed alone is yours and saves in one press, and hours open their own page', async () => {
  const { pageAsked } = await import('../app/core/find.js'); for (const q of ['Dr. Patel 607-555-0142', 'Dr. Susan Chen', 'my doctor is Dr. Patel']) { const s = fresh(); const g = first(s, q); assert.equal(g.table, 'PatientDoctors', q); assert.equal(g.ask, undefined, q); const r = saveGuess(s, g); assert.equal(r.PersonID, s.me().ID, q); assert.ok(s.get('Doctors', r.DoctorID), q); }
  for (const q of ['track my hours', 'log my hours', 'enter hours worked']) assert.equal(pageAsked(q).to, 't-A01--log', q); assert.equal(pageAsked('track my package'), null);
});
