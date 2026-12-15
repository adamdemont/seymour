// The new frame's named queries (db/v2/queries.js) on a version 2 library driven the way
// the page drives it: the write layer's changes through the library worker's operations.

import test from 'node:test';
import assert from 'node:assert/strict';
import { syncDevice } from './testing.js';
import { QUERIES, SECTION_ORDER } from './queries.js';
import * as store from './store.js';

const NOW = Date.UTC(2026, 10, 14, 15);
const DAY = 86_400_000;
const TODAY_END = Date.UTC(2026, 10, 15);
const counts = (d) => Object.fromEntries(d.ops.query('panel.sectionCounts', { now: NOW, todayEnd: TODAY_END }).map((r) => [r.section, r.count]));

async function library() {
  const d = await syncDevice(0, { now: () => NOW });
  const hobbies = store.addCategory({ name: 'Hobbies', now: NOW });
  const astronomy = store.addCategory({ name: 'Astronomy', parentKey: hobbies.key, now: NOW });
  const local = store.addCategory({ name: 'Local', color: '#3366aa', now: NOW });
  const weekend = store.addTag({ name: 'weekend', now: NOW });
  const blog = await store.followSource({ section: 'Articles', kind: 'Site', name: 'Deep Sky Notes', address: 'https://deepsky.example/feed', format: 'RSS', categoryKey: astronomy.key, now: NOW });
  const plain = await store.followSource({ section: 'Articles', kind: 'Site', name: 'Plain Words', address: 'https://plain.example/feed', format: 'RSS', now: NOW });
  const library_ = await store.followSource({ section: 'Events', kind: 'Calendar', name: 'Parkside Library', address: 'https://library.example/events.ics', format: 'iCal', categoryKey: local.key, now: NOW });
  d.change([...hobbies.changes, ...astronomy.changes, ...local.changes, ...weekend.changes, ...blog.changes, ...plain.changes, ...library_.changes]);
  const a1 = await store.storeFetched({ key: blog.key, section: 'Articles' }, { externalId: 'a1', title: 'Seeing the Ring Nebula', publishedAt: NOW - 3600_000 }, NOW);
  const a2 = await store.storeFetched({ key: blog.key, section: 'Articles' }, { externalId: 'a2', title: 'Choosing an eyepiece', publishedAt: NOW - 7200_000 }, NOW);
  const a3 = await store.storeFetched({ key: plain.key, section: 'Articles' }, { externalId: 'a3', title: 'On short sentences', publishedAt: NOW - 9000_000 }, NOW);
  const e1 = await store.storeFetched({ key: library_.key, section: 'Events' }, { externalId: 'e1', title: 'Star party', publishedAt: NOW - DAY, details: { StartsAt: NOW + 2 * DAY } }, NOW);
  const e2 = await store.storeFetched({ key: library_.key, section: 'Events' }, { externalId: 'e2', title: 'Book sale', publishedAt: NOW - DAY, details: { StartsAt: NOW + 20 * DAY } }, NOW);
  const e3 = await store.storeFetched({ key: library_.key, section: 'Events' }, { externalId: 'e3', title: 'Canceled talk', publishedAt: NOW - DAY, details: { StartsAt: NOW + DAY, Status: 'Canceled' } }, NOW);
  d.change([a1.change, a2.change, a3.change, e1.change, e2.change, e3.change]);
  return { d, db: d.db, hobbies, astronomy, local, weekend, blog, plain, library_, a1, a2, a3, e1 };
}

test('the Sections tab counts what each section asks of you', async () => {
  const { d, a1, a2, e1 } = await library();
  assert.deepEqual(counts(d), { articles: 3, events: 1, saved: 0, tasks: 0, projects: 0 }, 'Events counts the next seven days, not canceled');
  const today = store.addTask({ title: 'Clean the eyepiece', dueAt: NOW + 3600_000, now: NOW });
  const later = store.addTask({ title: 'Plan the trip', dueAt: NOW + 3 * DAY, now: NOW });
  d.change([...store.markRead(a1.key, NOW), ...store.favorite([a2.key, e1.key], NOW), ...store.done(e1.key, NOW), ...today.changes, ...later.changes]);
  const c = counts(d);
  assert.deepEqual([c.articles, c.saved, c.tasks], [2, 1, 1], 'read leaves the count; a done favorite leaves Saved; a task due later waits');
  assert.equal(SECTION_ORDER.indexOf('journal'), SECTION_ORDER.indexOf('tasks') + 1, 'Journal comes after Tasks');
  assert.equal(SECTION_ORDER.length, 13);
});

test('inside a section, each category with items there, its subcategories rolled up', async () => {
  const { d, hobbies, local } = await library();
  const rows = d.ops.query('panel.sectionCategories').map((r) => [r.section, r.name, r.unread]).sort();
  assert.deepEqual(rows, [['articles', 'Hobbies', 2], ['events', 'Local', 3]]);
  assert.ok(d.ops.query('panel.sectionCategories').every((r) => [hobbies.key, local.key].includes(r.key)));
});

test('the Taxonomy tab: the tree, what is filed where, tags and Unfiled', async () => {
  const { d, hobbies, astronomy, weekend, a1, a3 } = await library();
  const cats = d.ops.query('panel.categories');
  assert.deepEqual(cats.find((c) => c.key === astronomy.key)?.parentKey, hobbies.key);
  d.change([...store.tagItem(a1.key, weekend.key, true, NOW), ...store.tagItem(a3.key, weekend.key, true, NOW)]);
  const totals = d.ops.query('panel.categoryTotals');
  assert.deepEqual(totals.filter((t) => t.key === astronomy.key).map((t) => [t.section, t.unread]), [['articles', 2]], 'filed through its source');
  assert.deepEqual(totals.filter((t) => t.key === null).map((t) => [t.section, t.unread]), [['articles', 1]], 'Unfiled');
  assert.deepEqual(d.ops.query('panel.tags').map((t) => [t.name, t.unread]), [['weekend', 2]]);
  // Filing the item itself moves it, and the counts follow.
  d.change(store.fileItems(a3.key, hobbies.key));
  assert.equal(d.ops.query('panel.categoryTotals').find((t) => t.key === null), undefined);
});

test('the Sources tab, Needs attention and Following', async () => {
  const { d, blog, plain } = await library();
  const sources = d.ops.query('panel.sources');
  assert.deepEqual(sources.map((s) => [s.name, s.section, s.unread]).sort(), [['Deep Sky Notes', 'articles', 2], ['Parkside Library', 'events', 3], ['Plain Words', 'articles', 1]]);
  assert.equal(d.ops.query('frame.needsAttention').length, 0);
  d.ops.deviceWrite('w1', [{ table: 'Sources', key: plain.key, values: { Health: 'Broken', ErrorCount: 4 } }]);
    assert.deepEqual(d.ops.query('frame.needsAttention').map((s) => [s.name, s.errors]), [['Plain Words', 4]]);
  d.change(store.fileSource(blog.key, null));
  assert.equal(d.ops.query('frame.following').find((s) => s.key === blog.key)?.categoryKey, null);
});

test('the Trash lists what was deleted, with what went alongside', async () => {
  const { d, blog, a3, astronomy } = await library();
  d.change([...store.unfollow(blog.key, NOW), ...store.trash('Items', a3.key, NOW + 1), ...store.trash('Categories', astronomy.key, NOW + 2)]);
  const rows = d.ops.query('frame.trash');
  assert.deepEqual(rows.map((r) => [r.kind, r.name, r.alongside]), [['Categories', 'Astronomy', 0], ['Items', 'On short sentences', 0], ['Sources', 'Deep Sky Notes', 2]]);
  assert.deepEqual(counts(d).articles, 0, 'what went to the Trash leaves the counts');
});

test('every query names only tables that exist, and binds what its SQL asks for', async () => {
  const { d } = await library();
  const tables = new Set(d.db.selectValues("SELECT name FROM sqlite_master WHERE type IN ('table', 'view')"));
  for (const [name, q] of Object.entries(QUERIES)) {
    for (const t of q.tables) assert.ok(tables.has(t), `${name} reads ${t}`);
    assert.doesNotThrow(() => d.ops.query(name, { now: NOW, todayEnd: TODAY_END }), name);
  }
  assert.ok(d.ops.query('settings.all').length >= 0);
});

test('Following counts what each source has brought, and Pause or Mute changes its status', async () => {
  const { d, blog, a1 } = await library();
  d.change(store.markRead(a1.key, NOW));
  const row = d.ops.query('frame.following', { now: NOW }).find((s) => s.key === blog.key);
  assert.deepEqual([row.items, row.unread, row.lastItemAt, row.lastEightWeeks, row.opened], [2, 1, NOW - 3600_000, 2, 1]);
  d.change(store.sourceStatus(blog.key, 'Paused'));
  assert.equal(d.ops.query('frame.following', { now: NOW }).find((s) => s.key === blog.key).status, 'Paused');
});

test('restoring and emptying the Trash through changes ends where db/v2/trash.js does', async () => {
  const { emptyTrash, restore } = await import('./trash.js');
  const l = await library();
  const { d, db, hobbies, astronomy, blog, a2, a3 } = l;
  d.change([...store.favorite(a2.key, NOW), ...store.unfollow(blog.key, NOW), ...store.trash('Items', a3.key, NOW),
    ...store.trash('Categories', hobbies.key, NOW, { Categories: [astronomy.key] })]);
  /** What db/v2/trash.js would do, worked out and undone. @param {() => any} fn */
  const dryRun = (fn) => { db.exec('SAVEPOINT dry'); try { return fn(); } finally { db.exec('ROLLBACK TO dry'); db.exec('RELEASE dry'); } };
  const sorted = (/** @type {Record<string, string[]>} */ r) => Object.fromEntries(Object.entries(r).map(([t, k]) => [t, [...k].sort()]).sort());
  // Restoring a category brings back its subcategory.
  const alongside = d.ops.query('frame.trashedWith', { key: hobbies.key });
  assert.deepEqual(alongside, [{ t: 'Categories', key: astronomy.key }]);
  /** @type {Record<string, string[]>} */ const back = { Categories: [hobbies.key] };
  for (const r of alongside) (back[r.t] ??= []).push(r.key);
  assert.deepEqual(sorted(back), sorted(dryRun(() => restore(db, 'Categories', hobbies.key))));
  d.change(store.restored(back));
  assert.equal(db.selectValue('SELECT count(*) FROM Categories WHERE TrashedAt IS NOT NULL'), 0);
  // Emptying: the same rows go, favorites stay.
  /** @type {Record<string, string[]>} */ const gone = {};
  for (const r of d.ops.query('frame.trashDue', { before: NOW + 1 })) (gone[r.t] ??= []).push(r.key);
  assert.deepEqual(sorted(gone), sorted(dryRun(() => emptyTrash(db, NOW + 1))));
  d.change(store.emptied(gone));
  assert.equal(db.selectValue('SELECT count(*) FROM Items WHERE Key = ?', [a2.key]), 1, 'the favorite outlives its source');
  assert.deepEqual(d.ops.query('frame.trash'), []);
});

test('the Articles table: unread first by default, filters, search, sorting and the limit', async () => {
  const { d, blog, plain, a1, a2, a3 } = await library();
  const titles = (/** @type {any} */ p) => d.ops.query('articles.list', p).map((r) => r.title);
  assert.deepEqual(titles({}), ['Seeing the Ring Nebula', 'Choosing an eyepiece', 'On short sentences'], 'newest first, articles only');
  d.change([...store.markRead(a1.key, NOW), ...store.favorite(a3.key, NOW)]);
  assert.deepEqual(titles({}), ['Choosing an eyepiece', 'On short sentences'], 'unread only by default');
  assert.deepEqual(titles({ keep: [a1.key] }), ['Seeing the Ring Nebula', 'Choosing an eyepiece', 'On short sentences'], 'one you opened stays in the list');
  assert.deepEqual(titles({ unread: false, favorites: true }), ['On short sentences']);
  assert.deepEqual(titles({ unread: false, source: plain.key }), ['On short sentences']);
  assert.deepEqual(titles({ unread: false, fts: '"eyepi"*' }), ['Choosing an eyepiece'], 'search uses the full-text index');
  assert.deepEqual(titles({ unread: false, sort: 'title', asc: true }), ['Choosing an eyepiece', 'On short sentences', 'Seeing the Ring Nebula']);
  assert.deepEqual(titles({ unread: false, sort: 'source', asc: true }).at(-1), 'On short sentences');
  assert.deepEqual(titles({ unread: false, sort: 'Title; DROP TABLE Items' }), titles({ unread: false }), 'an unknown sort is newest first');
  const limited = d.ops.query('articles.list', { unread: false, limit: 2 });
  assert.equal(limited.length, 2);
  assert.equal(limited[0].shown, 3, 'shown counts every match, past the limit');
  const row = d.ops.query('articles.list', { unread: false, sort: 'published', asc: true })[0];
  assert.equal(row.sourceName, 'Plain Words');
  assert.equal(row.favoritedAt, NOW);
  assert.ok(d.ops.query('articles.sources').some((s) => s.key === blog.key));
  assert.deepEqual(d.ops.query('articles.totals'), { items: 3, unread: 2 });
  assert.deepEqual(d.ops.query('articles.unreadKeys', {}).map((r) => r.key).sort(), [a2.key, a3.key].sort(), 'Mark all as read marks what the list shows');
  assert.deepEqual(d.ops.query('articles.unreadKeys', { source: blog.key }).map((r) => r.key), [a2.key]);
});

test('an article’s excerpt is its summary as plain text, and read time comes from its word count', async () => {
  const { d, blog } = await library();
  const a = await store.storeFetched({ key: blog.key, section: 'Articles' }, { externalId: 'a4', title: 'Dark skies', publishedAt: NOW, summary: '<p>Find a <b>dark</b> place &amp; wait.</p>', details: { WordCount: 1200, HasImages: true } }, NOW);
  d.change([a.change]);
  const row = d.ops.query('articles.list', {})[0];
  assert.equal(row.title, 'Dark skies');
  assert.match(row.excerpt, /^Find a dark place & wait\.?$/);
  assert.equal(row.words, 1200);
  assert.equal(row.images, 1);
});

test('the reader’s article: its text in three forms, the whole article and your choice kept, progress', async () => {
  const { d, blog, a1 } = await library();
  d.change([{ o: 'set', t: 'Sources', k: blog.key, v: { Options: JSON.stringify({ fullText: 'Summary' }) } }]);
  let a = d.ops.query('articles.item', { key: a1.key });
  assert.equal(a.title, 'Seeing the Ring Nebula');
  assert.equal(a.sourceName, 'Deep Sky Notes');
  assert.equal(a.sourceFullText, 'Summary', 'the source’s choice');
  assert.equal(a.fullContent, null);
  d.change([{ o: 'set', t: 'Items', k: a1.key, v: { 'ItemBodies.FullContent': '<p>The whole thing.</p>', 'ArticleDetails.WordCount': 3 } },
    { o: 'set', t: 'Items', k: a1.key, v: { 'ArticleDetails.FullTextChoice': 'Full text' } }, ...store.progress(a1.key, 420, NOW)]);
  a = d.ops.query('articles.item', { key: a1.key });
  assert.deepEqual([a.fullContent, a.words, a.fullTextChoice, a.progress], ['<p>The whole thing.</p>', 3, 'Full text', 420]);
  assert.ok(d.ops.query('articles.list', { unread: false, fts: '"whole"' }).some((r) => r.key === a1.key), 'the whole article is searchable');
  assert.equal(d.ops.query('articles.item', { key: 'nothing' }), null);
});

test('the Articles filters: author, kind, read time, images, updated since read, Older than, and the same story folded with Also in', async () => {
  const { d, blog, plain, a1 } = await library();
  const put = async (/** @type {any} */ src, /** @type {any} */ f) => (await store.storeFetched({ key: src.key, section: 'Articles' }, { publishedAt: NOW - DAY, ...f }, NOW));
  const long = await put(blog, { externalId: 'l1', title: 'A long one', author: 'Kit Marsh', details: { WordCount: 5000, HasImages: true } });
  const mid = await put(plain, { externalId: 'm1', title: 'A middling one', author: ' kit marsh', kind: 'Newsletter issue', details: { WordCount: 2000 } });
  const old = await put(plain, { externalId: 'o1', title: 'An old one', publishedAt: NOW - 90 * DAY, details: { WordCount: 300 } });
  const oldFav = await put(plain, { externalId: 'o2', title: 'An old favorite', publishedAt: NOW - 90 * DAY });
  const story1 = await put(blog, { externalId: 's1', title: 'The same story', url: 'https://news.example/story?utm_source=a' });
  const story2 = await put(plain, { externalId: 's2', title: 'The same story', url: 'https://www.news.example/story' });
  d.change([long.change, mid.change, old.change, oldFav.change, story1.change, story2.change, ...store.favorite(oldFav.key, NOW)]);
  const titles = (/** @type {any} */ p) => d.ops.query('articles.list', { unread: false, ...p }).map((r) => r.title).sort();
  assert.deepEqual(titles({ author: 'Kit Marsh' }), ['A long one', 'A middling one'], 'authors match however the byline is spaced or cased');
  assert.deepEqual(titles({ kind: 'Newsletter issue' }), ['A middling one']);
  assert.deepEqual(titles({ time: 'long' }), ['A long one']);
  assert.deepEqual(titles({ time: 'mid' }), ['A middling one']);
  assert.deepEqual(titles({ time: 'short' }), ['An old one'], 'no word count, no band');
  assert.deepEqual(titles({ images: true }), ['A long one']);
  assert.deepEqual(titles({ olderThan: NOW - 30 * DAY }).filter((t) => t.startsWith('An old')), ['An old favorite'], 'Older than never hides a favorite');
  // Two sources, one story: one row, also in the other.
  const same = d.ops.query('articles.list', { unread: false }).filter((r) => r.title === 'The same story');
  assert.equal(same.length, 1);
  assert.equal(same[0].key, story1.key);
  assert.equal(same[0].alsoIn, 'Plain Words');
  assert.deepEqual(JSON.parse(d.ops.query('articles.item', { key: story1.key }).alsoKeys), [story2.key]);
  // Mark all as read reaches the copy that was folded away.
  assert.ok(d.ops.query('articles.unreadKeys', {}).some((r) => r.key === story2.key));
  // Updated since you read it.
  d.change([...store.markRead(a1.key, NOW - 1000)]);
  d.change([(await store.storeFetched({ key: blog.key, section: 'Articles' }, { externalId: 'a1', title: 'Seeing the Ring Nebula', publishedAt: NOW - 3600_000, changedAt: NOW }, NOW)).change]);
  assert.deepEqual(titles({ updated: true }), ['Seeing the Ring Nebula']);
  assert.ok(d.ops.query('articles.authors').some((a) => a.name.trim().toLowerCase() === 'kit marsh' && a.n === 2));
});

test('muted words: added, in force until they expire, and removed', async () => {
  const { d } = await library();
  const a = store.addMutedWord({ phrase: ' election ', now: NOW });
  const b = store.addMutedWord({ phrase: 'spoilers', wholeWord: false, sections: ['Articles'], expiresAt: NOW - 1, now: NOW });
  d.change([...a.changes, ...b.changes]);
  const active = d.ops.query('muted.active', { now: NOW });
  assert.deepEqual(active.map((m) => m.Phrase), ['election'], 'an expired one is out of force');
  const { compileMutes, mutedFor } = await import('./muted.js');
  const hits = mutedFor(compileMutes(active), [{ id: 1, section: 'Articles', title: 'The Election, explained' }, { id: 2, section: 'Articles', title: 'Elections abroad' }]);
  assert.deepEqual([...hits], [[1, 'election']], 'whole words, ignoring case');
  d.change(store.removeMutedWord(a.key));
  assert.equal(d.ops.query('muted.active', { now: NOW }).length, 0);
});

test('a source’s page: what you set for it, how often it posts, its latest, and its own words in the list', async () => {
  const { d, plain, a3 } = await library();
  d.change(store.editSource(plain.key, { name: ' Plainer Words ', checkEvery: 360, options: { fullText: 'Summary' }, rules: { readOnArrival: true, skip: ['short'] } }));
  const s = d.ops.query('source.page', { key: plain.key, now: NOW });
  assert.deepEqual([s.name, s.checkEvery, JSON.parse(s.options), JSON.parse(s.rules), s.items, s.unread, s.lastEightWeeks], ['Plainer Words', 360, { fullText: 'Summary' }, { readOnArrival: true, skip: ['short'] }, 1, 1, 1]);
  assert.deepEqual(d.ops.query('source.latest', { key: plain.key }).map((r) => r.key), [a3.key]);
  assert.deepEqual(d.ops.query('source.unreadKeys', { key: plain.key }).map((r) => r.key), [a3.key]);
  assert.equal(d.ops.query('articles.item', { key: a3.key }).sourceFullText, 'Summary');
  assert.equal(d.ops.query('articles.list', { source: plain.key })[0].sourceSkip, '["short"]');
  const due = d.ops.query('checker.due', { now: Number.MAX_SAFE_INTEGER }).find((r) => r.key === plain.key);
  assert.deepEqual([due.checkEvery, due.readOnArrival], [360, 1]);
  d.change(store.editSource(plain.key, { options: {}, rules: null, checkEvery: null }));
  const back = d.ops.query('source.page', { key: plain.key, now: NOW });
  assert.deepEqual([back.options, back.rules, back.checkEvery], [null, null, null]);
});

test('reading extras: an article’s highlights and notes, and reading stats', async () => {
  const { d, blog, a1, a2 } = await library();
  const h = store.addMoment({ kind: 'Highlight', itemKey: a1.key, quote: 'the ring', anchor: { prefix: 'Seeing ', suffix: ' nebula' }, now: NOW });
  const n = store.addMoment({ kind: 'Note', itemKey: a1.key, now: NOW + 1 });
  d.change([...h.changes, ...n.changes, ...store.noteMoment(n.key, null, '  Look again in spring. '), ...store.markRead(a1.key, NOW), ...store.markRead(a2.key, NOW - 30 * DAY)]);
  d.change([{ o: 'set', t: 'Items', k: a1.key, v: { 'ArticleDetails.WordCount': 460 } }]);
  assert.deepEqual(d.ops.query('articles.moments', { key: a1.key }).map((m) => [m.kind, m.quote, m.note]), [['Highlight', 'the ring', null], ['Note', null, 'Look again in spring.']]);
  d.change(store.trash('Highlights', h.key, NOW));
  assert.equal(d.ops.query('articles.moments', { key: a1.key }).length, 1, 'a removed one leaves the list');
  assert.deepEqual(d.ops.query('articles.stats', { since: NOW - DAY }), { readSince: 1, wordsSince: 460, unread: 1, highlighted: 1 });
  const bySource = d.ops.query('articles.statsBySource');
  assert.deepEqual(bySource.find((s) => s.key === blog.key), { key: blog.key, name: 'Deep Sky Notes', items: 2, read: 2, lastRead: NOW });
  assert.equal(bySource.find((s) => s.name === 'Plain Words').read, 0, 'never opened');
  assert.equal(d.ops.query('articles.readTimes', { since: NOW - 60 * DAY }).length, 2);
});

test('Forums: one row a thread, unread by last activity, followed ones first; the filters; Mark read counts every reply read', async () => {
  const d = await syncDevice(0, { now: () => NOW });
  const forum = await store.followSource({ section: 'Forums', kind: 'Forum', name: 'Self-Hosted Forum', address: 'https://forum.example/latest.rss', format: 'RSS', platform: 'Discourse', now: NOW });
  d.change(forum.changes);
  const thread = (/** @type {string} */ id, /** @type {string} */ title, /** @type {string} */ board, /** @type {number} */ replies, /** @type {number} */ ago) =>
    store.storeFetched({ key: forum.key, section: 'Forums' }, { externalId: id, title, author: 'mara_k', publishedAt: NOW - ago - DAY, details: { Forum: 'Self-Hosted Forum', Board: board, Replies: replies, LastActivityAt: NOW - ago } }, NOW);
  const t1 = await thread('t1', 'What are you backing up to?', 'Backups', 40, 3600_000);
  const t2 = await thread('t2', 'Is a UPS worth it?', 'Hardware', 12, 2 * 3600_000);
  const t3 = await thread('t3', 'Reverse proxy showdown', 'Networking', 7, 3 * 3600_000);
  d.change([t1.change, t2.change, t3.change]);
  const list = (/** @type {any} */ p = {}) => d.ops.query('forums.list', p);
  assert.deepEqual(list().map((r) => r.title), ['What are you backing up to?', 'Is a UPS worth it?', 'Reverse proxy showdown']);
  assert.equal(list()[0].newReplies, 40, 'a thread never opened: every reply is new');
  d.change(store.followThread(t3.key, NOW));
  assert.equal(list()[0].title, 'Reverse proxy showdown', 'followed first');
  assert.equal(list({ sort: 'title', asc: true })[0].title, 'Is a UPS worth it?', 'sorted by title, followed ones aren’t first');
  assert.deepEqual(list({ following: true }).map((r) => r.title), ['Reverse proxy showdown']);
  assert.deepEqual(list({ board: 'Hardware' }).map((r) => r.title), ['Is a UPS worth it?']);
  assert.deepEqual(list({ sort: 'replies' }).map((r) => r.replies), [40, 12, 7], 'most replies first');
  d.change(store.threadsRead([{ key: t1.key, replies: 40 }], NOW));
  assert.deepEqual(list().map((r) => r.title), ['Reverse proxy showdown', 'Is a UPS worth it?']);
  const all = list({ unread: false });
  assert.equal(all.find((r) => r.key === t1.key).newReplies, 0);
  d.change(store.mute(t2.key, NOW));
  assert.equal(list({ unread: false }).find((r) => r.key === t2.key).newReplies, 0, 'a muted thread counts nothing');
  assert.deepEqual(d.ops.query('forums.totals', {}), { items: 3, unread: 1, following: 1, mine: 0 });
  assert.equal(counts(d).forums, 1, 'the panel counts unread threads');
  assert.deepEqual(d.ops.query('forums.unreadKeys', {}).map((r) => r.key), [t3.key]);
  assert.deepEqual(d.ops.query('forums.boards', {}).map((r) => r.board), ['Backups', 'Hardware', 'Networking']);
  // Read whole from its forum: its count, solution and activity change by a put, and your choices stay.
  d.change([store.threadCounted(d.ops.query('forums.stored', { key: t1.key }), { replies: 52, solution: 'p9', lastActivityAt: NOW })]);
  const x = d.ops.query('forums.item', { key: t1.key });
  assert.deepEqual([x.replies, x.solved, x.answerPostId, x.lastActivityAt, x.repliesRead, x.readAt, x.title, x.board], [52, 1, 'p9', NOW, 40, NOW, 'What are you backing up to?', 'Backups']);
  assert.equal(list().find((r) => r.key === t1.key), undefined, 'still read until its new replies are counted unread (the reader does that)');
});

test('Forums: one thread you added from its link is followed, with no forum, and found again by its address', async () => {
  const d = await syncDevice(0, { now: () => NOW });
  const a = await store.addThread({ url: 'https://news.ycombinator.com/item?id=101', title: 'A tiny web server in C', author: 'ada', publishedAt: NOW - DAY, html: '<p>Link</p>', forum: 'Hacker News', replies: 3, now: NOW });
  d.change(a.changes);
  const [row] = d.ops.query('forums.list', {});
  assert.deepEqual([row.key, row.title, row.forum, row.replies, row.newReplies, Boolean(row.followedAt), row.sourceKey], [a.key, 'A tiny web server in C', 'Hacker News', 3, 3, true, null]);
  const { urlKey } = await import('./links.js');
  assert.equal(d.ops.query('forums.byUrl', { urlKey: urlKey('https://news.ycombinator.com/item?id=101') })?.key, a.key);
  assert.equal(d.ops.query('forums.stored', { key: a.key }).AddedBy, 'You', 'a recount keeps it yours');
});

test('Forums: the panel counts unread threads, or only followed ones; quiet threads leave the list unless followed', async () => {
  const d = await syncDevice(0, { now: () => NOW });
  const forum = await store.followSource({ section: 'Forums', kind: 'Forum', name: 'Woodworkers', address: 'https://wood.example/app.php/feed', format: 'RSS', now: NOW });
  d.change(forum.changes);
  const a = await store.storeFetched({ key: forum.key, section: 'Forums' }, { externalId: 'a', title: 'Shop lighting', publishedAt: NOW - 60 * DAY, details: { Replies: 4, LastActivityAt: NOW - 45 * DAY } }, NOW);
  const b = await store.storeFetched({ key: forum.key, section: 'Forums' }, { externalId: 'b', title: 'A $40 workbench', publishedAt: NOW - DAY, details: { Replies: 2, LastActivityAt: NOW - 3600_000 } }, NOW);
  d.change([a.change, b.change, ...store.followThread(b.key, NOW)]);
  assert.equal(counts(d).forums, 2);
  d.change([{ o: 'put', t: 'Settings', k: 'forums.badge', v: { SettingValue: JSON.stringify('followed'), CreatedAt: NOW } }]);
  assert.equal(counts(d).forums, 1, 'followed threads only');
  const quiet = (/** @type {any} */ p) => d.ops.query('forums.list', { quietBefore: NOW - 30 * DAY, ...p }).map((r) => r.title);
  assert.deepEqual(quiet({}), ['A $40 workbench']);
  d.change(store.followThread(b.key, null));
  d.change(store.followThread(a.key, NOW));
  assert.deepEqual(quiet({}), ['Shop lighting', 'A $40 workbench'], 'a followed thread stays, however quiet');
});

test('Forums: a thread in two feeds, or cross-posted on one platform, shows once, also in the other; its replies on each of the last seven days', async () => {
  const d = await syncDevice(0, { now: () => NOW });
  const latest = await store.followSource({ section: 'Forums', kind: 'Forum', name: 'Self-Hosted Forum', address: 'https://forum.example/latest.rss', format: 'RSS', platform: 'Discourse', now: NOW });
  const board = await store.followSource({ section: 'Forums', kind: 'Board', name: 'Self-Hosted Forum › Hardware', address: 'https://forum.example/c/hardware/6.rss', format: 'RSS', platform: 'Discourse', now: NOW });
  const lemmyA = await store.followSource({ section: 'Forums', kind: 'Forum', name: 'selfhosted', address: 'https://lemmy.example/feeds/c/selfhosted.xml', format: 'RSS', platform: 'Lemmy', now: NOW });
  const lemmyB = await store.followSource({ section: 'Forums', kind: 'Forum', name: 'homelab', address: 'https://lemmy.example/feeds/c/homelab.xml', format: 'RSS', platform: 'Lemmy', now: NOW });
  d.change([...latest.changes, ...board.changes, ...lemmyA.changes, ...lemmyB.changes]);
  const put = (/** @type {any} */ src, /** @type {string} */ id, /** @type {string} */ title, /** @type {string} */ url) =>
    store.storeFetched({ key: src.key, section: 'Forums' }, { externalId: id, title, url, publishedAt: NOW - DAY, details: { Replies: 3, LastActivityAt: NOW - 3600_000 } }, NOW);
  const one = await put(latest, 'forum.example-topic-2', 'Is a UPS worth it?', 'https://forum.example/t/ups/2');
  const two = await put(board, 'forum.example-topic-2', 'Is a UPS worth it?', 'https://forum.example/t/ups/2');
  const a = await put(lemmyA, 'https://lemmy.example/post/7', 'A cheap NAS build', 'https://nas.example/build');
  const b = await put(lemmyB, 'https://lemmy.example/post/8', 'A cheap NAS build', 'https://nas.example/build');
  d.change([one.change, two.change, a.change, b.change]);
  const rows = d.ops.query('forums.list', { now: NOW });
  assert.deepEqual(rows.map((r) => [r.title, r.alsoIn]).sort(), [['A cheap NAS build', 'homelab'], ['Is a UPS worth it?', 'Self-Hosted Forum › Hardware']]);
  // Its replies by day, from the posts this device read.
  d.ops.threadPosts('tp1', [{ item: one.key, posts: [
    { id: 'p0', parent: null, author: 'mara', at: NOW - DAY, html: '', likes: null, original: 1, position: 0 },
    { id: 'p1', parent: null, author: 'kit', at: NOW - 3 * 3600_000, html: '', likes: null, original: 0, position: 1 },
    { id: 'p2', parent: 'p1', author: 'sam', at: NOW - 3600_000, html: '', likes: null, original: 0, position: 2 },
    { id: 'p3', parent: null, author: 'ada', at: NOW - 3 * DAY - 3600_000, html: '', likes: null, original: 0, position: 3 },
  ] }]);
  const ups = d.ops.query('forums.list', { now: NOW }).find((r) => r.key === one.key);
  assert.deepEqual(JSON.parse(ups.activity), [0, 0, 0, 1, 0, 0, 2]);
});

test('Social: one row a post, newest first; an account\'s boosts and replies by its switches; kinds, warnings, hashtags; a cross-post once, also on the other network', async () => {
  const d = await syncDevice(0, { now: () => NOW });
  const ada = await store.followSource({ section: 'Social', kind: 'Account', name: 'Ada', address: 'https://social.example/@ada.rss', format: 'RSS', platform: 'Mastodon', now: NOW });
  const sky = await store.followSource({ section: 'Social', kind: 'Account', name: 'Ada on Bluesky', address: 'https://bsky.app/profile/ada.example/rss', format: 'RSS', platform: 'Bluesky', now: NOW });
  d.change([...ada.changes, ...sky.changes]);
  const post = (/** @type {any} */ src, /** @type {string} */ id, /** @type {string} */ title, /** @type {number} */ ago, /** @type {any} */ more = {}) =>
    store.storeFetched({ key: src.key, section: 'Social' }, { externalId: id, title, publishedAt: NOW - ago, kind: more.kind ?? 'Post', url: more.url ?? null,
      details: { Network: src === ada ? 'Mastodon' : 'Bluesky', Account: '@ada', ContentWarning: more.cw ?? null, Hashtags: more.tags ?? null, BoostedBy: more.boostedBy ?? null } }, NOW);
  const all = await Promise.all([
    post(ada, 'p1', 'Tiles at dawn', 1000, { kind: 'Photo', tags: ['lisbon'] }),
    post(ada, 'p2', 'A boost of Kit', 2000, { kind: 'Boost', boostedBy: '@ada' }),
    post(ada, 'p3', 'Replying to Kit', 3000, { kind: 'Reply' }),
    post(ada, 'p4', 'Election talk', 4000, { cw: 'Politics' }),
    post(ada, 'p5', 'New blog post', 5000, { kind: 'Link', url: 'https://ada.example/post' }),
    post(sky, 'b1', 'New blog post', 4500, { kind: 'Link', url: 'https://ada.example/post' }),
  ]);
  d.change(all.map((x) => x.change));
  const list = (/** @type {any} */ p = {}) => d.ops.query('social.list', p).map((r) => r.title);
  assert.deepEqual(list(), ['Tiles at dawn', 'A boost of Kit', 'Replying to Kit', 'Election talk', 'New blog post']);
  assert.equal(d.ops.query('social.list', {}).find((r) => r.title === 'New blog post').alsoOn, 'Ada on Bluesky', 'the same link on two networks: once');
  assert.deepEqual(list({ kind: 'posts' }), ['Tiles at dawn', 'Election talk', 'New blog post']);
  assert.deepEqual(list({ kind: 'media' }), ['Tiles at dawn']);
  assert.deepEqual(list({ cw: 'only' }), ['Election talk']);
  assert.deepEqual(list({ hashtag: '#Lisbon' }), ['Tiles at dawn']);
  assert.deepEqual(list({ network: 'Bluesky' }), [], 'the Bluesky copy folded into the first');
  d.change(store.editSource(ada.key, { options: { boosts: false } }));
  assert.deepEqual(list(), ['Tiles at dawn', 'Replying to Kit', 'Election talk', 'New blog post'], 'its boosts switched off');
  assert.deepEqual(list({ replies: false }), ['Tiles at dawn', 'Election talk', 'New blog post'], 'replies off by default (Settings)');
  assert.deepEqual(d.ops.query('social.totals', {}), { items: 6, unread: 6, accounts: 2, networks: 2 });
  assert.deepEqual(d.ops.query('social.facets', {}).filter((r) => r.facet === 'hashtag').map((r) => r.value), ['lisbon']);
  assert.equal(d.ops.query('social.unreadKeys', { source: sky.key }).length, 1);
  // Settings' languages: a post in another language leaves; one that doesn't say stays.
  const pt = await store.storeFetched({ key: ada.key, section: 'Social' }, { externalId: 'p6', title: 'Bom dia', publishedAt: NOW - 500, language: 'pt-BR', details: { Network: 'Mastodon', Account: '@ada' } }, NOW);
  d.change([pt.change]);
  assert.deepEqual(list({ langs: ['en'] }), ['Tiles at dawn', 'Replying to Kit', 'Election talk', 'New blog post']);
  assert.deepEqual(list({ langs: ['en', 'pt'] })[0], 'Bom dia');
  // The count beside Social: unread posts, or posts only.
  const count = () => d.ops.query('panel.sectionCounts', { now: NOW, todayEnd: NOW }).find((r) => r.section === 'social')?.count;
  assert.equal(count(), 7);
  d.change([{ o: 'put', t: 'Settings', k: 'social.badge', v: { SettingValue: JSON.stringify('posts'), CreatedAt: NOW } }]);
  assert.equal(count(), 5, 'no boosts or replies');
});

test('Tasks: smart lists, a blocked task, favorites, subtasks counted, tags, search, history', async () => {
  const d = await syncDevice(0, { now: () => NOW });
  const today = Math.floor(NOW / DAY) * DAY;
  const at = { today, tomorrow: today + DAY, now: NOW };
  const shop = store.addTag({ name: 'shop', now: NOW });
  const late = store.addTask({ title: 'Return the library books', dueAt: today - DAY, now: NOW });
  const now_ = store.addTask({ title: 'Order sharpening stones', dueAt: today + 3600_000, priority: 3, now: NOW });
  const soon = store.addTask({ title: 'Plan the trip', dueAt: today + 3 * DAY, now: NOW });
  const free = store.addTask({ title: 'Read about glazes', now: NOW });
  const later = store.addTask({ title: 'Learn to weld', someday: true, now: NOW });
  const hidden = store.addTask({ title: 'Renew the passport', startAt: NOW + 10 * DAY, now: NOW });
  const sub = store.addTask({ title: 'Measure the bench', parentKey: now_.key, now: NOW });
  d.change([...shop.changes, ...late.changes, ...now_.changes, ...soon.changes, ...free.changes, ...later.changes, ...hidden.changes, ...sub.changes]);
  d.change([...store.tagTask(now_.key, shop.key, true, NOW), ...store.blockTask(soon.key, free.key, true, NOW), ...store.favoriteTask(free.key, true, NOW),
    ...store.taskStatus(sub.key, 'Done', NOW + 1, null, 'Open')]);
  const list = (/** @type {any} */ p = {}) => d.ops.query('tasks.list', { ...at, ...p }).map((r) => r.title);
  assert.deepEqual(list({ list: 'today' }), ['Return the library books', 'Order sharpening stones'], 'today takes in the overdue');
  assert.deepEqual(list({ list: 'overdue' }), ['Return the library books']);
  assert.deepEqual(list({ list: 'upcoming' }), ['Order sharpening stones', 'Plan the trip']);
  assert.deepEqual(list({ list: 'anytime' }), ['Read about glazes'], 'a start date hides one until then; someday stays out');
  assert.deepEqual(list({ list: 'someday' }), ['Learn to weld']);
  assert.deepEqual(list({ list: 'favorites' }), ['Read about glazes']);
  assert.deepEqual(list({ tag: shop.key }), ['Order sharpening stones']);
  assert.deepEqual(list({ fts: 'trip' }), ['Plan the trip']);
  assert.deepEqual(list({ sort: 'priority' }).slice(0, 1), ['Order sharpening stones']);
  const rows = d.ops.query('tasks.list', at);
  assert.equal(rows.length, 6, 'subtasks sit inside their task');
  const stones = rows.find((r) => r.title === 'Order sharpening stones');
  assert.deepEqual([stones.subs, stones.subsDone, stones.tags], [1, 1, 'shop']);
  assert.equal(rows.find((r) => r.title === 'Plan the trip').blocked, 1, 'blocked while its blocker is open');
  d.change(store.taskStatus(free.key, 'Done', NOW + 2, null, 'Open'));
  assert.equal(d.ops.query('tasks.list', at).find((r) => r.title === 'Plan the trip').blocked, 0, 'and wakes when it completes');
  assert.deepEqual(d.ops.query('tasks.counts', at), { open: 5, today: 2, overdue: 1, upcoming: 2, anytime: 0, someday: 1, waiting: 0, doing: 0, fromposts: 0, favorites: 0, bills: 0, habits: 0, done: 1 });
  assert.deepEqual(d.ops.query('tasks.events', { key: free.key }).map((e) => e.kind), ['Done', 'Created']);
  d.change(store.taskStatus(free.key, 'Open', NOW + 3, null, 'Done'));
  assert.equal(d.ops.query('tasks.events', { key: free.key })[0].kind, 'Reopened');
  d.change(store.editTask(soon.key, { title: '  Plan the canoe trip ', dueAt: today + 2 * DAY }, NOW + 4));
  const x = d.ops.query('tasks.item', { key: soon.key });
  assert.deepEqual([x.title, x.dueAt], ['Plan the canoe trip', today + 2 * DAY]);
  assert.equal(d.ops.query('tasks.events', { key: soon.key })[0].kind, 'Due');
  assert.deepEqual(d.ops.query('tasks.subtasks', { key: now_.key }).map((r) => [r.title, r.status]), [['Measure the bench', 'Done']]);
  assert.deepEqual(d.ops.query('tasks.blockers', { key: soon.key }).map((r) => [r.way, r.title]), [['by', 'Read about glazes']]);
});

test('the Journal: the timeline searched and filtered, links named, On this day, the month, tags, and Link to…', async () => {
  const d = await syncDevice(0, { now: () => NOW });
  const cal = await store.followSource({ section: 'Events', kind: 'Calendar', name: 'Library', address: 'https://lib.example/cal.ics', format: 'iCal', now: NOW });
  const ev = await store.storeFetched({ key: cal.key, section: 'Events' }, { externalId: 'u1', title: 'Story time', publishedAt: NOW, details: { StartsAt: NOW + 3600_000 } }, NOW);
  const task = store.addTask({ title: 'Bring the kids', now: NOW });
  const family = store.addTag({ name: 'family', now: NOW });
  const today = store.writeAbout({ itemKey: ev.key, title: 'Story time', quote: 'Free, all ages', date: '2026-11-14', now: NOW });
  const other = store.addJournalEntry({ date: '2026-11-10', title: 'Backup plan', body: 'A monthly restore test, not just backups.', links: [{ table: 'Tasks', key: task.key }], now: NOW });
  const old = store.addJournalEntry({ date: '2025-11-14', title: 'Star party', body: 'Cold, worth it.', now: NOW });
  d.change([...cal.changes, ev.change, ...task.changes, ...family.changes, ...today.changes, ...other.changes, ...old.changes]);
  d.change(store.tagJournal(today.key, family.key, true, NOW));
  const list = (/** @type {any} */ p = {}) => d.ops.query('journal.list', p).map((r) => r.title ?? r.date);
  assert.deepEqual(list(), ['2026-11-14', 'Backup plan', 'Star party'], 'newest day first');
  assert.deepEqual(list({ status: 'Draft' }), ['2026-11-14']);
  assert.deepEqual(list({ fts: 'restore' }), ['Backup plan']);
  assert.deepEqual(list({ tag: family.key }), ['2026-11-14']);
  assert.deepEqual(list({ day: '2025-11-14' }), ['Star party']);
  assert.deepEqual(list({ from: '2026-11-01', to: '2026-11-12' }), ['Backup plan']);
  const row = d.ops.query('journal.list', { fts: 'restore' })[0];
  assert.equal(row.words, 7);
  assert.deepEqual(JSON.parse(row.links), [{ table: 'Tasks', key: task.key, name: 'Bring the kids', section: null }]);
  assert.deepEqual(JSON.parse(d.ops.query('journal.list', { tag: family.key })[0].links), [{ table: 'Items', key: ev.key, name: 'Story time', section: 'events' }]);
  assert.equal(d.ops.query('journal.list', { tag: family.key })[0].tags, 'family');
  assert.deepEqual(d.ops.query('journal.counts', {}), { total: 3, drafts: 1 });
  assert.deepEqual(d.ops.query('journal.onThisDay', { today: '2026-11-14' }).map((r) => [r.title, r.yearsAgo]), [['Star party', 1]]);
  assert.deepEqual(d.ops.query('journal.days', { from: '2026-11-01', to: '2026-11-30' }).map((r) => [r.date, r.n]).sort(), [['2026-11-10', 1], ['2026-11-14', 1]]);
  assert.deepEqual(d.ops.query('journal.tags', {}).map((r) => [r.name, r.n]), [['family', 1]]);
  const pick = d.ops.query('journal.pick', { fts: 'story*', like: '%story%' });
  assert.deepEqual(pick.map((r) => [r.tbl, r.name]), [['Items', 'Story time']]);
  assert.ok(d.ops.query('journal.pick', {}).some((r) => r.tbl === 'Tasks' && r.name === 'Bring the kids'), 'nothing typed: the latest of each');
});

test('Movies and shows: a show\'s next episode and what\'s left, movies on the watchlist and watched, Coming soon, and Videos\' own lists without them', async () => {
  const d = await syncDevice(0, { now: () => NOW });
  const show = await store.followShow({ id: 7, name: 'The Lighthouse Keepers', imageUrl: 'https://img.example/p.jpg', overview: 'Three families.', now: NOW });
  const eps = await Promise.all([[1, 1, '2025-01-01'], [1, 2, '2025-01-08'], [2, 1, '2025-06-01'], [2, 2, '2025-06-01']].map(([s, n, day]) =>
    store.storeEpisode({ key: show.key, id: 7, name: 'The Lighthouse Keepers' }, { season: Number(s), n: Number(n), title: `Ep ${s}.${n}`, airDate: String(day), runtime: 50 }, NOW)));
  const movie = await store.addTitle({ id: 603, name: 'Quiet Water', runtime: 100, poster: 'https://img.example/q.jpg', watchlist: true, now: NOW });
  const soon = await store.addTitle({ id: 604, name: 'Night Garden', releaseDay: '2026-12-05', watchlist: true, now: NOW });
  const seen = await store.addTitle({ id: 605, name: 'Copper Town', watchedAt: NOW - DAY, now: NOW });
  const special = await store.addTitle({ id: 606, name: 'Small Talk', special: true, now: NOW });
  d.change([...show.changes, ...eps.map((e) => e.change), ...movie.changes, ...soon.changes, ...seen.changes, ...special.changes]);
  d.change(store.markRead([eps[0].key], NOW));
  const shows = d.ops.query('screen.shows', {});
  assert.equal(shows.length, 1);
  assert.equal(shows[0].nextTitle, 'Ep 1.2');
  assert.equal(shows[0].left, 3);
  assert.equal(shows[0].nextVideoId, 'tv/7/1/2');
  // Two episodes the same day stay in their order.
  assert.deepEqual(d.ops.query('screen.episodes', { key: show.key }).map((e) => e.title), ['Ep 1.1', 'Ep 1.2', 'Ep 2.1', 'Ep 2.2']);
  d.change(store.markRead([eps[1].key, eps[2].key, eps[3].key], NOW));
  assert.equal(d.ops.query('screen.shows', {})[0].nextKey, null, 'caught up');
  assert.deepEqual(d.ops.query('screen.titles', { which: 'watchlist' }).map((t) => t.title).sort(), ['Night Garden', 'Quiet Water']);
  assert.deepEqual(d.ops.query('screen.titles', { which: 'watched' }).map((t) => t.title), ['Copper Town']);
  assert.equal(d.ops.query('screen.title', { videoId: 'movie/606' }).kind, 'Special');
  // Watched from the watchlist: read and Done.
  d.change(store.watched(movie.key, NOW + 1));
  const q = d.ops.query('screen.title', { key: movie.key });
  assert.ok(q.readAt && q.doneAt);
  assert.deepEqual(d.ops.query('screen.titles', { which: 'watchlist' }).map((t) => t.title), ['Night Garden']);
  const w = d.ops.query('screen.watched', {}).map((t) => t.title);
  assert.equal(w[0], 'Quiet Water');
  assert.equal(w[w.length - 1], 'Copper Town');
  assert.equal(w.length, 6);
  // Coming soon: the show's next episode as TMDB told this device, and a movie still to come.
  d.ops.titleCache('c1', [{ kind: 'tv', id: '7', country: 'US', body: { name: 'The Lighthouse Keepers', network: 'PBS', next: { season: 3, episode: 1, title: 'Low Tide', airDate: '2026-11-20' }, providers: { stream: ['PBS Passport'] } } }]);
  const coming = d.ops.query('screen.coming', { country: 'US', today: '2026-11-14', now: NOW });
  assert.deepEqual(coming.map((c) => [c.what, c.name, c.day]), [['episode', 'The Lighthouse Keepers', '2026-11-20'], ['Movie', 'Night Garden', '2026-12-05']]);
  assert.equal(coming[0].provider, 'PBS Passport');
  // Videos' own lists: no episodes, movies or specials, and no TMDB shows among the channels.
  assert.deepEqual(d.ops.query('videos.list', { unwatched: false }).filter((v) => ['Episode', 'Movie', 'Special'].includes(v.kind)), []);
  assert.deepEqual(d.ops.query('videos.channels', {}), []);
});

test('private categories (0.19): what is filed in one, or under it, is kept off Home, and flagged for notifications', async () => {
  const { d, hobbies, blog, plain, a3 } = await library();
  const newest = () => d.ops.query('home.newest', { filter: null, limit: 10 }).map((r) => r.title);
  assert.deepEqual(newest(), ['Seeing the Ring Nebula', 'Choosing an eyepiece', 'On short sentences']);
  // Hobbies is private: Astronomy, under it, too.
  d.change([{ o: 'put', t: 'Settings', k: 'privacy.privateCategories', v: { SettingValue: JSON.stringify([hobbies.key]), CreatedAt: NOW } }]);
  assert.deepEqual(newest(), ['On short sentences']);
  assert.deepEqual(d.ops.query('home.section', { filter: null, limit: 5, section: 'Articles', now: NOW }).map((r) => r.key), [a3.key]);
  assert.deepEqual(d.ops.query('home.picks', { since: NOW - 60 * DAY, fresh: NOW - 7 * DAY, limit: 10 }).map((r) => r.key).filter((k) => k !== a3.key), []);
  assert.ok(!d.ops.query('home.byCategory').some((r) => r.key === hobbies.key));
  // Notifications: from a private category, flagged; from elsewhere, not.
  d.change([...store.editSource(blog.key, { rules: { notify: true } }), ...store.editSource(plain.key, { rules: { notify: true } })]);
  const flags = Object.fromEntries(d.ops.query('notify.new', { since: 0 }).map((r) => [r.title, Boolean(r.private)]));
  assert.deepEqual(flags, { 'Seeing the Ring Nebula': true, 'Choosing an eyepiece': true, 'On short sentences': false });
  // No longer private: back on Home.
  d.change([{ o: 'set', t: 'Settings', k: 'privacy.privateCategories', v: { SettingValue: '[]' } }]);
  assert.equal(newest().length, 3);
});

test('private categories (0.19): favorites say which are private, for Home\'s Recent favorites', async () => {
  const { d, hobbies, local, a1, a3, e1 } = await library();
  d.change([...store.favorite([a1.key, a3.key], NOW)]);
  d.change([{ o: 'put', t: 'Settings', k: 'privacy.privateCategories', v: { SettingValue: JSON.stringify([hobbies.key, local.key]), CreatedAt: NOW } }]);
  const saved = Object.fromEntries(d.ops.query('saved.recent', { done: false, limit: 5 }).map((r) => [r.key, Boolean(r.private)]));
  assert.deepEqual(saved, { [a1.key]: true, [a3.key]: false });
  assert.ok(e1.key);
});

test('today\'s briefing (1.1.18): new and unread since it last ended, a few from each category, the newest group first; read ones and older ones left out', async () => {
  const { d, a1, a2 } = await library();
  const brief = (/** @type {number} */ since, each = 3) => d.ops.query('home.briefing', { since, each, limit: 15 }).map((r) => [r.grp, r.title]);
  // Deep Sky Notes files under Astronomy; Plain Words has no category, so its section names it.
  assert.deepEqual(brief(NOW - DAY), [['Astronomy', 'Seeing the Ring Nebula'], ['Astronomy', 'Choosing an eyepiece'], ['Articles', 'On short sentences']]);
  assert.deepEqual(brief(NOW - DAY, 1), [['Astronomy', 'Seeing the Ring Nebula'], ['Articles', 'On short sentences']], 'capped in each group');
  assert.deepEqual(brief(NOW - 2 * 3600_000 + 1), [['Astronomy', 'Seeing the Ring Nebula']], 'only since it last ended');
  d.change(store.markRead([a1.key, a2.key], NOW));
  assert.deepEqual(brief(NOW - DAY), [['Articles', 'On short sentences']], 'read ones are done');
});
