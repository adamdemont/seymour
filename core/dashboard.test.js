// The Dashboard's widgets (core/queries.js) work out local days, weekdays and hours with
// arithmetic and read the running totals for all time, for speed. Here each one is held
// to the plain way of asking the same thing (SQLite's local time functions, every item
// read), in time zones whose clocks change or sit a half hour off, over ranges that cross
// the changes.

import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.TZ = 'America/New_York';
const { openLibrary } = await import('../db/testing.js');
const { buildLibrary, NOW } = await import('../db/sample-library.js');
const { QUERIES, offsetSegments } = await import('./queries.js');

const DAY = 86_400_000;
const WITH = `WITH RECURSIVE under(ID) AS (SELECT ID FROM Categories WHERE Key = ? UNION ALL SELECT c2.ID FROM Categories c2 JOIN under u ON c2.ParentID = u.ID)`;
const WHERE = `NOT i.InTrash AND i.PublishedAt >= ? AND (? IS NULL OR i.CategoryID IN (SELECT ID FROM under))`;
const LOCAL = (f) => `strftime('${f}', i.PublishedAt / 1000, 'unixepoch', 'localtime')`;
const MEASURE = { items: 'count(*)', unread: 'sum(i.IsUnread)', read: 'sum(i.ReadAt IS NOT NULL)', favorites: 'sum(i.FavoritedAt IS NOT NULL)' };
const LABEL = {
  category: [`coalesce(c.Name, '')`, 'LEFT JOIN Categories c ON c.ID = i.CategoryID', 'c.ID'],
  feed: [`coalesce(f.Name, '')`, 'LEFT JOIN Feeds f ON f.ID = i.FeedID', 'f.ID'],
  type: ['i.ItemType', '', 'i.ItemType'],
  author: [`coalesce(i.AuthorName, '')`, '', `coalesce(i.AuthorName, '')`],
};

/** The plain way: [sql, rows in the order to compare]. */
const PLAIN = {
  'dashboard.activity': () => `${WITH} SELECT date(i.PublishedAt / 1000, 'unixepoch', 'localtime') AS day, count(*) AS published, sum(i.ReadAt IS NOT NULL) AS read FROM Items i WHERE ${WHERE} GROUP BY day ORDER BY day`,
  'dashboard.heatmap': () => `${WITH} SELECT CAST(${LOCAL('%w')} AS INTEGER) AS weekday, CAST(${LOCAL('%H')} AS INTEGER) AS hour, count(*) AS items FROM Items i WHERE ${WHERE} GROUP BY weekday, hour`,
  'dashboard.byCategory': () => `${WITH} SELECT coalesce(c.Key, '') AS key, coalesce(c.Name, '') AS name, c.Color AS color, count(*) AS items, sum(i.IsUnread) AS unread FROM Items i LEFT JOIN Categories c ON c.ID = i.CategoryID WHERE ${WHERE} GROUP BY c.ID ORDER BY items DESC`,
  'dashboard.byFeed': () => `${WITH} SELECT f.Key AS key, f.Name AS name, f.FeedType AS type, count(*) AS items, sum(i.IsUnread) AS unread FROM Items i JOIN Feeds f ON f.ID = i.FeedID WHERE ${WHERE} GROUP BY f.ID ORDER BY items DESC`,
  'dashboard.byType': () => `${WITH} SELECT i.ItemType AS type, count(*) AS items, sum(i.IsUnread) AS unread FROM Items i WHERE ${WHERE} GROUP BY i.ItemType ORDER BY items DESC`,
  'dashboard.authors': () => `${WITH} SELECT i.AuthorName AS author, count(*) AS items FROM Items i WHERE ${WHERE} AND i.AuthorName <> '' GROUP BY i.AuthorName ORDER BY items DESC`,
  'dashboard.progress': () => `${WITH} SELECT count(*) AS items, sum(i.ReadAt IS NOT NULL) AS read, sum(i.FavoritedAt IS NOT NULL) AS favorites, sum(i.SavedAt IS NOT NULL) AS saved FROM Items i WHERE ${WHERE}`,
  'dashboard.chart': ({ grouping, measure }) => {
    if (grouping === 'month') return `${WITH} SELECT * FROM (SELECT ${LOCAL('%Y-%m')} AS label, ${MEASURE[measure]} AS value FROM Items i WHERE ${WHERE} GROUP BY label ORDER BY label DESC LIMIT 24) ORDER BY label`;
    if (grouping === 'weekday') return `${WITH} SELECT CAST(${LOCAL('%w')} AS INTEGER) AS label, ${MEASURE[measure]} AS value FROM Items i WHERE ${WHERE} GROUP BY label ORDER BY label`;
    const [label, join, by] = LABEL[grouping];
    return `${WITH} SELECT ${label} AS label, ${MEASURE[measure]} AS value FROM Items i ${join} WHERE ${WHERE} GROUP BY ${by} HAVING value > 0 ORDER BY value DESC`;
  },
};

// Lists cut at a limit compare as far as the limit, by value, then by name, since rows
// with equal counts may come in either order.
const LIMITS = { 'dashboard.byCategory': 12, 'dashboard.byFeed': 10, 'dashboard.authors': 10, 'dashboard.chart': 24 };
const KEY = (r) => JSON.stringify(Object.values(r));
function same(label, params, got, want) {
  const name = label.split(' ').at(-1);
  const limit = LIMITS[name];
  const ordered = ['dashboard.activity', 'dashboard.heatmap', 'dashboard.progress'].includes(name) || ['month', 'weekday'].includes(params.grouping);
  if (ordered || !limit) {
    const sort = (rows) => (ordered ? rows : [...rows].sort((a, b) => KEY(a).localeCompare(KEY(b))));
    assert.deepEqual(sort(got).map(KEY), sort(want).map(KEY), `${label} ${JSON.stringify(params)}`);
    return;
  }
  const value = (r) => r.items ?? r.value;
  const cut = want.length > limit ? value(want[limit - 1]) : -1;
  assert.equal(got.length, Math.min(limit, want.length), `${label} ${JSON.stringify(params)}: rows`);
  assert.deepEqual(got.map(value), want.slice(0, limit).map(value), `${label} ${JSON.stringify(params)}: values`);
  const above = (rows) => rows.filter((r) => value(r) > cut).map(KEY).sort();
  assert.deepEqual(above(got), above(want), `${label} ${JSON.stringify(params)}: rows above the cut`);
}

// New York's clocks change; Kolkata's offset is a half hour; Adelaide has both, in the
// other half of the year.
const ZONES = ['America/New_York', 'Asia/Kolkata', 'Australia/Adelaide', 'UTC'];

test('every widget agrees with the plain way of asking, in four time zones, across clock changes, a category and all time', async () => {
  const db = await openLibrary();
  buildLibrary(db, { items: 4000, feeds: 60 });
  // A feed in the Trash, items added by hand, and an item without a category.
  db.exec(`UPDATE Feeds SET TrashedAt = ${NOW} WHERE ID = 3`);
  db.exec(`INSERT INTO Items (Key, Name, PublishedAt) VALUES ('hand1', 'By hand', ${NOW - 40 * DAY}), ('hand2', 'By hand too', ${NOW - 400 * DAY})`);
  db.exec(`UPDATE Items SET CategoryID = NULL WHERE ID = 10`);
  assert.ok(db.selectValue('SELECT count(*) FROM Items WHERE FeedTrashed') > 0, 'items whose feed is in the Trash');

  const { LibraryOps } = await import('../workers/library-ops.js');
  const ops = new LibraryOps(db);
  let previous = '';
  for (const zone of ZONES) {
    process.env.TZ = zone;
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone; // Kolkata is Calcutta to some
    assert.notEqual(resolved, previous, `now in ${zone}`);
    previous = resolved;
    if (zone !== ZONES[0]) assert.equal(ops.localTotals(), true, `months counted again in ${zone}`);
    assert.equal(ops.localTotals(), false);
    if (zone === 'America/New_York') assert.ok(offsetSegments(Date.UTC(2023, 0, 1), NOW).length >= 7, 'the clocks change in New York');
    const first = zone === ZONES[0];
    const ranges = first ? [0, NOW - 30 * DAY, Date.UTC(2026, 2, 1), Date.UTC(2025, 9, 15)] : [0, Date.UTC(2025, 9, 1)];
    for (const from of ranges) {
      for (const categoryKey of first ? [null, 'c0', 'c1s0'] : [null, 'c0']) {
        const base = { from, categoryKey };
        const cases = [...Object.keys(PLAIN).filter((n) => n !== 'dashboard.chart').map((n) => [n, base]),
          ...['category', 'feed', 'type', 'author', 'month', 'weekday'].flatMap((grouping) => (first ? Object.keys(MEASURE) : ['items', 'unread']).map((measure) => ['dashboard.chart', { ...base, grouping, measure }]))];
        for (const [name, params] of cases) {
          const want = db.selectObjects(PLAIN[name](params), [categoryKey ?? '', from, categoryKey]);
          const got = ops.query(name, params);
          same(`${zone} ${name}`, params, Array.isArray(got) ? got : [got], want);
        }
      }
    }
  }
  process.env.TZ = ZONES[0];
  db.close();
});

test('the summary counts what arrived today, leaving out the Trash', async () => {
  const db = await openLibrary();
  buildLibrary(db, { items: 300, feeds: 10 });
  const since = Date.now() - 60_000;
  const trashed = db.selectValue(`SELECT count(*) FROM Items WHERE CreatedAt >= ${since} AND InTrash`);
  const all = db.selectValue(`SELECT count(*) FROM Items WHERE CreatedAt >= ${since}`);
  assert.ok(trashed > 0 && all > trashed);
  const q = QUERIES['dashboard.summary'];
  assert.equal(db.selectObject(q.sql, q.bind({ since })).newToday, all - trashed);
  db.close();
});

test('every widget reads its index, not the items, and all time reads the totals', async () => {
  const db = await openLibrary();
  const plan = (name, p) => db.selectObjects(`EXPLAIN QUERY PLAN ${QUERIES[name].sql(p)}`, QUERIES[name].bind(p)).map((r) => r.detail).join('; ');
  for (const name of ['dashboard.activity', 'dashboard.heatmap', 'dashboard.byCategory', 'dashboard.byFeed', 'dashboard.byType']) {
    assert.match(plan(name, { from: 1 }), /COVERING INDEX ItemsDashboard/, name);
  }
  assert.match(plan('dashboard.progress', { from: 1 }), /COVERING INDEX ItemsDashboard/);
  for (const grouping of ['category', 'feed', 'type', 'month', 'weekday']) assert.match(plan('dashboard.chart', { from: 1, grouping, measure: 'unread' }), /COVERING INDEX ItemsDashboard/, grouping);
  for (const name of ['dashboard.activity', 'dashboard.heatmap', 'dashboard.progress', 'dashboard.byCategory', 'dashboard.byFeed', 'dashboard.byType', 'dashboard.authors']) {
    assert.doesNotMatch(plan(name, { from: 0 }), /SCAN i|SEARCH i/, `${name} for all time reads the totals`);
  }
  for (const grouping of ['month', 'weekday']) assert.doesNotMatch(plan('dashboard.chart', { from: 0, grouping, measure: 'read' }), /SCAN i|SEARCH i/, `${grouping} chart`);
  assert.match(plan('dashboard.authors', { from: 1 }), /ItemsAuthor/);
  assert.match(db.selectObjects(`EXPLAIN QUERY PLAN ${QUERIES['dashboard.favorites'].sql}`).map((r) => r.detail).join(), /ItemsFavorited/);
  db.close();
});

test('the day, hour and author totals follow corrected dates, renamed authors, letter case, the Trash and deletes', async () => {
  const { totalsMismatches } = await import('../db/testing.js');
  const db = await openLibrary();
  buildLibrary(db, { items: 400, feeds: 8 });
  const steps = [
    'UPDATE Items SET PublishedAt = PublishedAt + 5 * 3600000 WHERE ID % 7 = 0',
    "UPDATE Items SET AuthorName = 'Somebody New' WHERE ID % 5 = 0",
    "UPDATE Items SET AuthorName = upper(AuthorName) WHERE ID % 3 = 0",
    'UPDATE Items SET AuthorName = NULL WHERE ID % 11 = 0',
    `UPDATE Items SET TrashedAt = ${NOW} WHERE ID % 4 = 0`,
    'UPDATE Items SET TrashedAt = NULL WHERE ID % 8 = 0',
    `UPDATE Items SET FavoritedAt = ${NOW}, SavedAt = ${NOW} WHERE ID % 6 = 0`,
    "UPDATE Items SET Mark = 'Muted' WHERE ID % 9 = 0",
    `UPDATE Feeds SET TrashedAt = ${NOW} WHERE ID = 2`,
    'UPDATE Feeds SET TrashedAt = NULL WHERE ID = 2',
    'DELETE FROM Items WHERE ID % 10 = 0',
  ];
  for (const sql of steps) {
    db.exec(sql);
    assert.deepEqual(totalsMismatches(db), [], sql);
  }
  db.close();
});
