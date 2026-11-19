// @ts-nocheck: Phase 1 code, proven by its tests; typed as it is touched.
// Library files from outside this device (docs/security.md, "Library files from outside").
//
// A new device starts from a snapshot in the cloud folder, and an imported backup is a
// library file too. Each is a whole SQLite database, and a database can carry its own
// triggers and views, which run inside Seymour whenever their table is touched. An
// encrypted library's files can't be altered without its key, but an unencrypted one's
// can be, by anything with access to the folder. So before Seymour uses a library file,
// it checks the file is exactly a Seymour library: the same version, every table,
// index, trigger and view word for word the same as Seymour's own schema, nothing more,
// and not damaged. Until it passes, the file's triggers and views can't run.
//
// Every connection is also hardened (harden()): "defensive" mode refuses the few SQL
// commands that can corrupt a database on purpose, and with trusted_schema off, the
// schema may only call functions marked safe for it (plain_text is).

const OBJECTS = "SELECT type, name, tbl_name, sql FROM sqlite_schema ORDER BY type, name";

export function harden(sqlite3, db) {
  const { capi } = sqlite3;
  const rc = capi.sqlite3_db_config(db.pointer, capi.SQLITE_DBCONFIG_DEFENSIVE, 1, 0);
  if (rc) throw new Error(`Couldn't turn on defensive mode (${rc})`);
  db.exec('PRAGMA trusted_schema = OFF');
}

function allow(sqlite3, db, on) {
  const { capi } = sqlite3;
  capi.sqlite3_db_config(db.pointer, capi.SQLITE_DBCONFIG_ENABLE_TRIGGER, on ? 1 : 0, 0);
  capi.sqlite3_db_config(db.pointer, capi.SQLITE_DBCONFIG_ENABLE_VIEW, on ? 1 : 0, 0);
}

// Seymour's own schema (db/v2/schema.sql), as SQLite stores it: what every library file
// must match.
const references = new Map();
function expected(sqlite3, schema) {
  if (references.has(schema)) return references.get(schema);
  const db = new sqlite3.oo1.DB(':memory:');
  db.createFunction({ name: 'plain_text', xFunc: () => null, arity: 1, deterministic: true, innocuous: true });
  db.exec(schema);
  const reference = { version: db.selectValue('PRAGMA user_version'), objects: db.selectObjects(OBJECTS) };
  db.close();
  references.set(schema, reference);
  return reference;
}

// Checks an opened library file against schema, the text of db/v2/schema.sql. Returns
// { ok: true } and lets its triggers run again, or { ok: false, reason, problems } and
// leaves them off. Reasons: 'newer' (ask to update Seymour), 'older' (check it again
// against that version's schema, then migrate it), 'schema', 'damaged', 'unreadable'
// (discard the file).
// deep: also check every page and every link between rows (for backups, which are
// opened rarely; a snapshot is checked by its encryption or is rebuilt if it's wrong).
export function checkLibraryFile(sqlite3, db, { schema, deep = false }) {
  allow(sqlite3, db, false);
  harden(sqlite3, db);
  const want = expected(sqlite3, schema);
  const problems = [];
  let version;
  try {
    version = db.selectValue('PRAGMA user_version');
  } catch (e) {
    return { ok: false, reason: 'unreadable', problems: [String(e.message || e)] };
  }
  if (version > want.version) return { ok: false, reason: 'newer', problems: [`made by a newer version of Seymour (library format ${version})`] };
  if (version !== want.version) return { ok: false, reason: 'older', problems: [`library format ${version}, expected ${want.version}`] };

  // The query planner's statistics (ANALYZE, PRAGMA optimize: workers/library-host.js) are
  // copied with the file. They hold no code, but they're this device's to make: dropped.
  try {
    for (const t of db.selectValues("SELECT name FROM sqlite_schema WHERE type = 'table' AND name IN ('sqlite_stat1', 'sqlite_stat4')")) db.exec(`DROP TABLE ${t}`);
  } catch (e) {
    return { ok: false, reason: 'unreadable', problems: [String(e.message || e)] };
  }
  let have;
  try {
    have = db.selectObjects(OBJECTS);
  } catch (e) {
    return { ok: false, reason: 'unreadable', problems: [String(e.message || e)] };
  }
  const key = (o) => `${o.type} ${o.name}`;
  const wanted = new Map(want.objects.map((o) => [key(o), o]));
  const found = new Map(have.map((o) => [key(o), o]));
  for (const [k, o] of found) {
    const w = wanted.get(k);
    if (!w) problems.push(`unexpected ${k}`);
    else if (w.sql !== o.sql || w.tbl_name !== o.tbl_name) problems.push(`${k} is different`);
  }
  for (const k of wanted.keys()) if (!found.has(k)) problems.push(`missing ${k}`);
  if (problems.length) return { ok: false, reason: 'schema', problems };

  const pages = db.selectValues(deep ? 'PRAGMA integrity_check' : 'PRAGMA quick_check');
  if (pages.length !== 1 || pages[0] !== 'ok') return { ok: false, reason: 'damaged', problems: pages.slice(0, 10) };
  if (deep) {
    const broken = db.selectObjects('PRAGMA foreign_key_check');
    if (broken.length) return { ok: false, reason: 'damaged', problems: broken.slice(0, 10).map((b) => `${b.table} row ${b.rowid} links to a missing ${b.parent}`) };
  }
  allow(sqlite3, db, true);
  return { ok: true };
}

// A library file from an older version of Seymour (a snapshot made before this device
// updated), brought up to date. New versions only add tables, indexes, triggers and views
// (docs/sync.md, "Versions"), so an older file passes if everything in it is in Seymour's
// schema word for word, and nothing is unexpected or different; its missing parts are
// then made by running the schema, with its triggers still off, and it's checked again.
// Anything else is refused as checkLibraryFile refuses it.
export function checkAndUpgrade(sqlite3, db, { schema, deep = false }) {
  const first = checkLibraryFile(sqlite3, db, { schema, deep });
  if (first.ok || !['older', 'schema'].includes(first.reason)) return first;
  if (first.reason === 'schema' && first.problems.some((p) => !p.startsWith('missing '))) return first;
  const want = expected(sqlite3, schema);
  let have;
  try { have = db.selectObjects(OBJECTS); } catch (e) { return { ok: false, reason: 'unreadable', problems: [String(e.message || e)] }; }
  const wanted = new Map(want.objects.map((o) => [`${o.type} ${o.name}`, o]));
  const problems = [];
  for (const o of have) {
    const w = wanted.get(`${o.type} ${o.name}`);
    if (!w) problems.push(`unexpected ${o.type} ${o.name}`);
    else if (w.sql !== o.sql || w.tbl_name !== o.tbl_name) problems.push(`${o.type} ${o.name} is different`);
  }
  if (problems.length) return { ok: false, reason: 'schema', problems };
  try { db.exec(schema); } catch (e) { return { ok: false, reason: 'damaged', problems: [String(e.message || e)] }; }
  return { ...checkLibraryFile(sqlite3, db, { schema, deep }), upgraded: true };
}
