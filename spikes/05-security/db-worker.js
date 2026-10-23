// Spike 5: SQLite's WebAssembly build, started under the app's security rules. Proves
// the policy lets the database compile and run ('wasm-unsafe-eval') and nothing more.

import sqlite3InitModule from '../01-database/vendor/index.mjs';

self.onmessage = async () => {
  const t0 = performance.now();
  try {
    const sqlite3 = await sqlite3InitModule({ print: () => {}, printErr: () => {} });
    const db = new sqlite3.oo1.DB(':memory:');
    db.exec("CREATE VIRTUAL TABLE t USING fts5(x); INSERT INTO t VALUES ('hostile posts stay harmless')");
    const hits = db.selectValue("SELECT count(*) FROM t WHERE t MATCH 'harmless'");
    let evalBlocked = false;
    try { (0, eval)('1'); } catch { evalBlocked = true; }
    postMessage({ ok: hits === 1, version: sqlite3.version.libVersion, ms: Math.round(performance.now() - t0), evalBlocked });
    db.close();
  } catch (e) {
    postMessage({ ok: false, error: String(e?.message || e) });
  }
};
