import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accountWorth, assetWorth, netWorth, worthByMonth, utilization, monthlyInterest, perMonth, gain, guessType, pricesFrom } from './net-worth.js';

const acct = (o) => ({ key: 'acct:x', name: 'X', type: 'Checking', computed: 0, lastTx: null, txCount: 0, statements: '[]', holdings: null, pricedAt: null, ...o });

test('an account counts its newest figure: a newer statement, else transactions and holdings', () => {
  assert.deepEqual(accountWorth(acct({ computed: 120, lastTx: '2026-12-01', txCount: 3 })), { value: 120, from: 'transactions', date: '2026-12-01' });
  assert.equal(accountWorth(acct({ computed: 120, lastTx: '2026-11-01', txCount: 3, statements: JSON.stringify([{ d: '2026-12-10', v: 900 }]) })).value, 900);
  assert.equal(accountWorth(acct({ computed: 120, lastTx: '2026-12-12', txCount: 3, statements: [{ d: '2026-12-10', v: 900 }] })).value, 120);
  // A brokerage account: cash plus holdings.
  assert.equal(accountWorth(acct({ computed: 50, holdings: 1000, pricedAt: Date.UTC(2026, 11, 15) })).value, 1050);
  // Statements only.
  assert.equal(accountWorth(acct({ statements: [{ d: '2026-10-31', v: -2500 }] })).value, -2500);
});

test('net worth adds what you have and what you owe; a sold asset counts nothing', () => {
  const accounts = [acct({ computed: 5000 }), acct({ type: 'Credit Card', computed: -800 }), acct({ type: 'Mortgage', statements: [{ d: '2026-11-30', v: -200000 }] })];
  const assets = [
    { key: 'a', Name: 'Home', IsSold: 0, PurchasePrice: 250000, PurchaseDate: '2020', Value_: 320000, History: null },
    { key: 'b', Name: 'Car', IsSold: 0, PurchasePrice: 20000, PurchaseDate: '2022', Value_: null, History: null },
    { key: 'c', Name: 'Old car', IsSold: 1, PurchasePrice: 9000, PurchaseDate: '2015', Value_: 3000, History: null },
  ];
  assert.equal(assetWorth(assets[2]), 0);
  assert.deepEqual(netWorth(accounts, assets), { have: 345000, owe: -200800, net: 144200 });
});

test('net worth by month follows statements and valuations, and needs something dated', () => {
  assert.equal(worthByMonth([acct({ computed: 10 })], [], '2026-12-16', 3), null);
  const accounts = [acct({ statements: [{ d: '2026-10-31', v: 1000 }, { d: '2026-11-30', v: 1500 }] })];
  const assets = [{ key: 'a', Name: 'Watch', IsSold: 0, PurchasePrice: 400, PurchaseDate: '2026-11-05', Value_: 500, History: [{ d: '2026-11-05', v: 400 }, { d: '2026-12-01', v: 500 }] }];
  assert.deepEqual(worthByMonth(accounts, assets, '2026-12-16', 3), [1000, 1900, 2000]);
});

test('credit use, interest, saving per month and gains', () => {
  assert.equal(utilization(-450, 1500), 30);
  assert.equal(utilization(20, 1500), 0);
  assert.equal(utilization(-450, null), null);
  assert.equal(monthlyInterest(-1200, 24), 24);
  assert.equal(monthlyInterest(300, 24), 0);
  assert.equal(perMonth(6000, 1200, '2027-12', '2026-12-16'), 400);
  assert.equal(perMonth(6000, 6000, '2027-12', '2026-12-16'), 0);
  assert.equal(perMonth(6000, 0, null, '2026-12-16'), null);
  assert.equal(gain({ Value: 1500, CostBasis: 1000 }), 500);
  assert.equal(gain({ Value: null, CostBasis: 1000 }), null);
});

test('a holding type is guessed from its name, and crypto prices come from rates per dollar', () => {
  assert.equal(guessType('VANGUARD TOTAL STOCK MARKET ETF', 'VTI'), 'ETF');
  assert.equal(guessType('Vanguard 500 Index Fund Admiral Shares', 'VFIAX'), 'Mutual Fund');
  assert.equal(guessType('APPLE INC', 'AAPL'), 'Stock');
  assert.deepEqual(pricesFrom({ data: { rates: { BTC: '0.00002', ETH: '0.0004', JUNK: 'x' } } }, ['btc', 'ETH', 'JUNK', 'NONE']), { BTC: 50000, ETH: 2500 });
});
