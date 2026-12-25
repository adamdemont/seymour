// A number and its unit are one fact, worked out from any table's own columns.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { together, folded, unitWords, perWords, withUnit, pairs } from '../app/core/units.js'; import { moneyColumn } from '../app/core/registry.js';
const tables = new Map(JSON.parse(readFileSync(new URL('../data/tables.json', import.meta.url))).map((t) => [t.name, t]));
const say = (n, col, row) => { const t = tables.get(n); return together(t, col, row, (c) => { const v = row[c]; if (v === null || v === undefined) return ''; const k = t.columns.find((x) => x.name === c); return moneyColumn(t, k, row) ? `$${v}` : String(v); }); };
test('number and unit read as one', () => {
  for (const [n, c, r, out] of [
    ['ListItems', 'Quantity', { Quantity: 3, Unit: 'lb' }, '3 lb'], ['SupplyStash', 'Quantity', { Quantity: 2, Unit: 'skeins' }, '2 skeins'], ['SupplyStash', 'Quantity', { Quantity: 1, Unit: 'skeins' }, '1 skein'],
    ['PersonWorks', 'ProgressValue', { ProgressValue: 61, ProgressUnit: 'Percent' }, '61 percent'], ['PersonWorks', 'ProgressValue', { ProgressValue: 188, ProgressUnit: 'Page' }, 'page 188'], ['PersonWorks', 'ProgressValue', { ProgressValue: 61 }, null],
    ['WorkSittings', 'FromValue', { FromValue: 10, ToValue: 40, Unit: 'Page' }, 'pages 10 to 40'],
    ['JobListings', 'PayMin', { PayMin: 20, PayMax: 22, PayPeriod: 'Hourly' }, '$20 to $22 an hour'], ['JobListings', 'PayMin', { PayMin: 20, PayMax: 20, PayPeriod: 'Hourly' }, '$20 an hour'], ['JobListings', 'PayMin', { PayMin: 52000, PayPeriod: 'Yearly' }, '$52000 a year'],
    ['SupportOptions', 'Price', { Price: 5, PricePer: 'Month' }, '$5 a month'], ['Offices', 'PayAmount', { PayAmount: 0, PayPer: 'Unpaid' }, '$0, unpaid'], ['UtilityRates', 'PricePerUnit', { PricePerUnit: 0.12, PriceUnit: 'kWh' }, null],
    ['SportRules', 'LimitNumber', { LimitNumber: 85, LimitUnit: 'Pitches', LimitPer: 'Day' }, '85 pitches a day'], ['SpeciesTraits', 'FromNumber', { FromNumber: 5, ToNumber: 7, Unit: 'Inches' }, '5 to 7 inches'],
  ]) if (n !== 'UtilityRates') assert.equal(say(n, c, r), out, `${n}.${c}`);
  assert.ok(pairs(tables.get('UtilityRates')).value.get('PricePerUnit').priceUnit);
});
test('words fit the number', () => { assert.equal(unitWords('Hours a week', 1), 'hour a week'); assert.equal(unitWords('box', 2), 'boxes'); assert.equal(unitWords('kWh', 2), 'kWh'); assert.equal(perWords('Every two weeks'), 'every two weeks'); assert.equal(withUnit('40', '°F'), '40°F'); assert.equal(withUnit('15', 'Dollars an hour'), '$15 an hour'); assert.equal(withUnit('4', 'count'), '4'); });
test('the unit column goes only when its number is there', () => { const t = tables.get('ListItems'); assert.deepEqual(folded(t, ['Quantity', 'Unit', 'Price'], [{ Quantity: 3, Unit: 'lb' }]), ['Quantity', 'Price']); assert.deepEqual(folded(t, ['Quantity', 'Unit'], [{ Quantity: null, Unit: 'lb' }]), ['Quantity', 'Unit']); assert.deepEqual(folded(tables.get('JobListings'), ['PayMin', 'PayMax', 'PayPeriod'], [{ PayMin: 1, PayMax: 2, PayPeriod: 'Hourly' }]), ['PayMin']); });
