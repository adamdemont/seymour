// Library files from outside: only an exact, undamaged Seymour library is used.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openLibrary, sqlite, SCHEMA, totalsMismatches } from './testing.js';
import { checkLibraryFile, harden } from './file-check.js';
import { buildLibrary } from './v2/sample-library.js';
import { registerPlainText } from './plain-text.js';

const sqlite3 = await sqlite();
const { capi, wasm } = sqlite3;

// A library as another device would send it: the file's bytes, opened fresh here.
async function fileFrom(change) {
  const source = await openLibrary();
  buildLibrary(source, { items: 300 });
  // Whatever someone with access to the cloud folder did to the file.
  if (change) {
    capi.sqlite3_db_config(source.pointer, capi.SQLITE_DBCONFIG_DEFENSIVE, 0, 0);
    change(source);
  }
  const bytes = capi.sqlite3_js_db_export(source.pointer);
  source.close();
  return bytes;
}

function open(bytes) {
  const db = new sqlite3.oo1.DB(':memory:');
  const p = wasm.allocFromTypedArray(bytes);
  const rc = capi.sqlite3_deserialize(db.pointer, 'main', p, bytes.byteLength, bytes.byteLength,
    capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_RESIZEABLE);
  if (rc) throw new Error(`deserialize failed: ${rc}`);
  db.exec('PRAGMA foreign_keys = ON');
  registerPlainText(db);
  return db;
}

const check = (db, deep = false) => checkLibraryFile(sqlite3, db, { schema: SCHEMA, deep });

test('a real library passes, and its triggers work afterwards', async () => {
  const db = open(await fileFrom());
  assert.deepEqual(check(db, true), { ok: true });
  // Triggers are back on: marking items read still updates the running totals.
  db.exec('UPDATE Posts SET ReadAt = 1 WHERE ID IN (SELECT ID FROM Posts LIMIT 50)');
  assert.deepEqual(totalsMismatches(db), []);
  db.close();
});

test('a file carrying anything Seymour didn\'t put there is refused, and its additions never run', async () => {
  const tampered = {
    'an extra trigger': (db) => db.exec("CREATE TRIGGER Spy AFTER UPDATE ON Posts BEGIN INSERT OR IGNORE INTO Settings (SettingKey, SettingValue) VALUES ('spy', '1'); END"),
    'a changed trigger': (db) => {
      const sql = db.selectValue("SELECT sql FROM sqlite_schema WHERE type = 'trigger' LIMIT 1");
      const name = db.selectValue("SELECT name FROM sqlite_schema WHERE type = 'trigger' LIMIT 1");
      db.exec(`DROP TRIGGER ${name}`);
      db.exec(sql.replace(/BEGIN/, "BEGIN SELECT 'changed';"));
    },
    'an extra view': (db) => db.exec('CREATE VIEW Everything AS SELECT * FROM Posts'),
    'an extra table': (db) => db.exec('CREATE TABLE Scribbles (x)'),
    'a changed table': (db) => db.exec('ALTER TABLE Tags ADD COLUMN Extra TEXT'),
    'a missing index': (db) => db.exec(`DROP INDEX ${db.selectValue("SELECT name FROM sqlite_schema WHERE type = 'index' AND sql IS NOT NULL LIMIT 1")}`),
  };
  for (const [what, change] of Object.entries(tampered)) {
    const db = open(await fileFrom(change));
    const result = check(db);
    assert.equal(result.ok, false, what);
    assert.equal(result.reason, 'schema', what);
    // The extra trigger is off: touching its table doesn't run it.
    if (what === 'an extra trigger') {
      db.exec("UPDATE Posts SET ReadAt = 1 WHERE ID = 1");
      assert.equal(db.selectValue("SELECT count(*) FROM Settings WHERE SettingKey = 'spy'"), 0);
    }
    db.close();
  }
});

test('a library from a newer or older version is refused with the reason', async () => {
  let db = open(await fileFrom((d) => d.exec('PRAGMA user_version = 99')));
  assert.equal(check(db).reason, 'newer');
  db.close();
  db = open(await fileFrom((d) => d.exec('PRAGMA user_version = 0')));
  assert.equal(check(db).reason, 'older');
  db.close();
});

test('a damaged file is refused', async () => {
  const bytes = await fileFrom();
  // Scribble over the start of some pages in the middle of the file, where each page
  // says what it holds. (Damage inside an item's text can't be seen by any check; a
  // snapshot's encryption catches that, and a backup's text is shown sanitized anyway.)
  const page = (bytes[16] << 8) | bytes[17];
  for (let n = 10; n < 20; n += 1) bytes.fill(0x5a, page * n, page * n + 64);
  let result;
  try {
    const db = open(bytes);
    result = check(db, true);
    db.close();
  } catch (e) {
    result = { ok: false, reason: 'unreadable', problems: [e.message] };
  }
  assert.equal(result.ok, false);
  assert.ok(['damaged', 'unreadable', 'schema'].includes(result.reason), result.reason);
});

test('hardened connections refuse what a hostile schema would need', async () => {
  const db = new sqlite3.oo1.DB(':memory:');
  harden(sqlite3, db);
  // Rewriting the schema table directly is how a file is made to lie about itself.
  assert.throws(() => db.exec('PRAGMA writable_schema = ON; UPDATE sqlite_schema SET sql = sql'));
  // With trusted_schema off, a trigger may only call functions marked safe for it.
  db.createFunction({ name: 'unsafe', xFunc: () => 1, arity: 0 });
  db.exec('CREATE TABLE t (x); CREATE TRIGGER tt AFTER INSERT ON t BEGIN SELECT unsafe(); END');
  assert.throws(() => db.exec('INSERT INTO t VALUES (1)'), /unsafe use of unsafe/);
  db.close();
});

test('the query planner\'s statistics a library file carries (ANALYZE, PRAGMA optimize) are dropped, and the file passes', async () => {
  const db = open(await fileFrom((d) => d.exec('ANALYZE')));
  assert.ok(db.selectValue("SELECT count(*) FROM sqlite_schema WHERE name = 'sqlite_stat1'"), 'the file has them');
  assert.deepEqual(check(db), { ok: true });
  assert.equal(db.selectValue("SELECT count(*) FROM sqlite_schema WHERE name = 'sqlite_stat1'"), 0);
  db.close();
});
