// A project that's a trip (4.7; the module research, Travel top idea 1): its days and where,
// synced; its page's day by day from your events (an all-day one by its own day, a timed
// one by the time here) and what you wrote on those days.

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDevice, syncDevice } from './testing.js';
import * as store from './store.js';

process.env.TZ = 'America/Denver';
const NOW = Date.UTC(2026, 10, 26, 18);

test('a trip: its days and place on the project; its events and journal entries on those days, not the ones around them', async () => {
  const d = await syncDevice(0, { now: () => NOW });
  const trip = store.addProject({ name: 'Denver', now: NOW });
  d.change([...trip.changes, ...store.projectTrip(trip.key, { startsOn: '2026-12-03', endsOn: '2026-12-06', place: ' Denver, Colorado ' }, false, NOW)]);
  const p = d.ops.query('projects.item', { key: trip.key });
  assert.deepEqual([p.hasTrip, p.tripStart, p.tripEnd, p.tripPlace], [1, '2026-12-03', '2026-12-06', 'Denver, Colorado']);
  const ev = async (/** @type {string} */ title, /** @type {number} */ startsAt, allDay = false, going = true) => {
    const made = await store.addEvent({ title, startsAt, endsAt: null, allDay, zone: null, place: null, summary: null, recurrence: null, url: null, uid: null, now: NOW });
    d.change([...made.changes, ...(going ? store.going(made.key, 'Going') : [])]);
    d.ops.eventDates(`dates-${title}`, [{ item: made.key, dates: [[startsAt, null]] }]);
    return made.key;
  };
  // Denver is UTC-7: 11 PM on the 6th there is the 7th in UTC, still the trip's.
  await ev('Flight out', new Date(2026, 11, 3, 8).getTime());
  await ev('Late show', new Date(2026, 11, 6, 23).getTime());
  await ev('Museum day', Date.UTC(2026, 11, 5), true);
  await ev('Before it', new Date(2026, 11, 2, 20).getTime());
  await ev('After it', Date.UTC(2026, 11, 7), true);
  // One you typed in yourself counts even without Going.
  await ev('Dinner booked', new Date(2026, 11, 4, 19).getTime(), false, false);
  const lo = new Date(2026, 11, 3).getTime();
  const hi = new Date(2026, 11, 7).getTime();
  const rows = d.ops.query('trips.events', { lo, hi, loDay: Date.UTC(2026, 11, 3), hiDay: Date.UTC(2026, 11, 7) });
  assert.deepEqual(rows.map((/** @type {any} */ r) => r.title), ['Flight out', 'Museum day', 'Dinner booked', 'Late show']);
  const write = store.addJournalEntry({ date: '2026-12-04', body: 'Snow on the foothills.', status: 'Final', now: NOW });
  const before = store.addJournalEntry({ date: '2026-12-02', body: 'Packing.', status: 'Final', now: NOW });
  d.change([...write.changes, ...before.changes]);
  assert.deepEqual(d.ops.query('trips.journal', { from: '2026-12-03', to: '2026-12-06' }).map((/** @type {any} */ r) => r.date), ['2026-12-04']);
  // Not a trip any more: the row kept, its days cleared.
  d.change(store.projectTrip(trip.key, null, true, NOW));
  const off = d.ops.query('projects.item', { key: trip.key });
  assert.deepEqual([off.hasTrip, off.tripStart, off.tripEnd, off.tripPlace], [1, null, null, null]);
  assert.throws(() => store.projectTrip(trip.key, { startsOn: 'Dec 3', endsOn: null }, true, NOW), /Not a day/);
  d.close();
});

test('a trip\'s days on two devices: an end before the start is the start; the days always change together', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const trip = store.addProject({ name: 'Lisbon', now: NOW });
  b.receive(a.make([...trip.changes, ...store.projectTrip(trip.key, { startsOn: '2027-03-10', endsOn: '2027-03-01' }, false, NOW)]));
  const days = (/** @type {any} */ d) => ({ ...d.db.selectObject('SELECT StartsOn AS s, EndsOn AS e, Place AS place FROM ProjectTrips') });
  assert.deepEqual(days(b), { s: '2027-03-10', e: '2027-03-10', place: null });
  const fromA = a.make(store.projectTrip(trip.key, { startsOn: '2027-03-12', endsOn: '2027-03-15' }, true, NOW));
  const fromB = b.make(store.projectTrip(trip.key, { startsOn: '2027-04-01', endsOn: '2027-04-03', place: 'Lisbon' }, true, NOW));
  a.receive(fromB);
  b.receive(fromA);
  assert.deepEqual(days(a), days(b));
  assert.ok([['2027-03-12', '2027-03-15'], ['2027-04-01', '2027-04-03']].some(([s, e]) => days(a).s === s && days(a).e === e), 'never one device\'s start with the other\'s end');
  assert.equal(days(a).place, 'Lisbon');
  assert.equal(JSON.stringify(a.dump()), JSON.stringify(b.dump()));
});
