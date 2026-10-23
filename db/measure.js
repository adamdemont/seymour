// Measures the schema at the size the Requirements set: 1,000 feeds and 100,000 posts.
//   npm run measure:db                     (about a minute)
//   UNREAD=0.02 npm run measure:db         (a library where most posts have been read)
//   LEAN=1 npm run measure:db              (without the per-feed, -category and -type unread indexes)
//   npm run measure:db -- --json           (prints the results as JSON too)
//
// Builds a realistic library in memory with SQLite's WebAssembly build (the one the app
// uses), then times the lists, counts, searches and changes the app depends on.

import { openLibrary, totalsMismatches, rebuildTotals } from './testing.js';

const POSTS = Number(process.env.POSTS || 100_000);
const UNREAD = Number(process.env.UNREAD || 0.3);
const LEAN = Boolean(process.env.LEAN);
const FEEDS = 1_000;
const RUNS = 7;
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 9, 23);

/* ------------------------------------------------------------------ a realistic library */

let seed = 7;
const rand = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const int = (n) => Math.floor(rand() * n);
const pick = (list) => list[int(list.length)];
// Text with a realistic spread of words: a 20,000-word made-up vocabulary where the nth
// most common word turns up about 1/n as often (Zipf's law), plus real words at known
// rates for the searches.
const SYLLABLES = ['ka', 'lo', 'mi', 'ne', 'ru', 'sa', 'te', 'vo', 'pi', 'da', 're', 'ben', 'tor', 'lan', 'mis', 'gor', 'fel', 'dun', 'ari', 'que'];
const VOCAB = Array.from({ length: 20_000 }, (_, i) => {
  let w = ''; let n = i;
  do { w += SYLLABLES[n % SYLLABLES.length]; n = Math.floor(n / SYLLABLES.length); } while (n > 0);
  return w;
});
const CUMULATIVE = [];
VOCAB.reduce((sum, _, r) => { CUMULATIVE.push(sum + 1 / (r + 1)); return sum + 1 / (r + 1); }, 0);
function zipfWord() {
  const x = rand() * CUMULATIVE[CUMULATIVE.length - 1];
  let lo = 0; let hi = CUMULATIVE.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (CUMULATIVE[mid] < x) lo = mid + 1; else hi = mid; }
  return VOCAB[lo];
}
const words = (n) => Array.from({ length: n }, zipfWord).join(' ');
const SPRINKLE = [['podcast', 0.10], ['security', 0.08], ['garden', 0.05], ['open source', 0.03], ['recipe', 0.02], ['Zürich', 0.01], ['jalapeño', 0.005]];
function body(n) {
  const out = words(n).split(' ');
  for (const [w, p] of SPRINKLE) if (rand() < p) out.splice(int(out.length), 0, w);
  return out.join(' ');
}
const title = () => words(4 + int(8)) + (rand() < 0.03 ? ' election' : '');

const TYPES = [['Blog', 0.5], ['YouTube', 0.2], ['Podcast', 0.1], ['Forum', 0.1], ['Software', 0.07], ['Calendar', 0.03]];
function feedType() { let r = rand(); for (const [t, w] of TYPES) { if ((r -= w) < 0) return t; } return 'Blog'; }

function build(db) {
  const t0 = performance.now();
  const cats = [];
  db.transaction(() => {
    // 9 categories, 70 subcategories, 30 topics, 5 tags.
    for (let c = 0; c < 9; c += 1) {
      db.exec({ sql: "INSERT INTO Categories (Key, CategoryLevel, Name) VALUES (?, 'Category', ?)", bind: [`c${c}`, `Category ${c}`] });
      const cid = db.selectValue('SELECT last_insert_rowid()');
      const branch = { id: cid, subs: [] };
      for (let s = 0; s < (c < 7 ? 8 : 7); s += 1) {
        db.exec({ sql: "INSERT INTO Categories (Key, ParentID, CategoryLevel, Name) VALUES (?, ?, 'Subcategory', ?)", bind: [`c${c}s${s}`, cid, `Sub ${c}.${s}`] });
        const sid = db.selectValue('SELECT last_insert_rowid()');
        const sub = { id: sid, topics: [] };
        if (s < 3 && c < 5) {
          for (let t = 0; t < 2; t += 1) {
            db.exec({ sql: "INSERT INTO Categories (Key, ParentID, CategoryLevel, Name) VALUES (?, ?, 'Topic', ?)", bind: [`c${c}s${s}t${t}`, sid, `Topic ${c}.${s}.${t}`] });
            sub.topics.push(db.selectValue('SELECT last_insert_rowid()'));
          }
        }
        branch.subs.push(sub);
      }
      cats.push(branch);
    }
    for (let t = 0; t < 5; t += 1) db.exec({ sql: 'INSERT INTO Tags (Key, Name) VALUES (?, ?)', bind: [`t${t}`, `Tag ${t}`] });

    const filing = () => {
      const branch = pick(cats); const r = rand();
      if (r < 0.1) return null;
      if (r < 0.2) return branch.id;
      const sub = pick(branch.subs);
      return r < 0.8 || !sub.topics.length ? sub.id : pick(sub.topics);
    };
    const feeds = [];
    const addFeed = db.prepare(`INSERT INTO Feeds (Key, FeedType, Name, FeedURL, FeedFormat, CategoryID) VALUES (?, ?, ?, ?, 'RSS', ?)`);
    for (let f = 0; f < FEEDS; f += 1) {
      const type = feedType();
      addFeed.bind([`f${f}`, type, `Feed ${f}`, `https://site${f}.example/feed`, filing()]).stepReset();
      feeds.push({ id: db.selectValue('SELECT last_insert_rowid()'), type, category: db.selectValue('SELECT CategoryID FROM Feeds WHERE ID = last_insert_rowid()') });
    }
    addFeed.finalize();

    // Some feeds post far more than others.
    const busy = feeds.map((f) => ({ f, w: rand() ** 3 }));
    const total = busy.reduce((s, b) => s + b.w, 0);
    const feedFor = () => { let r = rand() * total; for (const b of busy) { if ((r -= b.w) < 0) return b.f; } return busy[0].f; };

    const addPost = db.prepare(`INSERT INTO Posts (Key, FeedID, PostType, Name, AuthorName, PublishedAt, StartTime, DurationSeconds,
      WordCount, StoryHash, TrackersRemoved, CategoryID, FiledBy, ReadAt, FavoritedAt, SavedAt, PlaybackPosition, Mark)
      VALUES (?, ?, 'Article', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const addBody = db.prepare(`INSERT INTO PostBodies (PostID, ExternalID, PostURL, Summary, Content, Notes) VALUES (?, ?, ?, ?, ?, ?)`);
    const addDate = db.prepare('INSERT INTO EventDates (PostID, StartTime, EndTime) VALUES (?, ?, ?)');
    const addTag = db.prepare('INSERT OR IGNORE INTO PostTags (PostID, TagID) VALUES (?, ?)');
    const authors = Array.from({ length: 3000 }, (_, i) => `Author ${i}`);
    for (let p = 0; p < POSTS; p += 1) {
      const feed = feedFor();
      const published = NOW - Math.floor(rand() ** 1.5 * 3 * 365 * DAY);
      const event = feed.type === 'Calendar';
      const start = event ? published + int(120) * DAY : null;
      const unread = rand() < UNREAD;
      const story = rand() < 0.05 ? 1_000_000 + int(2000) : p; // about 5% share a story
      addPost.bind([`p${p}`, feed.id, title(), pick(authors), published, start,
        feed.type === 'Podcast' || feed.type === 'YouTube' ? 300 + int(5000) : null,
        200 + int(3000), story, int(3), rand() < 0.3 ? filing() : feed.category, 'Feed',
        unread ? null : published + int(5) * DAY, rand() < 0.02 ? published : null, rand() < 0.03 ? published : null,
        rand() < 0.002 ? 30 + int(1000) : null, rand() < 0.01 ? 'Muted' : null]).stepReset();
      const id = db.selectValue('SELECT last_insert_rowid()');
      addBody.bind([id, `guid-${p}`, `https://site.example/${p}`, words(30), `<p>${body(120)}</p><p>${body(120)}</p>`,
        rand() < 0.005 ? `<p>${words(20)}</p>` : null]).stepReset();
      if (event) {
        const repeats = rand() < 0.2 ? 10 : 1;
        for (let r = 0; r < repeats; r += 1) addDate.bind([id, start + r * 7 * DAY, start + r * 7 * DAY + 2 * 3600_000]).stepReset();
      }
      if (rand() < 0.05) addTag.bind([id, 1 + int(5)]).stepReset();
    }
    for (const s of [addPost, addBody, addDate, addTag]) s.finalize();
  });
  return { cats, ms: performance.now() - t0 };
}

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
  return ids.map((id) => `SELECT ID, Name, PublishedAt FROM Posts WHERE CategoryID = ${id}${unread ? ' AND IsUnread' : ''}`)
    .join('\nUNION ALL\n') + '\nORDER BY PublishedAt DESC LIMIT 200';
}

function main() {
  return openLibrary().then((db) => {
    const results = [];
    const row = (group, label, ms, extra = '') => { results.push({ group, label, ms: Math.round(ms * 100) / 100, extra }); };

    if (LEAN) db.exec('DROP INDEX PostsFeedUnread; DROP INDEX PostsCategoryUnread; DROP INDEX PostsTypeUnread;');
    console.log(`${POSTS.toLocaleString()} posts, ${Math.round(UNREAD * 100)}% unread${LEAN ? ', lean indexes' : ''}`);
    // Building with every trigger live: the cost of new posts arriving.
    const built = build(db);
    const posts = db.selectValue('SELECT count(*) FROM Posts');
    row('Adding posts', `${posts.toLocaleString()} posts with text, search and totals, one transaction`, built.ms, `${Math.round(posts / (built.ms / 1000)).toLocaleString()} posts a second`);
    if (totalsMismatches(db).length) throw new Error('Totals drifted while building');

    const pageSize = db.selectValue('PRAGMA page_size');
    const mb = (pages) => `${(pages * pageSize / 1e6).toFixed(1)} MB`;
    const size = db.selectValue('PRAGMA page_count');
    let dbstat = null;
    try { dbstat = db.selectObjects("SELECT name, sum(pgsize) AS bytes FROM dbstat GROUP BY name ORDER BY bytes DESC"); } catch { /* dbstat not built in */ }

    const big = built.cats.reduce((a, b) => (a.subs.length >= b.subs.length ? a : b));
    const branch = [big.id, ...big.subs.flatMap((s) => [s.id, ...s.topics])];
    const sub = big.subs[0].id;
    const busyFeed = db.selectValue('SELECT FeedID FROM TotalsFeed ORDER BY Posts DESC LIMIT 1');
    const quietFeed = db.selectValue('SELECT FeedID FROM TotalsFeed WHERE Posts BETWEEN 20 AND 60 LIMIT 1');

    const lists = [
      ['Unread, newest first', 'SELECT ID, Name, PublishedAt FROM Posts WHERE IsUnread ORDER BY PublishedAt DESC LIMIT 200'],
      ['All posts, newest first', 'SELECT ID, Name, PublishedAt FROM Posts ORDER BY PublishedAt DESC LIMIT 200'],
      ['All posts, page 50 of 200', 'SELECT ID, Name, PublishedAt FROM Posts ORDER BY PublishedAt DESC LIMIT 200 OFFSET 9800'],
      ['Busiest feed, unread', `SELECT ID, Name, PublishedAt FROM Posts WHERE FeedID = ${busyFeed} AND IsUnread ORDER BY PublishedAt DESC LIMIT 200`],
      ['A quiet feed, all', `SELECT ID, Name, PublishedAt FROM Posts WHERE FeedID = ${quietFeed} ORDER BY PublishedAt DESC LIMIT 200`],
      ['One subcategory, unread', `SELECT ID, Name, PublishedAt FROM Posts WHERE CategoryID = ${sub} AND IsUnread ORDER BY PublishedAt DESC LIMIT 200`],
      [`Biggest category's branch (${branch.length} levels), all`, branchQuery(branch, false)],
      [`Biggest category's branch, unread`, branchQuery(branch, true)],
      ['Same branch with IN (...) instead, unread', `SELECT ID, Name, PublishedAt FROM Posts WHERE CategoryID IN (${branch}) AND IsUnread ORDER BY PublishedAt DESC LIMIT 200`],
      ['Videos, unread', "SELECT ID, Name, PublishedAt FROM Posts WHERE PostType = 'Video' AND IsUnread ORDER BY PublishedAt DESC LIMIT 200"],
      ['Releases, all', "SELECT ID, Name, PublishedAt FROM Posts WHERE PostType = 'Release' ORDER BY PublishedAt DESC LIMIT 200"],
      ['One tag', 'SELECT p.ID, p.Name, p.PublishedAt FROM PostTags t JOIN Posts p ON p.ID = t.PostID WHERE t.TagID = 1 ORDER BY p.PublishedAt DESC LIMIT 200'],
      ['Favorites', 'SELECT ID, Name, PublishedAt FROM Posts WHERE FavoritedAt IS NOT NULL ORDER BY PublishedAt DESC LIMIT 200'],
      ['Saved (later)', 'SELECT ID, Name, PublishedAt FROM Posts WHERE SavedAt IS NOT NULL ORDER BY PublishedAt DESC LIMIT 200'],
      ['Half finished', 'SELECT ID, Name, PublishedAt FROM Posts WHERE PlaybackPosition > 0 ORDER BY PublishedAt DESC LIMIT 200'],
      ['Today', `SELECT ID, Name, PublishedAt FROM Posts WHERE PublishedAt >= ${NOW - DAY} ORDER BY PublishedAt DESC LIMIT 200`],
      ['Uncategorized, unread', 'SELECT ID, Name, PublishedAt FROM Posts WHERE CategoryID IS NULL AND IsUnread ORDER BY PublishedAt DESC LIMIT 200'],
      ['Has notes', 'SELECT ID, Name, PublishedAt FROM Posts WHERE ID IN (SELECT PostID FROM PostBodies WHERE Notes IS NOT NULL) ORDER BY PublishedAt DESC LIMIT 200'],
      ['Upcoming events, by start time', `SELECT p.ID, p.Name, d.StartTime FROM EventDates d JOIN Posts p ON p.ID = d.PostID
        WHERE d.StartTime >= ${NOW} AND d.StartTime < ${NOW + 365 * DAY} ORDER BY d.StartTime LIMIT 200`],
      ['Unread with duplicate stories collapsed', `SELECT p.ID, p.Name, p.PublishedAt FROM Posts p WHERE p.IsUnread
        AND NOT EXISTS (SELECT 1 FROM Posts d WHERE d.StoryHash = p.StoryHash AND d.IsUnread
          AND (d.PublishedAt < p.PublishedAt OR (d.PublishedAt = p.PublishedAt AND d.ID < p.ID)))
        ORDER BY p.PublishedAt DESC LIMIT 200`],
      ['A page of the list with its summaries and images', `SELECT p.ID, p.Name, b.Summary, b.ImageURL FROM Posts p JOIN PostBodies b ON b.PostID = p.ID
        WHERE p.IsUnread ORDER BY p.PublishedAt DESC LIMIT 200`],
    ];
    for (const [label, sql] of lists) { const t = time(() => db.selectArrays(sql)); row('Lists of 200', label, t.ms, `${t.value.length} rows`); }

    const sidebar = [
      ['Unread by category, each branch added up', `SELECT coalesce(c3.ID, c2.ID, c.ID) AS top, sum(t.Unread) FROM TotalsCategory t
        LEFT JOIN Categories c ON c.ID = t.CategoryID LEFT JOIN Categories c2 ON c2.ID = c.ParentID LEFT JOIN Categories c3 ON c3.ID = c2.ParentID GROUP BY top`],
      ['Unread by feed', 'SELECT FeedID, Unread FROM TotalsFeed'],
      ['Unread by type and tag', 'SELECT PostType, Unread FROM TotalsType UNION ALL SELECT TagID, Unread FROM TotalsTag'],
      ['Favorites, saved, half-finished counts', 'SELECT (SELECT count(*) FROM Posts WHERE FavoritedAt IS NOT NULL), (SELECT count(*) FROM Posts WHERE SavedAt IS NOT NULL), (SELECT count(*) FROM Posts WHERE PlaybackPosition > 0)'],
      ['Quiet feeds: newest post per feed', 'SELECT f.ID, (SELECT max(PublishedAt) FROM Posts WHERE FeedID = f.ID) FROM Feeds f'],
    ];
    for (const [label, sql] of sidebar) row('Sidebar and counts', label, time(() => db.selectArrays(sql)).ms);

    const dashboard = [
      ['Posts published per day, last 30 days', `SELECT PublishedAt / ${DAY}, count(*) FROM Posts WHERE PublishedAt >= ${NOW - 30 * DAY} GROUP BY 1`],
      ['Posts read per day, last 30 days', `SELECT ReadAt / ${DAY}, count(*) FROM Posts WHERE ReadAt >= ${NOW - 30 * DAY} GROUP BY 1`],
      ['Posts per month, all time', 'SELECT Month, Posts FROM TotalsMonth ORDER BY Month'],
      ['Weekday and hour heatmap, last 90 days', `SELECT strftime('%w %H', PublishedAt / 1000, 'unixepoch'), count(*) FROM Posts WHERE PublishedAt >= ${NOW - 90 * DAY} GROUP BY 1`],
      ['Frequent authors, last 90 days', `SELECT AuthorName, count(*) AS n FROM Posts WHERE PublishedAt >= ${NOW - 90 * DAY} GROUP BY 1 ORDER BY n DESC LIMIT 10`],
      ['Frequent authors, all time', 'SELECT AuthorName, count(*) AS n FROM Posts GROUP BY 1 ORDER BY n DESC LIMIT 10'],
    ];
    for (const [label, sql] of dashboard) row('Dashboard (runs in the background)', label, time(() => db.selectArrays(sql), 3).ms);

    const common = VOCAB[2]; // in nearly every post
    const searches = [['A word in 10% of posts', 'podcast'], ['Ignoring accents', 'zurich'], ['A phrase', '"open source"'],
      ['Excluding a word', 'garden NOT recipe'], ['A prefix', 'secu*'], ['Titles only', 'Name: election'],
      ['A word in nearly every post (worst case)', common]];
    for (const [label, q] of searches) {
      const matches = db.selectValue('SELECT count(*) FROM PostSearch WHERE PostSearch MATCH ?', [q]).toLocaleString();
      const best = time(() => db.selectArrays('SELECT p.ID, p.Name FROM PostSearch s JOIN Posts p ON p.ID = s.rowid WHERE PostSearch MATCH ? ORDER BY bm25(PostSearch) LIMIT 200', [q]));
      row('Searches, best matches first (200)', label, best.ms, `${matches} matches`);
      const newest = time(() => db.selectArrays(`SELECT ID, Name, PublishedAt FROM Posts
        WHERE ID IN (SELECT rowid FROM PostSearch WHERE PostSearch MATCH ?) ORDER BY PublishedAt DESC LIMIT 200`, [q]));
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
    change('Mark one post read', () => db.exec('UPDATE Posts SET ReadAt = 1 WHERE ID = (SELECT ID FROM Posts WHERE IsUnread LIMIT 1)'));
    change('File one post under another topic', () => db.exec(`UPDATE Posts SET CategoryID = ${sub} WHERE ID = 500`));
    // Marking many posts read or unread the way the app will: totals paused, then each
    // affected feed, category, type and tag adjusted once (d = change in its unread count).
    const bulk = (where, read) => {
      db.exec('INSERT INTO TotalsPaused VALUES (1)');
      db.exec(`CREATE TEMP TABLE marking AS SELECT ID, coalesce(FeedID, 0) AS f, coalesce(CategoryID, 0) AS c, PostType AS t,
        ${read ? '-IsUnread' : "(Mark IS NOT 'Muted')"} AS d
        FROM Posts WHERE ${read ? 'ReadAt IS NULL' : 'ReadAt IS NOT NULL'} AND (${where})`);
      db.exec(`
        UPDATE TotalsFeed SET Unread = Unread + m.n FROM (SELECT f, sum(d) AS n FROM temp.marking GROUP BY f) AS m WHERE FeedID = m.f;
        UPDATE TotalsCategory SET Unread = Unread + m.n FROM (SELECT c, sum(d) AS n FROM temp.marking GROUP BY c) AS m WHERE CategoryID = m.c;
        UPDATE TotalsType SET Unread = Unread + m.n FROM (SELECT t, sum(d) AS n FROM temp.marking GROUP BY t) AS m WHERE PostType = m.t;
        UPDATE TotalsTag SET Unread = Unread + m.n
          FROM (SELECT pt.TagID AS tag, sum(mk.d) AS n FROM temp.marking mk JOIN PostTags pt ON pt.PostID = mk.ID GROUP BY pt.TagID) AS m
          WHERE TagID = m.tag;`);
      db.exec(`UPDATE Posts SET ReadAt = ${read ? NOW : 'NULL'} WHERE ID IN (SELECT ID FROM temp.marking)`);
      db.exec('DROP TABLE temp.marking; DELETE FROM TotalsPaused;');
    };
    change('Mark 500 posts read (bulk)', () => bulk('ID IN (SELECT ID FROM Posts WHERE IsUnread LIMIT 500)', true));
    change(`Mark the biggest category's branch read (bulk)`, () => bulk(`CategoryID IN (${branch})`, true));
    change('Mark everything read (bulk)', () => bulk('1', true));
    change('Mark 20,000 posts unread (bulk)', () => bulk('ID IN (SELECT ID FROM Posts WHERE ReadAt IS NOT NULL LIMIT 20000)', false));
    change('Delete 1,000 posts', () => db.exec('DELETE FROM Posts WHERE ID IN (SELECT ID FROM Posts ORDER BY ID LIMIT 1000)'));
    change('Change a busy feed\'s type (moves its posts)', () => db.exec(`UPDATE Feeds SET FeedType = CASE FeedType WHEN 'Podcast' THEN 'YouTube' ELSE 'Podcast' END WHERE ID = ${busyFeed}`));
    change('Add 200 new posts from a refresh', () => {
      const p = db.prepare(`INSERT INTO Posts (Key, FeedID, PostType, Name, PublishedAt, StoryHash, CategoryID, FiledBy) VALUES (?, ?, 'Article', ?, ?, ?, ?, 'Feed')`);
      const b = db.prepare('INSERT INTO PostBodies (PostID, ExternalID, Summary, Content) VALUES (last_insert_rowid(), ?, ?, ?)');
      for (let i = 0; i < 200; i += 1) {
        p.bind([`new${i}`, busyFeed, words(8), NOW, 9e9 + i, sub]).stepReset();
        b.bind([`n${i}`, words(30), `<p>${body(240)}</p>`]).stepReset();
      }
      p.finalize(); b.finalize();
    });

    // What each per-dimension "unread" index is worth: the same list without it.
    const experiments = [
      ['PostsFeedUnread', 'Busiest feed, unread', lists[3][1]],
      ['PostsCategoryUnread', 'One subcategory, unread', lists[5][1]],
      ['PostsCategoryUnread', "Biggest category's branch, unread", lists[7][1]],
      ['PostsTypeUnread', 'Videos, unread', lists[9][1]],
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
    row('Bulk load', 'Rebuild every running total from 100,000 posts', time(() => rebuildTotals(db), 3).ms);
    if (totalsMismatches(db).length) throw new Error('Totals wrong after rebuild');

    const sizes = { database: mb(size) };
    if (dbstat) {
      const named = Object.fromEntries(dbstat.map((r) => [r.name, r.bytes]));
      const indexBytes = dbstat.filter((r) => r.name.startsWith('Posts') && !['Posts', 'PostSearch', 'PostBodies'].includes(r.name) && !r.name.startsWith('PostSearch_')).reduce((s, r) => s + r.bytes, 0);
      sizes.posts = `${(named.Posts / 1e6).toFixed(1)} MB`;
      sizes.bodies = `${(named.PostBodies / 1e6).toFixed(1)} MB`;
      sizes.search = `${(dbstat.filter((r) => r.name.startsWith('PostSearch')).reduce((s, r) => s + r.bytes, 0) / 1e6).toFixed(1)} MB`;
      sizes.postIndexes = `${(indexBytes / 1e6).toFixed(1)} MB`;
      sizes.byIndex = dbstat.filter((r) => /^Posts[A-Z]|^sqlite_autoindex_Posts/.test(r.name)).map((r) => `${r.name} ${(r.bytes / 1e6).toFixed(1)} MB`);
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
