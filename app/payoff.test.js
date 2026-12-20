// The payoff plan's arithmetic (Liabilities, Round 3, December 17).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { payoff } from './payoff.js';

test('a debt with no interest is paid off in balance ÷ payment months, with no interest', () => {
  const r = payoff([{ name: 'A', balance: 1000, apr: 0, min: 100 }], 0);
  assert.equal(r.months, 10);
  assert.equal(r.interest, 0);
  assert.equal(r.order[0].month, 10);
});

test('the extra goes on the first debt, and its minimum rolls into the next once it is paid off', () => {
  const r = payoff([{ name: 'A', balance: 300, apr: 0, min: 50 }, { name: 'B', balance: 600, apr: 0, min: 50 }], 50);
  // A gets 100 a month: gone in 3. B gets 50 a month for 3 (450 left), then 150: gone 3 months later.
  assert.equal(r.order[0].month, 3);
  assert.equal(r.order[1].month, 6);
  assert.equal(r.months, 6);
});

test('interest is added each month at the rate over twelve', () => {
  const r = payoff([{ name: 'A', balance: 1200, apr: 12, min: 2000 }], 0);
  assert.equal(r.months, 1);
  assert.equal(Math.round(r.interest * 100) / 100, 12);
});

test('payments smaller than the interest never pay it off', () => {
  const r = payoff([{ name: 'A', balance: 10_000, apr: 24, min: 100 }], 0);
  assert.equal(r.months, null);
});
