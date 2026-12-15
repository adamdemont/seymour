// Checks schema version 2 (db/v2/schema.sql): it loads, every synced column has a sync
// rule, its rules hold (two category levels, filing, the Trash, favorites outliving an
// unfollow), the running totals stay exact, search covers items, notes and tasks, and the
// Context panel's queries find people, mentions, the same story, the same subject and your
// own tasks. Then two devices merge version 2 changes with the one sync engine.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openLibrary, makeDevice, columnsOf } from './testing.js';
import { SPEC, ORDER } from './sync-spec.js';
import { totalsMismatches, rebuildTotals } from './totals.js';
import { urlKey, linksIn } from './links.js';
import { identityKey, identityValue } from './people.js';
import { contextFor } from './context.js';
import { relatedFor, titleWords } from './related.js';

/* ------------------------------------------------------------------ helpers */

const T0 = Date.UTC(2026, 10, 1);
let next = 0;
const key = (/** @type {string} */ p) => `${p}-${(next += 1)}`;

function insert(/** @type {any} */ db, /** @type {string} */ table, /** @type {Record<string, any>} */ row) {
  const cols = Object.keys(row);
  db.exec({ sql: `INSERT INTO ${table} (${cols}) VALUES (${cols.map(() => '?')})`, bind: Object.values(row) });
  return db.selectValue('SELECT last_insert_rowid()');
}

const SOURCE_DEFAULTS = { Articles: 'Site', Events: 'Calendar', Forums: 'Forum', Social: 'Account', Podcasts: 'Show', Videos: 'Channel' };
function addSource(/** @type {any} */ db, section = 'Articles', fields = {}) {
  return insert(db, 'Sources', { Key: key('src'), Section: section, SourceKind: SOURCE_DEFAULTS[section], Name: `A ${section} source`,
    Address: `https://example.com/${next}/feed`, Format: 'RSS', ...fields });
}

const KINDS = { Articles: 'Post', Events: 'Event', Forums: 'Thread', Social: 'Post', Podcasts: 'Full', Videos: 'Video' };
const DETAIL = {
  Articles: ['ArticleDetails', { WordCount: 900 }],
  Events: ['EventDetails', { StartsAt: T0 + 86400000 }],
  Forums: ['ThreadDetails', { Replies: 3 }],
  Social: ['PostDetails', { Network: 'Mastodon', Account: '@someone@example.social' }],
  Podcasts: ['EpisodeDetails', { AudioURL: 'https://example.com/a.mp3' }],
  Videos: ['VideoDetails', { Platform: 'YouTube', VideoID: 'abc' }],
};
function addItem(/** @type {any} */ db, { section = 'Articles', body = {}, detail = {}, ...fields } = /** @type {any} */ ({})) {
  const k = key('item');
  const id = insert(db, 'Items', { Key: k, Section: section, Kind: KINDS[section], Title: 'An item', PublishedAt: T0 + next, ...fields });
  insert(db, 'ItemBodies', { ItemID: id, ExternalID: k, ...body });
  const [table, values] = DETAIL[section];
  insert(db, table, { ItemID: id, ...values, ...detail });
  return id;
}
const item = (/** @type {any} */ db, /** @type {number} */ id) => db.selectObject('SELECT * FROM Items WHERE ID = ?', [id]);

/* ------------------------------------------------------------------ the schema */

test('version 2 loads, and says so', async () => {
  const db = await openLibrary();
  assert.equal(db.selectValue('PRAGMA user_version'), 3);
  assert.equal(db.selectValue("SELECT count(*) FROM sqlite_schema WHERE type = 'table' AND name = 'Feeds'"), 0, 'nothing from version 1');
});

// Every column of a synced table either has a sync rule or is listed here as this device's
// own, so a column added later can't be forgotten by sync.
const DEVICE_ONLY = {
  Sources: ['ID', 'Health', 'LastFetchedAt', 'LastSuccessAt', 'ErrorCount', 'NextFetchAt', 'HttpETag', 'HttpLastModified', 'BackCatalogCursor', 'UpdatedAt'],
  Items: ['ID', 'SourceTrashed', 'SourceCategoryID', 'CategoryShown', 'AuthorKey', 'InTrash', 'IsUnread', 'IsFavorite', 'IsOpenFavorite'],
};
test('every column of every synced table has a sync rule or is this device\'s own', async () => {
  const db = await openLibrary();
  assert.deepEqual(Object.keys(SPEC).sort(), [...ORDER].sort(), 'ORDER lists every synced table');
  for (const t of Object.keys(SPEC)) {
    const spec = SPEC[t];
    const ruled = new Set(columnsOf(t, SPEC).keys());
    const tables = [t, ...Object.keys(spec.parts ?? {})];
    for (const table of tables) {
      const cols = db.selectValues(`SELECT name FROM pragma_table_xinfo('${table}') WHERE hidden NOT IN (2, 3)`); // generated columns are worked out
      assert.ok(cols.length, `${table} exists`);
      for (const c of cols) {
        const name = table === t ? c : `${table}.${c}`;
        if (table !== t && c === spec.parts[table]) continue; // the link to the row
        if ((spec.linkKey ?? []).includes(c) || c === spec.key) continue;
        if (table === t && ['ID', 'UpdatedAt'].includes(c) && !(DEVICE_ONLY[t] ?? []).includes(c)) continue; // every device's own
        if ((DEVICE_ONLY[t] ?? []).includes(c)) continue;
        assert.ok(ruled.has(name), `${name} has no sync rule`);
      }
    }
    for (const c of ruled.keys()) {
      if (c === 'present') continue;
      const [table, col] = c.includes('.') ? c.split('.') : [t, c];
      assert.ok(db.selectValue(`SELECT count(*) FROM pragma_table_xinfo('${table}') WHERE name = ?`, [col]), `${c} is in the schema`);
    }
    for (const [col, target] of Object.entries(spec.refs ?? {})) assert.ok(SPEC[target], `${t}.${col} links to synced ${target}`);
  }
});

test('categories read as two levels, whatever two devices did at once: deeper or circular nesting shows at the top', async () => {
  const db = await openLibrary();
  const shown = () => Object.fromEntries(db.selectObjects('SELECT c.Name AS name, p.Name AS parent FROM CategoryTree t JOIN Categories c ON c.ID = t.ID LEFT JOIN Categories p ON p.ID = t.ShownParentID')
    .map((r) => [r.name, r.parent]));
  const cat = insert(db, 'Categories', { Key: key('c'), Name: 'Technology' });
  const sub = insert(db, 'Categories', { Key: key('c'), Name: 'Home lab', ParentID: cat });
  // One device put a third level under Home lab while another moved Technology under Hobbies.
  insert(db, 'Categories', { Key: key('c'), Name: 'Too deep', ParentID: sub });
  const other = insert(db, 'Categories', { Key: key('c'), Name: 'Hobbies' });
  assert.deepEqual(shown(), { Technology: null, 'Home lab': 'Technology', 'Too deep': null, Hobbies: null });
  db.exec({ sql: 'UPDATE Categories SET ParentID = ? WHERE ID = ?', bind: [other, cat] });
  assert.deepEqual(shown(), { Technology: 'Hobbies', 'Home lab': null, 'Too deep': null, Hobbies: null });
  // Each under the other: both at the top.
  db.exec({ sql: 'UPDATE Categories SET ParentID = ? WHERE ID = ?', bind: [cat, other] });
  assert.deepEqual(shown(), { Technology: null, 'Home lab': null, 'Too deep': null, Hobbies: null });
});

test('items show their source\'s filing; yours comes first and re-filing the source never moves it', async () => {
  const db = await openLibrary();
  const a = insert(db, 'Categories', { Key: key('c'), Name: 'A' });
  const b = insert(db, 'Categories', { Key: key('c'), Name: 'B' });
  const s = addSource(db, 'Articles', { CategoryID: a });
  const fromSource = addItem(db, { SourceID: s });
  const yours = addItem(db, { SourceID: s });
  db.exec({ sql: "UPDATE Items SET CategoryID = ?, FiledBy = 'You' WHERE ID = ?", bind: [b, yours] });
  // The source's filing is shown, never written into the synced column.
  assert.deepEqual([item(db, fromSource).CategoryShown, item(db, fromSource).CategoryID, item(db, fromSource).FiledBy], [a, null, null]);
  db.exec({ sql: 'UPDATE Sources SET CategoryID = ? WHERE ID = ?', bind: [b, s] });
  assert.equal(item(db, fromSource).CategoryShown, b);
  db.exec({ sql: 'UPDATE Sources SET CategoryID = ? WHERE ID = ?', bind: [a, s] });
  assert.equal(item(db, fromSource).CategoryShown, a);
  assert.deepEqual([item(db, yours).CategoryShown, item(db, yours).FiledBy], [b, 'You']);
  db.exec({ sql: "UPDATE Items SET CategoryID = NULL, FiledBy = NULL WHERE ID = ?", bind: [yours] });
  assert.equal(item(db, yours).CategoryShown, a, 'back to following its source');
  assert.deepEqual(totalsMismatches(db), []);
});

test('unfollowing puts a source\'s items in the Trash except favorites, which stay when it\'s deleted for good', async () => {
  const db = await openLibrary();
  const s = addSource(db);
  const plain = addItem(db, { SourceID: s });
  const fav = addItem(db, { SourceID: s, FavoritedAt: T0 });
  db.exec({ sql: 'UPDATE Sources SET TrashedAt = ? WHERE ID = ?', bind: [T0, s] });
  assert.equal(item(db, plain).InTrash, 1);
  assert.equal(item(db, fav).InTrash, 0);
  // Emptying the Trash: the source's other items go first, then the source.
  db.exec({ sql: 'DELETE FROM Items WHERE SourceID = ? AND FavoritedAt IS NULL', bind: [s] });
  db.exec({ sql: 'DELETE FROM Sources WHERE ID = ?', bind: [s] });
  assert.equal(item(db, plain), undefined);
  assert.equal(item(db, fav).SourceID, null);
  assert.equal(item(db, fav).InTrash, 0);
  assert.deepEqual(totalsMismatches(db), []);
});

/* ------------------------------------------------------------------ running totals */

test('the running totals stay exact through every kind of change', async () => {
  const db = await openLibrary();
  let seed = 7;
  const rand = (/** @type {number} */ n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const sections = Object.keys(KINDS);
  const cats = [insert(db, 'Categories', { Key: key('c'), Name: 'One' })];
  cats.push(insert(db, 'Categories', { Key: key('c'), Name: 'Two', ParentID: cats[0] }));
  const tags = [1, 2, 3].map((n) => insert(db, 'Tags', { Key: key('t'), Name: `tag ${n}` }));
  const sources = sections.map((sec) => addSource(db, sec, { CategoryID: rand(2) ? cats[rand(2)] : null }));
  const items = [];
  for (let n = 0; n < 300; n += 1) {
    const sec = rand(6);
    items.push(addItem(db, { section: sections[sec], SourceID: rand(8) ? sources[sec] : null }));
  }
  const steps = [
    (/** @type {number} */ i) => db.exec({ sql: 'UPDATE Items SET ReadAt = CASE WHEN ReadAt IS NULL THEN 1 END WHERE ID = ?', bind: [i] }),
    (/** @type {number} */ i) => db.exec({ sql: 'UPDATE Items SET FavoritedAt = CASE WHEN FavoritedAt IS NULL THEN 1 END WHERE ID = ?', bind: [i] }),
    (/** @type {number} */ i) => db.exec({ sql: 'UPDATE Items SET DoneAt = CASE WHEN DoneAt IS NULL THEN 1 END WHERE ID = ?', bind: [i] }),
    (/** @type {number} */ i) => db.exec({ sql: 'UPDATE Items SET MutedAt = CASE WHEN MutedAt IS NULL THEN 1 END WHERE ID = ?', bind: [i] }),
    (/** @type {number} */ i) => db.exec({ sql: 'UPDATE Items SET TrashedAt = CASE WHEN TrashedAt IS NULL THEN 1 END WHERE ID = ?', bind: [i] }),
    (/** @type {number} */ i) => db.exec({ sql: "UPDATE Items SET CategoryID = ?, FiledBy = 'You' WHERE ID = ?", bind: [rand(3) ? cats[rand(2)] : null, i] }),
    (/** @type {number} */ i) => db.exec({ sql: 'INSERT OR IGNORE INTO ItemTags (ItemID, TagID) VALUES (?, ?)', bind: [i, tags[rand(3)]] }),
    (/** @type {number} */ i) => db.exec({ sql: 'DELETE FROM ItemTags WHERE ItemID = ? AND TagID = ?', bind: [i, tags[rand(3)]] }),
    () => db.exec({ sql: 'UPDATE Sources SET TrashedAt = CASE WHEN TrashedAt IS NULL THEN 1 END WHERE ID = ?', bind: [sources[rand(6)]] }),
    () => db.exec({ sql: 'UPDATE Sources SET CategoryID = ? WHERE ID = ?', bind: [rand(3) ? cats[rand(2)] : null, sources[rand(6)]] }),
    (/** @type {number} */ i) => { db.exec({ sql: 'DELETE FROM Items WHERE ID = ?', bind: [i] }); items.splice(items.indexOf(i), 1); },
  ];
  for (let n = 0; n < 2000; n += 1) steps[rand(steps.length)](items[rand(items.length)]);
  assert.deepEqual(totalsMismatches(db), []);
  db.exec({ sql: 'DELETE FROM Categories WHERE ID = ?', bind: [cats[1]] }); // its items move to "no category"
  db.exec({ sql: 'DELETE FROM Tags WHERE ID = ?', bind: [tags[0]] });
  assert.deepEqual(totalsMismatches(db), []);
  // A bulk change with the triggers paused, then a recount.
  db.exec('BEGIN; INSERT INTO TotalsPaused VALUES (1); UPDATE Items SET ReadAt = 2; DELETE FROM TotalsPaused;');
  rebuildTotals(db);
  db.exec('COMMIT');
  assert.deepEqual(totalsMismatches(db), []);
  assert.equal(db.selectValue('SELECT sum(Unread) FROM TotalsSection'), 0);
});

/* ------------------------------------------------------------------ search */

test('search finds items by title, author, text and transcript, and notes and tasks by their words', async () => {
  const db = await openLibrary();
  const a = addItem(db, { Title: 'Backups that restore', Author: 'Rowan Hale', body: { Content: '<p>Test the <b>restore</b> monthly</p>' } });
  const e = addItem(db, { section: 'Podcasts', Title: 'The backup that wasn’t', body: { Transcript: 'we lost the café photos' } });
  const hits = (/** @type {string} */ q) => db.selectValues('SELECT rowid FROM ItemSearch WHERE ItemSearch MATCH ? ORDER BY rowid', [q]);
  assert.deepEqual(hits('restore'), [a]);
  assert.deepEqual(hits('hale'), [a]);
  assert.deepEqual(hits('cafe'), [e], 'accents are ignored');
  db.exec({ sql: "UPDATE Items SET Title = 'Snapshots are not backups' WHERE ID = ?", bind: [a] });
  assert.deepEqual(hits('snapshots'), [a]);
  const m = insert(db, 'Highlights', { Key: key('m'), Kind: 'Highlight', ItemID: a, Quote: 'Test the restore monthly', Note: 'Do this' });
  assert.deepEqual(db.selectValues("SELECT rowid FROM HighlightSearch WHERE HighlightSearch MATCH 'monthly'"), [m]);
  const t = insert(db, 'Tasks', { Key: key('t'), Title: 'Set up a restore test', FromItemID: a });
  assert.deepEqual(db.selectValues("SELECT rowid FROM TaskSearch WHERE TaskSearch MATCH 'restore'"), [t]);
  db.exec({ sql: "UPDATE Tasks SET Title = 'Pick a drive' WHERE ID = ?", bind: [t] });
  assert.deepEqual(db.selectValues("SELECT rowid FROM TaskSearch WHERE TaskSearch MATCH 'restore'"), []);
});

/* ------------------------------------------------------------------ Context */

test('addresses match whatever form a link uses', () => {
  const k = urlKey('https://www.Example.com/post/?utm_source=x&b=2&a=1#comments');
  assert.equal(k, 'example.com/post?a=1&b=2');
  assert.equal(urlKey('http://example.com:80/post?b=2&a=1&fbclid=z'), k);
  assert.equal(urlKey('https://youtu.be/abc123?si=q'), 'youtube.com/watch?v=abc123');
  assert.equal(urlKey('https://www.youtube.com/watch?v=abc123&feature=share'), 'youtube.com/watch?v=abc123');
  assert.equal(urlKey('https://m.youtube.com/shorts/abc123'), 'youtube.com/watch?v=abc123');
  assert.equal(urlKey('mailto:a@b.c'), null);
  assert.deepEqual(linksIn('<p><a href="/other">x</a> <a href=\'https://www.example.com/post\'>self</a> <a href="https://e.org/a?ref=rss">y</a></p>', 'https://example.com/post'),
    ['example.com/other', 'e.org/a']);
});

test('mentions are found both ways, whichever item arrived first', async () => {
  const db = await openLibrary();
  // The reply that links to the video arrives before the video does.
  const thread = addItem(db, { section: 'Forums', Title: 'What are you backing up to?',
    body: { Links: JSON.stringify(linksIn('<a href="https://youtu.be/vid1">this video</a>')) } });
  const video = addItem(db, { section: 'Videos', Title: 'Backups that restore', URL: 'https://www.youtube.com/watch?v=vid1', URLKey: urlKey('https://www.youtube.com/watch?v=vid1') });
  const ctx = contextFor(db, thread);
  assert.deepEqual(ctx.mentions.out.map((r) => r.id), [video]);
  assert.deepEqual(contextFor(db, video).mentions.in.map((r) => r.id), [thread]);
  db.exec({ sql: 'UPDATE Items SET TrashedAt = 1 WHERE ID = ?', bind: [video] });
  assert.deepEqual(contextFor(db, thread).mentions.out, [], 'the Trash is left out');
  db.exec({ sql: "UPDATE ItemBodies SET Links = '[]' WHERE ItemID = ?", bind: [thread] });
  assert.equal(db.selectValue('SELECT count(*) FROM ItemOutLinks WHERE ItemID = ?', [thread]), 0);
});

test('people: suggested until you answer, then their work across sections, and No is never asked again', async () => {
  const db = await openLibrary();
  const blog = addSource(db, 'Articles');
  const show = addSource(db, 'Podcasts');
  const forum = addSource(db, 'Forums');
  const priya = insert(db, 'People', { Key: key('p'), Name: 'Priya Nair' });
  const article = addItem(db, { SourceID: blog, Author: 'Priya Nair', Title: 'Storm recovery' });
  const episode = addItem(db, { section: 'Podcasts', SourceID: show, Title: 'Certificate expiry',
    detail: { People: JSON.stringify([{ name: 'Priya Nair', role: 'guest' }, { name: 'Nell Okafor', role: 'host' }]) } });
  const thread = addItem(db, { section: 'Forums', SourceID: forum, Author: 'pbx', Title: 'Reverse proxy showdown' });

  // Nothing confirmed: the byline and the guest are suggestions; pbx isn't (no name to match).
  let ctx = contextFor(db, article);
  assert.deepEqual(ctx.people, []);
  assert.deepEqual(ctx.suggested.map((s) => [s.name, s.kind]), [['Priya Nair', 'Byline']]);
  assert.deepEqual(contextFor(db, episode).suggested.map((s) => s.kind), ['Guest']);

  // Yes to the byline at this blog and to the guest, and you link pbx yourself.
  const blogKey = db.selectValue('SELECT Key FROM Sources WHERE ID = ?', [blog]);
  insert(db, 'PersonIdentities', { Key: await identityKey('Byline', 'priya nair', blogKey), PersonID: priya, Kind: 'Byline', Value: identityValue('Priya Nair'), SourceID: blog, Answer: 'Yes' });
  insert(db, 'PersonIdentities', { Key: await identityKey('Guest', 'priya nair'), PersonID: priya, Kind: 'Guest', Value: 'priya nair', Answer: 'Yes' });
  insert(db, 'PersonIdentities', { Key: await identityKey('Byline', 'pbx'), PersonID: priya, Kind: 'Byline', Value: 'pbx', SourceID: forum, Answer: 'Yes' });
  ctx = contextFor(db, article);
  assert.deepEqual(ctx.suggested, []);
  assert.equal(ctx.people.length, 1);
  assert.deepEqual(ctx.people[0].bySection, { Podcasts: 1, Forums: 1 });
  assert.deepEqual(ctx.people[0].items.map((r) => r.id).sort(), [episode, thread].sort());

  // A byline matching her name at another site is suggested; No keeps it from coming back.
  const other = addSource(db, 'Articles');
  const elsewhere = addItem(db, { SourceID: other, Author: 'priya nair ' });
  assert.equal(contextFor(db, elsewhere).suggested.length, 1);
  const otherKey = db.selectValue('SELECT Key FROM Sources WHERE ID = ?', [other]);
  insert(db, 'PersonIdentities', { Key: await identityKey('Byline', 'priya nair', otherKey), PersonID: priya, Kind: 'Byline', Value: 'priya nair', SourceID: other, Answer: 'No' });
  assert.deepEqual(contextFor(db, elsewhere).suggested, []);
  assert.deepEqual(contextFor(db, elsewhere).people, []);
  assert.equal(await identityKey('Byline', 'priya nair', otherKey), await identityKey('Byline', 'priya nair', otherKey), 'two devices answering write one row');
});

test('related: earlier articles sharing two of the title\'s words, best first; not later ones, the same story, other sections or one common word', async () => {
  const db = await openLibrary();
  assert.deepEqual(titleWords('The Ring Nebula, and what makes it glow'), ['nebula', 'ring', 'glow']);
  const at = (/** @type {number} */ d) => T0 + d * 86_400_000;
  const me = addItem(db, { Title: 'Photographing the Ring Nebula with a small telescope', PublishedAt: at(10), StoryHash: 7 });
  const best = addItem(db, { Title: 'The Ring Nebula through a small telescope', PublishedAt: at(5) });
  const fromSummary = addItem(db, { Title: 'A night out', PublishedAt: at(4), body: { Summary: '<p>We aimed the telescope at the <b>Ring Nebula</b> at last.</p>' } });
  addItem(db, { Title: 'Choosing a telescope', PublishedAt: at(3) });
  addItem(db, { Title: 'The Ring Nebula, closer still', PublishedAt: at(12) });
  addItem(db, { Title: 'Photographing the Ring Nebula with a small telescope (again)', PublishedAt: at(6), StoryHash: 7 });
  addItem(db, { section: 'Videos', Title: 'Ring Nebula small telescope', PublishedAt: at(2) });
  const found = relatedFor(db, me);
  assert.deepEqual(found.map((r) => r.id), [best, fromSummary], 'one shared word is not enough; later, the same story and other sections stay out');
  assert.deepEqual(relatedFor(db, me, { limit: 1 }).map((r) => r.id), [best]);
  assert.deepEqual(relatedFor(db, addItem(db, { Title: 'On and off', PublishedAt: at(20) })), [], 'nothing to match on');
});

test('context: the same story, the same subject in other sections, your tasks and notes, each item once', async () => {
  const db = await openLibrary();
  const tech = insert(db, 'Categories', { Key: key('c'), Name: 'Technology' });
  const homelab = insert(db, 'Categories', { Key: key('c'), Name: 'Home lab', ParentID: tech });
  const net = insert(db, 'Categories', { Key: key('c'), Name: 'Networking', ParentID: tech });
  const local = insert(db, 'Categories', { Key: key('c'), Name: 'Local' });
  const backups = insert(db, 'Tags', { Key: key('t'), Name: 'backups' });
  const me = addItem(db, { section: 'Forums', Title: 'Is a UPS worth it?', CategoryID: homelab, StoryHash: 42 });
  const crossPost = addItem(db, { section: 'Forums', Title: 'Is a UPS worth it? (cross-posted)', StoryHash: 42 });
  const sameSub = addItem(db, { section: 'Videos', Title: 'A quiet NAS', CategoryID: homelab });
  const sameCat = addItem(db, { section: 'Podcasts', Title: 'Routers', CategoryID: net });
  const sameSection = addItem(db, { section: 'Forums', Title: 'Another thread', CategoryID: homelab });
  const elsewhere = addItem(db, { section: 'Events', Title: 'Story time', CategoryID: local });
  const tagged = addItem(db, { section: 'Articles', Title: 'Restore drills', CategoryID: local });
  insert(db, 'ItemTags', { ItemID: me, TagID: backups });
  insert(db, 'ItemTags', { ItemID: tagged, TagID: backups });
  insert(db, 'Tasks', { Key: key('t'), Title: 'Price a UPS', FromItemID: me });
  insert(db, 'Highlights', { Key: key('m'), Kind: 'Note', ItemID: me, Note: 'Ask about runtime' });

  const ctx = contextFor(db, me, { perGroup: 3 });
  assert.deepEqual(ctx.alsoIn.map((r) => r.id), [crossPost]);
  assert.deepEqual(ctx.sameSubject.map((r) => [r.id, r.why]), [[sameSub, 'category'], [sameCat, 'parent'], [tagged, 'tag']]);
  assert.equal(ctx.sameSubject[2].tag, 'backups');
  assert.ok(!ctx.sameSubject.some((r) => r.id === sameSection || r.id === elsewhere), 'not its own section, not an unrelated subject');
  assert.deepEqual(ctx.yours.tasks.map((t) => t.title), ['Price a UPS']);
  assert.equal(ctx.yours.moments, 1);
  assert.equal(ctx.count, 1 + 3 + 1 + 1);
  const ids = [...ctx.alsoIn, ...ctx.sameSubject, ...ctx.mentions.out, ...ctx.mentions.in].map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length, 'each item once');
  const lonely = addItem(db, { section: 'Social', Title: 'Nothing like it' });
  assert.equal(contextFor(db, lonely).count, 0, 'an item with nothing connected has an empty panel');
});

/* ------------------------------------------------------------------ sync */

test('two devices merge version 2: details only for the item\'s own section, your choices kept, late sources filled in', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const setup = [
    a.put('Categories', 'C', { Name: 'Local' }),
    a.put('Sources', 'S', { Section: 'Events', SourceKind: 'Calendar', Name: 'Library events', Address: 'https://lib.example/cal.ics', Format: 'iCal', CategoryID: 'C' }),
  ];
  const ev = a.put('Items', 'E', { SourceID: 'S', Section: 'Events', Kind: 'Event', Title: 'Story time', PublishedAt: T0,
    'ItemBodies.ExternalID': 'uid-1', 'EventDetails.StartsAt': T0 + 3600000, 'EventDetails.Place': 'Parkside Library' });
  const going = a.set('Items', 'E', { 'EventDetails.Going': 'Going' });
  const fav = b.put('Items', 'E', { SourceID: 'S', Section: 'Events', Kind: 'Event', Title: 'Story time', PublishedAt: T0,
    'ItemBodies.ExternalID': 'uid-1', 'EventDetails.StartsAt': T0 + 3600000, 'EventDetails.Place': 'Parkside Library' });
  // B fetched the same event before it had the source: the item waits for its link.
  const favSet = b.set('Items', 'E', { FavoritedAt: 5 });
  b.receive([...setup, ev, going]);
  a.receive([fav, favSet]);
  assert.equal(JSON.stringify(a.dump()), JSON.stringify(b.dump()));
  for (const d of [a, b]) {
    const row = d.db.selectObject('SELECT i.*, e.Going, e.Place FROM Items i JOIN EventDetails e ON e.ItemID = i.ID');
    assert.deepEqual([row.Going, row.Place, row.FavoritedAt], ['Going', 'Parkside Library', 5]);
    assert.equal(row.CategoryShown, d.db.selectValue("SELECT ID FROM Categories WHERE Key = 'C'"), 'the source\'s filing applies');
    assert.equal(row.CategoryID, null, 'and isn\'t written into the synced column');
    for (const t of ['ArticleDetails', 'ThreadDetails', 'PostDetails', 'EpisodeDetails', 'VideoDetails']) {
      assert.equal(d.db.selectValue(`SELECT count(*) FROM ${t}`), 0, `no ${t} row for an event`);
    }
    assert.deepEqual(totalsMismatches(d.db), []);
  }
  // A thread's read point and follow sync; its posts don't.
  const t = a.put('Items', 'T', { Section: 'Forums', Kind: 'Thread', Title: 'UPS?', PublishedAt: T0, 'ItemBodies.ExternalID': 't1', 'ThreadDetails.Replies': 42 });
  const readTo = a.set('Items', 'T', { 'ThreadDetails.RepliesRead': 35, 'ThreadDetails.LastReadPostID': 'p35' });
  b.receive([t, readTo]);
  assert.deepEqual(b.db.selectObject('SELECT Replies, RepliesRead, LastReadPostID FROM ThreadDetails'), { Replies: 42, RepliesRead: 35, LastReadPostID: 'p35' });
  // A person and your answer about a byline, and a task from the event, blocked by another.
  const pk = await identityKey('Byline', 'r. hale');
  const people = [a.put('People', 'P', { Name: 'Rowan Hale' }), a.put('PersonIdentities', pk, { PersonID: 'P', Kind: 'Byline', Value: 'r. hale', Answer: 'Yes' })];
  const tasks = [a.put('Tasks', 'K1', { Title: 'Bring the kids', FromItemID: 'E' }), a.put('Tasks', 'K2', { Title: 'Check the time' }),
    a.put('TaskDependencies', 'K1 K2', {})];
  b.receive([...people, ...tasks]);
  assert.equal(JSON.stringify(a.dump()), JSON.stringify(b.dump()));
  assert.equal(b.db.selectValue('SELECT count(*) FROM TaskDependencies'), 1);
});

/* ------------------------------------------------------------------ the doc */

test('docs/data-model.md names only tables and columns that exist, and describes every table', async () => {
  const db = await openLibrary();
  const doc = readFileSync(new URL('../../docs/data-model.md', import.meta.url), 'utf8');
  const tables = new Set(db.selectValues("SELECT name FROM sqlite_schema WHERE type IN ('table', 'view')"));
  const refs = new Set([...doc.matchAll(/`([A-Z][A-Za-z]+)\.([A-Z][A-Za-z]+)`/g)].map((m) => `${m[1]}.${m[2]}`));
  assert.ok(refs.size > 40, 'the doc refers to columns as `Table.Column`');
  const missing = [...refs].filter((ref) => {
    const [table, column] = ref.split('.');
    return !tables.has(table) || !db.selectValues('SELECT name FROM pragma_table_xinfo(?)', [table]).includes(column);
  });
  assert.deepEqual(missing, []);
  const undocumented = [...tables].filter((t) => !t.startsWith('sqlite') && !/^(Item|Highlight|Task|Journal)Search_/.test(t) && !doc.includes(`\`${t}\``));
  assert.deepEqual(undocumented, []);
});

/* ------------------------------------------------------------------ the Trash */

test('emptying the Trash keeps favorites of an unfollowed source; restoring brings back what went with it', async () => {
  const { emptyTrash, restore } = await import('./trash.js');
  const db = await openLibrary();
  const cat = insert(db, 'Categories', { Key: 'cat-home', Name: 'Home lab' });
  const s = addSource(db, 'Forums', { CategoryID: cat });
  const plain = addItem(db, { section: 'Forums', SourceID: s });
  const fav = addItem(db, { section: 'Forums', SourceID: s, FavoritedAt: T0 });
  const mine = addItem(db, { Title: 'Deleted by hand', TrashedAt: T0 });
  const recent = addItem(db, { Title: 'Deleted just now', TrashedAt: T0 + 40 * 86400000 });
  // Deleting the category takes the source with it, remembered by TrashedWith.
  db.exec({ sql: 'UPDATE Categories SET TrashedAt = ? WHERE ID = ?', bind: [T0, cat] });
  db.exec({ sql: "UPDATE Sources SET TrashedAt = ?, TrashedWith = 'cat-home' WHERE ID = ?", bind: [T0, s] });
  const sKey = db.selectValue('SELECT Key FROM Sources WHERE ID = ?', [s]);
  assert.deepEqual(restore(db, 'Categories', 'cat-home'), { Categories: ['cat-home'], Sources: [sKey] });
  assert.equal(item(db, plain).InTrash, 0, 'restoring the category restored the source and its items');
  db.exec({ sql: 'UPDATE Sources SET TrashedAt = ? WHERE ID = ?', bind: [T0, s] });
  const gone = emptyTrash(db, T0 + 30 * 86400000);
  assert.deepEqual(Object.keys(gone).sort(), ['Items', 'Sources']);
  assert.equal(gone.Items.length, 2);
  assert.equal(item(db, plain), undefined);
  assert.equal(item(db, mine), undefined);
  assert.equal(item(db, fav).SourceID, null, 'the favorite stays, its source gone');
  assert.equal(item(db, recent).InTrash, 1, 'not yet 30 days in the Trash');
  assert.deepEqual(totalsMismatches(db), []);
});

/* ------------------------------------------------------------------ Watches (December 11) */

test('a words watch finds titles that arrived since, holding the words in any case, in its sections, with % taken literally', async () => {
  const { QUERIES } = await import('./queries.js');
  const { likeOf, sectionsOf } = await import('../../app/watch-match.js');
  const db = await openLibrary();
  addItem(db, { Title: 'Hurricane Milton nears the coast', CreatedAt: T0 + 10 });
  addItem(db, { Title: 'An old HURRICANE story', CreatedAt: T0 - 10 });
  addItem(db, { section: 'Forums', Title: 'hurricane prep thread', CreatedAt: T0 + 20 });
  addItem(db, { Title: '50% off everything', CreatedAt: T0 + 30 });
  addItem(db, { Title: '500 off nothing', CreatedAt: T0 + 30 });
  const q = /** @type {any} */ (QUERIES)['watches.words'];
  const run = (/** @type {any} */ p) => db.selectObjects(q.sql, q.bind(p)).map((/** @type {any} */ r) => r.title);
  assert.deepEqual(run({ since: T0, like: likeOf('Hurricane'), sections: null }), ['Hurricane Milton nears the coast', 'hurricane prep thread']);
  assert.deepEqual(run({ since: T0, like: likeOf('hurricane'), sections: sectionsOf(['forums']) }), ['hurricane prep thread']);
  assert.deepEqual(run({ since: T0, like: likeOf('50% off'), sections: null }), ['50% off everything']);
});
