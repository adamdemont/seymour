// The merge rules, one situation at a time.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from './harness.js';
import { Replica } from '../engine/replica.js';

// Two or three devices whose clocks we control.
async function devices(...names) {
  const out = {};
  for (const name of names) {
    const time = { now: 1_800_000_000_000 };
    out[name] = new Replica(await openDb(), { deviceId: name.padEnd(12, 'a'), now: () => time.now });
    out[name].time = time;
  }
  return out;
}

// Sends every change device `from` has made to device `to`.
function send(from, to) {
  const changes = from.pending().map((p) => p.change);
  to.transaction(() => { for (const c of changes) { to.clock.observe(c.h); to.apply(c); } });
}

const post = { feed: 'f1', title: 'Hello', author: 'A', link: 'https://x/1', published_at: 1, content: '<p>Hi</p>', is_read: 0, is_favorite: 0 };

test('a second device fetching the same post never marks it unread again', async () => {
  const { a, b } = await devices('a', 'b');
  a.put('posts', 'p1', post);
  a.time.now += 1000;
  a.set('posts', 'p1', { is_read: 1 });
  b.time.now += 60_000; // B fetches the same post a minute later
  b.put('posts', 'p1', post);
  send(a, b); send(b, a);
  assert.equal(a.row('posts', 'p1').is_read, 1);
  assert.equal(b.row('posts', 'p1').is_read, 1);
});

test('the most recent deliberate change wins', async () => {
  const { a, b } = await devices('a', 'b');
  a.put('categories', 'c1', { name: 'Tech', color: '#111', position: 'a' });
  send(a, b);
  a.time.now += 1000; a.set('categories', 'c1', { name: 'Technology' });
  b.time.now += 5000; b.set('categories', 'c1', { name: 'Tech news' });
  send(a, b); send(b, a);
  assert.equal(a.row('categories', 'c1').name, 'Tech news');
  assert.equal(b.row('categories', 'c1').name, 'Tech news');
});

test('a change made after seeing another always wins, even against a fast clock', async () => {
  const { a, b } = await devices('a', 'b');
  a.time.now += 2 * 3600_000; // A's clock runs two hours fast
  a.put('settings', 'theme', { value: 'Midnight' });
  send(a, b);
  b.time.now += 1000; // B, with the right time, changes it after seeing A's change
  b.set('settings', 'theme', { value: 'Daylight' });
  send(b, a);
  assert.equal(a.row('settings', 'theme').value, 'Daylight');
  assert.equal(b.row('settings', 'theme').value, 'Daylight');
});

test('deleting a row wins over older changes, and a later change brought back by re-adding survives', async () => {
  const { a, b } = await devices('a', 'b');
  a.put('feeds', 'f1', { url: 'https://x/feed', title: 'X', feed_type: 'blog', category: 'c1', position: 'a' });
  send(a, b);
  a.time.now += 1000; a.set('feeds', 'f1', { category: 'c2' });
  b.time.now += 2000; b.del('feeds', 'f1');
  send(a, b); send(b, a);
  assert.equal(a.row('feeds', 'f1'), undefined);
  assert.equal(b.row('feeds', 'f1'), undefined);
  // Re-subscribing brings it back with the new choices, not the change made before the delete.
  a.time.now += 10_000;
  a.put('feeds', 'f1', { url: 'https://x/feed', title: 'X', feed_type: 'blog', category: 'c9', position: 'z' });
  send(a, b);
  assert.equal(b.row('feeds', 'f1').category, 'c9');
});

test('a change made on another device after a delete it had not seen comes back with the row', async () => {
  const { a, b } = await devices('a', 'b');
  a.put('feeds', 'f1', { url: 'u', title: 'T', feed_type: 'blog', category: 'c1', position: 'a' });
  send(a, b);
  a.time.now += 1000; a.del('feeds', 'f1');
  b.time.now += 2000; b.set('feeds', 'f1', { title: 'Renamed' }); // B hadn't seen the delete
  send(a, b); send(b, a);
  assert.equal(a.row('feeds', 'f1'), undefined);
  a.time.now += 5000;
  a.put('feeds', 'f1', { url: 'u', title: 'T', feed_type: 'blog', category: 'c1', position: 'a' });
  send(a, b);
  assert.equal(a.row('feeds', 'f1').title, 'Renamed');
  assert.equal(b.row('feeds', 'f1').title, 'Renamed');
});

test('tags behave as a set: the latest add or remove wins', async () => {
  const { a, b } = await devices('a', 'b');
  a.put('post_tags', 'p1|t1', { post: 'p1', tag: 't1' });
  send(a, b);
  b.time.now += 1000; b.del('post_tags', 'p1|t1');
  a.time.now += 2000; a.put('post_tags', 'p1|t1', { post: 'p1', tag: 't1' });
  send(a, b); send(b, a);
  assert.ok(a.row('post_tags', 'p1|t1'));
  assert.ok(b.row('post_tags', 'p1|t1'));
});

test('changes arriving before the row they change are kept until it arrives', async () => {
  const { a, b, c } = await devices('a', 'b', 'c');
  a.put('posts', 'p1', post);
  send(a, b);
  b.time.now += 1000; b.set('posts', 'p1', { is_favorite: 1 });
  send(b, c); // C hears about the favorite before the post itself
  assert.equal(c.row('posts', 'p1'), undefined);
  send(a, c);
  assert.equal(c.row('posts', 'p1').is_favorite, 1);
});

test('applying the same changes twice changes nothing', async () => {
  const { a, b } = await devices('a', 'b');
  a.put('posts', 'p1', post);
  a.time.now += 1; a.set('posts', 'p1', { is_read: 1 });
  a.time.now += 1; a.del('posts', 'p1');
  a.time.now += 1; a.put('posts', 'p1', post);
  send(a, b);
  const once = JSON.stringify(b.dump());
  send(a, b);
  assert.equal(JSON.stringify(b.dump()), once);
});
