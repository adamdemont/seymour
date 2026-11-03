// Spike 1: Seymour's database in the browser.
//
// Runs SQLite (with FTS5 full-text search) inside a worker, stored in the browser's
// private file system through the "opfs-sahpool" storage mode, which needs no special
// server headers. Measures what the requirements care about: insert speed, search speed
// at 50,000 posts, list speed, and whether the data survives a reload.

import sqlite3InitModule from './vendor/index.mjs';

const POOL_NAME = 'seymour-spike';
const DB_FILE = '/seymour-spike.db';

let sqlite3 = null;
let pool = null;
let db = null;

const post = (type, data) => self.postMessage({ type, ...data });
const log = (text) => post('log', { text });

/* ------------------------------------------------------------ test data */

// A small deterministic random generator, so every device gets the same library.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Made-up words with a natural-looking spread of lengths, plus real words that the
// test searches look for, mixed in at known rates.
function buildVocabulary(rand) {
  const syllables = ['ka', 'lo', 'mi', 'ter', 'van', 'su', 'ra', 'pel', 'no', 'dis', 'qua', 'ber', 'ton', 'li',
    'ex', 'mar', 'go', 'fen', 'ru', 'sa', 'tic', 'pro', 'den', 'al', 'ves', 'cor', 'um', 'zi', 'hal', 'ost'];
  const words = new Set();
  while (words.size < 4000) {
    const n = 1 + Math.floor(rand() * 3);
    let w = '';
    for (let i = 0; i < n; i += 1) w += syllables[Math.floor(rand() * syllables.length)];
    words.add(w);
  }
  return [...words];
}

const PLANTED = [
  // word or phrase, roughly one post in N contains it
  ['kubernetes', 40],
  ['climate policy', 60],
  ['recipe', 30],
  ['vegan', 90],
  ['championship', 50],
  ['election', 45],
  ['debate', 70],
  ['café', 120], // an accented word, to check accent-insensitive search
];

function sentence(rand, vocab, words) {
  const out = [];
  for (let i = 0; i < words; i += 1) {
    // Zipf-like: common words appear far more often than rare ones.
    const r = rand();
    out.push(vocab[Math.floor(r * r * vocab.length)]);
  }
  return out;
}

function makePost(rand, vocab, i, total, feedCount, categoryCount) {
  const title = sentence(rand, vocab, 6 + Math.floor(rand() * 6));
  const body = sentence(rand, vocab, 80 + Math.floor(rand() * 140));
  for (const [term, every] of PLANTED) {
    if (rand() < 1 / every) body.splice(Math.floor(rand() * body.length), 0, term);
    if (rand() < 1 / (every * 4)) title.splice(Math.floor(rand() * title.length), 0, term);
  }
  title[0] = title[0][0].toUpperCase() + title[0].slice(1);
  const now = Date.UTC(2026, 9, 21);
  return {
    feed_id: 1 + (i % feedCount),
    title: title.join(' '),
    summary: body.slice(0, 40).join(' '),
    content: `<p>${body.join(' ')}</p>`,
    author: `Author ${1 + Math.floor(rand() * 400)}`,
    published_at: now - Math.floor(((total - i) / total) * 3 * 365 * 86400000) + Math.floor(rand() * 3600000),
    is_read: rand() < 0.95 - 0.7 * (i / total) ? 1 : 0,
    is_favorite: rand() < 0.03 ? 1 : 0,
    category_id: 1 + Math.floor(rand() * categoryCount),
  };
}

/* ---------------------------------------------------------------- schema */

// Running totals. Posts are never deleted automatically, so a library only grows; the
// sidebar and dashboard read these small tables instead of counting every post, and
// stay as fast at 500,000 posts as at 5,000. Triggers keep them exact as posts arrive,
// are read or unread, move category or are deleted.
const TOTALS = `
-- Category 0 holds posts without a category.
CREATE TABLE IF NOT EXISTS totals_category (
  category_id INTEGER PRIMARY KEY,
  posts INTEGER NOT NULL DEFAULT 0,
  unread INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS totals_feed (
  feed_id INTEGER PRIMARY KEY,
  posts INTEGER NOT NULL DEFAULT 0,
  unread INTEGER NOT NULL DEFAULT 0
);
-- Months in the device's time zone. If the time zone changes, the app rebuilds this
-- table once in the background.
CREATE TABLE IF NOT EXISTS totals_month (
  month TEXT PRIMARY KEY,
  posts INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;
CREATE TRIGGER IF NOT EXISTS totals_ai AFTER INSERT ON posts BEGIN
  INSERT INTO totals_category (category_id, posts, unread) VALUES (coalesce(new.category_id, 0), 1, new.is_read = 0)
    ON CONFLICT (category_id) DO UPDATE SET posts = posts + 1, unread = unread + (new.is_read = 0);
  INSERT INTO totals_feed (feed_id, posts, unread) VALUES (new.feed_id, 1, new.is_read = 0)
    ON CONFLICT (feed_id) DO UPDATE SET posts = posts + 1, unread = unread + (new.is_read = 0);
  INSERT INTO totals_month (month, posts)
    VALUES (strftime('%Y-%m', new.published_at / 1000, 'unixepoch', 'localtime'), 1)
    ON CONFLICT (month) DO UPDATE SET posts = posts + 1;
END;
CREATE TRIGGER IF NOT EXISTS totals_ad AFTER DELETE ON posts BEGIN
  UPDATE totals_category SET posts = posts - 1, unread = unread - (old.is_read = 0) WHERE category_id = coalesce(old.category_id, 0);
  UPDATE totals_feed SET posts = posts - 1, unread = unread - (old.is_read = 0) WHERE feed_id = old.feed_id;
  UPDATE totals_month SET posts = posts - 1
    WHERE month = strftime('%Y-%m', old.published_at / 1000, 'unixepoch', 'localtime');
END;
CREATE TRIGGER IF NOT EXISTS totals_au_read AFTER UPDATE OF is_read ON posts
WHEN old.is_read != new.is_read BEGIN
  UPDATE totals_category SET unread = unread + (new.is_read = 0) - (old.is_read = 0) WHERE category_id = coalesce(new.category_id, 0);
  UPDATE totals_feed SET unread = unread + (new.is_read = 0) - (old.is_read = 0) WHERE feed_id = new.feed_id;
END;
CREATE TRIGGER IF NOT EXISTS totals_au_category AFTER UPDATE OF category_id ON posts
WHEN old.category_id IS NOT new.category_id BEGIN
  UPDATE totals_category SET posts = posts - 1, unread = unread - (old.is_read = 0) WHERE category_id = coalesce(old.category_id, 0);
  INSERT INTO totals_category (category_id, posts, unread) VALUES (coalesce(new.category_id, 0), 1, new.is_read = 0)
    ON CONFLICT (category_id) DO UPDATE SET posts = posts + 1, unread = unread + (new.is_read = 0);
END;
`;

const TOTALS_TRIGGERS = ['totals_ai', 'totals_ad', 'totals_au_read', 'totals_au_category'];

// Rebuilds every running total from the posts themselves: used after a bulk import
// (with the triggers off) and to check the triggers kept the totals exact.
const RECOUNT = {
  category: 'SELECT coalesce(category_id, 0) AS category_id, count(*) AS posts, sum(is_read = 0) AS unread FROM posts GROUP BY 1',
  feed: 'SELECT feed_id, count(*) AS posts, sum(is_read = 0) AS unread FROM posts GROUP BY feed_id',
  month: "SELECT strftime('%Y-%m', published_at / 1000, 'unixepoch', 'localtime') AS month, count(*) AS posts FROM posts GROUP BY month",
};

function rebuildTotals() {
  db.exec(`DELETE FROM totals_category; DELETE FROM totals_feed; DELETE FROM totals_month;
    INSERT INTO totals_category (category_id, posts, unread) ${RECOUNT.category};
    INSERT INTO totals_feed (feed_id, posts, unread) ${RECOUNT.feed};
    INSERT INTO totals_month (month, posts) ${RECOUNT.month};`);
}

// Compares the running totals with a full recount; returns how many rows differ.
function totalsMismatches() {
  const missing = (a, b) => db.selectValue(`SELECT count(*) FROM (${a} EXCEPT ${b})`);
  const differ = (table, cols, sql) => {
    const stored = `SELECT ${cols} FROM ${table} WHERE posts != 0`;
    const counted = `SELECT ${cols} FROM (${sql})`;
    return missing(stored, counted) + missing(counted, stored);
  };
  return differ('totals_category', 'category_id, posts, unread', RECOUNT.category)
    + differ('totals_feed', 'feed_id, posts, unread', RECOUNT.feed)
    + differ('totals_month', 'month, posts', RECOUNT.month);
}


const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS feeds (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  feed_type TEXT NOT NULL
);
-- What lists, filters and counts need: small rows, many to a page.
CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY,
  feed_id INTEGER NOT NULL REFERENCES feeds(id),
  title TEXT NOT NULL,
  author TEXT,
  published_at INTEGER NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  is_favorite INTEGER NOT NULL DEFAULT 0,
  category_id INTEGER
);
-- The heavy text, read only when a post is opened or searched.
CREATE TABLE IF NOT EXISTS post_bodies (
  post_id INTEGER PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  summary TEXT,
  content TEXT
);
-- Only unread posts are indexed here, so marking a post read just drops it out.
CREATE INDEX IF NOT EXISTS posts_unread_date ON posts(published_at DESC) WHERE is_read = 0;
CREATE INDEX IF NOT EXISTS posts_category_date ON posts(category_id, published_at DESC);
CREATE INDEX IF NOT EXISTS posts_feed_date ON posts(feed_id, published_at DESC);
CREATE VIRTUAL TABLE IF NOT EXISTS posts_fts USING fts5(
  title, content,
  content='post_bodies', content_rowid='post_id',
  tokenize='unicode61 remove_diacritics 2'
);
CREATE TRIGGER IF NOT EXISTS bodies_ai AFTER INSERT ON post_bodies BEGIN
  INSERT INTO posts_fts(rowid, title, content) VALUES (new.post_id, new.title, new.content);
END;
CREATE TRIGGER IF NOT EXISTS bodies_ad AFTER DELETE ON post_bodies BEGIN
  INSERT INTO posts_fts(posts_fts, rowid, title, content) VALUES ('delete', old.post_id, old.title, old.content);
END;
` + TOTALS;

// Only one tab at a time can hold the database's files. Waits for this tab's turn (telling
// the page if another tab has it), then keeps the turn until this tab closes.
function takeTurn(name, onWait) {
  return new Promise((resolve) => {
    let got = false;
    const timer = setTimeout(() => { if (!got) onWait(); }, 300);
    navigator.locks.request(name, () => {
      got = true;
      clearTimeout(timer);
      resolve();
      return new Promise(() => {}); // held for the life of this worker
    });
  });
}

// A tab that was just closed or reloaded can take a moment to let go of the files.
async function retrying(fn) {
  for (let attempt = 0; ; attempt += 1) {
    try { return await fn(); } catch (e) {
      if (attempt >= 10 || !/Access Handle/i.test(String(e?.message))) throw e;
      await new Promise((r) => setTimeout(r, 300));
    }
  }
}

/* ----------------------------------------------------------------- steps */

function timed(fn) {
  const t0 = performance.now();
  const value = fn();
  return { value, ms: performance.now() - t0 };
}

function median(values) {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

const count = () => db.selectValue('SELECT count(*) FROM posts');

function dbBytes() {
  const pages = db.selectValue('PRAGMA page_count');
  const size = db.selectValue('PRAGMA page_size');
  return pages * size;
}

async function open() {
  const t0 = performance.now();
  sqlite3 = await sqlite3InitModule();
  const loadMs = performance.now() - t0;

  const caps = {
    sqlite_version: sqlite3.version.libVersion,
    opfs_available: typeof navigator.storage?.getDirectory === 'function',
    sync_access_handles: typeof self.FileSystemFileHandle?.prototype?.createSyncAccessHandle === 'function',
    fts5: false,
  };

  const t1 = performance.now();
  await takeTurn('seymour-spike1-database', () => post('busy'));
  pool = await retrying(() => sqlite3.installOpfsSAHPoolVfs({ name: POOL_NAME, initialCapacity: 6, preserveOnInitFailure: true, forceReinitIfPreviouslyFailed: true }));
  db = new pool.OpfsSAHPoolDb(DB_FILE);
  const openMs = performance.now() - t1;

  // One connection owns the database, so the write-ahead log can run without shared
  // memory. Each change is written once, and committing is an append.
  db.exec('PRAGMA locking_mode = EXCLUSIVE;');
  const journal = db.selectValue('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA cache_size = -16000;');
  caps.journal_mode = journal;
  db.exec(SCHEMA);
  caps.fts5 = !!db.selectValue("SELECT 1 FROM pragma_compile_options WHERE compile_options = 'ENABLE_FTS5'");
  caps.local_time = localTimeMatches();

  const existing = count();
  // Data stored by an earlier version of this test has no running totals yet; and the
  // month totals depend on the time zone, so they're rebuilt if it has changed.
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const storedZone = db.selectValue("SELECT value FROM meta WHERE key = 'time_zone'");
  if (existing > 0 && (storedZone !== zone || !db.selectValue('SELECT count(*) FROM totals_feed'))) {
    const t = timed(rebuildTotals);
    log(`Rebuilt the running totals for ${zone} in ${Math.round(t.ms)} ms.`);
  }
  db.exec({ sql: "INSERT OR REPLACE INTO meta (key, value) VALUES ('time_zone', ?)", bind: [zone] });
  post('opened', { caps, loadMs, openMs, existing, bytes: dbBytes() });
}

// The month totals use SQLite's local time; check it agrees with the browser's, across a
// daylight saving change and a month boundary.
function localTimeMatches() {
  const pad = (n) => String(n).padStart(2, '0');
  const samples = [Date.UTC(2026, 2, 8, 6, 30), Date.UTC(2026, 10, 1, 5, 30), Date.UTC(2026, 9, 1, 2, 0), Date.UTC(2026, 0, 1, 3, 0)];
  return samples.every((ms) => {
    const d = new Date(ms);
    const js = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    return db.selectValue("SELECT strftime('%Y-%m-%d %H:%M', ? / 1000, 'unixepoch', 'localtime')", [ms]) === js;
  });
}

// Bulk imports turn the per-post triggers off and rebuild the search index and running
// totals once at the end, which is far faster than updating them a post at a time.
const dropBulkTriggers = () => db.exec(['bodies_ai', 'bodies_ad', ...TOTALS_TRIGGERS]
  .map((t) => `DROP TRIGGER IF EXISTS ${t};`).join(' '));

function fill(total) {
  dropBulkTriggers();
  db.exec('DELETE FROM post_bodies; DELETE FROM posts; DELETE FROM feeds;');
  db.exec("INSERT INTO posts_fts(posts_fts) VALUES ('rebuild')");

  const rand = mulberry32(20261021);
  const vocab = buildVocabulary(rand);
  const feedCount = 400;
  const categoryCount = 70;

  db.transaction(() => {
    const stmt = db.prepare('INSERT INTO feeds (id, title, feed_type) VALUES (?, ?, ?)');
    const types = ['blog', 'calendar', 'forum', 'podcast', 'software', 'youtube'];
    for (let f = 1; f <= feedCount; f += 1) stmt.bind([f, `Feed ${f}`, types[f % types.length]]).stepReset();
    stmt.finalize();
  });

  const insert = db.prepare(`INSERT INTO posts
    (feed_id, title, author, published_at, is_read, is_favorite, category_id)
    VALUES ($feed_id, $title, $author, $published_at, $is_read, $is_favorite, $category_id)`);
  const insertBody = db.prepare('INSERT INTO post_bodies (post_id, title, summary, content) VALUES (?, ?, ?, ?)');

  const batch = 5000;
  db.exec('PRAGMA wal_autocheckpoint = 0;');
  const t0 = performance.now();
  let generateMs = 0;
  for (let start = 0; start < total; start += batch) {
    db.transaction(() => {
      for (let i = start; i < Math.min(total, start + batch); i += 1) {
        const g0 = performance.now();
        const p = makePost(rand, vocab, i, total, feedCount, categoryCount);
        generateMs += performance.now() - g0;
        insert.bind({
          $feed_id: p.feed_id, $title: p.title, $author: p.author, $published_at: p.published_at,
          $is_read: p.is_read, $is_favorite: p.is_favorite, $category_id: p.category_id,
        }).stepReset();
        const id = db.selectValue('SELECT last_insert_rowid()');
        insertBody.bind([id, p.title, p.summary, p.content]).stepReset();
      }
    });
    post('progress', { done: Math.min(total, start + batch), total });
  }
  insert.finalize();
  insertBody.finalize();
  const rowsMs = performance.now() - t0 - generateMs;
  const r0 = performance.now();
  db.exec("INSERT INTO posts_fts(posts_fts) VALUES ('rebuild')");
  const indexMs = performance.now() - r0;
  const totals = timed(rebuildTotals);
  db.exec(SCHEMA); // puts the per-post triggers back for everyday use
  const insertMs = performance.now() - t0 - generateMs;

  // Tidy the search index, then fold everything into the database file and shrink the
  // write-ahead journal back to nothing.
  const optimize = timed(() => db.exec("INSERT INTO posts_fts(posts_fts) VALUES ('optimize')"));
  db.exec('PRAGMA wal_checkpoint(TRUNCATE); PRAGMA wal_autocheckpoint = 1000;');
  post('filled', {
    total: count(), insertMs, rowsMs, indexMs, totalsMs: totals.ms, generateMs, optimizeMs: optimize.ms, bytes: dbBytes(),
  });
}

const SEARCHES = [
  ['A single word', 'kubernetes'],
  ['An exact phrase', '"climate policy"'],
  ['Excluding a word', 'recipe NOT vegan'],
  ['A prefix', 'champ*'],
  ['Two words together', 'election AND debate'],
  ['Accent-insensitive', 'cafe'],
];

// Marking many posts read (or unread) at once. Updating the running totals one post at a
// time made this 3 to 4 times slower on the Pixel 3a, so bulk changes switch that trigger
// off, adjust the totals once per feed and category, then switch it back on, all in one
// transaction. Single changes still go through the trigger.
function markMany(where, bind = [], value = 1) {
  const change = value ? -1 : 1; // unread goes down when marking read
  db.transaction(() => {
    db.exec('DROP TRIGGER IF EXISTS totals_au_read');
    db.exec({ sql: `CREATE TEMP TABLE marking AS SELECT id, feed_id, coalesce(category_id, 0) AS category_id FROM posts WHERE is_read = ${value ? 0 : 1} AND (${where})`, bind });
    db.exec(`
      UPDATE totals_category SET unread = unread + ${change} * c.n
        FROM (SELECT category_id, count(*) AS n FROM temp.marking GROUP BY category_id) AS c
        WHERE totals_category.category_id = c.category_id;
      UPDATE totals_feed SET unread = unread + ${change} * f.n
        FROM (SELECT feed_id, count(*) AS n FROM temp.marking GROUP BY feed_id) AS f
        WHERE totals_feed.feed_id = f.feed_id;
      UPDATE posts SET is_read = ${value} WHERE id IN (SELECT id FROM temp.marking);
      DROP TABLE temp.marking;`);
    db.exec(SCHEMA); // puts the trigger back
  });
}

function measure() {
  const results = [];
  const runs = 5;
  const step = (label) => post('step', { label });

  for (const [label, query] of SEARCHES) {
    step(`Search: ${label}`);
    const times = [];
    let hits = 0;
    for (let r = 0; r < runs; r += 1) {
      const t = timed(() => db.selectObjects(`
        SELECT p.id, p.title, p.published_at
        FROM posts_fts f JOIN posts p ON p.id = f.rowid
        WHERE posts_fts MATCH ?
        ORDER BY bm25(posts_fts) LIMIT 200`, [query]));
      times.push(t.ms);
      hits = t.value.length;
    }
    const total = db.selectValue('SELECT count(*) FROM posts_fts WHERE posts_fts MATCH ?', [query]);
    results.push({ kind: 'search', label, query, ms: median(times), shown: hits, matches: total });
  }

  const lists = [
    ['Unread, newest first (200)', 'SELECT id, title, published_at FROM posts WHERE is_read = 0 ORDER BY published_at DESC LIMIT 200'],
    ['One category, newest first (200)', 'SELECT id, title, published_at FROM posts WHERE category_id = 12 ORDER BY published_at DESC LIMIT 200'],
    ['One feed, newest first (200)', 'SELECT id, title, published_at FROM posts WHERE feed_id = 37 ORDER BY published_at DESC LIMIT 200'],
    ['Unread counts by category (sidebar)', 'SELECT category_id, unread FROM totals_category'],
    ['Unread counts by feed (sidebar)', 'SELECT feed_id, unread FROM totals_feed'],
    ['Posts per month (dashboard)', 'SELECT month, posts FROM totals_month WHERE posts > 0 ORDER BY month'],
  ];
  for (const [label, sql] of lists) {
    step(label);
    const times = [];
    let rows = 0;
    for (let r = 0; r < runs; r += 1) {
      const t = timed(() => db.selectArrays(sql));
      times.push(t.ms);
      rows = t.value.length;
    }
    results.push({ kind: 'list', label, ms: median(times), rows });
  }

  step('Open a post');
  const openPost = [];
  for (let r = 0; r < runs; r += 1) {
    const id = 1 + Math.floor(Math.random() * count());
    openPost.push(timed(() => db.selectObject(
      'SELECT p.*, b.summary, b.content FROM posts p JOIN post_bodies b ON b.post_id = p.id WHERE p.id = ?', [id])).ms);
  }
  results.push({ kind: 'list', label: 'Open a post with its full text', ms: median(openPost), rows: 1 });

  step('Mark one post read');
  const one = timed(() => db.exec('UPDATE posts SET is_read = 1 WHERE id = (SELECT id FROM posts WHERE is_read = 0 LIMIT 1)'));
  results.push({ kind: 'write-one', label: 'Mark one post read', ms: one.ms });
  step('Mark 500 posts read');
  const five = timed(() => markMany('id IN (SELECT id FROM posts WHERE is_read = 0 LIMIT 500)'));
  results.push({ kind: 'write-bulk', label: 'Mark 500 posts read', ms: five.ms });
  step('Mark a whole category read');
  const all = timed(() => markMany('category_id = 12'));
  results.push({ kind: 'write-bulk', label: 'Mark a whole category read', ms: all.ms });
  step('Mark 20,000 posts unread (putting the test data back)');
  const reset = timed(() => markMany('id % 5 < 2', [], 0));
  results.push({ kind: 'write-huge', label: `Mark ${Math.round(count() * 0.4).toLocaleString()} posts unread at once`, ms: reset.ms });

  // The totals must stay exact through every change above, including the reset.
  step('Check the totals against a full recount');
  const recount = timed(totalsMismatches);
  results.push({ kind: 'exact', label: 'Running totals match a full recount', ms: recount.ms, ok: recount.value === 0, detail: recount.value === 0 ? 'All match' : `${recount.value} rows differ` });

  step('');
  post('measured', { results, total: count(), bytes: dbBytes() });
}

async function wipe() {
  db?.close();
  await pool?.wipeFiles();
  db = new pool.OpfsSAHPoolDb(DB_FILE);
  db.exec(SCHEMA);
  post('wiped', { total: count() });
}

self.onmessage = async (event) => {
  const { action, total } = event.data;
  try {
    if (action === 'open') await open();
    else if (action === 'fill') fill(total);
    else if (action === 'measure') measure();
    else if (action === 'wipe') await wipe();
  } catch (err) {
    post('error', { action, message: String(err?.message || err), stack: String(err?.stack || '') });
  }
};
