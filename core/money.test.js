// Money on a task (5.3.4): amounts read and written, and what a repeat comes to.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toMinor, moneyWords, plainAmount, timesAYear, perYear, perMonth, digitsOf } from './money.js';

test('what you type, in the smallest unit', () => {
  assert.equal(toMinor('15.49', 'USD'), 1549);
  assert.equal(toMinor('$15.49', 'USD'), 1549);
  assert.equal(toMinor('1,234.50', 'USD'), 123450);
  assert.equal(toMinor('15,49', 'EUR'), 1549, 'a decimal comma');
  assert.equal(toMinor('1.234,50', 'EUR'), 123450);
  assert.equal(toMinor('12', 'USD'), 1200);
  assert.equal(toMinor('1200', 'JPY'), 1200, 'yen has no cents');
  assert.equal(digitsOf('JPY'), 0);
  for (const bad of ['', 'abc', '-5', '1.2.3', 'free']) assert.equal(toMinor(bad, 'USD'), null, bad);
});

test('an amount in words, and in its box', () => {
  assert.equal(moneyWords(1549, 'USD', 'en-US'), '$15.49');
  assert.equal(moneyWords(4000, 'USD', 'en-US'), '$40');
  assert.equal(moneyWords(120050, 'GBP', 'en-GB'), '£1,200.50');
  assert.equal(moneyWords(1200, 'JPY', 'en-US'), '¥1,200');
  assert.equal(plainAmount(1549, 'USD'), '15.49');
  assert.equal(plainAmount(4000, 'USD'), '40');
  assert.equal(plainAmount(1200, 'JPY'), '1200');
});

test('what a repeat comes to a month and a year', () => {
  assert.equal(timesAYear('FREQ=MONTHLY'), 12);
  assert.equal(timesAYear('FREQ=MONTHLY;INTERVAL=3;X-FROM=COMPLETION'), 4);
  assert.equal(timesAYear('FREQ=WEEKLY;INTERVAL=2'), 26);
  assert.equal(timesAYear('FREQ=WEEKLY;BYDAY=MO,WE,FR'), 156);
  assert.equal(timesAYear('FREQ=YEARLY'), 1);
  assert.equal(timesAYear(null), null);
  assert.equal(perYear(1549, 'FREQ=MONTHLY'), 18588);
  assert.equal(perMonth(12000, 'FREQ=YEARLY'), 1000);
  assert.equal(perYear(1549, null), null);
});
