import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localDay } from './time.js';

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
