// All-day events in Events' range (7.1, 7.8): an all-day event's date is kept as midnight UTC
// of its day (core/recurrence.js), so the list takes it by its day where you are. Found on
// November 25, 2026: at 10 PM in New York, Thanksgiving (midnight UTC November 26, which is
// 7 PM the evening before there) had dropped out of what's coming.

import test from 'node:test';
import assert from 'node:assert/strict';
import { syncDevice } from './testing.js';
import * as store from './store.js';

process.env.TZ = 'America/New_York';

const DAY = 86_400_000;
// 10 PM on November 25 in New York.
const NOW = Date.UTC(2026, 10, 26, 3, 0);

test('an all-day event is coming by its day here, not by its midnight UTC; today\'s is still on; one past the range\'s last day is out', async () => {
  const d = await syncDevice(0, { now: () => NOW });
  const cal = await store.followSource({ section: 'Events', kind: 'Calendar', name: 'Holidays', address: 'https://holidays.example/us.ics', format: 'iCal', now: NOW });
  d.change(cal.changes);
  const ev = async (/** @type {string} */ id, /** @type {string} */ title, /** @type {number} */ day) => store.storeFetched({ key: cal.key, section: 'Events' }, { externalId: id, title, publishedAt: NOW - 30 * DAY, details: { StartsAt: day, IsAllDay: 1 } }, NOW);
  const all = await Promise.all([
    ev('a', 'Yesterday\'s fair', Date.UTC(2026, 10, 24)),
    ev('b', 'All day today', Date.UTC(2026, 10, 25)),
    ev('c', 'Thanksgiving Day', Date.UTC(2026, 10, 26)),
    ev('d', 'A week from Wednesday', Date.UTC(2026, 11, 2)),
  ]);
  d.change(all.map((x) => x.change));
  d.ops.eventDates('dates-1', all.map((x, i) => ({ item: x.key, dates: [[[Date.UTC(2026, 10, 24), Date.UTC(2026, 10, 25), Date.UTC(2026, 10, 26), Date.UTC(2026, 11, 2)][i], null]] })));
  const titles = (/** @type {any} */ p) => d.ops.query('events.list', { limit: 50, ...p }).map((/** @type {any} */ r) => r.title);
  assert.deepEqual(titles({ lo: NOW }), ['All day today', 'Thanksgiving Day', 'A week from Wednesday'], 'yesterday\'s is past; today\'s and tomorrow\'s are coming');
  // The coming week ends at midnight here on December 2: the 2nd isn't in it.
  assert.deepEqual(titles({ lo: NOW, hi: new Date(2026, 11, 2).getTime() }), ['All day today', 'Thanksgiving Day']);
  // Past: what started before now, by day for all-day ones, so today's isn't past yet.
  assert.deepEqual(titles({ lo: null, hi: NOW }), ['Yesterday\'s fair']);
  assert.equal(/** @type {any} */ (d.ops.query('events.totals', { now: NOW })).items, 4);
  d.close();
});
