import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localDay, when, partOfDay } from './time.js';

// File names and "today" checks use the device's day. 9 pm in Florida is already the next
// day in UTC, which is what toISOString() gives.
test('localDay is the day on the device calendar, not the UTC day', () => {
  const was = process.env.TZ;
  process.env.TZ = 'America/New_York';
  try {
    const evening = Date.UTC(2026, 10, 24, 2); // Nov 23, 9 pm Eastern
    assert.equal(new Date(evening).toISOString().slice(0, 10), '2026-11-24');
    assert.equal(localDay(evening), '2026-11-23');
    assert.equal(localDay(new Date(evening)), '2026-11-23');
    assert.equal(localDay(Date.UTC(2026, 0, 5, 15)), '2026-01-05');
  } finally {
    if (was === undefined) delete process.env.TZ; else process.env.TZ = was;
  }
});

test('when() counts whole minutes and hours, and yesterday by the calendar', () => {
  const was = process.env.TZ;
  process.env.TZ = 'America/New_York';
  try {
    const now = new Date(2026, 10, 24, 10, 0).getTime(); // Tuesday, 10 am
    const ago = (/** @type {number} */ ms) => when(now - ms, now);
    assert.equal(ago(59.7 * 60_000), '59m ago', 'not "60m ago"');
    assert.equal(ago(60 * 60_000), '1h ago');
    assert.equal(ago(119 * 60_000), '1h ago');
    assert.equal(ago(9.9 * 3_600_000), '9h ago', 'early this morning, still today');
    assert.equal(when(new Date(2026, 10, 23, 23, 0).getTime(), now), 'yesterday');
    assert.equal(when(new Date(2026, 10, 23, 0, 30).getTime(), now), 'yesterday');
    assert.notEqual(when(new Date(2026, 10, 22, 23, 0).getTime(), now), 'yesterday', 'Sunday night is two days back');
  } finally {
    if (was === undefined) delete process.env.TZ; else process.env.TZ = was;
  }
});

test('Home greets the small hours as evening', () => {
  assert.deepEqual([0, 1, 3, 4, 11, 12, 17, 18, 23].map(partOfDay), ['evening', 'evening', 'evening', 'morning', 'morning', 'afternoon', 'afternoon', 'evening', 'evening']);
});
