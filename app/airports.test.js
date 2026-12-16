import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { airportsFrom, useAirports, airportOf, findAirports, zonedMs, localIn, dayIn, airportWords } from './airports.js';

useAirports(airportsFrom(JSON.parse(readFileSync(new URL('../core/airports.json', import.meta.url), 'utf8'))));

test('Airports: known by code, typed any way, and found by city or name', () => {
  assert.equal(airportOf('tpa')?.zone, 'America/New_York');
  assert.equal(airportOf('AVL Asheville Regional Airport')?.city, 'Asheville');
  assert.equal(airportOf('XQZ'), null);
  assert.equal(airportOf('Tampa'), null, 'a city alone is not a code');
  assert.equal(findAirports('TPA')[0].code, 'TPA');
  assert.ok(findAirports('denver').some((a) => a.code === 'DEN'));
  assert.equal(findAirports('tampa')[0].code, 'TPA', 'the international airport first');
  assert.ok(findAirports('tam').some((a) => a.code === 'TPA'));
  assert.equal(findAirports('d').length, 0, 'one letter finds nothing yet');
  assert.ok(findAirports('lon', 8).length <= 8);
  assert.match(airportWords(/** @type {any} */ (airportOf('TPA'))), /^TPA · Tampa International Airport, Tampa, Florida$/);
});

test('Airports: a flight time is the airport clock, in and out, across daylight saving', () => {
  // 10:05 AM in Tampa on December 24 is 15:05 UTC (Eastern Standard Time).
  assert.equal(zonedMs('2026-12-24T10:05', 'America/New_York'), Date.UTC(2026, 11, 24, 15, 5));
  // 11:32 AM in Denver in July is 17:32 UTC (Mountain Daylight Time).
  assert.equal(zonedMs('2026-07-04T11:32', 'America/Denver'), Date.UTC(2026, 6, 4, 17, 32));
  // Tokyo has no daylight saving: 9:00 AM is midnight UTC.
  assert.equal(zonedMs('2027-03-01T09:00', 'Asia/Tokyo'), Date.UTC(2027, 2, 1, 0, 0));
  // A clock time the spring-forward hour skips reads an hour later, never earlier.
  const skipped = zonedMs('2027-03-14T02:30', 'America/New_York');
  assert.equal(localIn(/** @type {number} */ (skipped), 'America/New_York'), '2027-03-14T03:30');
  // Round trip, and the day it falls on there (a red-eye lands the next day).
  const ms = Date.UTC(2026, 11, 25, 4, 40);
  assert.equal(localIn(ms, 'America/Los_Angeles'), '2026-12-24T20:40');
  assert.equal(dayIn(ms, 'America/New_York'), '2026-12-24');
  assert.equal(dayIn(ms, 'Europe/London'), '2026-12-25');
  assert.equal(zonedMs('not a time', 'America/New_York'), null);
  assert.equal(zonedMs('2026-12-24', 'America/New_York'), null);
});
