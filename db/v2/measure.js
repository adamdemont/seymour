// Measures schema version 2 at the size the Requirements set: 1,000 sources and 100,000
// items, with people, tags, tasks and notes, in SQLite's WebAssembly build (the app's).
//   node db/v2/measure.js            (about a minute)
//   ITEMS=20000 node db/v2/measure.js
//   node db/v2/measure.js --slow   (also prints each query the slowest Context panel ran over 2 ms)
//   node db/v2/measure.js --plans  (and two query plans)
// Times are medians of 7 runs here; the Pixel 3a has measured about 5 times slower
// (measured on the first build's schema; docs/data-model.md has version 2's numbers).

import { openLibrary } from './testing.js';
import { totalsMismatches, rebuildTotals } from './totals.js';
import { contextFor } from './context.js';
import { emptyTrash } from './trash.js';
import { buildLibrary } from './sample-library.js';

const ITEMS = Number(process.env.ITEMS || 100_000);
const SOURCES = 1_000;
const NOW = Date.UTC(2026, 10, 11);
const DAY = 86_400_000;
let seed = 42;
const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (/** @type {any[]} */ xs) => xs[Math.floor(rand() * xs.length)];
const words = (/** @type {number} */ n) => Array.from({ length: n }, () => pick(WORDS)).join(' ');
const median = (/** @type {number[]} */ xs) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
function time(/** @type {() => any} */ fn, runs = 7) {
  const ts = []; let value;
  for (let r = 0; r < runs; r += 1) { const t = performance.now(); value = fn(); ts.push(performance.now() - t); }
  return { ms: median(ts), value };
}

const db = await openLibrary();
const rows = [];
const row = (/** @type {string} */ label, /** @type {number} */ ms, extra = '') => {
  rows.push({ label, ms: Math.round(ms * 100) / 100, phone: Math.round(ms * 5 * 10) / 10, extra });
};

/* ------------------------------------------------------------------ build */

const t0 = performance.now();
const { sources, cats, allSubs, tags, people, urls } = buildLibrary(db, { items: ITEMS, sources: SOURCES });
row(`Adding ${ITEMS.toLocaleString()} items with text, details, links, search and totals`, performance.now() - t0, `${Math.round(ITEMS / ((performance.now() - t0) / 1000)).toLocaleString()} a second`);
if (totalsMismatches(db).length) throw new Error('Totals drifted while building');
const ids = db.selectValues('SELECT ID FROM Items WHERE NOT InTrash ORDER BY random() LIMIT 40');

/* ------------------------------------------------------------------ reads */

row('The panel: every section, source, category and tag count', time(() => [
  db.selectObjects('SELECT * FROM TotalsSection'), db.selectObjects('SELECT * FROM TotalsSource'),
  db.selectObjects('SELECT * FROM TotalsCategory'), db.selectObjects('SELECT * FROM TotalsTag')]).ms);
for (const section of ['Articles', 'Events']) {
  row(`${section}: newest 50 unread`, time(() => db.selectObjects('SELECT ID, Title, Author, PublishedAt FROM Items WHERE Section = ? AND IsUnread ORDER BY PublishedAt DESC LIMIT 50', [section])).ms);
  row(`${section}: newest 50, read or not`, time(() => db.selectObjects('SELECT ID, Title, Author, PublishedAt FROM Items WHERE Section = ? AND NOT InTrash ORDER BY PublishedAt DESC LIMIT 50', [section])).ms);
}
row('One source: newest 50', time(() => db.selectObjects('SELECT ID, Title FROM Items WHERE SourceID = ? ORDER BY PublishedAt DESC LIMIT 50', [sources[3].id])).ms);
const sub = allSubs[0];
row('A subcategory in Articles: newest 50', time(() => db.selectObjects("SELECT ID, Title FROM Items WHERE CategoryShown = ? AND Section = 'Articles' AND NOT InTrash ORDER BY PublishedAt DESC LIMIT 50", [sub])).ms);
row('Favorites, open, every section', time(() => db.selectObjects('SELECT ID, Title, Section FROM Items WHERE IsFavorite AND DoneAt IS NULL ORDER BY FavoritedAt DESC LIMIT 50')).ms);
row('A tag across sections: newest 50', time(() => db.selectObjects('SELECT i.ID, i.Title FROM ItemTags t JOIN Items i ON i.ID = t.ItemID WHERE t.TagID = ? AND NOT i.InTrash ORDER BY i.PublishedAt DESC LIMIT 50', [tags[0]])).ms);
row('Search: one word, newest 50', time(() => db.selectObjects("SELECT rowid FROM ItemSearch WHERE ItemSearch MATCH 'telescope nebula' ORDER BY rowid DESC LIMIT 50")).ms);
let k = 0;
const ctx = time(() => contextFor(db, ids[(k += 1) % ids.length]), 39);
row('Context panel for one item (median of 39 items)', ctx.ms);
const each = ids.map((id) => ({ id, ms: time(() => contextFor(db, id), 1).ms }));
const worst = Math.max(...each.map((e) => e.ms));
if (process.argv.includes('--slow')) {
  const w = each.find((e) => e.ms === worst);
  const it = db.selectObject('SELECT ID, Section, CategoryID, AuthorKey, SourceID, StoryHash, URLKey FROM Items WHERE ID = ?', [w.id]);
  console.log('slowest', w, it, 'tags', db.selectValues('SELECT TagID FROM ItemTags WHERE ItemID = ?', [w.id]),
    'out links', db.selectValue('SELECT count(*) FROM ItemOutLinks WHERE ItemID = ?', [w.id]));
  globalThis.SLOW = w.id;
  const real = { o: db.selectObjects.bind(db), v: db.selectValues.bind(db), a: db.selectArrays.bind(db), x: db.selectObject.bind(db), vv: db.selectValue.bind(db) };
  const wrap = (f, name) => (sql, b) => { const t = performance.now(); const r = f(sql, b); const ms = performance.now() - t; if (ms > 2) process.stderr.write(`${ms.toFixed(1)} ms ${name}: ${String(sql).replace(/\s+/g, ' ').slice(0, 160)}\n`); return r; };
  db.selectObjects = wrap(real.o, 'objects'); db.selectValues = wrap(real.v, 'values'); db.selectArrays = wrap(real.a, 'arrays'); db.selectObject = wrap(real.x, 'object'); db.selectValue = wrap(real.vv, 'value');
  contextFor(db, w.id);
  Object.assign(db, { selectObjects: real.o, selectValues: real.v, selectArrays: real.a, selectObject: real.x, selectValue: real.vv });
}
row('Context panel, slowest of 40 items', worst);
row('Every same-person suggestion in the library (a People page)', time(() => db.selectObjects('SELECT * FROM PersonSuggestions'), 3).ms);

/* ------------------------------------------------------------------ writes */

const batch = db.selectValues("SELECT ID FROM Items WHERE Section = 'Articles' AND IsUnread LIMIT 500");
row('Marking 500 read, triggers live', time(() => { db.exec('BEGIN'); db.exec({ sql: `UPDATE Items SET ReadAt = ${NOW} WHERE ID IN (${batch})` }); db.exec('ROLLBACK'); }, 3).ms);
row('Marking a whole section read (totals paused, recounted)', time(() => {
  db.exec('BEGIN; INSERT INTO TotalsPaused VALUES (1);'); db.exec(`UPDATE Items SET ReadAt = ${NOW} WHERE Section = 'Articles' AND ReadAt IS NULL`);
  db.exec('DELETE FROM TotalsPaused'); rebuildTotals(db); db.exec('ROLLBACK');
}, 3).ms);
row('Emptying the Trash (1% of items, 30 days old)', time(() => { db.exec('BEGIN'); emptyTrash(db, NOW - 30 * DAY); db.exec('ROLLBACK'); }, 3).ms);

const pages = db.selectValue('PRAGMA page_count') * db.selectValue('PRAGMA page_size');
console.log(`\n${ITEMS.toLocaleString()} items, ${SOURCES} sources: ${(pages / 1e6).toFixed(0)} MB\n`);
console.log('| What | Here (ms) | Pixel 3a, estimated (ms) | |\n| --- | ---: | ---: | --- |');
for (const r of rows) (process.env.QUIET ? process.stderr.write.bind(process.stderr) : console.log)(`| ${r.label} | ${r.ms} | ${r.phone} | ${r.extra} |`);
if (process.argv.includes('--plans')) {
  for (const sql of ["SELECT ID FROM Items WHERE Section = 'Articles' AND NOT InTrash ORDER BY PublishedAt DESC LIMIT 50",
    'SELECT ID FROM Items WHERE IsFavorite AND DoneAt IS NULL ORDER BY FavoritedAt DESC LIMIT 50']) {
    console.log(sql, db.selectObjects(`EXPLAIN QUERY PLAN ${sql}`).map((p) => p.detail));
  }
}
