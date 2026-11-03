// Spike 6: the database worker. Only the tab in charge runs one; every other tab reaches
// it through that tab (tabs.js). Same storage as spike 1 (SQLite in the browser's private
// files, "opfs-sahpool"), in its own pool so spike 1's data is left alone.
//
// Messages in: { id, op, args }. Messages out: { id, ok, result } or { id, ok: false, error }.
// Every write carries a request id, recorded in the same transaction as the change, so a
// write sent twice (to the old tab in charge and again to the new one) applies once.

import sqlite3InitModule from '../01-database/vendor/index.mjs';

const POOL_NAME = 'seymour-spike6';
const DB_FILE = '/seymour-spike6.db';

let sqlite3 = null;
let pool = null;
let db = null;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY,
  feed_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  published_at INTEGER NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  category_id INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS post_bodies (
  post_id INTEGER PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content TEXT
);
CREATE INDEX IF NOT EXISTS posts_unread_date ON posts(published_at DESC) WHERE is_read = 0;
CREATE INDEX IF NOT EXISTS posts_category ON posts(category_id);
CREATE VIRTUAL TABLE IF NOT EXISTS posts_fts USING fts5(
  title, content, content='post_bodies', content_rowid='post_id',
  tokenize='unicode61 remove_diacritics 2'
);
CREATE TABLE IF NOT EXISTS totals_category (
  category_id INTEGER PRIMARY KEY,
  posts INTEGER NOT NULL DEFAULT 0,
  unread INTEGER NOT NULL DEFAULT 0
);
CREATE TRIGGER IF NOT EXISTS totals_au_read AFTER UPDATE OF is_read ON posts
WHEN old.is_read != new.is_read BEGIN
  UPDATE totals_category SET unread = unread + (new.is_read = 0) - (old.is_read = 0)
    WHERE category_id = new.category_id;
END;
-- Each write request applied, by its id: a request that arrives twice applies once.
CREATE TABLE IF NOT EXISTS applied (
  request_id TEXT PRIMARY KEY,
  tab TEXT NOT NULL,
  at INTEGER NOT NULL
) WITHOUT ROWID;
-- One counter per tab, raised by one per "bump" request. A lost write leaves it short;
-- a doubled write leaves it high. Neither may happen.
CREATE TABLE IF NOT EXISTS bumps (
  tab TEXT PRIMARY KEY,
  value INTEGER NOT NULL
) WITHOUT ROWID;
`;

const RECOUNT = 'SELECT category_id, count(*) AS posts, sum(is_read = 0) AS unread FROM posts GROUP BY category_id';

/* ------------------------------------------------------------- test data */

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

const SYLLABLES = ['ka', 'lo', 'mi', 'ter', 'van', 'su', 'ra', 'pel', 'no', 'dis', 'qua', 'ber', 'ton', 'li', 'ex', 'mar', 'go', 'fen'];
const PLANTED = ['kubernetes', 'recipe', 'election', 'café'];

function fill(total) {
  const rand = mulberry32(20261026);
  const word = () => {
    let w = '';
    for (let n = 1 + Math.floor(rand() * 3); n > 0; n -= 1) w += SYLLABLES[Math.floor(rand() * SYLLABLES.length)];
    return w;
  };
  const words = (n) => Array.from({ length: n }, () => (rand() < 0.03 ? PLANTED[Math.floor(rand() * PLANTED.length)] : word()));
  const t0 = performance.now();
  db.exec('DELETE FROM post_bodies; DELETE FROM posts; DELETE FROM totals_category; DELETE FROM applied; DELETE FROM bumps;');
  db.exec('DROP TRIGGER IF EXISTS totals_au_read;');
  const now = Date.UTC(2026, 9, 26);
  db.transaction(() => {
    const p = db.prepare('INSERT INTO posts (id, feed_id, title, published_at, is_read, category_id) VALUES (?, ?, ?, ?, ?, ?)');
    const b = db.prepare('INSERT INTO post_bodies (post_id, title, content) VALUES (?, ?, ?)');
    for (let i = 1; i <= total; i += 1) {
      const title = words(7).join(' ');
      p.bind([i, 1 + (i % 200), title, now - (total - i) * 600000, rand() < 0.6 ? 1 : 0, 1 + (i % 40)]).stepReset();
      b.bind([i, title, words(120).join(' ')]).stepReset();
    }
    p.finalize();
    b.finalize();
  });
  db.exec("INSERT INTO posts_fts(posts_fts) VALUES ('rebuild')");
  db.exec(`INSERT INTO totals_category (category_id, posts, unread) ${RECOUNT}`);
  db.exec(SCHEMA); // puts the trigger back
  db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  return { total: count(), ms: performance.now() - t0, applied: true };
}

const count = () => db.selectValue('SELECT count(*) FROM posts');

/* --------------------------------------------------------------- opening */

// A tab that has just handed over or closed can take a moment to let go of the files.
async function retrying(fn) {
  for (let attempt = 0; ; attempt += 1) {
    try { return await fn(); } catch (e) {
      if (attempt >= 20 || !/Access Handle|NoModificationAllowed|locked/i.test(String(e?.message || e))) throw e;
      await new Promise((r) => setTimeout(r, 100));
    }
  }
}

async function open() {
  const t0 = performance.now();
  sqlite3 = await sqlite3InitModule({ print: () => {}, printErr: () => {} });
  const loadMs = performance.now() - t0;
  const t1 = performance.now();
  let attempts = 0;
  pool = await retrying(() => { attempts += 1; return sqlite3.installOpfsSAHPoolVfs({ name: POOL_NAME, initialCapacity: 6, preserveOnInitFailure: true, forceReinitIfPreviouslyFailed: true }); });
  db = new pool.OpfsSAHPoolDb(DB_FILE);
  db.exec('PRAGMA locking_mode = EXCLUSIVE;');
  db.selectValue('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  return { loadMs, openMs: performance.now() - t1, attempts, posts: count(), version: sqlite3.version.libVersion };
}

// Lets go of the files so another tab can open them: closes the database and releases
// the pool's file handles. The page ends this worker straight after.
function close() {
  const t0 = performance.now();
  db?.close();
  db = null;
  pool?.pauseVfs?.();
  return { ms: performance.now() - t0 };
}

/* ------------------------------------------------------------ operations */

// Applies a write once per request id, in one transaction with its record.
function once(requestId, tab, change) {
  let applied = false;
  db.transaction(() => {
    db.exec({ sql: 'INSERT INTO applied (request_id, tab, at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING', bind: [requestId, tab, Date.now()] });
    if (db.changes() === 0) return; // seen before
    change();
    applied = true;
  });
  return { applied };
}

const OPS = {
  open,
  close,
  fill: ({ total }) => fill(total),
  info: () => ({ posts: count(), unread: db.selectValue('SELECT sum(unread) FROM totals_category') ?? 0 }),
  list: () => db.selectArrays('SELECT id, title, published_at FROM posts WHERE is_read = 0 ORDER BY published_at DESC LIMIT 200'),
  search: ({ q }) => db.selectArrays(`SELECT p.id, p.title FROM posts_fts f JOIN posts p ON p.id = f.rowid
    WHERE posts_fts MATCH ? ORDER BY bm25(posts_fts) LIMIT 50`, [q]),
  counts: () => db.selectArrays('SELECT category_id, unread FROM totals_category ORDER BY category_id'),
  markRead: ({ requestId, tab, postId, value }) => once(requestId, tab, () => {
    db.exec({ sql: 'UPDATE posts SET is_read = ? WHERE id = ?', bind: [value ? 1 : 0, postId] });
  }),
  markCategory: ({ requestId, tab, categoryId, value }) => once(requestId, tab, () => {
    db.exec({ sql: 'UPDATE posts SET is_read = ? WHERE category_id = ?', bind: [value ? 1 : 0, categoryId] });
  }),
  bump: ({ requestId, tab }) => once(requestId, tab, () => {
    db.exec({ sql: 'INSERT INTO bumps (tab, value) VALUES (?, 1) ON CONFLICT (tab) DO UPDATE SET value = value + 1', bind: [tab] });
  }),
  // What the stress test compares against what each tab sent.
  check: () => {
    const missing = (a, b) => db.selectValue(`SELECT count(*) FROM (${a} EXCEPT ${b})`);
    const stored = 'SELECT category_id, posts, unread FROM totals_category WHERE posts != 0';
    return {
      totalsMismatches: missing(stored, `SELECT * FROM (${RECOUNT})`) + missing(`SELECT * FROM (${RECOUNT})`, stored),
      bumps: Object.fromEntries(db.selectArrays('SELECT tab, value FROM bumps')),
      applied: db.selectValue('SELECT count(*) FROM applied'),
      integrity: db.selectValue('PRAGMA quick_check'),
    };
  },
};

self.onmessage = async ({ data }) => {
  const { id, op, args } = data;
  const t0 = performance.now();
  try {
    if (!OPS[op]) throw new Error(`Unknown operation: ${op}`);
    if (!db && op !== 'open' && op !== 'close') throw new Error('The database is not open in this tab.');
    const result = await OPS[op](args || {});
    self.postMessage({ id, ok: true, result, ms: performance.now() - t0 });
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err?.message || err), ms: performance.now() - t0 });
  }
};
