import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sunDay, daylight, moon } from './sun.js';

const near = (got, want, minutes, what) => assert.ok(Math.abs(got - Date.parse(want)) <= minutes * 60_000, `${what}: ${new Date(got).toISOString()} vs ${want}`);

test('sunrise and sunset match the published times', () => {
  // New York City, June 21, 2024: 5:25 AM and 8:31 PM EDT (NOAA).
  const ny = sunDay(40.7128, -74.006, '2024-06-21');
  near(ny.rise, '2024-06-21T09:25:00Z', 2, 'NYC rise');
  near(ny.set, '2024-06-22T00:31:00Z', 2, 'NYC set');
  // Fort Myers, December 21, 2024: 7:12 AM and 5:42 PM EST.
  const fm = sunDay(26.6406, -81.8723, '2024-12-21');
  near(fm.rise, '2024-12-21T12:12:00Z', 3, 'Fort Myers rise');
  near(fm.set, '2024-12-21T22:42:00Z', 3, 'Fort Myers set');
  assert.ok(daylight(fm) > 620 && daylight(fm) < 635);
  // Utqiagvik, Alaska: no sunset in June, no sunrise in late December.
  assert.equal(sunDay(71.29, -156.79, '2024-06-21').up, 'day');
  assert.equal(sunDay(71.29, -156.79, '2024-12-21').up, 'night');
  assert.equal(daylight(sunDay(71.29, -156.79, '2024-12-21')), 0);
});

test('new and full moons match the published times', () => {
  // January 2024: full moon Jan 25 17:54 UTC, new moon Feb 9 22:59 UTC (USNO).
  const m = moon(Date.parse('2024-01-20T00:00:00Z'));
  near(m.nextFull, '2024-01-25T17:54:00Z', 10, 'full');
  near(m.nextNew, '2024-02-09T22:59:00Z', 10, 'new');
  assert.equal(m.phase, 'waxingGibbous');
  // December 2026: full moon Dec 24 01:28 UTC (USNO).
  near(moon(Date.parse('2026-12-16T12:00:00Z')).nextFull, '2026-12-24T01:28:00Z', 10, 'Dec 2026 full');
  assert.equal(moon(Date.parse('2024-01-25T12:00:00Z')).phase, 'full');
  assert.equal(moon(Date.parse('2024-01-11T12:00:00Z')).phase, 'new');
  assert.equal(moon(Date.parse('2024-01-18T03:53:00Z')).phase, 'firstQuarter');
});

test('the golden hour: the sun under 6 degrees, after sunrise and before sunset', () => {
  // Tampa on the June solstice: the sun climbs steeply, 6 degrees in about half an hour.
  const up = sunDay(27.95, -82.46, '2026-06-21');
  const golden = sunDay(27.95, -82.46, '2026-06-21', 6);
  const rise = /** @type {number} */ (up.rise), set = /** @type {number} */ (up.set);
  assert.ok(/** @type {number} */ (golden.rise) > rise && /** @type {number} */ (golden.set) < set);
  const minutes = (/** @type {number} */ ms) => Math.round(ms / 60_000);
  assert.ok(minutes(/** @type {number} */ (golden.rise) - rise) > 25 && minutes(/** @type {number} */ (golden.rise) - rise) < 45, String(minutes(/** @type {number} */ (golden.rise) - rise)));
  assert.equal(golden.noon, up.noon);
});
