// Measures schema version 2 at the size the Requirements set: 1,000 sources and 100,000
// items, with people, tags, tasks and notes, in SQLite's WebAssembly build (the app's).
//   node db/v2/measure.js            (about a minute)
//   ITEMS=20000 node db/v2/measure.js
//   node db/v2/measure.js --slow   (also prints each query the slowest Context panel ran over 2 ms)
//   node db/v2/measure.js --plans  (and two query plans)
// Times are medians of 7 runs here; the Pixel 3a has measured about 5 times slower
// (docs/data-model-v1.md, "Measured at full size").

import { openLibrary } from './testing.js';
import { totalsMismatches, rebuildTotals } from './totals.js';
import { contextFor } from './context.js';
import { emptyTrash } from './trash.js';
import { urlKey } from './links.js';

const ITEMS = Number(process.env.ITEMS || 100_000);
const SOURCES = 1_000;
const NOW = Date.UTC(2026, 10, 11);
const DAY = 86_400_000;
const SECTIONS = ['Articles', 'Events', 'Forums', 'Social', 'Podcasts', 'Videos'];
const SHARE = [0.35, 0.05, 0.15, 0.25, 0.1, 0.1];
const KIND = { Articles: 'Post', Events: 'Event', Forums: 'Thread', Social: 'Post', Podcasts: 'Full', Videos: 'Video' };
const SOURCE_KIND = { Articles: 'Site', Events: 'Calendar', Forums: 'Forum', Social: 'Account', Podcasts: 'Show', Videos: 'Channel' };
const WORDS = ('backup restore server network router storage library garden bread telescope forum thread video podcast episode ' +
  'privacy design kitchen camera trail weather market council school music history science climate energy repair bike ' +
  'photo lens tram coffee harbor island festival budget housing transit bridge museum river nebula sourdough proxy').split(' ');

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
db.exec('BEGIN');
const ins = (/** @type {string} */ sql, /** @type {any[]} */ bind) => { db.exec({ sql, bind }); return db.selectValue('SELECT last_insert_rowid()'); };
const cats = [];
for (let c = 0; c < 9; c += 1) {
  const id = ins('INSERT INTO Categories (Key, Name) VALUES (?, ?)', [`cat${c}`, `Category ${c}`]);
  const subs = [];
  for (let s = 0; s < 7; s += 1) subs.push(ins('INSERT INTO Categories (Key, Name, ParentID) VALUES (?, ?, ?)', [`cat${c}-${s}`, `Sub ${c}.${s}`, id]));
  cats.push({ id, subs });
}
const allSubs = cats.flatMap((c) => c.subs);
const tags = Array.from({ length: 50 }, (_, n) => ins('INSERT INTO Tags (Key, Name) VALUES (?, ?)', [`tag${n}`, `tag ${n}`]));
const people = Array.from({ length: 300 }, (_, n) => ins('INSERT INTO People (Key, Name) VALUES (?, ?)', [`p${n}`, `Person ${n}`]));
const sources = [];
for (let s = 0; s < SOURCES; s += 1) {
  let r = rand(); let k = 0; while (r > SHARE[k] && k < 5) { r -= SHARE[k]; k += 1; }
  const section = SECTIONS[k];
  const cat = rand() < 0.8 ? pick(allSubs) : null;
  sources.push({ section, cat, id: ins('INSERT INTO Sources (Key, Section, SourceKind, Name, Address, Format, CategoryID) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [`src${s}`, section, SOURCE_KIND[section], `Source ${s}`, `https://s${s}.example/feed`, 'RSS', cat]) });
}
// Some people confirmed at some sources.
for (let n = 0; n < 300; n += 1) {
  db.exec({ sql: "INSERT INTO PersonIdentities (Key, PersonID, Kind, Value, SourceID, Answer) VALUES (?, ?, 'Byline', ?, ?, 'Yes')",
    bind: [`id${n}`, people[n], `person ${n}`, pick(sources).id] });
}
// Filing is set as the item goes in, as the write layer does (db/v2/store.js).
const itemSql = 'INSERT INTO Items (Key, SourceID, Section, Kind, Title, Author, URL, URLKey, PublishedAt, ReadAt, FavoritedAt, DoneAt, StoryHash, TrashedAt, CategoryID, FiledBy) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)';
const urls = [];
for (let n = 0; n < ITEMS; n += 1) {
  const src = pick(sources);
  const when = NOW - Math.floor(rand() * 730 * DAY);
  const url = `https://s${src.id}.example/${n}`;
  const read = rand() < 0.7 ? when + DAY : null;
  const fav = rand() < 0.02 ? when + DAY : null;
  const id = ins(itemSql, [`i${n}`, src.id, src.section, KIND[src.section], words(6), rand() < 0.1 ? `Person ${Math.floor(rand() * 300)}` : `Writer ${Math.floor(rand() * 5000)}`,
    url, urlKey(url), when, read, fav, fav && rand() < 0.3 ? when + 2 * DAY : null, rand() < 0.03 ? Math.floor(rand() * 2000) : null, rand() < 0.01 ? NOW - 40 * DAY : null, src.cat, src.cat ? 'Source' : null]);
  const links = urls.length && rand() < 0.15 ? JSON.stringify([urlKey(pick(urls)), urlKey(pick(urls))]) : null;
  db.exec({ sql: 'INSERT INTO ItemBodies (ItemID, ExternalID, Summary, Content, Links) VALUES (?, ?, ?, ?, ?)',
    bind: [id, `e${n}`, `<p>${words(30)}</p>`, `<p>${words(120)}</p>`, links] });
  if (src.section === 'Events') db.exec({ sql: 'INSERT INTO EventDetails (ItemID, StartsAt, Place) VALUES (?, ?, ?)', bind: [id, when + 14 * DAY, 'A place'] });
  else if (src.section === 'Forums') db.exec({ sql: 'INSERT INTO ThreadDetails (ItemID, Replies, LastActivityAt) VALUES (?, ?, ?)', bind: [id, Math.floor(rand() * 200), when] });
  else if (src.section === 'Social') db.exec({ sql: 'INSERT INTO PostDetails (ItemID, Network, Account) VALUES (?, ?, ?)', bind: [id, 'Mastodon', `@a${src.id}@example.social`] });
  else if (src.section === 'Podcasts') db.exec({ sql: 'INSERT INTO EpisodeDetails (ItemID, AudioURL, DurationSeconds) VALUES (?, ?, ?)', bind: [id, `${url}.mp3`, 3600] });
  else if (src.section === 'Videos') db.exec({ sql: 'INSERT INTO VideoDetails (ItemID, Platform, VideoID) VALUES (?, ?, ?)', bind: [id, 'YouTube', `v${n}`] });
  else db.exec({ sql: 'INSERT INTO ArticleDetails (ItemID, WordCount) VALUES (?, ?)', bind: [id, 900] });
  if (rand() < 0.2) db.exec({ sql: 'INSERT OR IGNORE INTO ItemTags (ItemID, TagID) VALUES (?, ?)', bind: [id, pick(tags)] });
  if (rand() < 0.03) db.exec({ sql: 'INSERT INTO Moments (Key, Kind, ItemID, Quote) VALUES (?, ?, ?, ?)', bind: [`m${n}`, 'Highlight', id, words(12)] });
  if (rand() < 0.02) db.exec({ sql: 'INSERT INTO Tasks (Key, Title, FromItemID, DueAt) VALUES (?, ?, ?, ?)', bind: [`t${n}`, words(4), id, NOW + Math.floor(rand() * 30) * DAY] });
  if (n % 50 === 0) urls.push(url);
}
db.exec('COMMIT');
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
row('A subcategory in Articles: newest 50', time(() => db.selectObjects("SELECT ID, Title FROM Items WHERE CategoryID = ? AND Section = 'Articles' AND NOT InTrash ORDER BY PublishedAt DESC LIMIT 50", [sub])).ms);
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
