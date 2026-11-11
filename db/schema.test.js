// Checks db/schema.sql: it loads, its rules hold, its running totals stay exact, search
// works, and docs/data-model-v1.md only names tables and columns that exist.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openLibrary, SCHEMA, totalsMismatches, rebuildTotals } from './testing.js';
import { randomKey, derivedKey, keyFor, storyHash, feedKeyToAdd, itemKeyToFetch } from './keys.js';
import { plainText } from './plain-text.js';

const taxonomy = JSON.parse(readFileSync(new URL('./default-taxonomy.json', import.meta.url), 'utf8'));
const DOC = readFileSync(new URL('../docs/data-model-v1.md', import.meta.url), 'utf8');

/* ------------------------------------------------------------------ helpers */

const T0 = Date.UTC(2026, 0, 1);
let nextKey = 0;
const key = (prefix) => `${prefix}-${(nextKey += 1)}`;

function addFeed(db, fields = {}) {
  const f = { Key: key('feed'), FeedType: 'Blogs', Name: 'A feed', FeedURL: `https://example.com/${nextKey}/feed`, FeedFormat: 'RSS', ...fields };
  const cols = Object.keys(f);
  db.exec({ sql: `INSERT INTO Feeds (${cols}) VALUES (${cols.map(() => '?')})`, bind: Object.values(f) });
  return db.selectValue('SELECT ID FROM Feeds WHERE Key = ?', [f.Key]);
}

function addItem(db, fields = {}, body = {}) {
  const i = { Key: key('item'), Name: 'An item', PublishedAt: T0, ...fields };
  const cols = Object.keys(i);
  db.exec({ sql: `INSERT INTO Items (${cols}) VALUES (${cols.map(() => '?')})`, bind: Object.values(i) });
  const id = db.selectValue('SELECT ID FROM Items WHERE Key = ?', [i.Key]);
  const b = { ItemID: id, ExternalID: i.Key, ...body };
  const bcols = Object.keys(b);
  db.exec({ sql: `INSERT INTO ItemBodies (${bcols}) VALUES (${bcols.map(() => '?')})`, bind: Object.values(b) });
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

const search = (db, query) => db.selectValues('SELECT rowid FROM ItemSearch WHERE ItemSearch MATCH ? ORDER BY rowid', [query]);

// A small seeded random generator, so a failing run can be repeated exactly.
function random(seed) {
  let s = seed >>> 0;
  const next = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
  return { next, int: (n) => Math.floor(next() * n), pick: (list) => list[Math.floor(next() * list.length)] };
}

// Marking many items read the way the app does: totals paused, adjusted once per group.
function markManyRead(db, where, readAt) {
  db.transaction(() => {
    db.exec('INSERT INTO TotalsPaused VALUES (1)');
    db.exec(`CREATE TEMP TABLE marking AS SELECT ID, coalesce(FeedID, 0) AS f, coalesce(CategoryID, 0) AS c, ItemType AS t, IsUnread AS u,
      CAST(strftime('%s', PublishedAt / 1000, 'unixepoch', 'localtime') AS INTEGER) / 86400 AS d, 1 - InTrash AS r FROM Items WHERE ReadAt IS NULL AND (${where})`);
    db.exec(`
      UPDATE TotalsFeed SET Unread = Unread - m.n FROM (SELECT f, sum(u) AS n FROM temp.marking GROUP BY f) AS m WHERE FeedID = m.f;
      UPDATE TotalsCategory SET Unread = Unread - m.n FROM (SELECT c, sum(u) AS n FROM temp.marking GROUP BY c) AS m WHERE CategoryID = m.c;
      UPDATE TotalsType SET Unread = Unread - m.n FROM (SELECT t, sum(u) AS n FROM temp.marking GROUP BY t) AS m WHERE ItemType = m.t;
      UPDATE TotalsTag SET Unread = Unread - m.n
        FROM (SELECT it.TagID AS tag, sum(mk.u) AS n FROM temp.marking mk JOIN ItemTags it ON it.ItemID = mk.ID GROUP BY it.TagID) AS m
        WHERE TagID = m.tag;
      UPDATE TotalsDay SET Unread = Unread - m.n, Read = Read + m.r FROM (SELECT d, sum(u) AS n, sum(r) AS r FROM temp.marking GROUP BY d) AS m WHERE Day = m.d;`);
    db.exec({ sql: 'UPDATE Items SET ReadAt = ? WHERE ID IN (SELECT ID FROM temp.marking)', bind: [readAt] });
    db.exec('DROP TABLE temp.marking; DELETE FROM TotalsPaused;');
  });
}

// And unread again: muted items and items in the Trash stay out of the unread counts.
function markManyUnread(db, where) {
  db.transaction(() => {
    db.exec('INSERT INTO TotalsPaused VALUES (1)');
    db.exec(`CREATE TEMP TABLE marking AS SELECT ID, coalesce(FeedID, 0) AS f, coalesce(CategoryID, 0) AS c, ItemType AS t,
      (Mark IS NOT 'Muted' AND NOT InTrash) AS u, CAST(strftime('%s', PublishedAt / 1000, 'unixepoch', 'localtime') AS INTEGER) / 86400 AS d, 1 - InTrash AS r FROM Items WHERE ReadAt IS NOT NULL AND (${where})`);
    db.exec(`
      UPDATE TotalsFeed SET Unread = Unread + m.n FROM (SELECT f, sum(u) AS n FROM temp.marking GROUP BY f) AS m WHERE FeedID = m.f;
      UPDATE TotalsCategory SET Unread = Unread + m.n FROM (SELECT c, sum(u) AS n FROM temp.marking GROUP BY c) AS m WHERE CategoryID = m.c;
      UPDATE TotalsType SET Unread = Unread + m.n FROM (SELECT t, sum(u) AS n FROM temp.marking GROUP BY t) AS m WHERE ItemType = m.t;
      UPDATE TotalsTag SET Unread = Unread + m.n
        FROM (SELECT it.TagID AS tag, sum(mk.u) AS n FROM temp.marking mk JOIN ItemTags it ON it.ItemID = mk.ID GROUP BY it.TagID) AS m
        WHERE TagID = m.tag;
      UPDATE TotalsDay SET Unread = Unread + m.n, Read = Read - m.r FROM (SELECT d, sum(u) AS n, sum(r) AS r FROM temp.marking GROUP BY d) AS m WHERE Day = m.d;`);
    db.exec('UPDATE Items SET ReadAt = NULL WHERE ID IN (SELECT ID FROM temp.marking)');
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
      AND name NOT LIKE 'sqlite%' AND name NOT LIKE 'ItemSearch%'`);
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
  const item = addItem(db, { CategoryID: topic, FiledBy: 'You' });
  db.exec({ sql: 'DELETE FROM Categories WHERE ID = ?', bind: [net] });
  assert.equal(db.selectValue('SELECT ParentID FROM Categories WHERE ID = ?', [topic]), null);
  assert.equal(db.selectValue('SELECT CategoryID FROM Items WHERE ID = ?', [item]), topic, 'the item stays with its topic');
  db.close();
});

const FEED_TYPES = {
  Blogs: 'Article', Social: 'Post', Forums: 'Discussion', Images: 'Image', Books: 'Book', Podcasts: 'Episode', Video: 'Video',
  Calendars: 'Event', Alerts: 'Alert', Software: 'Release', Status: 'Alert', Papers: 'Paper', Collections: 'Object', Recipes: 'Recipe',
};
const itemType = (db, id) => db.selectValue('SELECT ItemType FROM Items WHERE ID = ?', [id]);

test('each of the 14 feed types gives its items their type', async () => {
  const db = await openLibrary();
  for (const [feedType, expected] of Object.entries(FEED_TYPES)) {
    const feed = addFeed(db, { FeedType: feedType });
    assert.equal(db.selectValue('SELECT ItemType FROM Feeds WHERE ID = ?', [feed]), expected, feedType);
    assert.equal(itemType(db, addItem(db, { FeedID: feed })), expected, feedType);
  }
  assert.deepEqual(totalsMismatches(db), []);
  db.close();
});

test('an item\'s type: the one you gave it, else what it holds, else its feed\'s', async () => {
  const db = await openLibrary();
  const feed = addFeed(db, { FeedType: 'Blogs' });
  const plain = addItem(db, { FeedID: feed, ItemType: 'Video' }); // arrives with a stale type
  const audio = addItem(db, { FeedID: feed, ContentType: 'Episode' });
  const mine = addItem(db, { FeedID: feed, TypeOverride: 'Recipe' });
  const byHand = addItem(db);
  assert.deepEqual([plain, audio, mine, byHand].map((id) => itemType(db, id)), ['Article', 'Episode', 'Recipe', 'Article']);
  assert.deepEqual(totalsMismatches(db), []);
  // Changing the feed's type moves only the items that follow it.
  db.exec({ sql: "UPDATE Feeds SET FeedType = 'Papers' WHERE ID = ?", bind: [feed] });
  assert.deepEqual([plain, audio, mine, byHand].map((id) => itemType(db, id)), ['Paper', 'Episode', 'Recipe', 'Article']);
  assert.deepEqual(totalsMismatches(db), []);
  // "Only new items": the items already there keep the old type as their own.
  db.exec({ sql: "UPDATE Items SET TypeOverride = 'Paper' WHERE FeedID = ? AND TypeOverride IS NULL AND ContentType IS NULL", bind: [feed] });
  db.exec({ sql: "UPDATE Feeds SET FeedType = 'Social' WHERE ID = ?", bind: [feed] });
  assert.equal(itemType(db, plain), 'Paper');
  assert.equal(itemType(db, addItem(db, { FeedID: feed })), 'Post');
  // Clearing your own type goes back to the usual one.
  db.exec({ sql: 'UPDATE Items SET TypeOverride = NULL WHERE ID IN (?, ?)', bind: [plain, mine] });
  assert.deepEqual([plain, mine].map((id) => itemType(db, id)), ['Post', 'Post']);
  db.exec({ sql: "UPDATE Items SET TypeOverride = 'Book' WHERE ID = ?", bind: [byHand] });
  assert.equal(itemType(db, byHand), 'Book');
  assert.deepEqual(totalsMismatches(db), []);
  db.close();
});

test('the Trash: lists and totals leave out what\'s in it, with a trashed feed\'s items', async () => {
  const db = await openLibrary();
  const feed = addFeed(db);
  const other = addFeed(db);
  const cat = addCategory(db, 'News', 'Category');
  const tag = addTag(db, 'Later');
  const items = Array.from({ length: 4 }, () => addItem(db, { FeedID: feed, CategoryID: cat }));
  const elsewhere = addItem(db, { FeedID: other });
  db.exec({ sql: 'INSERT INTO ItemTags (ItemID, TagID) VALUES (?, ?)', bind: [items[0], tag] });
  const unread = () => db.selectValue('SELECT count(*) FROM Items WHERE IsUnread');
  const shown = () => db.selectValues('SELECT ID FROM Items WHERE NOT InTrash ORDER BY ID');
  const feedTotal = (id) => db.selectObject('SELECT Items, Unread FROM TotalsFeed WHERE FeedID = ?', [id]);
  assert.equal(unread(), 5);

  // One item to the Trash and back.
  db.exec({ sql: 'UPDATE Items SET TrashedAt = ? WHERE ID = ?', bind: [T0, items[0]] });
  assert.deepEqual(shown(), [...items.slice(1), elsewhere]);
  assert.equal(unread(), 4, 'an unread item in the Trash isn\'t counted as unread');
  assert.deepEqual(feedTotal(feed), { Items: 3, Unread: 3 });
  assert.equal(db.selectValue('SELECT Items FROM TotalsTag WHERE TagID = ?', [tag]), 0);
  assert.deepEqual(totalsMismatches(db), []);
  db.exec({ sql: 'UPDATE Items SET TrashedAt = NULL WHERE ID = ?', bind: [items[0]] });
  assert.deepEqual(feedTotal(feed), { Items: 4, Unread: 4 });

  // A feed to the Trash takes its items with it, and restoring it brings them back,
  // including one that arrived while it was there.
  db.exec({ sql: 'UPDATE Items SET TrashedAt = ? WHERE ID = ?', bind: [T0, items[1]] }); // already in the Trash on its own
  db.exec({ sql: 'UPDATE Feeds SET TrashedAt = ? WHERE ID = ?', bind: [T0, feed] });
  assert.deepEqual(shown(), [elsewhere]);
  assert.deepEqual(feedTotal(feed), { Items: 0, Unread: 0 });
  assert.deepEqual(totalsMismatches(db), []);
  const late = addItem(db, { FeedID: feed });
  assert.equal(db.selectValue('SELECT InTrash FROM Items WHERE ID = ?', [late]), 1);
  assert.deepEqual(totalsMismatches(db), []);
  // Moving an item to a feed outside the Trash brings it out.
  db.exec({ sql: 'UPDATE Items SET FeedID = ? WHERE ID = ?', bind: [other, items[3]] });
  assert.deepEqual(shown(), [items[3], elsewhere]);
  assert.deepEqual(totalsMismatches(db), []);
  db.exec({ sql: 'UPDATE Feeds SET TrashedAt = NULL WHERE ID = ?', bind: [feed] });
  assert.deepEqual(shown(), [items[0], items[2], items[3], elsewhere, late], 'the item trashed on its own stays there');
  assert.deepEqual(totalsMismatches(db), []);

  // Totals rebuilt from scratch (a snapshot or import) skip what's in the Trash, so a tag
  // whose only item is there has no total until the item comes back.
  db.exec({ sql: 'UPDATE Items SET TrashedAt = ? WHERE ID = ?', bind: [T0, items[0]] });
  rebuildTotals(db);
  assert.equal(db.selectValue('SELECT count(*) FROM TotalsTag WHERE TagID = ?', [tag]), 0);
  db.exec({ sql: 'UPDATE Items SET TrashedAt = NULL WHERE ID = ?', bind: [items[0]] });
  assert.deepEqual(totalsMismatches(db), []);

  // Emptying the Trash deletes for good.
  db.exec({ sql: 'UPDATE Items SET TrashedAt = ? WHERE ID = ?', bind: [T0, items[0]] });
  db.exec('DELETE FROM Items WHERE InTrash');
  assert.deepEqual(db.selectValues('SELECT ID FROM Items ORDER BY ID'), [items[2], items[3], elsewhere, late]);
  assert.equal(db.selectValue('SELECT count(*) FROM ItemTags'), 0);
  assert.deepEqual(totalsMismatches(db), []);
  db.close();
});

test('lists use the indexes made for them, which leave out the Trash', async () => {
  const db = await openLibrary();
  const plan = (sql) => db.selectObjects(`EXPLAIN QUERY PLAN ${sql}`).map((r) => r.detail).join('; ');
  const expect = {
    ItemsPublished: 'SELECT ID FROM Items WHERE NOT InTrash ORDER BY PublishedAt DESC LIMIT 200',
    ItemsUnread: 'SELECT ID FROM Items WHERE IsUnread ORDER BY PublishedAt DESC LIMIT 200',
    ItemsFeedUnread: 'SELECT ID FROM Items WHERE FeedID = 1 AND IsUnread ORDER BY PublishedAt DESC LIMIT 200',
    ItemsCategoryUnread: 'SELECT ID FROM Items WHERE CategoryID = 1 AND IsUnread ORDER BY PublishedAt DESC LIMIT 200',
    ItemsType: "SELECT ID FROM Items WHERE ItemType = 'Video' AND NOT InTrash ORDER BY PublishedAt DESC LIMIT 200",
    ItemsTypeUnread: "SELECT ID FROM Items WHERE ItemType = 'Video' AND IsUnread ORDER BY PublishedAt DESC LIMIT 200",
    ItemsFavorites: 'SELECT ID FROM Items WHERE FavoritedAt IS NOT NULL AND NOT InTrash ORDER BY PublishedAt DESC LIMIT 200',
    ItemsSaved: 'SELECT ID FROM Items WHERE SavedAt IS NOT NULL AND NOT InTrash ORDER BY PublishedAt DESC LIMIT 200',
    ItemsHalfFinished: 'SELECT ID FROM Items WHERE PlaybackPosition > 0 AND NOT InTrash ORDER BY PublishedAt DESC LIMIT 200',
    ItemsTrash: 'SELECT ID FROM Items WHERE TrashedAt IS NOT NULL ORDER BY TrashedAt DESC LIMIT 200',
  };
  for (const [index, sql] of Object.entries(expect)) assert.match(plan(sql), new RegExp(`USING (COVERING )?INDEX ${index}\\b`), index);
  db.close();
});

test('read, favorite, saved and unread follow their timestamps; muted items don\'t count as unread', async () => {
  const db = await openLibrary();
  const id = addItem(db);
  const row = () => db.selectObject('SELECT IsRead, IsFavorite, IsSaved, IsUnread FROM Items WHERE ID = ?', [id]);
  assert.deepEqual(row(), { IsRead: 0, IsFavorite: 0, IsSaved: 0, IsUnread: 1 });
  db.exec({ sql: "UPDATE Items SET Mark = 'Muted' WHERE ID = ?", bind: [id] });
  assert.equal(row().IsUnread, 0);
  db.exec({ sql: 'UPDATE Items SET Mark = NULL, FavoritedAt = 1, SavedAt = 2 WHERE ID = ?', bind: [id] });
  assert.deepEqual(row(), { IsRead: 0, IsFavorite: 1, IsSaved: 1, IsUnread: 1 });
  db.exec({ sql: 'UPDATE Items SET ReadAt = 3 WHERE ID = ?', bind: [id] });
  assert.deepEqual(row(), { IsRead: 1, IsFavorite: 1, IsSaved: 1, IsUnread: 0 });
  assert.deepEqual(totalsMismatches(db), []);
  db.close();
});

test('running totals stay exact through 3,000 random changes, single and bulk, in and out of the Trash', async () => {
  const db = await openLibrary();
  const rand = random(20261023);
  const cats = [addCategory(db, 'A', 'Category'), addCategory(db, 'B', 'Category')];
  cats.push(addCategory(db, 'A1', 'Subcategory', cats[0]), addCategory(db, 'B1', 'Subcategory', cats[1]));
  const tags = [addTag(db, 'News'), addTag(db, 'How-To'), addTag(db, 'Opinion')];
  const feeds = [addFeed(db), addFeed(db, { FeedType: 'Podcasts' }), addFeed(db, { FeedType: 'Forums' })];
  const types = Object.keys(FEED_TYPES);
  const ids = () => db.selectValues('SELECT ID FROM Items');
  const steps = new Set();
  const step = (label, fn) => {
    steps.add(label);
    fn();
    const problems = totalsMismatches(db);
    assert.deepEqual(problems, [], `after ${label}`);
  };
  for (let i = 0; i < 3000; i += 1) {
    const roll = rand.int(120);
    const items = ids();
    if (roll < 30 || items.length < 5) {
      step('adding an item', () => addItem(db, {
        FeedID: rand.next() < 0.9 && feeds.length ? rand.pick(feeds) : null,
        CategoryID: rand.next() < 0.7 && cats.length ? rand.pick(cats) : null,
        PublishedAt: T0 + rand.int(400) * 86_400_000,
        ReadAt: rand.next() < 0.3 ? T0 : null,
        TrackersRemoved: rand.int(3),
        ContentType: rand.next() < 0.1 ? rand.pick(['Episode', 'Video', 'Event']) : null,
        TrashedAt: rand.next() < 0.05 ? T0 : null,
      }));
    } else if (roll < 45) {
      const p = rand.pick(items);
      step('reading or unreading', () => db.exec({ sql: 'UPDATE Items SET ReadAt = ? WHERE ID = ?', bind: [rand.next() < 0.5 ? null : T0, p] }));
    } else if (roll < 50) {
      step('muting or unmuting', () => db.exec({ sql: 'UPDATE Items SET Mark = ? WHERE ID = ?', bind: [rand.pick([null, 'Muted', 'Watched']), rand.pick(items)] }));
    } else if (roll < 58) {
      step('refiling', () => db.exec({ sql: 'UPDATE Items SET CategoryID = ?, FiledBy = ? WHERE ID = ?', bind: [rand.next() < 0.2 || !cats.length ? null : rand.pick(cats), 'You', rand.pick(items)] }));
    } else if (roll < 60) {
      step('refiling and reading in one change', () => db.exec({ sql: 'UPDATE Items SET CategoryID = ?, ReadAt = ?, Mark = NULL WHERE ID = ?', bind: [cats.length ? rand.pick(cats) : null, rand.next() < 0.5 ? null : T0, rand.pick(items)] }));
    } else if (roll < 70 && tags.length) {
      step('tagging', () => db.exec({ sql: 'INSERT OR IGNORE INTO ItemTags (ItemID, TagID) VALUES (?, ?)', bind: [rand.pick(items), rand.pick(tags)] }));
    } else if (roll < 75) {
      step('untagging', () => db.exec({ sql: `DELETE FROM ItemTags WHERE (ItemID, TagID) IN
        (SELECT ItemID, TagID FROM ItemTags LIMIT 1 OFFSET ?)`, bind: [rand.int(5)] }));
    } else if (roll < 82) {
      step('deleting an item', () => db.exec({ sql: 'DELETE FROM Items WHERE ID = ?', bind: [rand.pick(items)] }));
    } else if (roll < 85 && feeds.length) {
      step('changing a feed\'s type', () => db.exec({ sql: 'UPDATE Feeds SET FeedType = ? WHERE ID = ?', bind: [rand.pick(types), rand.pick(feeds)] }));
    } else if (roll < 88) {
      step('removing trackers later', () => db.exec({ sql: 'UPDATE Items SET TrackersRemoved = TrackersRemoved + 1 WHERE ID = ?', bind: [rand.pick(items)] }));
    } else if (roll < 89 && feeds.length > 1) {
      const f = feeds.splice(rand.int(feeds.length), 1)[0];
      step('deleting a feed, keeping its items', () => db.exec({ sql: 'DELETE FROM Feeds WHERE ID = ?', bind: [f] }));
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
    } else if (roll < 100) {
      step('publishing date corrected', () => db.exec({ sql: 'UPDATE Items SET PublishedAt = PublishedAt + 40 * 86400000 WHERE ID = ?', bind: [rand.pick(items)] }));
    } else if (roll < 106) {
      step('an item to the Trash or back', () => db.exec({ sql: 'UPDATE Items SET TrashedAt = ? WHERE ID = ?', bind: [rand.next() < 0.6 ? T0 : null, rand.pick(items)] }));
    } else if (roll < 108 && feeds.length) {
      step('a feed to the Trash or back', () => db.exec({ sql: 'UPDATE Feeds SET TrashedAt = ? WHERE ID = ?', bind: [rand.next() < 0.5 ? T0 : null, rand.pick(feeds)] }));
    } else if (roll < 109) {
      step('emptying the Trash', () => db.exec('DELETE FROM Items WHERE InTrash'));
    } else if (roll < 113) {
      step('giving an item its own type', () => db.exec({ sql: 'UPDATE Items SET TypeOverride = ? WHERE ID = ?', bind: [rand.next() < 0.3 ? null : rand.pick(Object.values(FEED_TYPES)), rand.pick(items)] }));
    } else if (roll < 115 && feeds.length) {
      step('moving an item to another feed', () => db.exec({ sql: 'UPDATE Items SET FeedID = ? WHERE ID = ?', bind: [rand.pick(feeds), rand.pick(items)] }));
    } else if (roll < 117) {
      step('reading and trashing in one change', () => db.exec({ sql: 'UPDATE Items SET ReadAt = ?, TrashedAt = ?, CategoryID = ? WHERE ID = ?', bind: [rand.next() < 0.5 ? null : T0, rand.next() < 0.5 ? null : T0, cats.length ? rand.pick(cats) : null, rand.pick(items)] }));
    } else {
      step('marking a feed unread in bulk', () => markManyUnread(db, `FeedID = ${rand.pick(feeds)}`));
    }
  }
  assert.ok(db.selectValue('SELECT count(*) FROM Items') > 100);
  assert.ok(steps.size >= 20, `every kind of change ran: ${[...steps]}`);
  db.close();
});

test('search ignores accents and HTML, can be limited to titles, and follows every change', async () => {
  const db = await openLibrary();
  const a = addItem(db, { Name: 'Café opening hours' }, { Content: '<p class="lead">A new <b>espresso</b>&nbsp;bar near the crème brûlée shop</p>' });
  const b = addItem(db, { Name: 'Weekly roundup' }, { Summary: 'Mentions a cafe', Content: '<p>Short</p>' });
  assert.deepEqual(search(db, 'cafe'), [a, b]);
  assert.deepEqual(search(db, 'Name: cafe'), [a], 'titles only');
  assert.deepEqual(search(db, 'creme'), [a]);
  assert.deepEqual(search(db, '"espresso bar"'), [a], 'phrases');
  assert.deepEqual(search(db, 'espr*'), [a], 'prefixes');
  assert.deepEqual(search(db, 'cafe NOT roundup'), [a], 'excluded words');
  assert.deepEqual(search(db, 'lead'), [], 'HTML attributes are not words');
  assert.deepEqual(search(db, 'nbsp'), [], 'entities are decoded, not indexed');
  db.exec({ sql: "UPDATE ItemBodies SET FullContent = '<p>The whole article about a typewriter</p>' WHERE ItemID = ?", bind: [b] });
  assert.deepEqual(search(db, 'typewriter'), [b], 'the whole article, once fetched');
  assert.deepEqual(search(db, 'short'), [], 'replaces the feed\'s shorter text');
  db.exec({ sql: "UPDATE Items SET Name = 'Renamed by hand' WHERE ID = ?", bind: [b] });
  assert.deepEqual(search(db, 'renamed'), [b]);
  assert.deepEqual(search(db, 'roundup'), []);
  db.exec({ sql: 'DELETE FROM Items WHERE ID = ?', bind: [a] });
  assert.deepEqual(search(db, 'cafe'), [b]);
  assert.deepEqual(search(db, 'espresso'), []);
  db.close();
});

test('search covers episode transcripts once fetched', async () => {
  const db = await openLibrary();
  const ep = addItem(db, { Name: 'Episode 12', ContentType: 'Episode' }, { Summary: 'Show notes', TranscriptURL: 'https://example.com/12.vtt' });
  assert.deepEqual(search(db, 'sourdough'), []);
  db.exec({ sql: "UPDATE ItemBodies SET Transcript = 'Today we talk about sourdough starters' WHERE ItemID = ?", bind: [ep] });
  assert.deepEqual(search(db, 'sourdough'), [ep]);
  assert.deepEqual(search(db, 'Transcript: starters'), [ep], 'transcripts only');
  assert.deepEqual(search(db, 'notes'), [ep], 'the rest is still there');
  db.close();
});

test('titles you track: search, tags, a rating from 1 to 10, and a followed feed that goes leaves the title', async () => {
  const db = await openLibrary();
  const feed = addFeed(db, { FeedType: 'Podcasts' });
  const cat = addCategory(db, 'Comedy', 'Category');
  const tag = addTag(db, 'Rewatch');
  db.exec({ sql: `INSERT INTO Titles (Key, Section, TitleKind, Name, Creator, ReleaseDate, Description, Source, SourceID, Status, Rating, CategoryID, FeedID)
    VALUES (?, 'Podcasts', 'Podcast', 'Café Stories', 'Zoë Ames', '2021', 'Stories told over coffee', 'Podcast Index', '920666', 'In progress', 9, ?, ?)`,
  bind: [await keyFor.title('Podcast Index', '920666'), cat, feed] });
  const title = db.selectValue('SELECT ID FROM Titles');
  const find = (q) => db.selectValues('SELECT rowid FROM TitleSearch WHERE TitleSearch MATCH ?', [q]);
  assert.deepEqual(find('cafe'), [title]);
  assert.deepEqual(find('zoe'), [title], 'creators too, ignoring accents');
  db.exec({ sql: "UPDATE Titles SET Name = 'Tea Stories' WHERE ID = ?", bind: [title] });
  assert.deepEqual(find('cafe'), []);
  assert.deepEqual(find('tea'), [title]);
  assert.throws(() => db.exec('UPDATE Titles SET Rating = 11'), /CHECK/);
  assert.throws(() => db.exec("UPDATE Titles SET Details = 'not json'"), /CHECK/);
  db.exec({ sql: 'INSERT INTO TitleTags (TitleID, TagID) VALUES (?, ?)', bind: [title, tag] });
  db.exec({ sql: 'DELETE FROM Feeds WHERE ID = ?', bind: [feed] });
  db.exec({ sql: 'DELETE FROM Categories WHERE ID = ?', bind: [cat] });
  assert.deepEqual(db.selectObject('SELECT FeedID, CategoryID, Rating FROM Titles'), { FeedID: null, CategoryID: null, Rating: 9 });
  db.exec({ sql: 'DELETE FROM Titles WHERE ID = ?', bind: [title] });
  assert.equal(db.selectValue('SELECT count(*) FROM TitleTags'), 0);
  assert.deepEqual(find('tea'), []);
  db.close();
});

test('deleting an item takes its parts with it; deleting a feed or category never loses an item', async () => {
  const db = await openLibrary();
  const feed = addFeed(db);
  const cat = addCategory(db, 'News', 'Category');
  const tag = addTag(db, 'To-Do');
  const item = addItem(db, { FeedID: feed, CategoryID: cat, ItemType: 'Article' }, { Notes: '<p>mine</p>' });
  db.exec({ sql: 'INSERT INTO ItemTags (ItemID, TagID) VALUES (?, ?)', bind: [item, tag] });
  db.exec({ sql: 'INSERT INTO EventDates (ItemID, StartTime) VALUES (?, ?)', bind: [item, T0] });
  db.exec({ sql: "INSERT INTO OfflineItems (ItemID, Kind, Reason) VALUES (?, 'Text', 'You')", bind: [item] });
  db.exec({ sql: "INSERT INTO UpNext (ItemID, Position) VALUES (?, 'a')", bind: [item] });
  const feedTag = addTag(db, 'Daily');
  db.exec({ sql: 'INSERT INTO FeedTags (FeedID, TagID) VALUES (?, ?)', bind: [feed, feedTag] });

  db.exec({ sql: 'DELETE FROM Categories WHERE ID = ?', bind: [cat] });
  db.exec({ sql: 'DELETE FROM Feeds WHERE ID = ?', bind: [feed] });
  const kept = db.selectObject('SELECT FeedID, CategoryID, ItemType FROM Items WHERE ID = ?', [item]);
  assert.deepEqual(kept, { FeedID: null, CategoryID: null, ItemType: 'Article' });
  assert.equal(db.selectValue('SELECT count(*) FROM FeedTags'), 0);
  assert.deepEqual(totalsMismatches(db), []);

  db.exec({ sql: 'DELETE FROM Items WHERE ID = ?', bind: [item] });
  for (const table of ['ItemBodies', 'ItemTags', 'EventDates', 'OfflineItems', 'UpNext']) {
    assert.equal(db.selectValue(`SELECT count(*) FROM ${table}`), 0, table);
  }
  assert.deepEqual(totalsMismatches(db), []);
  assert.equal(db.selectValues('PRAGMA foreign_key_check').length, 0);
  db.close();
});

test('JSON columns refuse anything that isn\'t JSON', async () => {
  const db = await openLibrary();
  assert.throws(() => db.exec("INSERT INTO Settings (SettingKey, SettingValue) VALUES ('items_per_page', 'two hundred')"));
  db.exec("INSERT INTO Settings (SettingKey, SettingValue) VALUES ('items_per_page', '200')");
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
  assert.equal(await keyFor.item(feed, 'guid-1'), await keyFor.item(feed, 'guid-1'));
  assert.notEqual(await keyFor.item(feed, 'guid-1'), await keyFor.item(feed, 'guid-2'));
  // Unicode is normalized, so the same name typed two ways gives one key.
  assert.equal(await derivedKey('Café'), await derivedKey('Café'));
  const h = await storyHash('https://example.com/story');
  assert.ok(Number.isSafeInteger(h));
  assert.equal(h, await storyHash('https://example.com/story'));
});

test('keys after a delete: a feed comes back under the next key, and an item only when its delete is forgiven', async () => {
  const deleted = new Map(); // key -> delete stamp, as SyncClock keeps them
  const stampOf = (k) => deleted.get(k) ?? null;
  const url = 'https://example.com/feed.xml';
  const first = await keyFor.feed(url);
  assert.equal(await feedKeyToAdd(url, stampOf), first);
  deleted.set(first, '0001');
  const second = await feedKeyToAdd(url, stampOf);
  assert.equal(second, await keyFor.next(first), 'every device finds the same next key');
  assert.notEqual(second, first);

  const item = await keyFor.item(second, 'guid-1');
  assert.equal(await itemKeyToFetch(second, 'guid-1', null, stampOf), item, 'never deleted: its own key');
  deleted.set(item, '0005');
  assert.equal(await itemKeyToFetch(second, 'guid-1', null, stampOf), null, 'deleted items stay deleted');
  assert.equal(await itemKeyToFetch(second, 'guid-1', '0003', stampOf), null, 'a delete after the resubscribe holds');
  const back = await itemKeyToFetch(second, 'guid-1', '0009', stampOf);
  assert.equal(back, await keyFor.next(item), 'forgiven: back under the next key');
  deleted.set(back, '0012'); // deleted again after coming back
  assert.equal(await itemKeyToFetch(second, 'guid-1', '0009', stampOf), null);
  assert.equal(await itemKeyToFetch(second, 'guid-1', '0020', stampOf), await keyFor.next(back), 'the next resubscribe forgives that too');
  assert.match(await keyFor.title('TMDB', 'movie/603'), /^[A-Za-z0-9_-]{22}$/);
});

test('plain_text keeps the words and drops the markup', () => {
  assert.equal(plainText('<p>One</p><p>two&amp;three</p>'), 'One two&three');
  assert.equal(plainText('a<br>b<script>bad()</script>c'), 'a b c');
  assert.equal(plainText('caf&#233; &#x1F600; &unknown;'), 'café 😀 &unknown;');
  assert.equal(plainText(null), null);
});

test('docs/data-model-v1.md names only tables and columns that exist', async () => {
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
  const undocumented = [...tables].filter((t) => !t.startsWith('sqlite') && !/^(Item|Title)Search_/.test(t) && !DOC.includes(`\`${t}\``));
  assert.deepEqual(undocumented, []);
  db.close();
});
