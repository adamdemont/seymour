import { test } from 'node:test';
import assert from 'node:assert/strict';
import { learnSchedule } from './schedule.js';

const at = (/** @type {number} */ y, /** @type {number} */ m, /** @type {number} */ d, /** @type {number} */ h) => new Date(y, m - 1, d, h, 5).getTime();

test('a schedule from when posts came out: the usual days and hour, most days, or nothing when there is no pattern', () => {
  // Tuesdays and Fridays around 3 pm for six weeks (November 2026: the 3rd is a Tuesday).
  const twice = [3, 10, 17, 24].flatMap((d) => [at(2026, 11, d, 15), at(2026, 11, d + 3, d === 10 ? 16 : 15)]);
  assert.deepEqual(learnSchedule(twice), { days: [2, 5], mostDays: false, hour: 15 });
  // Every day at 9: most days.
  const daily = Array.from({ length: 14 }, (_, i) => at(2026, 11, i + 1, 9));
  assert.deepEqual(learnSchedule(daily), { days: [0, 1, 2, 3, 4, 5, 6], mostDays: true, hour: 9 });
  // Spread over the clock: days, no hour.
  const anyHour = [0, 4, 8, 12, 16, 20].map((h, i) => at(2026, 11, 3 + 7 * (i % 3), h));
  assert.equal(learnSchedule(anyHour)?.hour, null);
  assert.equal(learnSchedule(twice.slice(0, 4)), null, 'too few to tell');
});
