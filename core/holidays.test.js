// Public holidays (7.8): the United States' federal holidays, worked out on the device.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { holidaysUS, holidaysBetween } from './holidays.js';

test('2026: every federal holiday on its date, and where a weekend moves the day off', () => {
  assert.deepEqual(holidaysUS(2026).map((h) => [h.day, h.name, h.observed]), [
    ['2026-01-01', "New Year's Day", null],
    ['2026-01-19', 'Martin Luther King Jr. Day', null],
    ['2026-02-16', "Washington's Birthday (Presidents' Day)", null],
    ['2026-05-25', 'Memorial Day', null],
    ['2026-06-19', 'Juneteenth', null],
    ['2026-07-04', 'Independence Day', '2026-07-03'],
    ['2026-09-07', 'Labor Day', null],
    ['2026-10-12', "Columbus Day / Indigenous Peoples' Day", null],
    ['2026-11-11', 'Veterans Day', null],
    ['2026-11-26', 'Thanksgiving Day', null],
    ['2026-12-25', 'Christmas Day', null],
  ]);
});

test('other years: the last Monday in May, the fourth Thursday in November, a Sunday observed on Monday', () => {
  const y27 = Object.fromEntries(holidaysUS(2027).map((h) => [h.name, h]));
  assert.equal(y27['Memorial Day'].day, '2027-05-31');
  assert.equal(y27['Thanksgiving Day'].day, '2027-11-25');
  assert.equal(y27['Juneteenth'].observed, '2027-06-18', 'a Saturday: the Friday before');
  assert.equal(y27['Christmas Day'].observed, '2027-12-24');
  assert.equal(Object.fromEntries(holidaysUS(2028).map((h) => [h.name, h]))["New Year's Day"].observed, '2027-12-31', 'a Saturday New Year: the Friday before, in the year before');
  assert.equal(Object.fromEntries(holidaysUS(2023).map((h) => [h.name, h]))["New Year's Day"].observed, '2023-01-02', 'a Sunday: the Monday after');
});

test('between two days, across a new year; no rules, no holidays', () => {
  assert.deepEqual(holidaysBetween('US', '2026-12-20', '2027-01-20').map((h) => h.day), ['2026-12-25', '2027-01-01', '2027-01-18']);
  assert.deepEqual(holidaysBetween('FR', '2026-01-01', '2026-12-31'), []);
});
