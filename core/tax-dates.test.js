import { test } from 'node:test';
import assert from 'node:assert/strict';
import { taxDates, businessDay, workingYear } from './tax-dates.js';

const on = (year, id) => taxDates(year).find((d) => d.id === id)?.date;

test('the filing deadline moves past weekends and Emancipation Day, as the IRS moves it', () => {
  assert.equal(on(2026, 'file'), '2027-04-15'); // a Thursday
  assert.equal(on(2027, 'file'), '2028-04-18'); // Saturday the 15th; Emancipation Day observed Monday the 17th
  assert.equal(on(2021, 'file'), '2022-04-18'); // Friday the 15th was Emancipation Day observed
  assert.equal(on(2022, 'file'), '2023-04-18'); // Saturday; Emancipation Day observed Monday
  assert.equal(on(2023, 'file'), '2024-04-15');
});

test('estimated payments: April, June, September and January, on business days', () => {
  const d = taxDates(2026);
  assert.deepEqual(d.map((x) => x.id), ['q1', 'q2', 'q3', 'q4', 'file', 'extended']);
  assert.equal(on(2026, 'q2'), '2026-06-15');
  assert.equal(on(2026, 'q3'), '2026-09-15');
  assert.equal(on(2026, 'q4'), '2027-01-15'); // a Friday
  assert.equal(on(2027, 'q4'), '2028-01-18'); // Saturday the 15th, then Martin Luther King Jr. Day
  assert.equal(on(2026, 'extended'), '2027-10-15');
});

test('a business day is left alone; the year being gathered turns over after the deadline', () => {
  assert.equal(businessDay('2026-12-16'), '2026-12-16');
  assert.equal(workingYear('2026-12-16'), 2026);
  assert.equal(workingYear('2027-03-01'), 2026);
  assert.equal(workingYear('2027-04-15'), 2026);
  assert.equal(workingYear('2027-04-16'), 2027);
});
