// node tools/sample.mjs [file or area letter] : loads every sample row into the store AND into SQLite, lists what can't be
// recorded, and shows which of the area's tables have no row yet.
import { readFileSync, readdirSync } from 'node:fs'; import { createRequire } from 'node:module';
import { Store, loadSample } from '../app/core/store.js';
process.removeAllListeners('warning'); const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
const dir = new URL('../', import.meta.url); const only = process.argv[2];
const tables = JSON.parse(readFileSync(new URL('data/tables.json', dir)));
const files = readdirSync(new URL('sample/', dir)).filter((f) => f.endsWith('.json')).sort();
const store = new Store(tables); const errs = []; const seen = new Map();
const parsed = []; for (const f of files) { try { const o = JSON.parse(readFileSync(new URL(`sample/${f}`, dir))); parsed.push(o); for (const [t, l] of Object.entries(o)) if (t[0] !== '_') for (const r of l) { if (!r.Key) errs.push(`${f}: ${t} row without a Key`); const k = `${t}|${r.Key}`; if (seen.has(k)) errs.push(`${f}: ${t} ${r.Key} is also in ${seen.get(k)}`); seen.set(k, f); } } catch (e) { errs.push(`${f}: ${e.message}`); } }
loadSample(store, parsed, (m, x) => errs.push(`${x ? seen.get(`${x.n}|${x.r.Key}`) + ': ' : ''}${m}`));
for (const { table, type, key } of store.poly) for (const r of store.all(table)) if (r[type] && !store.tables.get(r[type])) errs.push(`${table} ${r.Key}: no table ${r[type]}`); else if (r[type] && r[key] && !store.byKey(r[type], r[key])) errs.push(`${table} ${r.Key}: no ${r[type]} row ${r[key]}`);
for (const t of tables) for (const r of store.all(t.name)) if (/^Untitled/.test(store.title(t.name, r))) errs.push(`${t.name} ${r.Key}: has no title to show`);
// The same rows in SQLite, with every check and link on.
const db = new DatabaseSync(':memory:'); db.exec(readFileSync(new URL('out/library.sql', dir), 'utf8')); db.exec('PRAGMA foreign_keys=ON; BEGIN; PRAGMA defer_foreign_keys=ON');
let n = 0; const regs = [];
for (const [name, rows] of Object.entries(store.dump())) for (const r of rows) { const cols = Object.keys(r); try { db.prepare(`INSERT INTO "${name}" (${cols.map((c) => `"${c}"`).join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...cols.map((c) => r[c])); n++; const reg = store.records.get(`${name}|${r.Key}`); regs.push(reg); } catch (e) { errs.push(`SQLite ${name} ${r.Key}: ${e.message}`); } }
for (const r of regs) { const cols = Object.keys(r); try { db.prepare(`INSERT INTO Records (${cols.map((c) => `"${c}"`).join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...cols.map((c) => (r[c] === undefined ? null : r[c]))); } catch (e) { errs.push(`SQLite Records ${r.EntityType} ${r.EntityKey}: ${e.message}`); } }
const fk = db.prepare('PRAGMA foreign_key_check').all(); for (const x of fk.slice(0, 20)) errs.push(`SQLite broken link in ${x.table} row ${x.rowid} to ${x.parent}`);
const mine = (t) => !only || t.file?.startsWith(only) || t.meta?.file?.startsWith(only);
const empty = tables.filter((t) => mine(t) && !store.all(t.name).length).map((t) => t.name);
const show = only ? errs.filter((e) => e.startsWith(only) || !/^[a-z0-9-]+\.json/.test(e)) : errs;
console.log(`${n} rows load in SQLite; ${tables.length - tables.filter((t) => !store.all(t.name).length).length}/${tables.length} tables have rows; ${errs.length} problems`);
console.log(show.slice(0, 80).join('\n')); if (empty.length) console.log(`\n${empty.length} tables with no rows${only ? '' : ' (all areas)'}: ${only ? empty.join(', ') : empty.length}`);
