// Measures the schema at the size the Requirements set: 1,000 feeds and 100,000 items.
//   npm run measure:db                     (about a minute)
//   UNREAD=0.02 npm run measure:db         (a library where most items have been read)
//   LEAN=1 npm run measure:db              (without the per-feed, -category and -type unread indexes)
//   npm run measure:db -- --json           (prints the results as JSON too)
//
// Builds a realistic library in memory with SQLite's WebAssembly build (the one the app
// uses), then times the lists, counts, searches and changes the app depends on.

import { openLibrary, totalsMismatches, rebuildTotals } from './testing.js';
import { buildLibrary, VOCAB, words, body, NOW } from './sample-library.js';

const ITEMS = Number(process.env.ITEMS || 100_000);
const UNREAD = Number(process.env.UNREAD || 0.3);
const LEAN = Boolean(process.env.LEAN);
const FEEDS = 1_000;
const RUNS = 7;
const DAY = 86_400_000;

/* ------------------------------------------------------------------ timing */

const median = (xs) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
function time(fn, runs = RUNS) {
  const times = [];
  let value;
  for (let r = 0; r < runs; r += 1) { const t = performance.now(); value = fn(); times.push(performance.now() - t); }
  return { ms: median(times), value };
}

// A category's whole branch, newest first: one index scan per category, subcategory and
// topic, merged in date order, so it stops after 200 rows however big the branch is.
function branchQuery(ids, unread) {
  return ids.map((id) => `SELECT ID, Name, PublishedAt FROM Items WHERE CategoryID = ${id} AND ${unread ? 'IsUnread' : 'NOT InTrash'}`)
    .join('\nUNION ALL\n') + '\nORDER BY PublishedAt DESC LIMIT 200';
}

function main() {
  return openLibrary().then((db) => {
    const results = [];
    const row = (group, label, ms, extra = '') => { results.push({ group, label, ms: Math.round(ms * 100) / 100, extra }); };

    if (LEAN) db.exec('DROP INDEX ItemsFeedUnread; DROP INDEX ItemsCategoryUnread; DROP INDEX ItemsTypeUnread;');
    console.log(`${ITEMS.toLocaleString()} items, ${Math.round(UNREAD * 100)}% unread${LEAN ? ', lean indexes' : ''}`);
    // Building with every trigger live: the cost of new items arriving.
    const built = buildLibrary(db, { items: ITEMS, feeds: FEEDS, unread: UNREAD });
    const items = db.selectValue('SELECT count(*) FROM Items');
    row('Adding items', `${items.toLocaleString()} items with text, search and totals, one transaction`, built.ms, `${Math.round(items / (built.ms / 1000)).toLocaleString()} items a second`);
    if (totalsMismatches(db).length) throw new Error('Totals drifted while building');

    const pageSize = db.selectValue('PRAGMA page_size');
    const mb = (pages) => `${(pages * pageSize / 1e6).toFixed(1)} MB`;
    const size = db.selectValue('PRAGMA page_count');
    let dbstat = null;
    try { dbstat = db.selectObjects("SELECT name, sum(pgsize) AS bytes FROM dbstat GROUP BY name ORDER BY bytes DESC"); } catch { /* dbstat not built in */ }

    const big = built.cats.reduce((a, b) => (a.subs.length >= b.subs.length ? a : b));
    const branch = [big.id, ...big.subs.flatMap((s) => [s.id, ...s.topics])];
    const sub = big.subs[0].id;
    const busyFeed = db.selectValue('SELECT FeedID FROM TotalsFeed ORDER BY Items DESC LIMIT 1');
    const quietFeed = db.selectValue('SELECT FeedID FROM TotalsFeed WHERE Items BETWEEN 20 AND 60 LIMIT 1')
      ?? db.selectValue('SELECT FeedID FROM TotalsFeed ORDER BY Items LIMIT 1'); // small test libraries

    const lists = [
      ['Unread, newest first', 'SELECT ID, Name, PublishedAt FROM Items WHERE IsUnread ORDER BY PublishedAt DESC LIMIT 200'],
      ['All items, newest first', 'SELECT ID, Name, PublishedAt FROM Items WHERE NOT InTrash ORDER BY PublishedAt DESC LIMIT 200'],
      ['All items, page 50 of 200', 'SELECT ID, Name, PublishedAt FROM Items WHERE NOT InTrash ORDER BY PublishedAt DESC LIMIT 200 OFFSET 9800'],
      ['Busiest feed, unread', `SELECT ID, Name, PublishedAt FROM Items WHERE FeedID = ${busyFeed} AND IsUnread ORDER BY PublishedAt DESC LIMIT 200`],
      ['A quiet feed, all', `SELECT ID, Name, PublishedAt FROM Items WHERE FeedID = ${quietFeed} AND NOT InTrash ORDER BY PublishedAt DESC LIMIT 200`],
      ['One subcategory, unread', `SELECT ID, Name, PublishedAt FROM Items WHERE CategoryID = ${sub} AND IsUnread ORDER BY PublishedAt DESC LIMIT 200`],
      [`Biggest category's branch (${branch.length} levels), all`, branchQuery(branch, false)],
      [`Biggest category's branch, unread`, branchQuery(branch, true)],
      ['Same branch with IN (...) instead, unread', `SELECT ID, Name, PublishedAt FROM Items WHERE CategoryID IN (${branch}) AND IsUnread ORDER BY PublishedAt DESC LIMIT 200`],
      ['Videos, unread', "SELECT ID, Name, PublishedAt FROM Items WHERE ItemType = 'Video' AND IsUnread ORDER BY PublishedAt DESC LIMIT 200"],
      ['Releases, all', "SELECT ID, Name, PublishedAt FROM Items WHERE ItemType = 'Release' AND NOT InTrash ORDER BY PublishedAt DESC LIMIT 200"],
      ['One tag', 'SELECT p.ID, p.Name, p.PublishedAt FROM ItemTags t JOIN Items p ON p.ID = t.ItemID WHERE t.TagID = 1 AND NOT p.InTrash ORDER BY p.PublishedAt DESC LIMIT 200'],
      ['Favorites', 'SELECT ID, Name, PublishedAt FROM Items WHERE FavoritedAt IS NOT NULL AND NOT InTrash ORDER BY PublishedAt DESC LIMIT 200'],
      ['Saved (later)', 'SELECT ID, Name, PublishedAt FROM Items WHERE SavedAt IS NOT NULL AND NOT InTrash ORDER BY PublishedAt DESC LIMIT 200'],
      ['Half finished', 'SELECT ID, Name, PublishedAt FROM Items WHERE PlaybackPosition > 0 AND NOT InTrash ORDER BY PublishedAt DESC LIMIT 200'],
      ['Today', `SELECT ID, Name, PublishedAt FROM Items WHERE PublishedAt >= ${NOW - DAY} AND NOT InTrash ORDER BY PublishedAt DESC LIMIT 200`],
      ['Uncategorized, unread', 'SELECT ID, Name, PublishedAt FROM Items WHERE CategoryID IS NULL AND IsUnread ORDER BY PublishedAt DESC LIMIT 200'],
      ['Has notes', 'SELECT ID, Name, PublishedAt FROM Items WHERE ID IN (SELECT ItemID FROM ItemBodies WHERE Notes IS NOT NULL) AND NOT InTrash ORDER BY PublishedAt DESC LIMIT 200'],
      ['The Trash, newest first', 'SELECT ID, Name, TrashedAt FROM Items WHERE TrashedAt IS NOT NULL ORDER BY TrashedAt DESC LIMIT 200'],
      ['Upcoming events, by start time', `SELECT p.ID, p.Name, d.StartTime FROM EventDates d JOIN Items p ON p.ID = d.ItemID
        WHERE d.StartTime >= ${NOW} AND d.StartTime < ${NOW + 365 * DAY} AND NOT p.InTrash ORDER BY d.StartTime LIMIT 200`],
      ['Unread with duplicate stories collapsed', `SELECT p.ID, p.Name, p.PublishedAt FROM Items p WHERE p.IsUnread
        AND NOT EXISTS (SELECT 1 FROM Items d WHERE d.StoryHash = p.StoryHash AND d.IsUnread
          AND (d.PublishedAt < p.PublishedAt OR (d.PublishedAt = p.PublishedAt AND d.ID < p.ID)))
        ORDER BY p.PublishedAt DESC LIMIT 200`],
      ['A page of the list with its summaries and images', `SELECT p.ID, p.Name, b.Summary, b.ImageURL FROM Items p JOIN ItemBodies b ON b.ItemID = p.ID
        WHERE p.IsUnread ORDER BY p.PublishedAt DESC LIMIT 200`],
    ];
    for (const [label, sql] of lists) { const t = time(() => db.selectArrays(sql)); row('Lists of 200', label, t.ms, `${t.value.length} rows`); }

    const sidebar = [
      ['Unread by category, each branch added up', `SELECT coalesce(c3.ID, c2.ID, c.ID) AS top, sum(t.Unread) FROM TotalsCategory t
        LEFT JOIN Categories c ON c.ID = t.CategoryID LEFT JOIN Categories c2 ON c2.ID = c.ParentID LEFT JOIN Categories c3 ON c3.ID = c2.ParentID GROUP BY top`],
      ['Unread by feed', 'SELECT FeedID, Unread FROM TotalsFeed'],
      ['Unread by type and tag', 'SELECT ItemType, Unread FROM TotalsType UNION ALL SELECT TagID, Unread FROM TotalsTag'],
      ['Favorites, saved, half-finished counts', 'SELECT (SELECT count(*) FROM Items WHERE FavoritedAt IS NOT NULL AND NOT InTrash), (SELECT count(*) FROM Items WHERE SavedAt IS NOT NULL AND NOT InTrash), (SELECT count(*) FROM Items WHERE PlaybackPosition > 0 AND NOT InTrash)'],
      ['Quiet feeds: newest item per feed', 'SELECT f.ID, (SELECT max(PublishedAt) FROM Items WHERE FeedID = f.ID) FROM Feeds f'],
      ['What the Trash holds', 'SELECT count(*), (SELECT count(*) FROM Feeds WHERE TrashedAt IS NOT NULL) FROM Items WHERE TrashedAt IS NOT NULL'],
    ];
    for (const [label, sql] of sidebar) row('Sidebar and counts', label, time(() => db.selectArrays(sql)).ms);

    const dashboard = [
      ['Items published per day, last 30 days', `SELECT PublishedAt / ${DAY}, count(*) FROM Items WHERE PublishedAt >= ${NOW - 30 * DAY} GROUP BY 1`],
      ['Items read per day, last 30 days', `SELECT ReadAt / ${DAY}, count(*) FROM Items WHERE ReadAt >= ${NOW - 30 * DAY} GROUP BY 1`],
      ['Items per month, all time', 'SELECT Month, Items FROM TotalsMonth ORDER BY Month'],
      ['Weekday and hour heatmap, last 90 days', `SELECT strftime('%w %H', PublishedAt / 1000, 'unixepoch'), count(*) FROM Items WHERE PublishedAt >= ${NOW - 90 * DAY} GROUP BY 1`],
      ['Frequent authors, last 90 days', `SELECT AuthorName, count(*) AS n FROM Items WHERE PublishedAt >= ${NOW - 90 * DAY} GROUP BY 1 ORDER BY n DESC LIMIT 10`],
      ['Frequent authors, all time', 'SELECT AuthorName, count(*) AS n FROM Items GROUP BY 1 ORDER BY n DESC LIMIT 10'],
    ];
    for (const [label, sql] of dashboard) row('Dashboard (runs in the background)', label, time(() => db.selectArrays(sql), 3).ms);

    const common = VOCAB[2]; // in nearly every item
    const searches = [['A word in 10% of items', 'podcast'], ['Ignoring accents', 'zurich'], ['A phrase', '"open source"'],
      ['Excluding a word', 'garden NOT recipe'], ['A prefix', 'secu*'], ['Titles only', 'Name: election'],
      ['A word in nearly every item (worst case)', common]];
    for (const [label, q] of searches) {
      const matches = db.selectValue('SELECT count(*) FROM ItemSearch WHERE ItemSearch MATCH ?', [q]).toLocaleString();
      const best = time(() => db.selectArrays('SELECT p.ID, p.Name FROM ItemSearch s JOIN Items p ON p.ID = s.rowid WHERE ItemSearch MATCH ? AND NOT p.InTrash ORDER BY bm25(ItemSearch) LIMIT 200', [q]));
      row('Searches, best matches first (200)', label, best.ms, `${matches} matches`);
      const newest = time(() => db.selectArrays(`SELECT ID, Name, PublishedAt FROM Items
        WHERE ID IN (SELECT rowid FROM ItemSearch WHERE ItemSearch MATCH ?) AND NOT InTrash ORDER BY PublishedAt DESC LIMIT 200`, [q]));
      row('Searches, newest first like every list (200)', label, newest.ms, `${matches} matches`);
    }

    // Changes. Each runs in a transaction that is rolled back, so they don't add up.
    const change = (label, fn) => {
      const times = [];
      for (let r = 0; r < 3; r += 1) {
        db.exec('BEGIN');
        const t = performance.now();
        fn();
        times.push(performance.now() - t);
        if (r === 0 && totalsMismatches(db).length) throw new Error(`Totals wrong after: ${label}`);
        db.exec('ROLLBACK');
      }
      row('Changes', label, median(times));
    };
    change('Mark one item read', () => db.exec('UPDATE Items SET ReadAt = 1 WHERE ID = (SELECT ID FROM Items WHERE IsUnread LIMIT 1)'));
    change('File one item under another topic', () => db.exec(`UPDATE Items SET CategoryID = ${sub} WHERE ID = 500`));
    // Marking many items read or unread the way the app will: totals paused, then each
    // affected feed, category, type and tag adjusted once (d = change in its unread count).
    const bulk = (where, read) => {
      db.exec('INSERT INTO TotalsPaused VALUES (1)');
      db.exec(`CREATE TEMP TABLE marking AS SELECT ID, coalesce(FeedID, 0) AS f, coalesce(CategoryID, 0) AS c, ItemType AS t,
        ${read ? '-IsUnread' : "(Mark IS NOT 'Muted' AND NOT InTrash)"} AS d, CAST(strftime('%s', PublishedAt / 1000, 'unixepoch', 'localtime') AS INTEGER) / 86400 AS day, ${read ? 1 : -1} * (1 - InTrash) AS r
        FROM Items WHERE ${read ? 'ReadAt IS NULL' : 'ReadAt IS NOT NULL'} AND (${where})`);
      db.exec(`
        UPDATE TotalsFeed SET Unread = Unread + m.n FROM (SELECT f, sum(d) AS n FROM temp.marking GROUP BY f) AS m WHERE FeedID = m.f;
        UPDATE TotalsCategory SET Unread = Unread + m.n FROM (SELECT c, sum(d) AS n FROM temp.marking GROUP BY c) AS m WHERE CategoryID = m.c;
        UPDATE TotalsType SET Unread = Unread + m.n FROM (SELECT t, sum(d) AS n FROM temp.marking GROUP BY t) AS m WHERE ItemType = m.t;
        UPDATE TotalsTag SET Unread = Unread + m.n
          FROM (SELECT pt.TagID AS tag, sum(mk.d) AS n FROM temp.marking mk JOIN ItemTags pt ON pt.ItemID = mk.ID GROUP BY pt.TagID) AS m
          WHERE TagID = m.tag;
        UPDATE TotalsDay SET Unread = Unread + m.n, Read = Read + m.r FROM (SELECT day, sum(d) AS n, sum(r) AS r FROM temp.marking GROUP BY day) AS m WHERE Day = m.day;`);
      db.exec(`UPDATE Items SET ReadAt = ${read ? NOW : 'NULL'} WHERE ID IN (SELECT ID FROM temp.marking)`);
      db.exec('DROP TABLE temp.marking; DELETE FROM TotalsPaused;');
    };
    change('Mark 500 items read (bulk)', () => bulk('ID IN (SELECT ID FROM Items WHERE IsUnread LIMIT 500)', true));
    change(`Mark the biggest category's branch read (bulk)`, () => bulk(`CategoryID IN (${branch})`, true));
    change('Mark everything read (bulk)', () => bulk('1', true));
    change('Mark 20,000 items unread (bulk)', () => bulk('ID IN (SELECT ID FROM Items WHERE ReadAt IS NOT NULL LIMIT 20000)', false));
    const busyItems = db.selectValue('SELECT count(*) FROM Items WHERE FeedID = ?', [busyFeed]).toLocaleString();
    change('Move 1,000 items to the Trash', () => db.exec(`UPDATE Items SET TrashedAt = ${NOW} WHERE ID IN (SELECT ID FROM Items WHERE NOT InTrash ORDER BY ID LIMIT 1000)`));
    change(`Move the busiest feed to the Trash, with its ${busyItems} items`, () => db.exec(`UPDATE Feeds SET TrashedAt = ${NOW} WHERE ID = ${busyFeed}`));
    change('Delete 1,000 items for good', () => db.exec('DELETE FROM Items WHERE ID IN (SELECT ID FROM Items ORDER BY ID LIMIT 1000)'));
    change(`Empty the Trash (${db.selectValue('SELECT count(*) FROM Items WHERE InTrash').toLocaleString()} items)`, () => db.exec('DELETE FROM Items WHERE InTrash'));
    change(`Change the busiest feed's type (moves its ${busyItems} items)`, () => db.exec(`UPDATE Feeds SET FeedType = CASE FeedType WHEN 'Podcasts' THEN 'Video' ELSE 'Podcasts' END WHERE ID = ${busyFeed}`));
    change('Add 200 new items from a refresh', () => {
      const p = db.prepare(`INSERT INTO Items (Key, FeedID, Name, PublishedAt, StoryHash, CategoryID, FiledBy) VALUES (?, ?, ?, ?, ?, ?, 'Feed')`);
      const b = db.prepare('INSERT INTO ItemBodies (ItemID, ExternalID, Summary, Content) VALUES (last_insert_rowid(), ?, ?, ?)');
      for (let i = 0; i < 200; i += 1) {
        p.bind([`new${i}`, busyFeed, words(8), NOW, 9e9 + i, sub]).stepReset();
        b.bind([`n${i}`, words(30), `<p>${body(240)}</p>`]).stepReset();
      }
      p.finalize(); b.finalize();
    });

    // What each per-dimension "unread" index is worth: the same list without it.
    const experiments = [
      ['ItemsFeedUnread', 'Busiest feed, unread', lists[3][1]],
      ['ItemsCategoryUnread', 'One subcategory, unread', lists[5][1]],
      ['ItemsCategoryUnread', "Biggest category's branch, unread", lists[7][1]],
      ['ItemsTypeUnread', 'Videos, unread', lists[9][1]],
    ];
    for (const [index, label, sql] of LEAN ? [] : experiments) {
      const withIt = time(() => db.selectArrays(sql)).ms;
      const ddl = db.selectValue('SELECT sql FROM sqlite_schema WHERE name = ?', [index]);
      db.exec(`DROP INDEX ${index}`);
      const without = time(() => db.selectArrays(sql)).ms;
      db.exec(ddl);
      row('Unread indexes: with / without', `${label} (${index})`, withIt, `${without.toFixed(2)} ms without`);
    }

    // Totals rebuilt from scratch: what a bulk import or snapshot load does.
    row('Bulk load', `Rebuild every running total from ${items.toLocaleString()} items`, time(() => rebuildTotals(db), 3).ms);
    if (totalsMismatches(db).length) throw new Error('Totals wrong after rebuild');

    const sizes = { database: mb(size) };
    if (dbstat) {
      const named = Object.fromEntries(dbstat.map((r) => [r.name, r.bytes]));
      const indexBytes = dbstat.filter((r) => r.name.startsWith('Items') && !['Items', 'ItemSearch', 'ItemBodies'].includes(r.name) && !r.name.startsWith('ItemSearch_')).reduce((s, r) => s + r.bytes, 0);
      sizes.items = `${(named.Items / 1e6).toFixed(1)} MB`;
      sizes.bodies = `${(named.ItemBodies / 1e6).toFixed(1)} MB`;
      sizes.search = `${(dbstat.filter((r) => r.name.startsWith('ItemSearch')).reduce((s, r) => s + r.bytes, 0) / 1e6).toFixed(1)} MB`;
      sizes.itemIndexes = `${(indexBytes / 1e6).toFixed(1)} MB`;
      sizes.byIndex = dbstat.filter((r) => /^Items[A-Z]|^sqlite_autoindex_Items/.test(r.name)).map((r) => `${r.name} ${(r.bytes / 1e6).toFixed(1)} MB`);
    }
    db.close();
    return { results, sizes };
  });
}

const { results, sizes } = await main();
let group = '';
for (const r of results) {
  if (r.group !== group) { group = r.group; console.log(`\n${group}`); }
  console.log(`  ${r.ms.toFixed(2).padStart(9)} ms  ${r.label}${r.extra ? `  (${r.extra})` : ''}`);
}
console.log('\nSizes', sizes);
if (process.argv.includes('--json')) console.log(JSON.stringify({ results, sizes }, null, 2));
