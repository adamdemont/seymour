// Opens an in-memory library database with Seymour's schema, the way the app will:
// hardened (db/file-check.js), foreign keys on, plain_text() registered. Used by the
// schema tests and measurements.

import { readFileSync } from 'node:fs';
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { registerPlainText } from './plain-text.js';
import { harden } from './file-check.js';
import { RECOUNT, rebuildTotals } from './totals.js';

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

// Counts worked out from the items themselves, to check the running totals against
// (db/totals.js, which the library worker uses to recount them after loading a snapshot).
// Items in the Trash aren't counted.
export { RECOUNT, rebuildTotals };

const STORED = {
  TotalsFeed: 'SELECT FeedID AS id, Items AS items, Unread AS unread, TrackersRemoved AS trackers FROM TotalsFeed',
  TotalsCategory: 'SELECT CategoryID AS id, Items AS items, Unread AS unread FROM TotalsCategory',
  TotalsType: 'SELECT ItemType AS id, Items AS items, Unread AS unread FROM TotalsType',
  TotalsTag: 'SELECT TagID AS id, Items AS items, Unread AS unread FROM TotalsTag',
  TotalsMonth: 'SELECT Month AS id, Items AS items FROM TotalsMonth',
  TotalsDay: 'SELECT Day AS id, Items AS items, Unread AS unread, Read AS read, Favorites AS favorites, Saved AS saved FROM TotalsDay',
  TotalsHour: 'SELECT WeekHour AS id, Items AS items FROM TotalsHour',
  TotalsAuthor: 'SELECT Author AS id, Items AS items FROM TotalsAuthor',
};

// Every running total that differs from a full recount (rows at zero count as absent).
export function totalsMismatches(db) {
  const problems = [];
  for (const table of Object.keys(RECOUNT)) {
    const nonzero = { TotalsMonth: 'items <> 0', TotalsHour: 'items <> 0', TotalsAuthor: 'items <> 0', TotalsFeed: 'items <> 0 OR unread <> 0 OR trackers <> 0',
      TotalsDay: 'items <> 0 OR unread <> 0 OR read <> 0 OR favorites <> 0 OR saved <> 0' }[table] ?? 'items <> 0 OR unread <> 0';
    const stored = `SELECT * FROM (${STORED[table]}) WHERE ${nonzero}`;
    const counted = RECOUNT[table];
    const diff = db.selectObjects(`SELECT 'stored' AS side, * FROM (${stored} EXCEPT ${counted})
      UNION ALL SELECT 'counted', * FROM (${counted} EXCEPT ${stored})`);
    for (const row of diff) problems.push({ table, ...row });
  }
  return problems;
}
