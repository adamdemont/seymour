import { test } from 'node:test';
import assert from 'node:assert/strict';
import { speedOf, heardOf } from './podcast-stats.js';
import { monthStart, daysSince } from './stats-time.js';

test("A show's own speed wins over the Playback setting's, which wins over 1×", () => {
  assert.equal(speedOf('{"speed":1.5}', 1.2), 1.5);
  assert.equal(speedOf('{"skipIntro":30}', 1.2), 1.2);
  assert.equal(speedOf(null, 0), 1);
  assert.equal(speedOf('not json', 2), 2);
});

test('Time saved is the seconds heard less the time they took at each speed', () => {
  const rows = [
    { key: 'a', name: 'A', options: '{"speed":2}', seconds: 3600, episodes: 2 }, // took 30 min: saved 30
    { key: 'b', name: 'B', options: null, seconds: 1800, episodes: 1 }, // the setting's 1.5×: took 20 min, saved 10
    { key: 'c', name: 'C', options: '{"speed":0.8}', seconds: 600, episodes: 1 }, // slower: saves nothing
  ];
  assert.deepEqual(heardOf(rows, 1.5), { seconds: 6000, saved: 2400, episodes: 4 });
  assert.deepEqual(heardOf([], 1.5), { seconds: 0, saved: 0, episodes: 0 });
  assert.equal(heardOf(rows, 1).saved, 1800, 'at 1× only the show set to 2× saves time');
});

test('The month starts on its first day, at midnight here', () => {
  const at = new Date(monthStart(new Date(2026, 10, 24, 15, 30)));
  assert.deepEqual([at.getFullYear(), at.getMonth(), at.getDate(), at.getHours()], [2026, 10, 1, 0]);
});

test('Days this month count each day with something in it once, from the first of the month, never as a run', () => {
  const now = new Date(2026, 10, 24, 12);
  const day = (/** @type {number} */ back, h = 9) => new Date(2026, 10, 24 - back, h).getTime();
  const month = monthStart(now);
  assert.equal(daysSince([day(0), day(0, 20), day(1), day(4)], month), 3, 'two on one day is one day; a gap breaks nothing');
  assert.equal(daysSince([day(1), day(30)], month), 1, 'last month\'s day isn\'t counted');
  assert.equal(daysSince([], month), 0);
});
