import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupsDue, refreshChanges, dayOf, REFRESH_DAYS } from './platform-refresh.js';

test('one group a day, a missed day caught up, and every group after 30 days or never', () => {
  assert.deepEqual(groupsDue(100, 100), []);
  assert.deepEqual(groupsDue(100, 101), [101 % 30]);
  assert.deepEqual(groupsDue(100, 103), [11, 12, 13]);
  assert.deepEqual(new Set(groupsDue(null, 500)).size, REFRESH_DAYS);
  assert.deepEqual(new Set(groupsDue(1, 500)).size, REFRESH_DAYS);
  assert.equal(groupsDue(1, 500).length, REFRESH_DAYS);
  // A clock that went back refreshes nothing until the day comes round.
  assert.deepEqual(groupsDue(105, 100), []);
  assert.equal(dayOf(Date.UTC(1970, 0, 3, 23)), 2);
});

test('every video is in some day\'s group, so none goes more than 30 days', () => {
  const seen = new Set();
  let last = 0;
  for (let day = 1; day <= REFRESH_DAYS; day += 1) { for (const g of groupsDue(last, day)) seen.add(g); last = day; }
  assert.equal(seen.size, REFRESH_DAYS);
});

const clean = (/** @type {string} */ s) => `<p>${s}</p>`;
const stored = (/** @type {any} */ o = {}) => ({ key: 'k1', id: 'v1', title: 'Old', summary: '<p>Words</p>', image: 'https://i.ytimg.com/a.jpg', duration: 60, ...o });

test('what moved is updated, and nothing is sent for a video that stands as it was', () => {
  assert.deepEqual(refreshChanges([stored()], [{ id: 'v1', title: 'Old', description: 'Words', image: 'https://i.ytimg.com/a.jpg', duration: 60 }], clean), []);
  const [c] = refreshChanges([stored()], [{ id: 'v1', title: 'New', description: 'More', image: 'https://i.ytimg.com/b.jpg', duration: 61 }], clean);
  assert.deepEqual(c, { o: 'put', t: 'Items', k: 'k1', again: true,
    v: { Title: 'New', 'ItemBodies.Summary': '<p>More</p>', 'ItemBodies.ImageURL': 'https://i.ytimg.com/b.jpg', 'VideoDetails.DurationSeconds': 61 } });
});

test('a video YouTube no longer has keeps its title, and loses its description, picture and length', () => {
  const [c] = refreshChanges([stored()], [], clean);
  assert.deepEqual(c.v, { 'ItemBodies.Summary': null, 'ItemBodies.ImageURL': null, 'VideoDetails.DurationSeconds': null });
  assert.deepEqual(refreshChanges([stored({ summary: null, image: null, duration: null })], [], clean), [], 'already removed: nothing to send');
});

test('an empty title or a picture that isn\'t https is never stored', () => {
  const [c] = refreshChanges([stored()], [{ id: 'v1', title: ' ', description: 'Words', image: 'http://x/a.jpg', duration: 60 }], clean);
  assert.equal(c, undefined);
  const [d] = refreshChanges([stored()], [{ id: 'v1', title: 'Old', description: '', image: null, duration: null }], clean);
  assert.deepEqual(d.v, { 'ItemBodies.Summary': null }, 'a description YouTube emptied goes; a missing length or picture is left as it was');
  assert.deepEqual(refreshChanges([stored()], [{ id: 'v1' }], clean), [], 'an answer with nothing in it changes nothing');
});
