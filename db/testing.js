// Opens an in-memory library database with Seymour's schema (version 2, db/v2/schema.sql),
// the way the app does: hardened (db/file-check.js), foreign keys on, plain_text()
// registered. Used by the tests and measurements.

import { readFileSync } from 'node:fs';
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { registerPlainText } from './plain-text.js';
import { harden } from './file-check.js';

export const SCHEMA = readFileSync(new URL('./v2/schema.sql', import.meta.url), 'utf8');

/** @type {any} */ let sqlite3 = null;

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

// The running totals checked against a full recount (db/v2/totals.js).
export { RECOUNT, rebuildTotals, totalsMismatches } from './v2/totals.js';
