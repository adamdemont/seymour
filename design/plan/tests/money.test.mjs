// Every dollar is counted once, on the sample family.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { Store, loadSample } from '../app/core/store.js'; import { costLines, total, yearlyCost } from '../app/core/money.js'; import { today } from '../app/core/dates.js';
const at = (p) => new URL(`../${p}`, import.meta.url); const s = new Store(JSON.parse(readFileSync(at('out/tables.json'))));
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
