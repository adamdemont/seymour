// Reading text in scans (core/scan-words.js): the date and kind suggested from a page's words.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firstDate, kindOf } from './scan-words.js';

test('the first real date on a page, however it is written', () => {
  assert.equal(firstDate('Statement date: December 5, 2026. Due 01/02/2027'), '2026-12-05');
  assert.equal(firstDate('Paid 12/05/26 at noon'), '2026-12-05');
  assert.equal(firstDate('Issued 2026-03-31'), '2026-03-31');
  assert.equal(firstDate('Sept. 9, 1985'), '1985-09-09');
  assert.equal(firstDate('Room 13/45/2026 and Feb 30, 2026'), null, 'not a real day');
  assert.equal(firstDate('no dates here'), null);
});

test('what kind of paper the words say it is', () => {
  assert.equal(kindOf('Form W-2 Wage and Tax Statement'), 'Tax form');
  assert.equal(kindOf('Patient: Sample Person'), 'Medical');
  assert.equal(kindOf('SUBTOTAL 12.00 TOTAL DUE 13.02'), 'Receipt');
  assert.equal(kindOf('Dear Sample,\\nThank you'), 'Letter');
  assert.equal(kindOf('Lorem ipsum'), null);
});
