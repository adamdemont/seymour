// Each merge rule on its own, with two or three devices exchanging changes in different
// orders. sync/simulate.test.js then mixes them all at random.

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDevice, feed, post, category, tag } from './testing.js';
import { totalsMismatches } from '../db/testing.js';

async function devices(n) {
  return Promise.all(Array.from({ length: n }, (_, i) => makeDevice(i)));
}
const rows = (d, t) => d.dump()[t];
const one = (d, t, k) => rows(d, t).find((r) => r.key === k);
function same(...ds) {
  const first = JSON.stringify(ds[0].dump());
  for (const d of ds.slice(1)) assert.equal(JSON.stringify(d.dump()), first, `device ${d.n} differs from device ${ds[0].n}`);
  for (const d of ds) assert.deepEqual(totalsMismatches(d.db), [], `device ${d.n}: running totals`);
}

test('a post fetched again by another device can\'t mark it unread again', async () => {
  const [a, b] = await devices(2);
  const f = a.put('Feeds', 'F', feed('https://x.example/feed'));
  const p = a.put('Posts', 'P', post('F', 1));
  const read = a.set('Posts', 'P', { ReadAt: 5 });
  b.receive([f]);
  const fetchedAgain = b.put('Posts', 'P', post('F', 1)); // B fetched the same item, newer stamp
  a.receive([fetchedAgain]);
  b.receive([p, read]);
  same(a, b);
  assert.equal(one(a, 'Posts', 'P').ReadAt, 5);
});

test('a deleted post stays deleted, even if another device fetches it at the same time', async () => {
  const [a, b] = await devices(2);
  const f = a.put('Feeds', 'F', feed('https://x.example/feed'));
  const p = a.put('Posts', 'P', post('F', 1));
  const d = a.del('Posts', 'P');
  b.receive([f]);
  const again = b.put('Posts', 'P', post('F', 1)); // newer than the delete
  a.receive([again]);
  b.receive([p, d]);
  same(a, b);
  assert.equal(rows(a, 'Posts').length, 0);
});

test('each group keeps its newest change, and a group\'s columns never mix', async () => {
  const [a, b] = await devices(2);
  const setup = [a.put('Categories', 'X', category('X')), a.put('Categories', 'Y', category('Y')),
    a.put('Feeds', 'F', feed('https://x.example/feed')), a.put('Posts', 'P', post('F', 1))];
  b.receive(setup);
  const mine = a.set('Posts', 'P', { CategoryID: 'X', FiledBy: 'You' });
  const rule = b.set('Posts', 'P', { CategoryID: 'Y', FiledBy: 'Rule' }); // later
  const star = a.set('Posts', 'P', { FavoritedAt: 9 });
  a.receive([rule]);
  b.receive([mine, star]);
  same(a, b);
  const r = one(a, 'Posts', 'P');
  assert.deepEqual([r.CategoryID, r.FiledBy, r.FavoritedAt], ['Y', 'Rule', 9]);
});

test('changes that arrive before their row are kept until it does', async () => {
  const [a, b, c] = await devices(3);
  const f = a.put('Feeds', 'F', feed('https://x.example/feed'));
  const p = a.put('Posts', 'P', post('F', 1));
  b.receive([f, p]);
  const read = b.set('Posts', 'P', { ReadAt: 7 });
  const notes = b.set('Posts', 'P', { 'PostBodies.Notes': '<p>mine</p>' });
  c.receive([read, notes]); // from B, before A's put
  c.receive([f, p]);
  a.receive([read, notes]);
  same(a, b, c);
  assert.equal(one(c, 'Posts', 'P')['PostBodies.Notes'], '<p>mine</p>');
});

test('a post that arrives before its feed waits for it, then appears', async () => {
  const [a, b, c] = await devices(3);
  const f = a.put('Feeds', 'F', feed('https://x.example/feed'));
  b.receive([f]);
  const p = b.put('Posts', 'P', post('F', 1)); // B fetched it
  c.receive([p]);
  assert.equal(rows(c, 'Posts').length, 0, 'held until its feed arrives');
  assert.equal(c.db.selectValue('SELECT count(*) FROM SyncHeld'), 1);
  c.receive([f]);
  a.receive([p]);
  same(a, b, c);
  assert.equal(rows(c, 'Posts').length, 1);
  assert.equal(c.db.selectValue('SELECT count(*) FROM SyncHeld') + c.db.selectValue('SELECT count(*) FROM SyncWaiting'), 0);
});

test('a feed deleted while another device fetches it takes all its posts, in either order', async () => {
  const [a, b, c] = await devices(3);
  const f = a.put('Feeds', 'F', feed('https://x.example/feed'));
  const p1 = a.put('Posts', 'P1', post('F', 1));
  b.receive([f, p1]);
  const t = b.put('Tags', 'T', tag('News'));
  const tagged = b.put('PostTags', 'P1 T', {});
  const gone = a.del('Feeds', 'F');
  const p2 = b.put('Posts', 'P2', post('F', 2)); // fetched after the delete, before hearing of it
  a.receive([t, tagged, p2]);
  b.receive([gone]);
  c.receive([gone, f, p2, p1, t, tagged]); // the delete first
  same(a, b, c);
  assert.equal(rows(a, 'Posts').length + rows(a, 'PostTags').length, 0);
  assert.equal(rows(a, 'Tags').length, 1, 'the tag itself stays');
  // A later fetch of that feed's posts, by a device that hasn't heard, still does nothing.
  const late = b.put('Posts', 'P3', post('F', 3));
  a.receive([late]);
  assert.equal(rows(a, 'Posts').length, 0);
});

test('a link to a row deleted elsewhere reads as empty, in either order', async () => {
  const [a, b, c] = await devices(3);
  const setup = [a.put('Categories', 'X', category('X')), a.put('Feeds', 'F', feed('https://x.example/feed', { CategoryID: 'X' })), a.put('Posts', 'P', post('F', 1))];
  b.receive(setup);
  const gone = a.del('Categories', 'X');
  const filed = b.set('Posts', 'P', { CategoryID: 'X', FiledBy: 'You' }); // after the delete, unaware
  a.receive([filed]);
  b.receive([gone]);
  c.receive([...setup, filed, gone]);
  same(a, b, c);
  assert.equal(one(a, 'Posts', 'P').CategoryID, null);
  assert.equal(one(a, 'Feeds', 'F').CategoryID, null);
});

test('a link to a row not yet received fills in when it arrives', async () => {
  const [a, b, c] = await devices(3);
  const setup = [a.put('Feeds', 'F', feed('https://x.example/feed')), a.put('Posts', 'P', post('F', 1))];
  b.receive(setup);
  const x = b.put('Categories', 'X', category('X'));
  const sub = b.put('Categories', 'X/S', category('S', { CategoryLevel: 'Subcategory', ParentID: 'X' }));
  const filed = b.set('Posts', 'P', { CategoryID: 'X/S', FiledBy: 'You' });
  c.receive([...setup, filed]); // the filing before the categories
  assert.equal(one(c, 'Posts', 'P').CategoryID, null);
  c.receive([sub]); // the subcategory before its category
  c.receive([x]);
  a.receive([x, sub, filed]);
  same(a, b, c);
  assert.equal(one(c, 'Posts', 'P').CategoryID, 'X/S');
  assert.equal(one(c, 'Categories', 'X/S').ParentID, 'X');
});

test('tags come and go; the newest change wins', async () => {
  const [a, b] = await devices(2);
  const setup = [a.put('Feeds', 'F', feed('https://x.example/feed')), a.put('Posts', 'P', post('F', 1)), a.put('Tags', 'T', tag('To-Do'))];
  b.receive(setup);
  const on = a.put('PostTags', 'P T', {});
  const off = a.set('PostTags', 'P T', { present: false });
  const onAgain = a.set('PostTags', 'P T', { present: true });
  b.receive([on]);
  const offB = b.set('PostTags', 'P T', { present: false }); // newest
  a.receive([offB]);
  b.receive([off, onAgain]);
  same(a, b);
  assert.equal(rows(a, 'PostTags').length, 0);
  const finalOn = a.set('PostTags', 'P T', { present: true });
  b.receive([finalOn]);
  same(a, b);
  assert.equal(rows(b, 'PostTags').length, 1);
});

test('deleting a post or a tag removes its tags and queue place everywhere', async () => {
  const [a, b] = await devices(2);
  const setup = [a.put('Feeds', 'F', feed('https://x.example/feed')), a.put('Posts', 'P', post('F', 1)), a.put('Posts', 'Q', post('F', 2)),
    a.put('Tags', 'T', tag('To-Do')), a.put('PostTags', 'P T', {}), a.put('PostTags', 'Q T', {}), a.put('UpNext', 'P', { Position: 'a' })];
  b.receive(setup);
  const delP = a.del('Posts', 'P');
  const delT = b.del('Tags', 'T');
  a.receive([delT]);
  b.receive([delP]);
  same(a, b);
  assert.equal(rows(a, 'PostTags').length + rows(a, 'UpNext').length, 0);
  // Switching a deleted tag back on does nothing.
  b.receive([a.set('PostTags', 'Q T', { present: true })]);
  same(a, b);
});

test('one change can cover many rows', async () => {
  const [a, b] = await devices(2);
  const setup = [a.put('Feeds', 'F', feed('https://x.example/feed'))];
  for (let i = 0; i < 50; i += 1) setup.push(a.put('Posts', `P${i}`, post('F', i)));
  b.receive(setup);
  const all = a.set('Posts', setup.slice(1).map((c) => c.k), { ReadAt: 3 });
  const unreadOne = b.set('Posts', 'P7', { ReadAt: null }); // newer
  a.receive([unreadOne]);
  b.receive([all]);
  same(a, b);
  assert.equal(rows(a, 'Posts').filter((r) => r.ReadAt == null).map((r) => r.key).join(), 'P7');
});

test('only the newest unsent playback position is sent', async () => {
  const [a, b] = await devices(2);
  b.receive([a.put('Feeds', 'F', feed('https://x.example/feed')), a.put('Posts', 'P', post('F', 1))]);
  a.sent = a.log.length; // B has those
  for (const seconds of [15, 30, 45, 60]) a.set('Posts', 'P', { PlaybackPosition: seconds });
  a.set('Posts', 'P', { ReadAt: 9 });
  const waiting = a.log.slice(a.sent);
  assert.equal(waiting.length, 2, 'one position, one read mark');
  assert.equal(waiting[0].v.PlaybackPosition, 60);
  b.receive(waiting);
  a.sent = a.log.length;
  a.set('Posts', 'P', { PlaybackPosition: 75 }); // after B received the last one: a new change
  assert.equal(a.log.length - a.sent, 1);
  b.receive(a.log.slice(a.sent));
  same(a, b);
  assert.equal(one(b, 'Posts', 'P').PlaybackPosition, 75);
});

test('the same name made on two devices merges when keys come from names', async () => {
  const [a, b] = await devices(2);
  const ka = a.put('Categories', 'derived-technology', category('Technology', { Color: '#2448D6' }));
  const kb = b.put('Categories', 'derived-technology', category('Technology', { Color: '#2448D6' }));
  a.receive([kb]);
  b.receive([ka]);
  same(a, b);
  assert.equal(rows(a, 'Categories').length, 1);
});

test('dropping stamps older than every device\'s horizon changes nothing', async () => {
  const [a, b, c] = await devices(3);
  const changes = [a.put('Feeds', 'F', feed('https://x.example/feed')), a.put('Posts', 'P', post('F', 1)), a.set('Posts', 'P', { ReadAt: 1 }),
    a.put('Posts', 'Q', post('F', 2)), a.del('Posts', 'Q')];
  b.receive(changes);
  c.receive(changes);
  const horizon = [a, b, c].map((d) => d.clock.tick()).sort()[0];
  b.merger.prune(horizon);
  const later = [a.set('Posts', 'P', { ReadAt: null }), a.put('Posts', 'Q', post('F', 2))];
  b.receive(later);
  c.receive(later);
  same(b, c);
  assert.equal(one(b, 'Posts', 'P').ReadAt, null);
  assert.equal(one(b, 'Posts', 'Q'), undefined, 'the delete was kept');
  assert.ok(b.db.selectValue('SELECT count(*) FROM SyncClock') < c.db.selectValue('SELECT count(*) FROM SyncClock'));
});

test('a change for a table this version doesn\'t know is refused, not half-applied', async () => {
  const [a] = await devices(1);
  assert.throws(() => a.receive([{ h: 'x', o: 'put', t: 'Highlights', k: 'H', v: {} }]), /newer version/);
  assert.throws(() => a.receive([{ h: 'x', o: 'set', t: 'Posts', k: 'P', v: { Mystery: 1 } }]), /isn't in a group/);
});
