import test from 'node:test';
import assert from 'node:assert/strict';
import { playSpeed, minutesLeftAt } from './speed-time.js';

test('playSpeed: a show\'s own speed, else Playback\'s; videos as the video player picks; reading at 1', () => {
  const speeds = { playback: 1.5, videos: 0 };
  assert.equal(playSpeed({ section: 'podcasts', sourceOptions: '{"speed":1.8}' }, speeds), 1.8);
  assert.equal(playSpeed({ section: 'podcasts', sourceOptions: null }, speeds), 1.5);
  assert.equal(playSpeed({ section: 'podcasts', sourceOptions: 'not json' }, speeds), 1.5);
  assert.equal(playSpeed({ section: 'videos' }, speeds), 1.5, 'Videos 0 is as Playback says');
  assert.equal(playSpeed({ section: 'videos' }, { playback: 3, videos: 0 }), 2, 'as fast as YouTube allows');
  assert.equal(playSpeed({ section: 'videos' }, { playback: 1.5, videos: 1.25 }), 1.25);
  assert.equal(playSpeed({ section: 'articles' }, speeds), 1);
  assert.equal(playSpeed({ section: 'podcasts' }, { playback: undefined, videos: 0 }), 1);
});

test('minutesLeftAt: whole minutes left at a speed, never below 0', () => {
  assert.equal(minutesLeftAt(3600, 600, 1), 50);
  assert.equal(minutesLeftAt(3600, 600, 1.5), 33);
  assert.equal(minutesLeftAt(3600, 600, 2), 25);
  assert.equal(minutesLeftAt(600, 900, 1), 0);
  assert.equal(minutesLeftAt(null, null), 0);
  assert.equal(minutesLeftAt(1200, 0, 0), 20, 'a speed of 0 counts as 1');
});
