// Every dollar is counted once, on the sample family.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { runTool, toolFields } from '../app/core/query.js'; import { Store, loadSample } from '../app/core/store.js'; import { costLines, costKeys, oddDates, sharedPayments, total, yearlyCost } from '../app/core/money.js'; import { addTo, clock, today } from '../app/core/dates.js';
// The sample's pay stubs are dated back from today, so one fixed day keeps the sums below the same all year.
clock.now = () => new Date(2026, 11, 25, 10).getTime();
const at = (p) => new URL(`../${p}`, import.meta.url); const s = new Store(JSON.parse(readFileSync(at('data/tables.json'))));
loadSample(s, readdirSync(at('sample/')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(at(`sample/${f}`)))));
const car = s.byKey('Vehicles', 'car-ecto'); const cost = () => yearlyCost(s, 'Vehicles', car).total;
test('a cost with the same payment on two records counts once', () => {
  const x = s.save('Transactions', { AccountID: s.all('Accounts')[0].ID, TransactionDate: today(), Amount: -80 }); const before = cost();
  s.save('RecordCosts', { EntityType: 'Vehicles', EntityKey: car.Key, CostDate: today(), Amount: 80, TransactionID: x.ID });
  s.save('RecordCosts', { EntityType: 'Vehicles', EntityKey: car.Key, CostDate: today(), Amount: 80, TransactionID: x.ID });
  assert.equal(Math.round((cost() - before) * 100), 8000);
});
test('an estimate never counts as spent', () => { const b = cost(); s.save('RecordCosts', { EntityType: 'Vehicles', EntityKey: car.Key, CostDate: today(), Amount: 500, IsEstimate: true }); assert.equal(cost(), b); });
test('a cost row that pays the amount on a record replaces it', () => { const n = s.byKey('AssociationNotices', 'e7-not-2'); const k = new Set([`AssociationNotices|${n.Key}`, 'RecordCosts|e-cost-3']); assert.equal(total(costLines(s, k)), 25); });
test('claim money paid to the shop is not a refund to you', () => { assert.deepEqual(s.money.get('ClaimPayments|d2-pay-ecto'), []); assert.equal(s.money.get('ClaimPayments|d2-pay-k9').length, 1); });
test('rent is a cost for a tenant and not for a landlord', () => {
  for (const p of s.all('RentPayments')) { const role = s.get('Leases', p.LeaseID).MyRole; const spent = s.money.get(`RentPayments|${p.Key}`).some((m) => m.MoneyKind === 'Spent'); if (role === 'Landlord') assert.equal(spent, false); }
});
// What a record counts as, as "Field Kind Amount" lines. Rows are named by table and key.
const rows = (t, key) => (s.money.get(`${t}|${key}`) ?? []).filter((m) => m.Amount).map((m) => `${m.MoneyField} ${m.MoneyKind} ${m.Amount}`);
const real = (t, key) => rows(t, key).filter((x) => !/ (Price|Saved) /.test(x));
const id = (t, key) => s.byKey(t, key).ID; const now = (t, set) => real(t, s.save(t, set).Key);
const me = id('People', 'p-rowan'); const partner = id('People', 'p-morgan'); const mom = id('People', 'p-agatha'); const friend = id('People', 'p-tina');
test('no amount on any record counts twice', () => { for (const [k, l] of s.money) assert.equal(new Set(l.map((m) => m.MoneyField)).size, l.length, k); });
test('a bounced rent check never counts, and the money that replaced it does', () => {
  assert.deepEqual(real('RentPayments', 'g1-pay-2'), []); assert.deepEqual([...real('RentPayments', 'g1-pay-3'), ...real('RentPayments', 'g1-pay-4')], ['Amount Spent 500', 'Amount Spent 365']);
  const LeaseID = id('Leases', 'g1-le-elm2'); for (const PaymentStatus of ['Pending', 'Bounced', 'Refunded']) assert.deepEqual(now('RentPayments', { LeaseID, Amount: 9, PaidDate: today(), PaymentStatus }), []);
});
test('borrowed, rented and leased things are neither bought nor owned', () => {
  for (const HeldAs of ['Borrowed', 'Rented or leased', "Landlord's", "Employer's", 'Keeping for someone']) assert.deepEqual(now('Belongings', { Name: 'Loaner', HeldAs, PurchasePrice: 50, EstimatedValue: 40, PurchaseDate: today() }), [], HeldAs);
  assert.deepEqual(now('Belongings', { Name: 'Mine', HeldAs: 'Owned', PurchasePrice: 50, EstimatedValue: 40, PurchaseDate: today() }), ['PurchasePrice Spent 50', 'EstimatedValue Owned 40']);
  assert.deepEqual(now('Vehicles', { Nickname: 'Leased car', HeldAs: 'Leased', PurchasePrice: 30000, PurchaseDate: today() }), []);
});
test('a bill someone else pays is not ours, and one a partner pays is', () => {
  assert.deepEqual(real('MedicalBills', 'f-mb-labs-ag'), []); const bill = (p) => now('MedicalBills', { ProviderName: 'Clinic', LeftToPay: 80, PaidByPersonID: p });
  assert.deepEqual([bill(null), bill(me), bill(partner), bill(mom)], [['LeftToPay Owed 80'], ['LeftToPay Owed 80'], ['LeftToPay Owed 80'], []]);
  const debt = (x) => now('DebtCollections', { OriginalCreditorText: 'Old bill', AmountYouAgree: 60, WhoseDebt: 'Mine', ...x });
  assert.deepEqual([debt({}), debt({ PaidByPersonID: mom }), debt({ Status: 'Settled' }), debt({ WhoseDebt: 'Not mine' }), debt({ MedicalBillID: id('MedicalBills', 'f-mb-newt-er') })], [['AmountYouAgree Owed 60'], [], [], [], []]);
});
test('of a shared cost only your part counts, whoever paid', () => {
  assert.deepEqual(real('RecordCosts', 'd1-cost-cabin-food'), ['MyShareAmount Spent 42']); assert.deepEqual(real('RecordCosts', 'k-cost-1'), ['MyShareAmount Spent 100']); assert.deepEqual(real('RecordCosts', 'i-cost-rosfly'), ['MyShareAmount Spent 306.2']);
  assert.deepEqual(real('RecordCosts', 'h-cost-8'), ['MyShareAmount Spent 34', 'OwedBackAmount OwedToYou 51']);
  const base = { EntityType: 'Vehicles', EntityKey: car.Key, CostDate: today(), Amount: 70 };
  assert.deepEqual([now('RecordCosts', { ...base, PaidByPersonID: friend }), now('RecordCosts', { ...base, OwedBackAmount: 70, ReimbursedAt: `${today()} 09:00` }), now('RecordCosts', { ...base, PaidByPersonID: partner })], [[], [], ['Amount Spent 70']]);
});
test('a plan, a hope or a claim is not money spent or owed', () => {
  assert.deepEqual(real('PetServiceVisits', 'g5-vi-3'), ['Cost Planned 45']); assert.deepEqual(real('ActivitySignups', 'c2-as-comets-spring'), ['Fee Planned 90']); assert.deepEqual(real('ActivitySignups', 'c2-as-razor'), ['NextPaymentAmount Planned 70']);
  assert.deepEqual(real('TicketPackages', 'c2-pkg-kings'), []); assert.deepEqual(real('Rebates', 'd2-reb-filters'), []); assert.deepEqual(real('GovernmentCases', 'e4-case-hubcap'), []); assert.deepEqual(real('StagePerformances', 'c2-perf-spot'), []);
  for (const t of ['NegotiationPlans', 'NegotiationRounds', 'LegalMatters', 'MatterClaims', 'DivisionItems', 'SupportOrders', 'Contracts', 'EstateItems', 'SurvivorMoneyLines']) for (const r of s.all(t)) assert.ok(!rows(t, r.Key).some((x) => / (Planned|Owed|OwedToYou|Owned) /.test(x)), `${t} ${r.Key}`);
});
test('what is on another bill already is not added again', () => {
  const VehicleID = car.ID; const log = (EnergyType) => now('FuelLogs', { VehicleID, FilledAt: `${today()} 08:00`, EnergyType, TotalCost: 7 });
  assert.deepEqual([log('Fuel'), log('Home charge'), log('Free charge')], [['TotalCost Spent 7'], [], []]);
  assert.equal(['g1-qp-p1', 'g1-qp-p2'].flatMap((k) => real('ServiceQuotePayments', k)).length, 0); assert.deepEqual(real('MaintenanceLogs', 'g1-ml-panel'), ['Cost Spent 1900']);
  const PayStubID = s.all('PayStubs')[0].ID; assert.deepEqual(now('TimeEntries', { WorkDate: today(), PersonOrganizationID: id('PersonOrganizations', 'a1-job-care'), EarnedAmount: 60, PaidDate: today(), PayStubID }), []);
});
test('what you still owe goes down as you pay, and stops when it is settled', () => {
  assert.deepEqual(real('AssociationNotices', 'e7-not-2').sort(), ['AmountPaid Spent 25', 'LeftToPay Owed 25']); assert.deepEqual(real('LoanDetails', 'd1-loan-store'), []); assert.deepEqual(real('Leases', 'g1-le-elm1'), []); assert.deepEqual(real('Leases', 'g1-le-elm2'), []);
  assert.deepEqual(real('TimeEntries', 'a1-te-12'), ['EarnedAmount OwedToYou 60']); assert.deepEqual(real('MoneyDisputes', 'd1-disp-pump'), []);
});
test('selling your own used thing is not income, and selling what you made is', () => {
  assert.deepEqual(real('ItemSales', 'g6-sale-falcon'), []); assert.deepEqual(real('ItemSales', 'c1-sale-mitts').sort(), ['SalePrice Earned 28', 'SalesTaxCollected Owed 1.89']); assert.deepEqual(real('CourseBooks', 'b-bk-6').sort(), ['Price Spent 64', 'SoldForAmount Refunded 30']);
});
test('a foreign price is converted once, on its own row', () => {
  for (const c of s.all('RecordCosts').filter((x) => x.PaidCurrencyCode)) assert.ok(Math.abs(c.PaidAmount * c.ExchangeRate - c.Amount) < 0.01, c.Key);
  for (const r of s.all('Reservations').filter((x) => x.CostInTheirCurrency)) assert.ok(Math.abs(r.CostInTheirCurrency * r.ExchangeRate - r.Cost) < 0.01, r.Key);
  assert.equal(s.one('Settings', { SettingKey: 'currency' }).SettingValue, 'USD');
});
test('a gift counts when it is given, and a friend\'s part comes off', () => {
  assert.deepEqual([real('Gifts', 'd2-gift-scope'), real('GiftClaims', 'd2-claim-2')], [['Cost Spent 140'], ['ShareAmount Refunded 40']]);
  const gift = (x) => now('Gifts', { Description: 'Scarf', Cost: 20, GiftDate: today(), Direction: 'Given', Status: 'Given', ...x });
  assert.deepEqual([gift({}), gift({ Status: 'Planned' }), gift({ Status: 'Returned' }), gift({ Direction: 'Received', Status: 'Received' })], [['Cost Spent 20'], ['Cost Planned 20'], [], []]);
});
test('a thing that went back whole costs nothing, and its refund is not taken off again', () => {
  assert.deepEqual(now('Belongings', { Name: 'Blender', HeldAs: 'Owned', Status: 'Returned', PurchasePrice: 90, PurchaseDate: today() }), []);
  assert.deepEqual(real('Returns', 'd2-ret-blender'), ['ReturnCost Spent 15']); assert.deepEqual(now('Returns', { Status: 'Kept it', RefundReceived: 12, RefundDate: today() }), ['RefundReceived Refunded 12']);
});
test('money lost to a scam counts once, and not when an order has it', () => { assert.deepEqual(real('ScamChecks', 'e4-scam-2'), ['AmountLost Spent 89']); assert.deepEqual(real('ScamChecks', 'd2-scam-drone'), []); });
test('a charge made twice and sent back leaves the real price', () => { assert.equal(total(costLines(s, new Set(['Permits|e7-per-shed', 'RecordCosts|e-cost-permit2', 'GovernmentCases|e4-case-refund']))), 85); assert.equal(total(costLines(s, new Set(['Permits|e7-per-camp', 'RecordCosts|e7-cost-campback']))), 0); });
test('no bank payment is counted for more than it was', () => {
  const tx = new Map(s.all('Transactions').map((t) => [t.ID, t])); const sums = new Map(); for (const l of costLines(s, [...s.money.keys()])) if (tx.has(l.TransactionKey) && l.MoneyKind === 'Spent') sums.set(l.TransactionKey, (sums.get(l.TransactionKey) ?? 0) + l.Amount);
  for (const [k, v] of sums) { const t = tx.get(k); if (t.Amount < 0) assert.ok(v <= -t.Amount + 0.01, `${t.Key}: ${v} of ${t.Amount}`); }
});
test('what another person buys, owns or gets done is not our money', () => {
  assert.deepEqual([real('Belongings', 'tp-b-cuff'), real('Belongings', 'g3-b-desk'), real('GroomingVisits', 'f-gv-a1'), real('EstateDocuments', 'h3-doc-tod'), real('InsurancePolicies', 'd2-pol-mom-life'), real('DentalTreatments', 'f-dt-ag-crown4'), real('Surgeries', 'f-su-agatha-cataract')], [[], [], [], [], [], [], []]);
  assert.deepEqual(real('GroomingVisits', 'f-gv-e').sort(), ['Cost Spent 22', 'Tip Spent 5']);
  const BelongingID = s.save('Belongings', { Name: 'Shawl', HeldAs: 'Owned', OwnerPersonID: mom, PurchasePrice: 30, PurchaseDate: today() }).ID; assert.deepEqual(now('Gifts', { Description: 'Shawl', Direction: 'Given', Status: 'Given', Cost: 30, GiftDate: today(), PersonID: mom, BelongingID }), ['Cost Spent 30']);
});
test('a bill part paid is what is left, a fine is owed once you choose to pay, and advice is only a price', () => {
  assert.deepEqual(real('SchoolFees', 'b-fee-6').sort(), ['AmountPaid Spent 15', 'LeftToPay Owed 15']); assert.deepEqual(real('SchoolFees', 'b-fee-9'), ['Amount Owed 972']); assert.deepEqual(real('SchoolFees', 'b-fee-10'), []);
  const fine = (x) => now('FineTickets', { TicketType: 'Parking', FineAmount: 40, ...x }); assert.deepEqual([fine({}), fine({ MyChoice: 'Pay' }), fine({ Status: 'Guilty', MyChoice: 'Fight' }), fine({ Status: 'Dismissed' })], [['FineAmount Planned 40'], ['FineAmount Owed 40'], ['FineAmount Owed 40'], []]);
  assert.deepEqual([real('DentalTreatments', 'f-dt-crown19'), real('DentalTreatments', 'f-dt-onlay19')], [[], []]); assert.deepEqual(real('Outages', 'i-out-storm'), []); assert.deepEqual(real('Outages', 'l-out-net'), ['CreditAsked OwedToYou 5']);
});
// ---------------------------------------------------------------- one payment, several records
const fresh = () => { const x = new Store(JSON.parse(readFileSync(at('data/tables.json')))); loadSample(x, readdirSync(at('sample/')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(at(`sample/${f}`))))); return x; };
const paidOnce = (amount, parts) => { const q = fresh(); const v = q.byKey('Vehicles', 'car-ecto'); const x = q.save('Transactions', { AccountID: q.all('Accounts')[0].ID, TransactionDate: today(), Amount: -amount }); const b = yearlyCost(q, 'Vehicles', v).total; for (const p of parts) q.save('RecordCosts', { EntityType: 'Vehicles', EntityKey: v.Key, CostDate: today(), Amount: p, TransactionID: x.ID }); return Math.round((yearlyCost(q, 'Vehicles', v).total - b) * 100) / 100; };
test('rows naming one payment never add up to more than it was', () => { assert.deepEqual([paidOnce(100, [100, 60]), paidOnce(80, [40, 40]), paidOnce(80, [80, 80]), paidOnce(100, [30, 30, 30]), paidOnce(100, [60, 60])], [100, 80, 80, 90, 100]); });
test('a cost row about a record that names the same payment and amount is the same cost', () => {
  const x = s.save('Transactions', { AccountID: s.all('Accounts')[0].ID, TransactionDate: today(), Amount: -500 });
  const b = s.save('Belongings', { Name: 'Lamp', HeldAs: 'Owned', PurchasePrice: 40, PurchaseDate: today(), TransactionID: x.ID }); s.save('RecordCosts', { EntityType: 'Belongings', EntityKey: b.Key, CostDate: today(), Amount: 40, TransactionID: x.ID });
  assert.equal(yearlyCost(s, 'Belongings', b).total, 40); assert.equal(sharedPayments(s).find((p) => p.t.ID === x.ID).counted, 40);
});
test('an amount names its own payment: the preparer, the refund, the deposit', () => {
  const pays = s.all('Transactions').slice(0, 3); const r = s.save('TaxReturns', { TaxYear: 2024, Jurisdiction: 'Federal', PreparerFee: 90, PreparerPaidDate: today(), PreparerFeeTransactionID: pays[0].ID, AmountPaid: 40, PaidDate: today(), PaymentTransactionID: pays[1].ID });
  const by = Object.fromEntries(s.money.get(`TaxReturns|${r.Key}`).map((m) => [m.MoneyField, m.TransactionKey])); assert.deepEqual([by.PreparerFee, by.AmountPaid], [pays[0].Key, pays[1].Key]); s.trash('TaxReturns', r.ID);
});
test('money friends chipped in comes off what the occasion cost', () => { const o = s.byKey('Occasions', 'd2-occ-swap'); const g = s.byKey('Gifts', 'd2-gift-scope').GiftDate; const l = costLines(s, costKeys(s, 'Occasions', o), { from: addTo(g, -30, 'days'), until: addTo(g, 30, 'days') }); assert.equal(total(l), 148.26); });
test('a cost that covers a year is spread over the year it covers', () => {
  const o = s.save('Organizations', { Name: 'Yearly Co' }); s.save('RecordCosts', { EntityType: 'Organizations', EntityKey: o.Key, CostDate: '2025-07-01', Amount: 365, CoversFromDate: '2025-07-01', CoversUntilDate: '2026-07-01' });
  const span = (from, until) => total(costLines(s, costKeys(s, 'Organizations', o), { from, until })); assert.deepEqual([span('2025-07-01', '2025-12-31'), span('2026-01-01', '2026-12-31'), span('2025-07-10', '2025-07-10'), span('2027-01-01', '2027-12-31'), span(null, null)], [184, 181, 1, 0, 365]);
});
test('the same bill each year on the same day counts once in a year', () => { const o = s.save('Organizations', { Name: 'Club' }); for (const CostDate of ['2025-03-05', '2026-03-05']) s.save('RecordCosts', { EntityType: 'Organizations', EntityKey: o.Key, CostDate, Amount: 50 }); assert.equal(yearlyCost(s, 'Organizations', o, '2026-03-05').total, 50); });
test('when a person starts sharing your money, what they paid is counted right away', () => {
  const before = s.money.get('RecordCosts|h-cost-8').length; const c = s.save('RecordCosts', { EntityType: 'Vehicles', EntityKey: car.Key, CostDate: today(), Amount: 33, PaidByPersonID: friend }); assert.deepEqual(real('RecordCosts', c.Key), []);
  s.save('People', { SharesMyMoney: 1 }, { id: friend }); assert.deepEqual(real('RecordCosts', c.Key), ['Amount Spent 33']); s.undo(); assert.deepEqual(real('RecordCosts', c.Key), []); assert.equal(s.money.get('RecordCosts|h-cost-8').length, before);
});
test('amounts with no date or a day still to come are found', () => { const q = fresh(); const c = q.save('RecordCosts', { EntityType: 'Vehicles', EntityKey: car.Key, CostDate: addTo(today(), 9, 'days'), Amount: 5 }); assert.ok(oddDates(q).later.some((m) => m.EntityKey === c.Key)); assert.ok(!oddDates(q, addTo(today(), 9, 'days')).later.some((m) => m.EntityKey === c.Key)); });

// ---- the finance tools, against sums worked out by hand
const tool = async (code, key, over = {}, q = fresh()) => { const t = (await import(at(`app/modules/${code}.js`))).default.tools.find((x) => x.key === key); const v = Object.fromEntries(toolFields(q, t).map((f) => [f.key, f.default ?? f.sample ?? null])); return runTool(q, t, { ...v, ...over }); };
const has = (r, x) => assert.ok(JSON.stringify(r).includes(x), `expected ${x}`);
test('the official figures come from their table, not from code', async () => {
  const q = fresh(); const before = (await tool('D09', 'figures', { year: '2026', group: 'Deduction' }, q)).table.rows.find((r) => r[0] === 'Standard deduction' && r[1] === 'Married filing jointly'); assert.equal(before[2], '$32,200');
  const f = q.one('OfficialFigures', (x) => x.Name === 'Standard deduction' && x.FigureYear === 2026 && x.FilingStatus === 'Married filing jointly'); q.save('OfficialFigures', { Value: 33000 }, { id: f.ID });
  has(await tool('D09', 'deductions', {}, q), '$33,000 standard');
});
test('the refund counts pay stubs with no year-to-date total', async () => { has(await tool('D09', 'estimate'), 'Federal refund of about $5,558'); });
test('both halves of a year with two mileage rates are shown with their days', async () => {
  // A day in another year is written with its year, so this looks from both sides of New Year.
  const real = clock.now; try {
    for (const [at, y] of [[new Date(2026, 11, 25, 10), ''], [new Date(2027, 0, 1, 10), ', 2026']]) { clock.now = () => at.getTime(); const r = await tool('D09', 'figures', { year: '2026', group: 'Mileage' }); has(r, `Business, Jan 1${y} to Jun 30${y}`); has(r, `Business, Jul 1${y} to Dec 31${y}`); }
  } finally { clock.now = real; }
});
test('a required withdrawal is the balance over the divisor, less what came out', async () => { assert.equal(Math.round((31880 / 25.5 - 800) * 100) / 100, 450.2); has(await tool('D07', 'must-take', { year: '2026' }), '$450.20'); });
test('net worth is what is owned less what is owed', async () => { const r = await tool('D07', 'net-worth'); has(r, '$232,654.48'); assert.equal(Math.round((395428.82 - 162774.34) * 100), 23265448); has(r, '$395,428.82'); has(r, '$162,774.34'); });
test('a coverage gap names the dollars the house is short', async () => { has(await tool('D06', 'gaps'), '$36,000'); });
test('a name swap draws from this year\'s names only', async () => { const r = await tool('D08', 'swap', { again: 'Yes' }); assert.equal(r.warn, null); assert.equal(r.save.rows.length, 4); assert.equal(new Set(r.save.rows.map((x) => x.set.GivesToPersonID)).size, 4); });
test('the bank statement is off by the swapped digits, then balances', async () => { assert.equal((await tool('D01', 'reconcile')).headline, 'Off by $27.00'); assert.equal((await tool('D01', 'reconcile', { ending: 8927.38 })).headline, 'It balances to the cent'); });
test('the same number is the same on every money screen', async () => {
  const mod = async (c) => (await import(`../app/modules/${c}.js`)).default; const run = (m, key) => runTool(s, m.tools.find((x) => x.key === key)); const val = (r, label) => r.lines.find((x) => x.label === label)?.value;
  const [d1, d2, d3, d4, d6, d7] = await Promise.all(['D01', 'D02', 'D03', 'D04', 'D06', 'D07'].map(mod));
  const spent = val(run(d2, 'month'), 'All spending this month'); assert.equal(val(run(d2, 'insights'), 'All spending this month'), spent); assert.ok(val(run(d2, 'meeting'), 'Came in, and all spending').endsWith(`and ${spent}`));
  const cards = s.where('GiftCards', (g) => g.Status === 'Ready to spend' && !g.ForGiftID).reduce((a, g) => a + (g.Balance ?? 0), 0); assert.ok(run(d4, 'spend').headline.startsWith(`$${cards.toFixed(2)}`));
  const owed = Number(run(d3, 'debts').headline.match(/\$([\d,.]+) owed/)[1].replace(/,/g, '')); const life = run(d6, 'life'); const n = (l) => Number(val(life, l).replace(/[$,]/g, '')); assert.ok(Math.abs(n('Debts') + n('Mortgage') - owed) < 1.01);
  assert.match(val(run(d7, 'net-worth'), 'Everything you owe'), new RegExp(owed.toLocaleString('en-US').replace('.', '\\.')));
  assert.match(run(d1, 'emergency').lines[0].note, /less what is saved for something else/); assert.match(run(d7, 'limits').warn, /not working with an HSA/);
});
test('a line of credit never makes card use look lower', async () => { const r = await tool('D03', 'card-use'); has(r, '18% of your limits'); assert.equal(Math.round((2057.1 / 11500) * 100), 18); });
test('gifts without the charity letter are left out in Taxes and in Giving alike', async () => { has(await tool('D05', 'deduction', { year: '2026' }), '$555.87'); has(await tool('D09', 'estimate'), '-$556'); });
test('a spoken deal has less time in small claims than a written one', async () => { has(await tool('H02', 'small-claims', { about: 'A written deal' }), '6 years'); has(await tool('H02', 'small-claims', { about: 'A spoken deal' }), '4 years'); });
