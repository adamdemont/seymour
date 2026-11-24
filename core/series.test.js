import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seriesOf, seriesWith } from './series.js';

test('a title\'s series and part: part, episode, #, chapter; not a plain number', () => {
  assert.deepEqual(seriesOf('Building a shed, part 3'), { series: 'building shed', n: 3 });
  assert.deepEqual(seriesOf('Building a Shed (Part 12)'), { series: 'building shed', n: 12 });
  assert.deepEqual(seriesOf('Shed build #4: the roof'), { series: 'shed build', n: 4 });
  assert.deepEqual(seriesOf('Building a shed, part 3: the roof'), { series: 'building shed', n: 3 });
  assert.deepEqual(seriesOf('Episode 2 — Night sky basics'), { series: 'night sky basics', n: 2 });
  assert.equal(seriesOf('Top 10 telescopes of 2026'), null);
  assert.equal(seriesOf('Part 1'), null, 'nothing left to name the series by');
});

test('a video\'s series from its channel: in order, one a part, at least two', () => {
  const v = (/** @type {string} */ key, /** @type {string} */ title, /** @type {number} */ at) => ({ key, title, publishedAt: at });
  const all = [v('c', 'Building a shed, part 3', 3), v('a', 'Building a shed, part 1', 1), v('x', 'Telescope review', 2), v('b', 'Building a Shed - Part 2', 2), v('b2', 'Building a shed part 2 (re-upload)', 9)];
  assert.deepEqual(seriesWith(all[0], all)?.map((p) => [p.key, p.n]), [['a', 1], ['b', 2], ['c', 3]]);
  assert.equal(seriesWith(v('y', 'Lone part 7 of nothing', 1), [v('y', 'Lone part 7 of nothing', 1)]), null);
  assert.equal(seriesWith(all[2], all), null);
});
