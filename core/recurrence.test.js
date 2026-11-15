// When events happen: times in their own zone, and the dates repeating rules give.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { icalMoment, momentOf, wallOf, knownZone, parseRule, occurrences } from './recurrence.js';

const NY = 'America/New_York';
const iso = (/** @type {number} */ ms) => new Date(ms).toISOString();
const starts = (/** @type {[number, number | null][]} */ list) => list.map(([s]) => iso(s));

test('a time in its own zone, across daylight saving; Windows zone names; an unknown zone', () => {
  assert.equal(iso(/** @type {any} */ (icalMoment('20261117T190000', NY)).ms), '2026-11-18T00:00:00.000Z');
  assert.equal(iso(/** @type {any} */ (icalMoment('20260717T190000', NY)).ms), '2026-07-17T23:00:00.000Z');
  assert.equal(iso(/** @type {any} */ (icalMoment('20261117T190000Z', NY)).ms), '2026-11-17T19:00:00.000Z');
  assert.deepEqual(icalMoment('20261117', NY), { ms: Date.UTC(2026, 10, 17), allDay: true });
  assert.equal(knownZone('Eastern Standard Time'), NY);
  assert.equal(knownZone('/mozilla.org/20050126_1/America/New_York'), NY);
  assert.equal(knownZone('Nowhere/Special'), null);
  // 2:30 AM on the spring-forward day doesn't exist: it moves on an hour.
  assert.equal(iso(momentOf({ y: 2026, mo: 3, d: 8, h: 2, mi: 30 }, NY)), '2026-03-08T07:30:00.000Z');
  assert.deepEqual(wallOf(Date.UTC(2026, 10, 18, 0), NY), { y: 2026, mo: 11, d: 17, h: 19, mi: 0, s: 0 });
});

test('a rule\'s parts', () => {
  const r = /** @type {any} */ (parseRule('FREQ=MONTHLY;BYDAY=2TU,-1FR;INTERVAL=2;COUNT=6'));
  assert.equal(r.freq, 'MONTHLY');
  assert.equal(r.interval, 2);
  assert.equal(r.count, 6);
  assert.deepEqual(r.byDay, [{ n: 2, wd: 2 }, { n: -1, wd: 5 }]);
  assert.equal(parseRule('FREQ=HOURLY'), null);
});

test('weekly at 7 PM stays at 7 PM in its zone across the November change, and EXDATE takes a date away', () => {
  const e = { startsAt: /** @type {any} */ (icalMoment('20261020T190000', NY)).ms, endsAt: /** @type {any} */ (icalMoment('20261020T203000', NY)).ms, zone: NY,
    recurrence: 'RRULE:FREQ=WEEKLY;BYDAY=TU;COUNT=5\nEXDATE;TZID=America/New_York:20261027T190000' };
  const got = occurrences(e, 0, Date.UTC(2027, 0, 1));
  assert.deepEqual(starts(got), ['2026-10-20T23:00:00.000Z', '2026-11-04T00:00:00.000Z', '2026-11-11T00:00:00.000Z', '2026-11-18T00:00:00.000Z']);
  assert.equal(/** @type {number} */ (got[0][1]) - got[0][0], 90 * 60_000, 'each keeps its length');
});

test('the second Tuesday of each month until a date; the last Friday; the 15th; yearly; daily every other day', () => {
  const second = occurrences({ startsAt: /** @type {any} */ (icalMoment('20260908T190000', NY)).ms, zone: NY, recurrence: 'RRULE:FREQ=MONTHLY;BYDAY=2TU;UNTIL=20261231T235959Z' }, 0, Date.UTC(2028, 0, 1));
  assert.deepEqual(second.map(([s]) => wallOf(s, NY).d), [8, 13, 10, 8]);
  const lastFri = occurrences({ startsAt: Date.UTC(2026, 0, 30, 15), zone: 'UTC', recurrence: 'RRULE:FREQ=MONTHLY;BYDAY=-1FR;COUNT=3' }, 0, Date.UTC(2030, 0, 1));
  assert.deepEqual(starts(lastFri), ['2026-01-30T15:00:00.000Z', '2026-02-27T15:00:00.000Z', '2026-03-27T15:00:00.000Z']);
  const fifteenth = occurrences({ startsAt: Date.UTC(2026, 0, 15, 12), zone: 'UTC', recurrence: 'RRULE:FREQ=MONTHLY;COUNT=3' }, 0, Date.UTC(2030, 0, 1));
  assert.deepEqual(starts(fifteenth), ['2026-01-15T12:00:00.000Z', '2026-02-15T12:00:00.000Z', '2026-03-15T12:00:00.000Z']);
  const yearly = occurrences({ startsAt: Date.UTC(2026, 6, 4), allDay: true, recurrence: 'RRULE:FREQ=YEARLY' }, Date.UTC(2027, 0, 1), Date.UTC(2029, 0, 1));
  assert.deepEqual(starts(yearly), ['2027-07-04T00:00:00.000Z', '2028-07-04T00:00:00.000Z']);
  const other = occurrences({ startsAt: Date.UTC(2026, 0, 1, 9), zone: 'UTC', recurrence: 'RRULE:FREQ=DAILY;INTERVAL=2;COUNT=3' }, 0, Date.UTC(2030, 0, 1));
  assert.deepEqual(starts(other), ['2026-01-01T09:00:00.000Z', '2026-01-03T09:00:00.000Z', '2026-01-05T09:00:00.000Z']);
});

test('only the dates in range come back; a long-running series counts from its first date; RDATE adds one', () => {
  const weekly = { startsAt: Date.UTC(2020, 0, 6, 10), zone: 'UTC', recurrence: 'RRULE:FREQ=WEEKLY;COUNT=300\nRDATE:20261103T100000Z' };
  const got = occurrences(weekly, Date.UTC(2026, 9, 1), Date.UTC(2026, 11, 1));
  assert.ok(got.length > 0);
  assert.ok(got.every(([s]) => s >= Date.UTC(2026, 9, 1) && s < Date.UTC(2026, 11, 1)));
  assert.ok(starts(got).includes('2026-11-03T10:00:00.000Z'));
  // COUNT=300 weekly from January 2020 ends in October 2025: nothing in 2026 but the RDATE.
  assert.deepEqual(starts(got), ['2026-11-03T10:00:00.000Z']);
  // The weekday set in the first week: Mon and Thu, every other week.
  const pair = occurrences({ startsAt: Date.UTC(2026, 10, 2, 18), zone: 'UTC', recurrence: 'RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH;COUNT=4' }, 0, Date.UTC(2030, 0, 1));
  assert.deepEqual(starts(pair), ['2026-11-02T18:00:00.000Z', '2026-11-05T18:00:00.000Z', '2026-11-16T18:00:00.000Z', '2026-11-19T18:00:00.000Z']);
  // A one-off event: itself, when it's in range.
  assert.equal(occurrences({ startsAt: 5000, endsAt: 9000 }, 0, 10_000).length, 1);
  assert.equal(occurrences({ startsAt: 5000, endsAt: 9000 }, 9500, 10_000).length, 0);
});
