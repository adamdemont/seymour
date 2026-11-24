import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clipClock, readClock, clipUrl } from './clip.js';

test('a clip: times read and written, and the link a stretch of the audio', () => {
  assert.equal(clipClock(750), '12:30');
  assert.equal(clipClock(3725), '1:02:05');
  assert.equal(readClock('12:30'), 750);
  assert.equal(readClock('1:02:05'), 3725);
  assert.equal(readClock('90'), 90);
  assert.equal(readClock('1:x'), null);
  assert.equal(clipUrl('https://cdn.example/ep12.mp3?x=1#old', 750.4, 825.2), 'https://cdn.example/ep12.mp3?x=1#t=750,826');
});
