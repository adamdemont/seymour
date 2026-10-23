// Opens an in-memory library database with Seymour's schema, the way the app will:
// hardened (db/file-check.js), foreign keys on, plain_text() registered. Used by the
// schema tests and measurements.

import { readFileSync } from 'node:fs';
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { registerPlainText } from './plain-text.js';
import { harden } from './file-check.js';

export const SCHEMA = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

let sqlite3 = null;

// The one SQLite instance the tests share: databases can only be passed between
// functions of the instance that opened them.
export async function sqlite() {
  sqlite3 ??= await sqlite3InitModule();
  return sqlite3;
}

export async function openLibrary() {
  await sqlite();
  const db = new sqlite3.oo1.DB(':memory:');
  harden(sqlite3, db);
  db.exec('PRAGMA foreign_keys = ON');
  registerPlainText(db);
  db.exec(SCHEMA);
  return db;
}

// Counts worked out from the posts themselves, to check the running totals against.
export const RECOUNT = {
  TotalsFeed: `SELECT coalesce(FeedID, 0) AS id, count(*) AS posts, sum(IsUnread) AS unread, sum(TrackersRemoved) AS trackers
    FROM Posts GROUP BY 1`,
  TotalsCategory: 'SELECT coalesce(CategoryID, 0) AS id, count(*) AS posts, sum(IsUnread) AS unread FROM Posts GROUP BY 1',
  TotalsType: 'SELECT PostType AS id, count(*) AS posts, sum(IsUnread) AS unread FROM Posts GROUP BY 1',
  TotalsTag: `SELECT t.TagID AS id, count(*) AS posts, sum(p.IsUnread) AS unread
    FROM PostTags t JOIN Posts p ON p.ID = t.PostID GROUP BY 1`,
  TotalsMonth: `SELECT strftime('%Y-%m', PublishedAt / 1000, 'unixepoch', 'localtime') AS id, count(*) AS posts
    FROM Posts GROUP BY 1`,
};

const STORED = {
  TotalsFeed: 'SELECT FeedID AS id, Posts AS posts, Unread AS unread, TrackersRemoved AS trackers FROM TotalsFeed',
  TotalsCategory: 'SELECT CategoryID AS id, Posts AS posts, Unread AS unread FROM TotalsCategory',
  TotalsType: 'SELECT PostType AS id, Posts AS posts, Unread AS unread FROM TotalsType',
  TotalsTag: 'SELECT TagID AS id, Posts AS posts, Unread AS unread FROM TotalsTag',
  TotalsMonth: 'SELECT Month AS id, Posts AS posts FROM TotalsMonth',
};

// Every running total that differs from a full recount (rows at zero count as absent).
export function totalsMismatches(db) {
  const problems = [];
  for (const table of Object.keys(RECOUNT)) {
    const stored = `SELECT * FROM (${STORED[table]}) WHERE ${table === 'TotalsMonth' ? 'posts <> 0' : 'posts <> 0 OR unread <> 0'}`;
    const counted = RECOUNT[table];
    const diff = db.selectObjects(`SELECT 'stored' AS side, * FROM (${stored} EXCEPT ${counted})
      UNION ALL SELECT 'counted', * FROM (${counted} EXCEPT ${stored})`);
    for (const row of diff) problems.push({ table, ...row });
  }
  return problems;
}

// Rebuilds every running total from the posts: after a bulk import with totals paused.
export function rebuildTotals(db) {
  db.exec(`
    DELETE FROM TotalsFeed; DELETE FROM TotalsCategory; DELETE FROM TotalsType; DELETE FROM TotalsTag; DELETE FROM TotalsMonth;
    INSERT INTO TotalsFeed (FeedID, Posts, Unread, TrackersRemoved) ${RECOUNT.TotalsFeed};
    INSERT INTO TotalsCategory (CategoryID, Posts, Unread) ${RECOUNT.TotalsCategory};
    INSERT INTO TotalsType (PostType, Posts, Unread) ${RECOUNT.TotalsType};
    INSERT INTO TotalsTag (TagID, Posts, Unread) ${RECOUNT.TotalsTag};
    INSERT INTO TotalsMonth (Month, Posts) ${RECOUNT.TotalsMonth};`);
}
