// Each merge rule on its own, with two or three devices exchanging changes in different
// orders, on schema version 2's rules (db/v2/sync-spec.js). sync/simulate.test.js then
// mixes them all at random.

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDevice, source, item, category, tag } from './testing.js';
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

test('an item fetched again by another device can\'t mark it unread again', async () => {
  const [a, b] = await devices(2);
  const s = a.put('Sources', 'S', source('https://x.example/feed'));
  const p = a.put('Items', 'P', item('S', 1));
  const read = a.set('Items', 'P', { ReadAt: 5 });
  b.receive([s]);
  const fetchedAgain = b.put('Items', 'P', item('S', 1)); // B fetched the same item, newer stamp
  a.receive([fetchedAgain]);
  b.receive([p, read]);
  same(a, b);
  assert.equal(one(a, 'Items', 'P').ReadAt, 5);
});

test('a deleted item stays deleted, even if another device fetches it at the same time', async () => {
  const [a, b] = await devices(2);
  const s = a.put('Sources', 'S', source('https://x.example/feed'));
  const p = a.put('Items', 'P', item('S', 1));
  const d = a.del('Items', 'P');
  b.receive([s]);
  const again = b.put('Items', 'P', item('S', 1)); // newer than the delete
  a.receive([again]);
  b.receive([p, d]);
  same(a, b);
  assert.equal(rows(a, 'Items').length, 0);
});

test('each group keeps its newest change, and a group\'s columns never mix', async () => {
  const [a, b] = await devices(2);
  const setup = [a.put('Categories', 'X', category('X')), a.put('Categories', 'Y', category('Y')),
    a.put('Sources', 'S', source('https://x.example/feed')), a.put('Items', 'P', item('S', 1))];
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
  const s = a.put('Sources', 'S', source('https://x.example/feed'));
  const p = a.put('Items', 'P', item('S', 1));
  b.receive([s, p]);
  const read = b.set('Items', 'P', { ReadAt: 7 });
  const full = b.set('Items', 'P', { 'ItemBodies.FullContent': '<p>the whole article</p>', 'ArticleDetails.WordCount': 3 });
  c.receive([read, full]); // from B, before A's put
  c.receive([s, p]);
  a.receive([read, full]);
  same(a, b, c);
  assert.equal(one(c, 'Items', 'P')['ItemBodies.FullContent'], '<p>the whole article</p>');
  assert.equal(one(c, 'Items', 'P').ReadAt, 7);
});

test('an item that arrives before its source shows at once, and finds its source when it arrives', async () => {
  const [a, b, c] = await devices(3);
  const s = a.put('Sources', 'S', source('https://x.example/feed'));
  b.receive([s]);
  const p = b.put('Items', 'P', item('S', 1)); // B fetched it
  c.receive([p]);
  assert.equal(one(c, 'Items', 'P').SourceID, null, 'there, its source not yet known');
  assert.equal(c.db.selectValue('SELECT count(*) FROM SyncWaiting'), 1);
  c.receive([s]);
  a.receive([p]);
  same(a, b, c);
  assert.equal(one(c, 'Items', 'P').SourceID, 'S');
  assert.equal(c.db.selectValue('SELECT count(*) FROM SyncHeld') + c.db.selectValue('SELECT count(*) FROM SyncWaiting'), 0);
});

test('a source deleted for good while another device fetches it leaves its items, unlinked, in either order', async () => {
  const [a, b, c] = await devices(3);
  const s = a.put('Sources', 'S', source('https://x.example/feed'));
  const p1 = a.put('Items', 'P1', item('S', 1));
  b.receive([s, p1]);
  const t = b.put('Tags', 'T', tag('News'));
  const tagged = b.put('SourceTags', 'S T', {});
  const gone = a.del('Sources', 'S');
  const p2 = b.put('Items', 'P2', item('S', 2)); // fetched after the delete, before hearing of it
  a.receive([t, tagged, p2]);
  b.receive([gone]);
  c.receive([gone, s, p2, p1, t, tagged]); // the delete first
  same(a, b, c);
  // Emptying the Trash deletes a source's items itself (db/v2/trash.js); a delete of the
  // source alone leaves them, as favorites must be.
  assert.deepEqual(rows(a, 'Items').map((r) => [r.key, r.SourceID]), [['P1', null], ['P2', null]]);
  assert.equal(rows(a, 'SourceTags').length, 0, 'what needs the source goes with it');
  assert.equal(rows(a, 'Tags').length, 1, 'the tag itself stays');
});

test('a link to a row deleted elsewhere reads as empty, in either order', async () => {
  const [a, b, c] = await devices(3);
  const setup = [a.put('Categories', 'X', category('X')), a.put('Sources', 'S', source('https://x.example/feed', { CategoryID: 'X' })), a.put('Items', 'P', item('S', 1))];
  b.receive(setup);
  const gone = a.del('Categories', 'X');
  const filed = b.set('Items', 'P', { CategoryID: 'X', FiledBy: 'You' }); // after the delete, unaware
  a.receive([filed]);
  b.receive([gone]);
  c.receive([...setup, filed, gone]);
  same(a, b, c);
  assert.equal(one(a, 'Items', 'P').CategoryID, null);
  assert.equal(one(a, 'Sources', 'S').CategoryID, null);
});

test('a link to a row not yet received fills in when it arrives', async () => {
  const [a, b, c] = await devices(3);
  const setup = [a.put('Sources', 'S', source('https://x.example/feed')), a.put('Items', 'P', item('S', 1))];
  b.receive(setup);
  const x = b.put('Categories', 'X', category('X'));
  const sub = b.put('Categories', 'X/S', category('S', { ParentID: 'X' }));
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
  const setup = [a.put('Sources', 'S', source('https://x.example/feed')), a.put('Items', 'P', item('S', 1)), a.put('Tags', 'T', tag('To-Do'))];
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
  const setup = [a.put('Sources', 'S', source('https://x.example/feed')), a.put('Items', 'P', item('S', 1)), a.put('Items', 'Q', item('S', 2)),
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
  const setup = [a.put('Sources', 'S', source('https://x.example/feed'))];
  for (let i = 0; i < 50; i += 1) setup.push(a.put('Items', `P${i}`, item('S', i)));
  b.receive(setup);
  const all = a.set('Items', setup.slice(1).map((c) => c.k), { ReadAt: 3 });
  const unreadOne = b.set('Items', 'P7', { ReadAt: null }); // newer
  a.receive([unreadOne]);
  b.receive([all]);
  same(a, b);
  assert.equal(rows(a, 'Items').filter((r) => r.ReadAt == null).map((r) => r.key).join(), 'P7');
});

test('only the newest unsent progress is sent', async () => {
  const [a, b] = await devices(2);
  b.receive([a.put('Sources', 'S', source('https://x.example/feed')), a.put('Items', 'P', item('S', 1))]);
  a.sent = a.log.length; // B has those
  for (const seconds of [15, 30, 45, 60]) a.set('Items', 'P', { Progress: seconds, ProgressAt: seconds });
  a.set('Items', 'P', { ReadAt: 9 });
  const waiting = a.log.slice(a.sent);
  assert.equal(waiting.length, 2, 'one position, one read mark');
  assert.equal(waiting[0].v.Progress, 60);
  b.receive(waiting);
  a.sent = a.log.length;
  a.set('Items', 'P', { Progress: 75, ProgressAt: 75 }); // after B received the last one: a new change
  assert.equal(a.log.length - a.sent, 1);
  b.receive(a.log.slice(a.sent));
  same(a, b);
  assert.equal(one(b, 'Items', 'P').Progress, 75);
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
  const changes = [a.put('Sources', 'S', source('https://x.example/feed')), a.put('Items', 'P', item('S', 1)), a.set('Items', 'P', { ReadAt: 1 }),
    a.put('Items', 'Q', item('S', 2)), a.del('Items', 'Q')];
  b.receive(changes);
  c.receive(changes);
  const horizon = [a, b, c].map((d) => d.clock.tick()).sort()[0];
  b.merger.prune(horizon);
  const later = [a.set('Items', 'P', { ReadAt: null }), a.put('Items', 'Q', item('S', 2))];
  b.receive(later);
  c.receive(later);
  same(b, c);
  assert.equal(one(b, 'Items', 'P').ReadAt, null);
  assert.equal(one(b, 'Items', 'Q'), undefined, 'the delete was kept');
  assert.ok(b.db.selectValue('SELECT count(*) FROM SyncClock') < c.db.selectValue('SELECT count(*) FROM SyncClock'));
});

test('the Trash syncs like any other change, and an unfollowed source takes its items, except favorites, on every device', async () => {
  const [a, b] = await devices(2);
  const setup = [a.put('Sources', 'S', source('https://x.example/feed')), a.put('Items', 'P1', item('S', 1)), a.put('Items', 'P2', item('S', 2)),
    a.put('Items', 'P4', item('S', 4))];
  b.receive(setup);
  const trashed = a.set('Items', 'P1', { TrashedAt: 50, TrashedWith: null });
  const read = b.set('Items', 'P1', { ReadAt: 60 }); // read on B before hearing of it: a different group
  const kept = b.set('Items', 'P4', { FavoritedAt: 61 });
  a.receive([read, kept]); b.receive([trashed]);
  same(a, b);
  assert.equal(one(b, 'Items', 'P1').TrashedAt, 50);
  assert.equal(one(b, 'Items', 'P1').ReadAt, 60);
  const shown = (d) => d.db.selectValues('SELECT Key FROM Items WHERE NOT InTrash ORDER BY Key');
  assert.deepEqual(shown(b), ['P2', 'P4']);
  // The source goes to the Trash with its items; an item fetched meanwhile on A joins them.
  const unfollowed = b.set('Sources', 'S', { TrashedAt: 70, TrashedWith: null });
  const late = a.put('Items', 'P3', item('S', 3));
  a.receive([unfollowed]); b.receive([late]);
  same(a, b);
  assert.deepEqual(shown(a), ['P4'], 'a favorite outlives an unfollow');
  assert.deepEqual(shown(b), ['P4']);
  // Following it again brings back what it took, not the item trashed on its own.
  const back = a.set('Sources', 'S', { TrashedAt: null, TrashedWith: null });
  b.receive([back]);
  same(a, b);
  assert.deepEqual(shown(b), ['P2', 'P3', 'P4']);
});

test('two devices deleting the same row agree on the older stamp, in either order', async () => {
  const [a, b, c] = await devices(3);
  const setup = [a.put('Sources', 'S', source('https://x.example/feed')), a.put('Items', 'P', item('S', 1))];
  b.receive(setup); c.receive(setup);
  const first = a.del('Items', 'P');
  const second = b.del('Items', 'P'); // B's clock runs later
  assert.ok(first.h < second.h);
  a.receive([second]); b.receive([first]); c.receive([second, first]);
  for (const d of [a, b, c]) assert.equal(d.merger.deleteStamp('Items', 'P'), first.h, `device ${d.n}`);
  // A row buried with what it needs takes the older of the two stamps too.
  const [d1, d2] = await devices(2);
  const s2 = [d1.put('Sources', 'G', source('https://y.example/feed')), d1.put('Items', 'Q', item('G', 1)), d1.put('Tags', 'T', tag('News')), d1.put('ItemTags', 'Q T', {})];
  d2.receive(s2);
  const tagGone = d1.del('ItemTags', 'Q T');
  const itemGone = d2.del('Items', 'Q'); // later; its tag goes with it on D2
  d1.receive([itemGone]); d2.receive([tagGone]);
  assert.equal(d1.merger.deleteStamp('ItemTags', 'Q T'), tagGone.h);
  assert.equal(d2.merger.deleteStamp('ItemTags', 'Q T'), tagGone.h);
});

test('an item\'s source filing is worked out on each device; the filing you give it syncs', async () => {
  const [a, b] = await devices(2);
  const setup = [a.put('Categories', 'X', category('X')), a.put('Categories', 'Y', category('Y')),
    a.put('Sources', 'S', source('https://x.example/feed', { CategoryID: 'X' })), a.put('Items', 'P1', item('S', 1)), a.put('Items', 'P2', item('S', 2))];
  b.receive(setup);
  const shown = (d, k) => d.db.selectValue('SELECT c.Key FROM Items i LEFT JOIN Categories c ON c.ID = i.CategoryShown WHERE i.Key = ?', [k]);
  assert.deepEqual([shown(b, 'P1'), shown(b, 'P2')], ['X', 'X']);
  const refiled = a.set('Sources', 'S', { CategoryID: 'Y' });
  const mine = b.set('Items', 'P1', { CategoryID: 'X', FiledBy: 'You' });
  a.receive([mine]); b.receive([refiled]);
  same(a, b);
  for (const d of [a, b]) assert.deepEqual([shown(d, 'P1'), shown(d, 'P2')], ['X', 'Y'], `device ${d.n}`);
});

test('a source that changes an item it already sent sends it again, without undoing your changes', async () => {
  const [a, b] = await devices(2);
  const event = (/** @type {number} */ starts, status = 'Confirmed') => item('S', 1, { Section: 'Events', Kind: 'Event', Title: 'Star party', 'EventDetails.StartsAt': starts, 'EventDetails.Status': status });
  const setup = [a.put('Sources', 'S', source('https://cal.example/events.ics', { Section: 'Events', SourceKind: 'Calendar', Format: 'iCal' })), a.put('Items', 'P', event(100))];
  b.receive(setup);
  const renamed = b.set('Items', 'P', { Title: 'Star party (bring the scope)', Author: null });
  const going = b.set('Items', 'P', { 'EventDetails.Going': 'Going', 'EventDetails.GoingNote': null });
  const moved = a.put('Items', 'P', event(900, 'Rescheduled'));
  a.receive([renamed, going]); b.receive([moved]);
  same(a, b);
  const r = one(b, 'Items', 'P');
  assert.deepEqual([r['EventDetails.StartsAt'], r['EventDetails.Status'], r.Title, r['EventDetails.Going']], [900, 'Rescheduled', 'Star party (bring the scope)', 'Going']);
});

test('tasks sync with their tags, and the item a task came from, deleted elsewhere, reads as empty', async () => {
  const [a, b] = await devices(2);
  const setup = [a.put('Sources', 'S', source('https://x.example/feed')), a.put('Items', 'P', item('S', 1)), a.put('Tags', 'T', tag('Weekend')),
    a.put('Tasks', 'K', { Title: 'Try the recipe', FromItemID: 'P' }), a.put('TaskTags', 'K T', {})];
  b.receive(setup);
  const doing = a.set('Tasks', 'K', { Status: 'Doing', WaitingOn: null, CompletedAt: null });
  const due = b.set('Tasks', 'K', { DueAt: 5_000, DueHasTime: 0, StartAt: null, IsSomeday: 0, SnoozedFrom: null });
  const itemGone = b.del('Items', 'P');
  a.receive([due, itemGone]); b.receive([doing]);
  same(a, b);
  const r = one(a, 'Tasks', 'K');
  assert.deepEqual([r.Status, r.DueAt, r.FromItemID], ['Doing', 5_000, null]);
  assert.equal(rows(a, 'TaskTags').length, 1);
});

test('a change for a table this version doesn\'t know is refused, not half-applied', async () => {
  const [a] = await devices(1);
  assert.throws(() => a.receive([{ h: 'x', o: 'put', t: 'Highlights', k: 'H', v: {} }]), /newer version/);
  assert.throws(() => a.receive([{ h: 'x', o: 'set', t: 'Items', k: 'P', v: { Mystery: 1 } }]), /isn't in a group/);
});

test('a put from before an item changed section leaves its details whole: an episode put again as an article keeps its audio (November 23)', async () => {
  // Adam's first sync: a podcast once followed as Articles, then moved to Podcasts. A
  // device's first push restamps every change it kept, so the old article put landed on
  // the episode again; its fixed columns a put leaves out are empty, and the episode's
  // audio can't be (NOT NULL constraint failed: EpisodeDetails.AudioURL).
  const [a, b] = await devices(2);
  const s = a.put('Sources', 'S', source('https://x.example/feed'));
  const asArticle = a.put('Items', 'P', item('S', 1));
  const asEpisode = a.put('Items', 'P', item('S', 1, { Section: 'Podcasts', Kind: 'Full', 'EpisodeDetails.AudioURL': 'https://x.example/1.mp3', 'EpisodeDetails.DurationSeconds': 60 }));
  const again = a.put('Items', 'P', item('S', 1)); // the article put, stamped anew
  const back = a.put('Items', 'P', item('S', 1, { Section: 'Podcasts', Kind: 'Full', 'EpisodeDetails.AudioURL': 'https://x.example/1.mp3', 'EpisodeDetails.DurationSeconds': 60 }));
  b.receive([s, asArticle, asEpisode, again, back]);
  same(a, b);
  const r = one(a, 'Items', 'P');
  assert.equal(r.Section, 'Podcasts');
  assert.equal(r['EpisodeDetails.AudioURL'], 'https://x.example/1.mp3');
});
