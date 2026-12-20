import { test } from 'node:test';
import assert from 'node:assert/strict';
import { daysOf, tripState, isPast, nextTrip, tripDays } from './travel.js';

test('Trips: where a trip stands on a day, and which one shows first', () => {
  const ash = { Name: 'Asheville', StartDate: '2026-12-24', EndDate: '2026-12-27', Status: 'Booked', CreatedAt: 1 };
  assert.deepEqual(tripState(ash, '2026-12-15'), { state: 'coming', n: 9, of: 4 });
  assert.deepEqual(tripState(ash, '2026-12-25'), { state: 'on', n: 2, of: 4 });
  assert.equal(tripState(ash, '2026-12-28').state, 'over');
  assert.equal(tripState({ ...ash, Status: 'Cancelled' }, '2026-12-15').state, 'over', 'a canceled trip is behind you'); // (its API's spelling)
  assert.equal(tripState({ Name: 'Someday', Status: 'Planning' }, '2026-12-15').state, 'open');
  // An end before the start is read as a one-day trip, never guessed longer.
  assert.deepEqual(daysOf({ StartDate: '2026-12-24', EndDate: '2026-12-20' }), { start: '2026-12-24', end: '2026-12-24' });
  assert.ok(isPast({ StartDate: '2026-10-09', EndDate: '2026-10-12', Status: 'Booked' }, '2026-12-15'));
  const col = { Name: 'Columbus', StartDate: '2027-01-08', EndDate: '2027-01-11', Status: 'Planning', CreatedAt: 2 };
  const idea = { Name: 'Iceland', Status: 'Planning', CreatedAt: 3 };
  assert.equal(nextTrip([col, idea, ash], '2026-12-15')?.Name, 'Asheville');
  assert.equal(nextTrip([col, idea, ash], '2026-12-26')?.Name, 'Asheville', 'the trip you are on comes first');
  assert.equal(nextTrip([idea], '2026-12-15')?.Name, 'Iceland');
  assert.equal(nextTrip([], '2026-12-15'), null);
  assert.deepEqual(tripDays('2026-12-30', '2027-01-02'), ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  assert.equal(tripDays('2026-01-01', '2026-12-31').length, 21, 'a long trip shows its first three weeks');
});
