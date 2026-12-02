// What the relay takes from Send feedback and from usage counts.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanFeedback, cleanUsage, FEEDBACK_LIMITS } from './feedback-check.js';

test('a note: words needed, a reply address only if it is one, details as plain lines, a picture only as an image', () => {
  assert.deepEqual(cleanFeedback({ note: '  Hi\r\nthere ', email: ' a@b.co ', details: ['Seymour 1.0.0', 'Screen:\n/x'], picture: '' }),
    { ok: true, note: 'Hi\nthere', email: 'a@b.co', details: ['Seymour 1.0.0', 'Screen: /x'], picture: '' });
  assert.equal(cleanFeedback({ note: '   ' }).ok, false);
  assert.equal(cleanFeedback(null).ok, false);
  assert.equal(cleanFeedback({ note: 'x'.repeat(FEEDBACK_LIMITS.note + 1) }).ok, false);
  assert.equal(cleanFeedback({ note: 'x', email: 'not an address' }).ok, false);
  assert.equal(cleanFeedback({ note: 'x', email: 'a@b.co\r\nBcc: c@d.co' }).ok, false);
  assert.equal(cleanFeedback({ note: 'x', picture: 'data:image/svg+xml;base64,PHN2Zz4=' }).ok, false);
  assert.equal(cleanFeedback({ note: 'x', picture: 'data:image/jpeg;base64,/9j/4AAQ' }).ok, true);
  assert.equal(cleanFeedback({ note: 'x', picture: `data:image/jpeg;base64,${'A'.repeat(FEEDBACK_LIMITS.picture)}` }).ok, false);
});

test('a day of usage counts: known values only, recent days only, places as plain names', () => {
  const now = Date.UTC(2026, 11, 2, 12);
  const day = { day: '2026-12-01', version: '1.0.0+20261201', form: 'phone', installed: true, browser: 'Chrome', places: ['podcasts', 'articles', 'articles'] };
  assert.deepEqual(cleanUsage(day, now), { ...day, places: ['articles', 'podcasts'] });
  assert.equal(cleanUsage({ ...day, day: '2026-11-01' }, now), null);
  assert.equal(cleanUsage({ ...day, day: '2026-12-09' }, now), null);
  assert.equal(cleanUsage({ ...day, form: 'watch' }, now), null);
  assert.equal(cleanUsage({ ...day, browser: 'Chrome 142' }, now), null);
  assert.equal(cleanUsage({ ...day, places: ['My Secret Feed'] }, now), null);
  assert.equal(cleanUsage({ ...day, places: Array.from({ length: 41 }, (_, i) => `p${'a'.repeat(i % 5)}`) }, now), null);
  assert.equal(cleanUsage({ ...day, installed: 'yes' }, now), null);
  assert.equal(cleanUsage({ ...day, deviceId: 'abc' }, now)?.hasOwnProperty('deviceId'), false);
});
