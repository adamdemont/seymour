// Checks db/schema.sql: it loads, its rules hold, its running totals stay exact, search
// works, and docs/data-model.md only names tables and columns that exist.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openLibrary, SCHEMA, totalsMismatches } from './testing.js';
import { randomKey, derivedKey, keyFor, storyHash } from './keys.js';
import { plainText } from './plain-text.js';

const taxonomy = JSON.parse(readFileSync(new URL('./default-taxonomy.json', import.meta.url), 'utf8'));
const DOC = readFileSync(new URL('../docs/data-model.md', import.meta.url), 'utf8');

/* ------------------------------------------------------------------ helpers */

const T0 = Date.UTC(2026, 0, 1);
let nextKey = 0;
const key = (prefix) => `${prefix}-${(nextKey += 1)}`;

function addFeed(db, fields = {}) {
  const f = { Key: key('feed'), FeedType: 'Blog', Name: 'A feed', FeedURL: `https://example.com/${nextKey}/feed`, FeedFormat: 'RSS', ...fields };
  const cols = Object.keys(f);
  db.exec({ sql: `INSERT INTO Feeds (${cols}) VALUES (${cols.map(() => '?')})`, bind: Object.values(f) });
  return db.selectValue('SELECT ID FROM Feeds WHERE Key = ?', [f.Key]);
}

function addPost(db, fields = {}, body = {}) {
  const p = { Key: key('post'), PostType: 'Article', Name: 'A post', PublishedAt: T0, ...fields };
  const cols = Object.keys(p);
  db.exec({ sql: `INSERT INTO Posts (${cols}) VALUES (${cols.map(() => '?')})`, bind: Object.values(p) });
  const id = db.selectValue('SELECT ID FROM Posts WHERE Key = ?', [p.Key]);
  const b = { PostID: id, ExternalID: p.Key, ...body };
  const bcols = Object.keys(b);
  db.exec({ sql: `INSERT INTO PostBodies (${bcols}) VALUES (${bcols.map(() => '?')})`, bind: Object.values(b) });
  return id;
}

function addCategory(db, name, level, parentId = null) {
  const k = key('cat');
  db.exec({ sql: 'INSERT INTO Categories (Key, ParentID, CategoryLevel, Name) VALUES (?, ?, ?, ?)', bind: [k, parentId, level, name] });
  return db.selectValue('SELECT ID FROM Categories WHERE Key = ?', [k]);
}

function addTag(db, name) {
  const k = key('tag');
  db.exec({ sql: 'INSERT INTO Tags (Key, Name) VALUES (?, ?)', bind: [k, name] });
  return db.selectValue('SELECT ID FROM Tags WHERE Key = ?', [k]);
}

const search = (db, query) => db.selectValues('SELECT rowid FROM PostSearch WHERE PostSearch MATCH ? ORDER BY rowid', [query]);

// A small seeded random generator, so a failing run can be repeated exactly.
function random(seed) {
  let s = seed >>> 0;
  const next = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
  return { next, int: (n) => Math.floor(next() * n), pick: (list) => list[Math.floor(next() * list.length)] };
}

// Marking many posts read the way the app does: totals paused, adjusted once per group.
function markManyRead(db, where, readAt) {
  db.transaction(() => {
    db.exec('INSERT INTO TotalsPaused VALUES (1)');
    db.exec(`CREATE TEMP TABLE marking AS SELECT ID, coalesce(FeedID, 0) AS f, coalesce(CategoryID, 0) AS c, PostType AS t, IsUnread AS u
      FROM Posts WHERE ReadAt IS NULL AND (${where})`);
    db.exec(`
      UPDATE TotalsFeed SET Unread = Unread - m.n FROM (SELECT f, sum(u) AS n FROM temp.marking GROUP BY f) AS m WHERE FeedID = m.f;
      UPDATE TotalsCategory SET Unread = Unread - m.n FROM (SELECT c, sum(u) AS n FROM temp.marking GROUP BY c) AS m WHERE CategoryID = m.c;
      UPDATE TotalsType SET Unread = Unread - m.n FROM (SELECT t, sum(u) AS n FROM temp.marking GROUP BY t) AS m WHERE PostType = m.t;
      UPDATE TotalsTag SET Unread = Unread - m.n
        FROM (SELECT pt.TagID AS tag, sum(mk.u) AS n FROM temp.marking mk JOIN PostTags pt ON pt.PostID = mk.ID GROUP BY pt.TagID) AS m
        WHERE TagID = m.tag;`);
    db.exec({ sql: 'UPDATE Posts SET ReadAt = ? WHERE ID IN (SELECT ID FROM temp.marking)', bind: [readAt] });
    db.exec('DROP TABLE temp.marking; DELETE FROM TotalsPaused;');
  });
}

/* ------------------------------------------------------------------ tests */

test('the schema loads, can be run again, and passes SQLite\'s own checks', async () => {
  const db = await openLibrary();
  db.exec(SCHEMA); // a second run changes nothing
  assert.equal(db.selectValue('PRAGMA user_version'), 1);
  assert.equal(db.selectValue('PRAGMA integrity_check'), 'ok');
  assert.equal(db.selectValues('PRAGMA foreign_key_check').length, 0);
  db.close();
});

test('every ordinary table is STRICT, so a wrong type is refused', async () => {
  const db = await openLibrary();
  const loose = db.selectValues(`SELECT name FROM pragma_table_list
    WHERE schema = 'main' AND type = 'table' AND strict = 0
      AND name NOT LIKE 'sqlite%' AND name NOT LIKE 'PostSearch%'`);
  assert.deepEqual(loose, []);
  assert.throws(() => db.exec("INSERT INTO Tags (Key, Name, IsDefault) VALUES ('t', 'x', 'yes')"));
  db.close();
});

test('every link between tables has an index, so deletes never scan a whole table', async () => {
  const db = await openLibrary();
  const tables = db.selectValues(`SELECT name FROM pragma_table_list WHERE schema = 'main' AND type = 'table' AND name NOT LIKE 'sqlite%'`);
  const missing = [];
  for (const table of tables) {
    for (const fk of db.selectObjects('SELECT "from" AS col FROM pragma_foreign_key_list(?)', [table])) {
      const firstPk = db.selectValue('SELECT name FROM pragma_table_info(?) WHERE pk = 1', [table]);
      const indexed = db.selectValue(`SELECT count(*) FROM pragma_index_list(?) il
        WHERE (SELECT name FROM pragma_index_info(il.name) WHERE seqno = 0) = ?`, [table, fk.col]);
      if (fk.col !== firstPk && !indexed) missing.push(`${table}.${fk.col}`);
    }
  }
  assert.deepEqual(missing, []);
  db.close();
});

test('the default taxonomy matches the Requirements: 9 categories, 70 subcategories, 5 tags', async () => {
  const db = await openLibrary();
  const keys = new Set();
  for (const [i, c] of taxonomy.categories.entries()) {
    const k = await keyFor.category(null, c.name);
    keys.add(k);
    db.exec({ sql: `INSERT INTO Categories (Key, CategoryLevel, Name, Color, Position, IsDefault) VALUES (?, 'Category', ?, ?, ?, 1)`, bind: [k, c.name, c.color, String(i).padStart(2, '0')] });
    const parent = db.selectValue('SELECT ID FROM Categories WHERE Key = ?', [k]);
    for (const [j, name] of c.subcategories.entries()) {
      const sk = await keyFor.category(k, name);
      keys.add(sk);
      db.exec({ sql: `INSERT INTO Categories (Key, ParentID, CategoryLevel, Name, Position, IsDefault) VALUES (?, ?, 'Subcategory', ?, ?, 1)`, bind: [sk, parent, name, String(j).padStart(2, '0')] });
    }
  }
  for (const [i, t] of taxonomy.tags.entries()) {
    const k = await keyFor.tag(t.name);
    keys.add(k);
    db.exec({ sql: 'INSERT INTO Tags (Key, Name, Color, Position, IsDefault) VALUES (?, ?, ?, ?, 1)', bind: [k, t.name, t.color, String(i)] });
  }
  assert.equal(db.selectValue("SELECT count(*) FROM Categories WHERE CategoryLevel = 'Category'"), 9);
  assert.equal(db.selectValue("SELECT count(*) FROM Categories WHERE CategoryLevel = 'Subcategory'"), 70);
  assert.equal(db.selectValue("SELECT count(*) FROM Categories WHERE CategoryLevel = 'Topic'"), 0);
  assert.equal(db.selectValue('SELECT count(*) FROM Tags'), 5);
  assert.equal(keys.size, 84, 'every default has its own key');
  // Networking sits under both Career and Technology: same name, different keys.
  const career = await keyFor.category(null, 'Career');
  const tech = await keyFor.category(null, 'Technology');
  assert.notEqual(await keyFor.category(career, 'Networking'), await keyFor.category(tech, 'Networking'));
  assert.equal(await keyFor.category(tech, 'Networking'), await keyFor.category(tech, ' networking '), 'case and spaces don\'t matter');
  const colors = [...taxonomy.categories, ...taxonomy.tags].map((x) => x.color);
  assert.ok(colors.every((c) => /^#[0-9A-F]{6}$/.test(c)));
  db.close();
});

test('categories nest in three levels, and a branch deleted elsewhere leaves its children unfiled', async () => {
  const db = await openLibrary();
  const tech = addCategory(db, 'Technology', 'Category');
  const net = addCategory(db, 'Networking', 'Subcategory', tech);
  const topic = addCategory(db, 'Home lab', 'Topic', net);
  assert.throws(() => addCategory(db, 'Bad', 'Topic', tech), /topic under a subcategory/);
  assert.throws(() => addCategory(db, 'Bad', 'Subcategory', topic), /subcategory sits under a category/);
  assert.throws(() => addCategory(db, 'Bad', 'Category', tech), /category has no parent/);
  assert.throws(() => db.exec({ sql: 'UPDATE Categories SET ParentID = ? WHERE ID = ?', bind: [topic, topic] }));
  // The same topic name may sit under two subcategories.
  const career = addCategory(db, 'Career', 'Category');
  addCategory(db, 'Home lab', 'Topic', addCategory(db, 'Networking', 'Subcategory', career));
  // Deleting a subcategory (as a merged change from another device would) can't fail.
  const post = addPost(db, { CategoryID: topic, FiledBy: 'You' });
  db.exec({ sql: 'DELETE FROM Categories WHERE ID = ?', bind: [net] });
  assert.equal(db.selectValue('SELECT ParentID FROM Categories WHERE ID = ?', [topic]), null);
  assert.equal(db.selectValue('SELECT CategoryID FROM Posts WHERE ID = ?', [post]), topic, 'the post stays with its topic');
  db.close();
});

test('a feed post\'s type follows its feed; posts added by hand keep their own', async () => {
  const db = await openLibrary();
  const feed = addFeed(db, { FeedType: 'YouTube' });
  const fromFeed = addPost(db, { FeedID: feed, PostType: 'Article' }); // arrives with a stale type
  const byHand = addPost(db, { PostType: 'Article' });
  assert.equal(db.selectValue('SELECT PostType FROM Posts WHERE ID = ?', [fromFeed]), 'Video');
  db.exec({ sql: "UPDATE Feeds SET FeedType = 'Podcast' WHERE ID = ?", bind: [feed] });
  assert.equal(db.selectValue('SELECT PostType FROM Posts WHERE ID = ?', [fromFeed]), 'Podcast');
  assert.equal(db.selectValue('SELECT PostType FROM Posts WHERE ID = ?', [byHand]), 'Article');
  assert.deepEqual(totalsMismatches(db), []);
  db.close();
});

test('read, favorite, saved and unread follow their timestamps; muted posts don\'t count as unread', async () => {
  const db = await openLibrary();
  const id = addPost(db);
  const row = () => db.selectObject('SELECT IsRead, IsFavorite, IsSaved, IsUnread FROM Posts WHERE ID = ?', [id]);
  assert.deepEqual(row(), { IsRead: 0, IsFavorite: 0, IsSaved: 0, IsUnread: 1 });
  db.exec({ sql: "UPDATE Posts SET Mark = 'Muted' WHERE ID = ?", bind: [id] });
  assert.equal(row().IsUnread, 0);
  db.exec({ sql: 'UPDATE Posts SET Mark = NULL, FavoritedAt = 1, SavedAt = 2 WHERE ID = ?', bind: [id] });
  assert.deepEqual(row(), { IsRead: 0, IsFavorite: 1, IsSaved: 1, IsUnread: 1 });
  db.exec({ sql: 'UPDATE Posts SET ReadAt = 3 WHERE ID = ?', bind: [id] });
  assert.deepEqual(row(), { IsRead: 1, IsFavorite: 1, IsSaved: 1, IsUnread: 0 });
  assert.deepEqual(totalsMismatches(db), []);
  db.close();
});

test('running totals stay exact through 3,000 random changes, single and bulk', async () => {
  const db = await openLibrary();
  const rand = random(20261023);
  const cats = [addCategory(db, 'A', 'Category'), addCategory(db, 'B', 'Category')];
  cats.push(addCategory(db, 'A1', 'Subcategory', cats[0]), addCategory(db, 'B1', 'Subcategory', cats[1]));
  const tags = [addTag(db, 'News'), addTag(db, 'How-To'), addTag(db, 'Opinion')];
  const feeds = [addFeed(db), addFeed(db, { FeedType: 'Podcast' }), addFeed(db, { FeedType: 'Forum' })];
  const types = ['Blog', 'Calendar', 'Forum', 'Podcast', 'Software', 'YouTube'];
  const ids = () => db.selectValues('SELECT ID FROM Posts');
  const step = (label, fn) => {
    fn();
    const problems = totalsMismatches(db);
    assert.deepEqual(problems, [], `after ${label}`);
  };
  for (let i = 0; i < 3000; i += 1) {
    const roll = rand.int(100);
    const posts = ids();
    if (roll < 30 || posts.length < 5) {
      step('adding a post', () => addPost(db, {
        FeedID: rand.next() < 0.9 && feeds.length ? rand.pick(feeds) : null,
        CategoryID: rand.next() < 0.7 && cats.length ? rand.pick(cats) : null,
        PublishedAt: T0 + rand.int(400) * 86_400_000,
        ReadAt: rand.next() < 0.3 ? T0 : null,
        TrackersRemoved: rand.int(3),
      }));
    } else if (roll < 45) {
      const p = rand.pick(posts);
      step('reading or unreading', () => db.exec({ sql: 'UPDATE Posts SET ReadAt = ? WHERE ID = ?', bind: [rand.next() < 0.5 ? null : T0, p] }));
    } else if (roll < 50) {
      step('muting or unmuting', () => db.exec({ sql: 'UPDATE Posts SET Mark = ? WHERE ID = ?', bind: [rand.pick([null, 'Muted', 'Watched']), rand.pick(posts)] }));
    } else if (roll < 58) {
      step('refiling', () => db.exec({ sql: 'UPDATE Posts SET CategoryID = ?, FiledBy = ? WHERE ID = ?', bind: [rand.next() < 0.2 || !cats.length ? null : rand.pick(cats), 'You', rand.pick(posts)] }));
    } else if (roll < 60) {
      step('refiling and reading in one change', () => db.exec({ sql: 'UPDATE Posts SET CategoryID = ?, ReadAt = ?, Mark = NULL WHERE ID = ?', bind: [cats.length ? rand.pick(cats) : null, rand.next() < 0.5 ? null : T0, rand.pick(posts)] }));
    } else if (roll < 70 && tags.length) {
      step('tagging', () => db.exec({ sql: 'INSERT OR IGNORE INTO PostTags (PostID, TagID) VALUES (?, ?)', bind: [rand.pick(posts), rand.pick(tags)] }));
    } else if (roll < 75) {
      step('untagging', () => db.exec({ sql: `DELETE FROM PostTags WHERE (PostID, TagID) IN
        (SELECT PostID, TagID FROM PostTags LIMIT 1 OFFSET ?)`, bind: [rand.int(5)] }));
    } else if (roll < 82) {
      step('deleting a post', () => db.exec({ sql: 'DELETE FROM Posts WHERE ID = ?', bind: [rand.pick(posts)] }));
    } else if (roll < 85 && feeds.length) {
      step('changing a feed\'s type', () => db.exec({ sql: 'UPDATE Feeds SET FeedType = ? WHERE ID = ?', bind: [rand.pick(types), rand.pick(feeds)] }));
    } else if (roll < 88) {
      step('removing trackers later', () => db.exec({ sql: 'UPDATE Posts SET TrackersRemoved = TrackersRemoved + 1 WHERE ID = ?', bind: [rand.pick(posts)] }));
    } else if (roll < 89 && feeds.length > 1) {
      const f = feeds.splice(rand.int(feeds.length), 1)[0];
      step('deleting a feed, keeping its posts', () => db.exec({ sql: 'DELETE FROM Feeds WHERE ID = ?', bind: [f] }));
      feeds.push(addFeed(db, { FeedType: rand.pick(types) }));
    } else if (roll < 90 && cats.length > 2) {
      const c = cats.splice(rand.int(cats.length), 1)[0];
      step('deleting a category', () => db.exec({ sql: 'DELETE FROM Categories WHERE ID = ?', bind: [c] }));
      cats.push(addCategory(db, `C${i}`, 'Category'));
    } else if (roll < 91 && tags.length > 1) {
      const t = tags.splice(rand.int(tags.length), 1)[0];
      step('deleting a tag', () => db.exec({ sql: 'DELETE FROM Tags WHERE ID = ?', bind: [t] }));
      tags.push(addTag(db, `T${i}`));
    } else if (roll < 95) {
      const f = rand.pick(feeds);
      step('marking a feed read in bulk', () => markManyRead(db, `FeedID = ${f}`, T0));
    } else if (roll < 97) {
      step('marking everything read in bulk', () => markManyRead(db, '1', T0));
    } else {
      step('publishing date corrected', () => db.exec({ sql: 'UPDATE Posts SET PublishedAt = PublishedAt + 40 * 86400000 WHERE ID = ?', bind: [rand.pick(posts)] }));
    }
  }
  assert.ok(db.selectValue('SELECT count(*) FROM Posts') > 200);
  db.close();
});

test('search ignores accents and HTML, can be limited to titles, and follows every change', async () => {
  const db = await openLibrary();
  const a = addPost(db, { Name: 'Café opening hours' }, { Content: '<p class="lead">A new <b>espresso</b>&nbsp;bar near the crème brûlée shop</p>' });
  const b = addPost(db, { Name: 'Weekly roundup' }, { Summary: 'Mentions a cafe', Content: '<p>Short</p>' });
  assert.deepEqual(search(db, 'cafe'), [a, b]);
  assert.deepEqual(search(db, 'Name: cafe'), [a], 'titles only');
  assert.deepEqual(search(db, 'creme'), [a]);
  assert.deepEqual(search(db, '"espresso bar"'), [a], 'phrases');
  assert.deepEqual(search(db, 'espr*'), [a], 'prefixes');
  assert.deepEqual(search(db, 'cafe NOT roundup'), [a], 'excluded words');
  assert.deepEqual(search(db, 'lead'), [], 'HTML attributes are not words');
  assert.deepEqual(search(db, 'nbsp'), [], 'entities are decoded, not indexed');
  db.exec({ sql: "UPDATE PostBodies SET FullContent = '<p>The whole article about a typewriter</p>' WHERE PostID = ?", bind: [b] });
  assert.deepEqual(search(db, 'typewriter'), [b], 'the whole article, once fetched');
  assert.deepEqual(search(db, 'short'), [], 'replaces the feed\'s shorter text');
  db.exec({ sql: "UPDATE Posts SET Name = 'Renamed by hand' WHERE ID = ?", bind: [b] });
  assert.deepEqual(search(db, 'renamed'), [b]);
  assert.deepEqual(search(db, 'roundup'), []);
  db.exec({ sql: 'DELETE FROM Posts WHERE ID = ?', bind: [a] });
  assert.deepEqual(search(db, 'cafe'), [b]);
  assert.deepEqual(search(db, 'espresso'), []);
  db.close();
});

test('deleting a post takes its parts with it; deleting a feed or category never loses a post', async () => {
  const db = await openLibrary();
  const feed = addFeed(db);
  const cat = addCategory(db, 'News', 'Category');
  const tag = addTag(db, 'To-Do');
  const post = addPost(db, { FeedID: feed, CategoryID: cat, PostType: 'Article' }, { Notes: '<p>mine</p>' });
  db.exec({ sql: 'INSERT INTO PostTags (PostID, TagID) VALUES (?, ?)', bind: [post, tag] });
  db.exec({ sql: 'INSERT INTO EventDates (PostID, StartTime) VALUES (?, ?)', bind: [post, T0] });
  db.exec({ sql: "INSERT INTO OfflineItems (PostID, Kind, Reason) VALUES (?, 'Text', 'You')", bind: [post] });
  db.exec({ sql: "INSERT INTO UpNext (PostID, Position) VALUES (?, 'a')", bind: [post] });
  const feedTag = addTag(db, 'Daily');
  db.exec({ sql: 'INSERT INTO FeedTags (FeedID, TagID) VALUES (?, ?)', bind: [feed, feedTag] });

  db.exec({ sql: 'DELETE FROM Categories WHERE ID = ?', bind: [cat] });
  db.exec({ sql: 'DELETE FROM Feeds WHERE ID = ?', bind: [feed] });
  const kept = db.selectObject('SELECT FeedID, CategoryID, PostType FROM Posts WHERE ID = ?', [post]);
  assert.deepEqual(kept, { FeedID: null, CategoryID: null, PostType: 'Article' });
  assert.equal(db.selectValue('SELECT count(*) FROM FeedTags'), 0);
  assert.deepEqual(totalsMismatches(db), []);

  db.exec({ sql: 'DELETE FROM Posts WHERE ID = ?', bind: [post] });
  for (const table of ['PostBodies', 'PostTags', 'EventDates', 'OfflineItems', 'UpNext']) {
    assert.equal(db.selectValue(`SELECT count(*) FROM ${table}`), 0, table);
  }
  assert.deepEqual(totalsMismatches(db), []);
  assert.equal(db.selectValues('PRAGMA foreign_key_check').length, 0);
  db.close();
});

test('JSON columns refuse anything that isn\'t JSON', async () => {
  const db = await openLibrary();
  assert.throws(() => db.exec("INSERT INTO Settings (SettingKey, SettingValue) VALUES ('posts_per_page', 'two hundred')"));
  db.exec("INSERT INTO Settings (SettingKey, SettingValue) VALUES ('posts_per_page', '200')");
  assert.throws(() => db.exec("INSERT INTO Rules (Key, Name, Conditions, Actions) VALUES ('r', 'x', '[', '[]')"));
  db.close();
});

test('keys: random ones are unique, derived ones repeat, story hashes fit in a number', async () => {
  const shape = /^[A-Za-z0-9_-]{22}$/;
  const randoms = new Set(Array.from({ length: 1000 }, randomKey));
  assert.equal(randoms.size, 1000);
  assert.ok([...randoms].every((k) => shape.test(k)));
  const feed = await keyFor.feed('https://example.com/feed.xml');
  assert.match(feed, shape);
  assert.equal(feed, await keyFor.feed('https://example.com/feed.xml'));
  assert.notEqual(feed, await keyFor.feed('https://example.com/other.xml'));
  assert.equal(await keyFor.post(feed, 'guid-1'), await keyFor.post(feed, 'guid-1'));
  assert.notEqual(await keyFor.post(feed, 'guid-1'), await keyFor.post(feed, 'guid-2'));
  // Unicode is normalized, so the same name typed two ways gives one key.
  assert.equal(await derivedKey('Café'), await derivedKey('Café'));
  const h = await storyHash('https://example.com/story');
  assert.ok(Number.isSafeInteger(h));
  assert.equal(h, await storyHash('https://example.com/story'));
});

test('plain_text keeps the words and drops the markup', () => {
  assert.equal(plainText('<p>One</p><p>two&amp;three</p>'), 'One two&three');
  assert.equal(plainText('a<br>b<script>bad()</script>c'), 'a b c');
  assert.equal(plainText('caf&#233; &#x1F600; &unknown;'), 'café 😀 &unknown;');
  assert.equal(plainText(null), null);
});

test('docs/data-model.md names only tables and columns that exist', async () => {
  const db = await openLibrary();
  const tables = new Set(db.selectValues("SELECT name FROM sqlite_schema WHERE type IN ('table', 'view')"));
  const refs = new Set([...DOC.matchAll(/`([A-Z][A-Za-z]+)\.([A-Z][A-Za-z]+)`/g)].map((m) => `${m[1]}.${m[2]}`));
  assert.ok(refs.size > 50, 'the doc refers to columns as `Table.Column`');
  const missing = [];
  for (const ref of refs) {
    const [table, column] = ref.split('.');
    if (!tables.has(table)) { missing.push(ref); continue; }
    const cols = db.selectValues('SELECT name FROM pragma_table_xinfo(?)', [table]);
    if (!cols.includes(column)) missing.push(ref);
  }
  assert.deepEqual(missing, []);
  // Every table in the schema is described in the doc.
  const undocumented = [...tables].filter((t) => !t.startsWith('sqlite') && !/^PostSearch_/.test(t) && !DOC.includes(`\`${t}\``));
  assert.deepEqual(undocumented, []);
  db.close();
});
