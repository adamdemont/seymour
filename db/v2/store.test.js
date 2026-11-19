// The write layer (db/v2/store.js): what a source sends and what you do, as changes that
// two devices apply to end identical, with the Context panel finding what connects them.

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDevice } from './testing.js';
import { totalsMismatches } from './totals.js';
import { contextFor } from './context.js';
import { emptyTrash } from './trash.js';
import * as store from './store.js';

const NOW = Date.UTC(2026, 10, 11);
const same = (/** @type {any[]} */ ...ds) => {
  const first = JSON.stringify(ds[0].dump());
  for (const d of ds.slice(1)) assert.equal(JSON.stringify(d.dump()), first);
  for (const d of ds) assert.deepEqual(totalsMismatches(d.db), []);
};
const idOf = (/** @type {any} */ d, /** @type {string} */ t, /** @type {string} */ k) => d.db.selectValue(`SELECT ID FROM ${t} WHERE Key = ?`, [k]);

async function library() {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const sent = [];
  sent.push(...a.make([{ o: 'put', t: 'Categories', k: 'tech', v: { Name: 'Technology', CreatedAt: NOW } },
    { o: 'put', t: 'Categories', k: 'homelab', v: { Name: 'Home lab', ParentID: 'tech', CreatedAt: NOW } }]));
  const forum = await store.followSource({ section: 'Forums', kind: 'Forum', name: 'Self-Hosted Forum', address: 'https://forum.example/latest.rss', format: 'RSS', categoryKey: 'homelab', now: NOW });
  const channel = await store.followSource({ section: 'Videos', kind: 'Channel', name: 'Home Lab Diaries', address: 'https://www.youtube.com/feeds/videos.xml?channel_id=UC1', format: 'Atom', platform: 'YouTube', now: NOW });
  const show = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'Server Room Stories', address: 'https://pod.example/feed', format: 'RSS', now: NOW });
  const cal = await store.followSource({ section: 'Events', kind: 'Calendar', name: 'Library events', address: 'https://lib.example/cal.ics', format: 'iCal', now: NOW });
  sent.push(...a.make([...forum.changes, ...channel.changes, ...show.changes, ...cal.changes]));
  const thread = await store.storeFetched({ key: forum.key, section: 'Forums', categoryKey: 'homelab' }, {
    externalId: 't1', title: 'What are you backing up to?', author: 'mara_k', url: 'https://forum.example/t/backups/1', publishedAt: NOW - 3600_000,
    content: '<p>This helped me: <a href="https://youtu.be/vid1?si=x">Backups that restore</a></p>', details: { Forum: 'Self-Hosted Forum', Board: 'Backups', Replies: 41 },
  }, NOW);
  const video = await store.storeFetched({ key: channel.key, section: 'Videos' }, {
    externalId: 'yt:video:vid1', title: 'Backups that restore', author: 'Rowan Hale', url: 'https://www.youtube.com/watch?v=vid1', publishedAt: NOW - 7200_000,
    details: { Platform: 'YouTube', VideoID: 'vid1', DurationSeconds: 900, Chapters: [{ seconds: 0, title: 'Intro' }] },
  }, NOW);
  const episode = await store.storeFetched({ key: show.key, section: 'Podcasts' }, {
    externalId: 'ep-12', title: 'Certificate expiry', url: 'https://pod.example/12', publishedAt: NOW - 86400_000,
    details: { AudioURL: 'https://pod.example/12.mp3', DurationSeconds: 3100, People: [{ name: 'Priya Nair', role: 'guest' }] },
  }, NOW);
  const event = await store.storeFetched({ key: cal.key, section: 'Events' }, {
    externalId: 'uid-7', title: 'Story time', url: 'https://lib.example/events/7', publishedAt: NOW - 86400_000,
    details: { StartsAt: NOW + 3 * 86400_000, Place: 'Parkside Library', Cost: 'Free' },
  }, NOW);
  sent.push(...a.make([thread.change, video.change, episode.change, event.change]));
  b.receive(sent);
  return { a, b, keys: { forum: forum.key, channel: channel.key, show: show.key, cal: cal.key, thread: thread.key, video: video.key, episode: episode.key, event: event.key } };
}

test('what sources send is stored with its section\'s details, its links and its filing, the same on both devices', async () => {
  const { a, b, keys } = await library();
  same(a, b);
  for (const d of [a, b]) {
    const t = d.db.selectObject('SELECT i.*, x.Replies, x.Board FROM Items i JOIN ThreadDetails x ON x.ItemID = i.ID WHERE i.Key = ?', [keys.thread]);
    assert.deepEqual([t.Replies, t.Board, t.FiledBy, t.CategoryID], [41, 'Backups', null, null]);
    assert.equal(t.CategoryShown, idOf(d, 'Categories', 'homelab'), 'shown under its source\'s filing');
    assert.equal(d.db.selectValue('SELECT count(*) FROM ArticleDetails'), 0);
    assert.equal(d.db.selectValue('SELECT URLKey FROM Items WHERE Key = ?', [keys.video]), 'youtube.com/watch?v=vid1');
    assert.equal(d.db.selectValue("SELECT IsFree FROM EventDetails"), 1);
    assert.deepEqual(d.db.selectValues('SELECT NameKey FROM EpisodePeople'), ['priya nair']);
    // The reply's link to the video is a mention, both ways, on both devices.
    const ctx = contextFor(d.db, idOf(d, 'Items', keys.thread));
    assert.deepEqual(ctx.mentions.out.map((r) => r.title), ['Backups that restore']);
    assert.deepEqual(contextFor(d.db, idOf(d, 'Items', keys.video)).mentions.in.map((r) => r.title), ['What are you backing up to?']);
  }
  await assert.rejects(store.storeFetched({ key: keys.cal, section: 'Events' }, { externalId: 'x', title: 'No date', publishedAt: NOW }, NOW), /StartsAt/);
});

test('a source sending an item again updates what it sent and keeps what you chose', async () => {
  const { a, b, keys } = await library();
  const mine = a.make([...store.favorite(keys.event, NOW), ...store.going(keys.event, 'Going', 'bring the kids'), ...store.fileItems(keys.event, 'tech')]);
  const moved = await store.storeFetched({ key: keys.cal, section: 'Events' }, {
    externalId: 'uid-7', title: 'Story time (moved)', url: 'https://lib.example/events/7', publishedAt: NOW - 86400_000,
    details: { StartsAt: NOW + 4 * 86400_000, PreviousStartsAt: NOW + 3 * 86400_000, Status: 'Rescheduled', Place: 'Parkside Library', Cost: 'Free' },
  }, NOW + 60_000);
  const again = b.make([moved.change]);
  a.receive(again); b.receive(mine);
  same(a, b);
  const row = a.db.selectObject('SELECT i.Title, i.FavoritedAt, i.FiledBy, e.Going, e.GoingNote, e.Status, e.PreviousStartsAt FROM Items i JOIN EventDetails e ON e.ItemID = i.ID');
  assert.deepEqual(row, { Title: 'Story time (moved)', FavoritedAt: NOW, FiledBy: 'You', Going: 'Going', GoingNote: 'bring the kids', Status: 'Rescheduled', PreviousStartsAt: NOW + 3 * 86400_000 });
});

test('reading, progress, Done, tags, Up next and thread read points sync; one change marks many read', async () => {
  const { a, b, keys } = await library();
  const changes = a.make([
    ...store.markRead([keys.thread, keys.video, keys.episode], NOW),
    ...store.progress(keys.episode, 1200, NOW), ...store.progress(keys.episode, 1260, NOW + 5000),
    ...store.favorite(keys.video, NOW), ...store.done(keys.video, NOW + 1),
    { o: 'put', t: 'Tags', k: 'backups', v: { Name: 'backups', CreatedAt: NOW } }, ...store.tagItem(keys.thread, 'backups', true, NOW),
    ...store.queue(keys.episode, 'a0', NOW), ...store.readThreadTo(keys.thread, 35, 'p35'), ...store.followThread(keys.thread, NOW),
  ]);
  assert.equal(changes.filter((c) => c.ks).length, 1, 'marking three read is one change');
  b.receive(changes);
  same(a, b);
  assert.deepEqual(b.db.selectObject('SELECT IsUnread, Progress FROM Items WHERE Key = ?', [keys.episode]), { IsUnread: 0, Progress: 1260 });
  assert.deepEqual(b.db.selectObject('SELECT IsFavorite, IsOpenFavorite FROM Items WHERE Key = ?', [keys.video]), { IsFavorite: 1, IsOpenFavorite: 0 });
  assert.deepEqual(b.db.selectObject('SELECT RepliesRead, LastReadPostID, FollowedAt FROM ThreadDetails'), { RepliesRead: 35, LastReadPostID: 'p35', FollowedAt: NOW });
  assert.equal(b.db.selectValue('SELECT count(*) FROM UpNext'), 1);
  const off = a.make([...store.tagItem(keys.thread, 'backups', false), ...store.queue(keys.episode, null), ...store.favorite(keys.video, null)]);
  b.receive(off);
  same(a, b);
  assert.equal(b.db.selectValue('SELECT count(*) FROM ItemTags'), 0);
  assert.deepEqual(b.db.selectObject('SELECT FavoritedAt, DoneAt FROM Items WHERE Key = ?', [keys.video]), { FavoritedAt: null, DoneAt: null });
});

test('people: Yes on one device links everywhere; a later No on the other wins on both', async () => {
  const { a, b, keys } = await library();
  const yes = await store.answerPerson({ newPersonName: 'Priya Nair', kind: 'Guest', value: 'Priya Nair', answer: 'Yes', now: NOW });
  const sentYes = a.make(yes.changes);
  b.receive(sentYes);
  same(a, b);
  for (const d of [a, b]) assert.equal(contextFor(d.db, idOf(d, 'Items', keys.episode)).people[0].name, 'Priya Nair');
  const no = await store.answerPerson({ personKey: yes.personKey, kind: 'Guest', value: 'priya nair ', answer: 'No', now: NOW + 1000 });
  a.receive(b.make(no.changes));
  same(a, b);
  for (const d of [a, b]) assert.deepEqual(contextFor(d.db, idOf(d, 'Items', keys.episode)).people, []);
  assert.equal(a.db.selectValue('SELECT count(*) FROM PersonIdentities'), 1, 'one answer row, from either device');
});

test('tasks from an item, blocked by another, completed; moments on an item', async () => {
  const { a, b, keys } = await library();
  const m = store.addMoment({ kind: 'Highlight', itemKey: keys.thread, quote: 'Test the restore monthly', now: NOW });
  const t1 = store.addTask({ title: 'Set up a monthly restore test', fromItemKey: keys.thread, fromMomentKey: m.key, now: NOW });
  const t2 = store.addTask({ title: 'Pick a drive', now: NOW });
  const sent = a.make([...m.changes, ...t1.changes, ...t2.changes, ...store.blockTask(t1.key, t2.key, true, NOW), ...store.taskStatus(t2.key, 'Done', NOW + 1)]);
  b.receive(sent);
  same(a, b);
  const ctx = contextFor(b.db, idOf(b, 'Items', keys.thread));
  assert.deepEqual(ctx.yours.tasks.map((t) => t.title), ['Set up a monthly restore test']);
  assert.equal(ctx.yours.moments, 1);
  assert.equal(b.db.selectValue('SELECT CompletedAt FROM Tasks WHERE Key = ?', [t2.key]), NOW + 1);
  assert.throws(() => store.blockTask(t1.key, t1.key), /itself/);
});

test('unfollowing, then emptying the Trash on one device: the other follows, and favorites stay on both', async () => {
  const { a, b, keys } = await library();
  const story = await store.storeFetched({ key: keys.forum, section: 'Forums', categoryKey: 'homelab' },
    { externalId: 't2', title: 'Is a UPS worth it?', publishedAt: NOW - 600_000, details: { Replies: 19 } }, NOW);
  const sent = a.make([story.change, ...store.favorite(keys.thread, NOW), ...store.unfollow(keys.forum, NOW)]);
  b.receive(sent);
  same(a, b);
  assert.equal(a.db.selectValue('SELECT InTrash FROM Items WHERE Key = ?', [story.key]), 1);
  a.db.exec('BEGIN');
  const gone = emptyTrash(a.db, NOW + 1);
  a.db.exec('COMMIT');
  assert.deepEqual(Object.keys(gone).sort(), ['Items', 'Sources']);
  b.receive(a.make(store.emptied(gone)));
  same(a, b);
  for (const d of [a, b]) {
    assert.deepEqual(d.db.selectValues('SELECT Title FROM Items WHERE Section = \'Forums\''), ['What are you backing up to?']);
    assert.equal(d.db.selectValue('SELECT SourceID FROM Items WHERE Key = ?', [keys.thread]), null);
  }
});

test('an occasion links back to what it came from', async () => {
  const { a, b, keys } = await library();
  const o = store.occasion({ originKey: keys.video, title: 'Premiere: Backups part 2', startsAt: NOW + 86400_000, onlineUrl: 'https://www.youtube.com/watch?v=vid2', now: NOW });
  b.receive(a.make([o.change]));
  same(a, b);
  assert.equal(b.db.selectValue('SELECT OriginItemID FROM Items WHERE Key = ?', [o.key]), idOf(b, 'Items', keys.video));
  assert.equal(b.db.selectValue("SELECT count(*) FROM Items WHERE Section = 'Events' AND AddedBy = 'Occasion'"), 1);
});

test('an article you add from a link: yours, with its text, a favorite or read as you chose, and found by its address', async () => {
  const { syncDevice } = await import('./testing.js');
  const d = await syncDevice(0, { now: () => 1_800_000_000_000 });
  const now = 1_800_000_000_000;
  const a = await store.addArticle({ url: 'https://walks.example/owls?utm_source=x', title: 'Owls at dusk', author: 'Kit Marsh', html: '<p>The barn owl hunts at dusk.</p>', excerpt: 'The barn owl', words: 6, favorite: true, now });
  d.change(a.changes);
  const row = d.ops.query('articles.item', { key: a.key });
  assert.deepEqual([row.title, row.author, row.addedBy, row.sourceKey, row.content, row.words, row.readAt, row.favoritedAt], ['Owls at dusk', 'Kit Marsh', 'You', null, '<p>The barn owl hunts at dusk.</p>', 6, null, now]);
  const { urlKey } = await import('./links.js');
  assert.deepEqual(d.ops.query('checker.addedUrls', { urls: [urlKey('https://walks.example/owls')] }).length, 1, 'tracking left out, it matches');
  assert.equal(d.ops.query('articles.byUrl', { url: urlKey('https://www.walks.example/owls') })?.key, a.key);
});

test('a source moved to another section: its items stored again there gain that section\'s details and keep what you chose, the same on every device whatever the order', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const src = await store.followSource({ section: 'Articles', kind: 'Site', name: 'The Quiet Hour', address: 'https://pod.example/feed', format: 'RSS', now: NOW });
  const post = await store.storeFetched({ key: src.key, section: 'Articles' }, { externalId: 'q1', title: 'Episode one', url: 'https://pod.example/1', publishedAt: NOW }, NOW);
  const first = a.make([...src.changes, post.change]);
  b.receive(first);
  const mine = b.make(store.favorite(post.key, NOW + 1));
  // Moved on a: the source and the episode put again as Podcasts, under the same keys.
  const ep = await store.storeFetched({ key: src.key, section: 'Podcasts' }, { externalId: 'q1', title: 'Episode one', url: 'https://pod.example/1', publishedAt: NOW,
    details: { AudioURL: 'https://pod.example/1.mp3', DurationSeconds: 1800 } }, NOW + 2);
  assert.equal(ep.key, post.key);
  const moved = a.make([{ o: 'put', t: 'Sources', k: src.key, v: { Section: 'Podcasts', SourceKind: 'Show', CreatedAt: NOW } }, ep.change]);
  a.receive(mine); b.receive(moved);
  same(a, b);
  for (const d of [a, b]) {
    assert.deepEqual(d.db.selectObject('SELECT i.Section, i.FavoritedAt, e.AudioURL, e.DurationSeconds FROM Items i JOIN EpisodeDetails e ON e.ItemID = i.ID'),
      { Section: 'Podcasts', FavoritedAt: NOW + 1, AudioURL: 'https://pod.example/1.mp3', DurationSeconds: 1800 });
    assert.equal(d.db.selectValue("SELECT Section FROM Sources"), 'Podcasts');
  }
});
