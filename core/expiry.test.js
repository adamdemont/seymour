import test from 'node:test';
import assert from 'node:assert/strict';
import { before, expiryPlan, leadFor } from './expiry.js';

process.env.TZ = 'America/New_York';
const day = (y, m, d) => new Date(y, m - 1, d).getTime();
const words = (/** @type {string} */ k, /** @type {Record<string, string>} */ v = {}) => `${k}${v.name !== undefined ? `|${v.name}` : ''}${v.day ? `|${v.day}` : ''}`;

test('so long before: weeks, months, and the end of a shorter month', () => {
  assert.equal(before(day(2027, 8, 3), '9m'), day(2026, 11, 3));
  assert.equal(before(day(2027, 3, 31), '1m'), day(2027, 2, 28));
  assert.equal(before(day(2027, 1, 10), '2w'), day(2026, 12, 27));
  assert.equal(leadFor('passport'), '9m');
  assert.equal(leadFor('nothing'), '1m');
});

test('the plan: a task due ahead, today if that has passed, and the occasion on the day', () => {
  const p = expiryPlan({ kind: 'passport', name: '', expires: day(2027, 8, 3), lead: '9m', today: day(2026, 11, 26), words, expiresWords: 'Aug 3' });
  assert.deepEqual(p, { title: 'frame.expire.task.renew|frame.expire.yours.passport', dueAt: day(2026, 11, 26), notes: 'frame.expire.notes|Aug 3',
    occasion: { title: 'Frame.expire.occasion.expires|frame.expire.yours.passport', startsAt: day(2027, 8, 3) } });
  const w = expiryPlan({ kind: 'warranty', name: 'The laptop', expires: day(2027, 6, 1), lead: '1m', today: day(2026, 11, 26), words, expiresWords: 'June 1' });
  assert.equal(w.title, 'frame.expire.task.warranty|The laptop');
  assert.equal(w.dueAt, day(2027, 5, 1));
  assert.equal(w.occasion.title, 'Frame.expire.occasion.warranty|The laptop');
});
