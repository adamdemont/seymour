// Each merge rule on its own, with two or three devices exchanging changes in different
// orders. sync/simulate.test.js then mixes them all at random.

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDevice, feed, item, category, tag } from './testing.js';
import { totalsMismatches } from '../db/testing.js';
import { keyFor, itemKeyToFetch } from '../db/keys.js';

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

test('an item fetched again by another device can\'t mark it unread again', async () => {
  const [a, b] = await devices(2);
  const f = a.put('Feeds', 'F', feed('https://x.example/feed'));
  const p = a.put('Items', 'P', item('F', 1));
  const read = a.set('Items', 'P', { ReadAt: 5 });
  b.receive([f]);
  const fetchedAgain = b.put('Items', 'P', item('F', 1)); // B fetched the same item, newer stamp
  a.receive([fetchedAgain]);
  b.receive([p, read]);
  same(a, b);
  assert.equal(one(a, 'Items', 'P').ReadAt, 5);
});

test('a deleted item stays deleted, even if another device fetches it at the same time', async () => {
  const [a, b] = await devices(2);
  const f = a.put('Feeds', 'F', feed('https://x.example/feed'));
  const p = a.put('Items', 'P', item('F', 1));
  const d = a.del('Items', 'P');
  b.receive([f]);
  const again = b.put('Items', 'P', item('F', 1)); // newer than the delete
  a.receive([again]);
  b.receive([p, d]);
  same(a, b);
  assert.equal(rows(a, 'Items').length, 0);
});

test('each group keeps its newest change, and a group\'s columns never mix', async () => {
  const [a, b] = await devices(2);
  const setup = [a.put('Categories', 'X', category('X')), a.put('Categories', 'Y', category('Y')),
    a.put('Feeds', 'F', feed('https://x.example/feed')), a.put('Items', 'P', item('F', 1))];
  b.receive(setup);
  const mine = a.set('Items', 'P', { CategoryID: 'X', FiledBy: 'You' });
  const rule = b.set('Items', 'P', { CategoryID: 'Y', FiledBy: 'Rule' }); // later
  const star = a.set('Items', 'P', { FavoritedAt: 9 });
  a.receive([rule]);
  b.receive([mine, star]);
  same(a, b);
  const r = one(a, 'Items', 'P');
  assert.deepEqual([r.CategoryID, r.FiledBy, r.FavoritedAt], ['Y', 'Rule', 9]);
});

test('changes that arrive before their row are kept until it does', async () => {
  const [a, b, c] = await devices(3);
  const f = a.put('Feeds', 'F', feed('https://x.example/feed'));
  const p = a.put('Items', 'P', item('F', 1));
  b.receive([f, p]);
  const read = b.set('Items', 'P', { ReadAt: 7 });
  const notes = b.set('Items', 'P', { 'ItemBodies.Notes': '<p>mine</p>' });
  c.receive([read, notes]); // from B, before A's put
  c.receive([f, p]);
  a.receive([read, notes]);
  same(a, b, c);
  assert.equal(one(c, 'Items', 'P')['ItemBodies.Notes'], '<p>mine</p>');
});

test('an item that arrives before its feed waits for it, then appears', async () => {
  const [a, b, c] = await devices(3);
  const f = a.put('Feeds', 'F', feed('https://x.example/feed'));
  b.receive([f]);
  const p = b.put('Items', 'P', item('F', 1)); // B fetched it
  c.receive([p]);
  assert.equal(rows(c, 'Items').length, 0, 'held until its feed arrives');
  assert.equal(c.db.selectValue('SELECT count(*) FROM SyncHeld'), 1);
  c.receive([f]);
  a.receive([p]);
  same(a, b, c);
  assert.equal(rows(c, 'Items').length, 1);
  assert.equal(c.db.selectValue('SELECT count(*) FROM SyncHeld') + c.db.selectValue('SELECT count(*) FROM SyncWaiting'), 0);
});

test('a feed deleted while another device fetches it takes all its items, in either order', async () => {
  const [a, b, c] = await devices(3);
  const f = a.put('Feeds', 'F', feed('https://x.example/feed'));
  const p1 = a.put('Items', 'P1', item('F', 1));
  b.receive([f, p1]);
  const t = b.put('Tags', 'T', tag('News'));
  const tagged = b.put('ItemTags', 'P1 T', {});
  const gone = a.del('Feeds', 'F');
  const p2 = b.put('Items', 'P2', item('F', 2)); // fetched after the delete, before hearing of it
  a.receive([t, tagged, p2]);
  b.receive([gone]);
  c.receive([gone, f, p2, p1, t, tagged]); // the delete first
  same(a, b, c);
  assert.equal(rows(a, 'Items').length + rows(a, 'ItemTags').length, 0);
  assert.equal(rows(a, 'Tags').length, 1, 'the tag itself stays');
  // A later fetch of that feed's items, by a device that hasn't heard, still does nothing.
  const late = b.put('Items', 'P3', item('F', 3));
  a.receive([late]);
  assert.equal(rows(a, 'Items').length, 0);
});

test('a link to a row deleted elsewhere reads as empty, in either order', async () => {
  const [a, b, c] = await devices(3);
  const setup = [a.put('Categories', 'X', category('X')), a.put('Feeds', 'F', feed('https://x.example/feed', { CategoryID: 'X' })), a.put('Items', 'P', item('F', 1))];
  b.receive(setup);
  const gone = a.del('Categories', 'X');
  const filed = b.set('Items', 'P', { CategoryID: 'X', FiledBy: 'You' }); // after the delete, unaware
  a.receive([filed]);
  b.receive([gone]);
  c.receive([...setup, filed, gone]);
  same(a, b, c);
  assert.equal(one(a, 'Items', 'P').CategoryID, null);
  assert.equal(one(a, 'Feeds', 'F').CategoryID, null);
});

test('a link to a row not yet received fills in when it arrives', async () => {
  const [a, b, c] = await devices(3);
  const setup = [a.put('Feeds', 'F', feed('https://x.example/feed')), a.put('Items', 'P', item('F', 1))];
  b.receive(setup);
  const x = b.put('Categories', 'X', category('X'));
  const sub = b.put('Categories', 'X/S', category('S', { CategoryLevel: 'Subcategory', ParentID: 'X' }));
  const filed = b.set('Items', 'P', { CategoryID: 'X/S', FiledBy: 'You' });
  c.receive([...setup, filed]); // the filing before the categories
  assert.equal(one(c, 'Items', 'P').CategoryID, null);
  c.receive([sub]); // the subcategory before its category
  c.receive([x]);
  a.receive([x, sub, filed]);
  same(a, b, c);
  assert.equal(one(c, 'Items', 'P').CategoryID, 'X/S');
  assert.equal(one(c, 'Categories', 'X/S').ParentID, 'X');
});

test('tags come and go; the newest change wins', async () => {
  const [a, b] = await devices(2);
  const setup = [a.put('Feeds', 'F', feed('https://x.example/feed')), a.put('Items', 'P', item('F', 1)), a.put('Tags', 'T', tag('To-Do'))];
  b.receive(setup);
  const on = a.put('ItemTags', 'P T', {});
  const off = a.set('ItemTags', 'P T', { present: false });
  const onAgain = a.set('ItemTags', 'P T', { present: true });
  b.receive([on]);
  // A moment later than a's last change, so it's newest even when the test runs fast
  // enough for a's three to share b's millisecond (it flaked on GitHub that way).
  await new Promise((r) => setTimeout(r, 3));
  const offB = b.set('ItemTags', 'P T', { present: false }); // newest
  a.receive([offB]);
  b.receive([off, onAgain]);
  same(a, b);
  assert.equal(rows(a, 'ItemTags').length, 0);
  const finalOn = a.set('ItemTags', 'P T', { present: true });
  b.receive([finalOn]);
  same(a, b);
  assert.equal(rows(b, 'ItemTags').length, 1);
});

test('deleting an item or a tag removes its tags and queue place everywhere', async () => {
  const [a, b] = await devices(2);
  const setup = [a.put('Feeds', 'F', feed('https://x.example/feed')), a.put('Items', 'P', item('F', 1)), a.put('Items', 'Q', item('F', 2)),
    a.put('Tags', 'T', tag('To-Do')), a.put('ItemTags', 'P T', {}), a.put('ItemTags', 'Q T', {}), a.put('UpNext', 'P', { Position: 'a' })];
  b.receive(setup);
  const delP = a.del('Items', 'P');
  const delT = b.del('Tags', 'T');
  a.receive([delT]);
  b.receive([delP]);
  same(a, b);
  assert.equal(rows(a, 'ItemTags').length + rows(a, 'UpNext').length, 0);
  // Switching a deleted tag back on does nothing.
  b.receive([a.set('ItemTags', 'Q T', { present: true })]);
  same(a, b);
});

test('one change can cover many rows', async () => {
  const [a, b] = await devices(2);
  const setup = [a.put('Feeds', 'F', feed('https://x.example/feed'))];
  for (let i = 0; i < 50; i += 1) setup.push(a.put('Items', `P${i}`, item('F', i)));
  b.receive(setup);
  const all = a.set('Items', setup.slice(1).map((c) => c.k), { ReadAt: 3 });
  const unreadOne = b.set('Items', 'P7', { ReadAt: null }); // newer
  a.receive([unreadOne]);
  b.receive([all]);
  same(a, b);
  assert.equal(rows(a, 'Items').filter((r) => r.ReadAt == null).map((r) => r.key).join(), 'P7');
});

test('only the newest unsent playback position is sent', async () => {
  const [a, b] = await devices(2);
  b.receive([a.put('Feeds', 'F', feed('https://x.example/feed')), a.put('Items', 'P', item('F', 1))]);
  a.sent = a.log.length; // B has those
  for (const seconds of [15, 30, 45, 60]) a.set('Items', 'P', { PlaybackPosition: seconds });
  a.set('Items', 'P', { ReadAt: 9 });
  const waiting = a.log.slice(a.sent);
  assert.equal(waiting.length, 2, 'one position, one read mark');
  assert.equal(waiting[0].v.PlaybackPosition, 60);
  b.receive(waiting);
  a.sent = a.log.length;
  a.set('Items', 'P', { PlaybackPosition: 75 }); // after B received the last one: a new change
  assert.equal(a.log.length - a.sent, 1);
  b.receive(a.log.slice(a.sent));
  same(a, b);
  assert.equal(one(b, 'Items', 'P').PlaybackPosition, 75);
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
  const changes = [a.put('Feeds', 'F', feed('https://x.example/feed')), a.put('Items', 'P', item('F', 1)), a.set('Items', 'P', { ReadAt: 1 }),
    a.put('Items', 'Q', item('F', 2)), a.del('Items', 'Q')];
  b.receive(changes);
  c.receive(changes);
  const horizon = [a, b, c].map((d) => d.clock.tick()).sort()[0];
  b.merger.prune(horizon);
  const later = [a.set('Items', 'P', { ReadAt: null }), a.put('Items', 'Q', item('F', 2))];
  b.receive(later);
  c.receive(later);
  same(b, c);
  assert.equal(one(b, 'Items', 'P').ReadAt, null);
  assert.equal(one(b, 'Items', 'Q'), undefined, 'the delete was kept');
  assert.ok(b.db.selectValue('SELECT count(*) FROM SyncClock') < c.db.selectValue('SELECT count(*) FROM SyncClock'));
});

test('the Trash syncs like any other change, and a trashed feed takes its items on every device', async () => {
  const [a, b] = await devices(2);
  const setup = [a.put('Feeds', 'F', feed('https://x.example/feed')), a.put('Items', 'P1', item('F', 1)), a.put('Items', 'P2', item('F', 2))];
  b.receive(setup);
  const trashed = a.set('Items', 'P1', { TrashedAt: 50, TrashedWith: null });
  const read = b.set('Items', 'P1', { ReadAt: 60 }); // read on B before hearing of it: a different group
  a.receive([read]); b.receive([trashed]);
  same(a, b);
  assert.equal(one(b, 'Items', 'P1').TrashedAt, 50);
  assert.equal(one(b, 'Items', 'P1').ReadAt, 60);
  const shown = (d) => d.db.selectValues('SELECT Key FROM Items WHERE NOT InTrash ORDER BY Key');
  assert.deepEqual(shown(b), ['P2']);
  // The feed goes to the Trash with its items; an item fetched meanwhile on A joins them.
  const feedTrashed = b.set('Feeds', 'F', { TrashedAt: 70, TrashedWith: null });
  const late = a.put('Items', 'P3', item('F', 3));
  a.receive([feedTrashed]); b.receive([late]);
  same(a, b);
  assert.deepEqual(shown(a), []);
  assert.deepEqual(shown(b), []);
  // Restoring the feed brings back what it took, not the item trashed on its own.
  const restored = a.set('Feeds', 'F', { TrashedAt: null, TrashedWith: null });
  b.receive([restored]);
  same(a, b);
  assert.deepEqual(shown(b), ['P2', 'P3']);
});

test('two devices deleting the same row agree on the older stamp, in either order', async () => {
  const [a, b, c] = await devices(3);
  const setup = [a.put('Feeds', 'F', feed('https://x.example/feed')), a.put('Items', 'P', item('F', 1))];
  b.receive(setup); c.receive(setup);
  const first = a.del('Items', 'P');
  const second = b.del('Items', 'P'); // B's clock runs later
  assert.ok(first.h < second.h);
  a.receive([second]); b.receive([first]); c.receive([second, first]);
  for (const d of [a, b, c]) assert.equal(d.merger.deleteStamp('Items', 'P'), first.h, `device ${d.n}`);
  // A row buried with its feed takes the older of the two stamps too.
  const [d1, d2] = await devices(2);
  const s2 = [d1.put('Feeds', 'G', feed('https://y.example/feed')), d1.put('Items', 'Q', item('G', 1))];
  d2.receive(s2);
  const itemGone = d1.del('Items', 'Q');
  const feedGone = d2.del('Feeds', 'G'); // later; Q goes with it on D2
  d1.receive([feedGone]); d2.receive([itemGone]);
  assert.equal(d1.merger.deleteStamp('Items', 'Q'), itemGone.h);
  assert.equal(d2.merger.deleteStamp('Items', 'Q'), itemGone.h);
});

test('resubscribing with deleted items restored brings them back under the next key on every device', async () => {
  const [a, b, c] = await devices(3);
  const feedKey = await keyFor.feed('https://x.example/feed');
  const oldKey = await keyFor.item(feedKey, 'item-1');
  // What a device's fetcher does with an item the feed still offers: works out its key,
  // and adds it unless it's deleted or already there.
  const keyOn = async (d, n) => {
    const forgive = d.db.selectValue('SELECT ForgiveDeletesBefore FROM Feeds WHERE Key = ?', [feedKey]);
    return itemKeyToFetch(feedKey, `item-${n}`, forgive, (key) => d.merger.deleteStamp('Items', key));
  };
  const fetch = async (d, n) => {
    const k = await keyOn(d, n);
    return k && !d.db.selectValue('SELECT 1 FROM Items WHERE Key = ?', [k]) ? d.put('Items', k, item(feedKey, n)) : null;
  };
  const setup = [a.put('Feeds', feedKey, feed('https://x.example/feed')), await fetch(a, 1), await fetch(a, 2)];
  b.receive(setup); c.receive(setup);
  const deleted = a.del('Items', oldKey);
  b.receive([deleted]); c.receive([deleted]);
  assert.equal(await fetch(b, 1), null, 'fetching it again does nothing');
  // A resubscribes and restores deleted items. B fetches first; C fetches before hearing.
  const resubscribed = a.set('Feeds', feedKey, { ForgiveDeletesBefore: a.clock.tick() });
  b.receive([resubscribed]);
  const fromB = await fetch(b, 1);
  assert.equal(fromB.k, await keyFor.next(oldKey));
  assert.equal(await fetch(c, 1), null, 'a device that hasn\'t heard yet leaves it deleted');
  a.receive([fromB]); c.receive([resubscribed, fromB]);
  assert.equal(await keyOn(a, 1), fromB.k, 'A finds the same key, already there');
  assert.equal(await fetch(a, 1), null);
  same(a, b, c);
  assert.equal(rows(c, 'Items').length, 2);
  assert.equal(c.merger.deleteStamp('Items', oldKey), deleted.h, 'the old key stays deleted');
  // Deleted again after coming back: that delete holds.
  const again = c.del('Items', fromB.k);
  a.receive([again]); b.receive([again]);
  assert.equal(await fetch(b, 1), null);
  same(a, b, c);
});

test('an item\'s type is worked out on each device; the one you give it syncs', async () => {
  const [a, b] = await devices(2);
  const setup = [a.put('Feeds', 'F', feed('https://x.example/feed', { FeedType: 'Podcasts' })),
    a.put('Items', 'P1', item('F', 1)), a.put('Items', 'P2', item('F', 2, { ContentType: 'Video' }))];
  b.receive(setup);
  const type = (d, k) => d.db.selectValue('SELECT ItemType FROM Items WHERE Key = ?', [k]);
  assert.deepEqual([type(b, 'P1'), type(b, 'P2')], ['Episode', 'Video']);
  const retyped = a.set('Feeds', 'F', { FeedType: 'Video', TypeSource: 'You', TypeReason: null });
  const mine = b.set('Items', 'P1', { TypeOverride: 'Article' });
  a.receive([mine]); b.receive([retyped]);
  same(a, b);
  for (const d of [a, b]) assert.deepEqual([type(d, 'P1'), type(d, 'P2')], ['Article', 'Video'], `device ${d.n}`);
});

test('a feed that changes an item it already sent is sent again, without undoing your changes', async () => {
  const [a, b] = await devices(2);
  const setup = [a.put('Feeds', 'F', feed('https://status.example/feed', { FeedType: 'Status' })),
    a.put('Items', 'P', item('F', 1, { Name: 'Login errors', Severity: 'Moderate', StartTime: 100 }))];
  b.receive(setup);
  const renamed = b.set('Items', 'P', { Name: 'Login errors (my note)', AuthorName: null });
  const resolved = a.put('Items', 'P', item('F', 1, { Name: 'Login errors', Severity: 'Minor', StartTime: 100, EndTime: 900 }));
  a.receive([renamed]); b.receive([resolved]);
  same(a, b);
  const r = one(b, 'Items', 'P');
  assert.deepEqual([r.EndTime, r.Severity, r.Name], [900, 'Minor', 'Login errors (my note)']);
});

test('titles you track sync, with their tags, and a followed feed deleted elsewhere reads as empty', async () => {
  const [a, b] = await devices(2);
  const title = { Section: 'TV', TitleKind: 'Show', Name: 'Slow Horses', Source: 'TMDB', SourceID: 'tv/95480', Status: 'Want to' };
  const setup = [a.put('Feeds', 'F', feed('https://x.example/feed')), a.put('Tags', 'T', tag('Rewatch')),
    a.put('Titles', 'S', { ...title, FeedID: 'F' }), a.put('TitleTags', 'S T', {})];
  b.receive(setup);
  const watching = a.set('Titles', 'S', { Status: 'In progress', StatusAt: 10, StartedAt: 10, FinishedAt: null, TimesFinished: 0 });
  const rated = b.set('Titles', 'S', { Rating: 9 });
  const feedGone = b.del('Feeds', 'F');
  a.receive([rated, feedGone]); b.receive([watching]);
  same(a, b);
  const r = one(a, 'Titles', 'S');
  assert.deepEqual([r.Status, r.Rating, r.FeedID], ['In progress', 9, null]);
  assert.equal(rows(a, 'TitleTags').length, 1);
});

test('a change for a table this version doesn\'t know is refused, not half-applied', async () => {
  const [a] = await devices(1);
  assert.throws(() => a.receive([{ h: 'x', o: 'put', t: 'Highlights', k: 'H', v: {} }]), /newer version/);
  assert.throws(() => a.receive([{ h: 'x', o: 'set', t: 'Items', k: 'P', v: { Mystery: 1 } }]), /isn't in a group/);
});
