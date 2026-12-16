// Repeating payments in your bank files (December 16).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { repeating, after } from './repeating.js';

const tx = (/** @type {string} */ payee, /** @type {string} */ date, /** @type {number} */ amount) => ({ payee, date, amount });

test('a steady monthly payee is offered with its next date; a changing amount is variable; one-offs, money in and stopped ones are not', () => {
  const txs = [
    tx('POS STREAMBOX 800-555', '2026-09-03', -15.99), tx('STREAMBOX', '2026-10-03', -15.99), tx('Streambox', '2026-11-03', -15.99), tx('STREAMBOX', '2026-12-03', -17.99),
    tx('CITY POWER CO', '2026-09-20', -88.10), tx('CITY POWER CO', '2026-10-19', -120.55), tx('CITY POWER CO', '2026-11-21', -97.00),
    tx('GREEN GROCER', '2026-11-02', -40), tx('GREEN GROCER', '2026-11-05', -12), tx('GREEN GROCER', '2026-11-20', -61),
    tx('PAYROLL ACME', '2026-10-01', 2000), tx('PAYROLL ACME', '2026-11-01', 2000), tx('PAYROLL ACME', '2026-12-01', 2000),
    tx('OLD GYM', '2026-03-01', -30), tx('OLD GYM', '2026-04-01', -30), tx('OLD GYM', '2026-05-01', -30),
    tx('DOMAIN HOST', '2025-12-10', -20), tx('DOMAIN HOST', '2026-12-09', -20),
  ];
  const r = repeating(txs, [], [], '2026-12-16');
  assert.deepEqual(r.map((x) => [x.payee, x.frequency, x.amount, x.variable, x.due, x.times]), [
    ['STREAMBOX', 'Monthly', 17.99, true, '2027-01-03', 4],
    ['CITY POWER CO', 'Monthly', 97, true, '2026-12-21', 3],
    ['DOMAIN HOST', 'Annually', 20, false, '2027-12-09', 2],
  ]);
});

test('payees already on Bills, or said not to be bills, are left out', () => {
  const txs = [tx('STREAMBOX', '2026-10-03', -9), tx('STREAMBOX', '2026-11-03', -9), tx('STREAMBOX', '2026-12-03', -9), tx('NEWSPAPER', '2026-10-05', -4), tx('NEWSPAPER', '2026-11-05', -4), tx('NEWSPAPER', '2026-12-05', -4)];
  assert.deepEqual(repeating(txs, [{ payee: 'Streambox' }], [], '2026-12-16').map((x) => x.key), ['newspaper']);
  assert.deepEqual(repeating(txs, [], ['newspaper', 'streambox'], '2026-12-16'), []);
});

test('a beat keeps a day the month lacks', () => {
  assert.equal(after('2026-01-31', 'Monthly'), '2026-02-28');
  assert.equal(after('2026-12-30', 'Biweekly'), '2027-01-13');
});
