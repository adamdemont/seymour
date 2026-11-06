// Times every named query the app runs (core/queries.js) on a library the size the
// Requirements set: 1,000 feeds and 100,000 items, built by db/sample-library.js.
//   npm run measure:queries               (about a minute)
//   npm run measure:queries -- --json     (the results as JSON too)
//   ITEMS=20000 npm run measure:queries   (a smaller library)
//   SAVE=lib.db npm run measure:queries   (keeps the library it built in a file)
//   LIBRARY=lib.db npm run measure:queries (reuses it, with today's schema applied)
//
// Each query is prepared once, as the library worker does, run once to warm up, then
// timed as the median of seven runs. The estimate for the Pixel 3a is five times the
// time here (spike 1 measured it at four to five times slower than the development
// machine). The targets come from the core's checks: lists open in 10 ms (0.7.10; their
// first 50 rows, then the rest fill in within 50), Dashboard
// widgets 50 ms (0.9), search 300 ms (0.6.1), Logs views 3 ms (0.14). The plan of every
// query is printed too, so a full scan or a sort into a temporary tree shows up by name.

import { readFileSync, writeFileSync } from 'node:fs';
import { openLibrary, sqlite, SCHEMA } from './testing.js';
import { registerPlainText } from './plain-text.js';
import { buildLibrary, NOW, VOCAB } from './sample-library.js';
import { QUERIES } from '../core/queries.js';
import { LibraryOps } from '../workers/library-ops.js';

const ITEMS = Number(process.env.ITEMS || 100_000);
const RUNS = 7;
const PHONE = 5;
const DAY = 86_400_000;
const json = process.argv.includes('--json');

/** The target a query is held to, by what it draws. */
function targetOf(/** @type {string} */ name, variant = '') {
  if (name === 'items.search') return 300;
  // Rows that fill in under the first ones, after the list has opened.
  if (/widened|Load more/.test(variant)) return 50;
  if (name.startsWith('dashboard.')) return 50;
  if (name.startsWith('logs.') || name === 'problems.open') return 3;
  if (name.startsWith('housekeeping.') || name === 'items.forRules' || name === 'sync.deletedItems' || name === 'feeds.due' || name === 'feeds.olderUnfinished' || name === 'items.externalIds' || name === 'platform.refreshDue' || name === 'items.shorts') return 100; // background work, not a screen
  return 10;
}

const median = (/** @type {number[]} */ xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

/** A saved library, with today's schema applied so new indexes and triggers are there. */
async function loadLibrary(/** @type {string} */ file) {
  const s3 = await sqlite();
  const bytes = new Uint8Array(readFileSync(file));
  const loaded = new s3.oo1.DB(':memory:');
  const p = s3.wasm.allocFromTypedArray(bytes);
  const rc = s3.capi.sqlite3_deserialize(loaded.pointer, 'main', p, bytes.length, bytes.length, s3.capi.SQLITE_DESERIALIZE_FREEONCLOSE | s3.capi.SQLITE_DESERIALIZE_RESIZEABLE);
  if (rc) throw new Error(`Couldn't read ${file} (${rc})`);
  loaded.exec('PRAGMA foreign_keys = ON');
  registerPlainText(loaded);
  loaded.exec(SCHEMA);
  return loaded;
}

const t0 = performance.now();
const db = process.env.LIBRARY ? await loadLibrary(process.env.LIBRARY) : await openLibrary();
const built = process.env.LIBRARY ? { ms: performance.now() - t0 } : buildLibrary(db, { items: ITEMS });
db.exec('ANALYZE');
const ops = new LibraryOps(db);
if (process.env.SAVE) writeFileSync(process.env.SAVE, (await sqlite()).capi.sqlite3_js_db_export(db.pointer));
const busiest = db.selectObject('SELECT f.ID AS id, f.Key AS key FROM Items i JOIN Feeds f ON f.ID = i.FeedID GROUP BY f.ID ORDER BY count(*) DESC LIMIT 1');
const types = db.selectValues('SELECT ItemType FROM Items GROUP BY ItemType ORDER BY count(*) DESC');
const common = VOCAB[3];
const month = NOW - 30 * DAY;

/** @type {[string, string, Record<string, unknown>][]} name, variant, params */
const CASES = [
  ['totals.sidebar', '', {}],
  // A list opens with its first 50 (app/screens/Items.jsx), then widens to 200.
  ...['unread', 'all', 'today', 'favorites', 'saved', 'halfFinished', 'uncategorized'].map((view) => /** @type {[string, string, any]} */ (['items.view', `${view}, opening (50)`, { view, limit: 50 }])),
  ...['unread', 'all', 'today', 'favorites', 'saved', 'halfFinished', 'uncategorized'].map((view) => /** @type {[string, string, any]} */ (['items.view', `${view}, widened (200)`, { view }])),
  ['items.view', 'unread, page 6 (Load more)', { view: 'unread', limit: 1200 }],
  ['items.feed', 'busiest feed', { feedKey: busiest.key }],
  ['items.feed', 'busiest feed, unread', { feedKey: busiest.key, unreadOnly: true }],
  ['items.category', 'a category and all under it', { categoryKey: 'c0' }],
  ['items.category', 'a subcategory', { categoryKey: 'c0s0' }],
  ['items.category', 'a topic', { categoryKey: 'c0s0t0' }],
  ['items.type', `the commonest type (${types[0]})`, { type: types[0] }],
  ['items.type', `the rarest type (${types.at(-1)})`, { type: types.at(-1) }],
  ['items.tag', 'a tag', { tagKey: 't0' }],
  ['item.tags', '', { key: 'p5' }],
  ['items.one', '', { key: 'p5' }],
  ['feeds.list', '', {}],
  ['feeds.names', '', {}],
  ['feeds.attention', '', {}],
  ['items.shorts', 'when the Shorts setting changes', {}],
  ['items.byExternalId', 'a linked YouTube video', { externalId: 'yt:video:aaaaaaaaaaa', platform: 'YouTube' }],
  ['themes.all', '', {}],
  ['sync.status', '', {}],
  ['items.halfFinished', 'Episodes', { type: 'Episode' }],
  ['platform.refreshDue', 'YouTube, 20 days', { platform: 'YouTube', before: NOW - 20 * DAY, limit: 5000 }],
  ['feeds.one', '', { key: busiest.key }],
  ['feeds.byUrl', '', { url: 'https://site5.example/feed' }],
  ['categories.all', '', {}],
  ['tags.all', '', {}],
  ['settings.all', '', {}],
  ['feeds.due', 'Check now (all)', { all: true, now: NOW }],
  ['feeds.olderUnfinished', 'on opening', {}],
  ['items.type', 'videos (Video), opening (50)', { type: 'Video', limit: 50 }],
  ['items.externalIds', 'busiest feed', { feedId: busiest.id }],
  ['items.filtered', 'no filter, newest', {}],
  ...['oldest', 'title', 'feed', 'author', 'longest', 'shortest'].map((sort) => /** @type {[string, string, any]} */ (['items.filtered', `no filter, sort ${sort}`, { sort }])),
  ['items.filtered', 'category', { categoryKey: 'c0' }],
  ['items.filtered', 'feed', { feedKey: busiest.key }],
  ['items.filtered', 'tag', { tagKey: 't0' }],
  ['items.filtered', 'type', { type: types[0] }],
  ['items.filtered', 'unread', { unread: true }],
  ['items.filtered', 'starred', { favorites: true }],
  ['items.filtered', 'has notes', { notes: true }],
  ['items.filtered', 'last 30 days', { from: month }],
  ['items.filtered', 'author', { author: 'Author 12' }],
  ['items.filtered', 'category + unread, sort title', { categoryKey: 'c0', unread: true, sort: 'title' }],
  ['housekeeping.oldItems', '', { before: NOW - 365 * DAY }],
  ['housekeeping.trashDue', '', { before: NOW - 7 * DAY }],
  ['storage.counts', '', {}],
  ['dashboard.summary', 'the day everything arrived', { since: NOW - 30 * DAY }],
  ...['activity', 'byCategory', 'byFeed', 'byType', 'heatmap', 'authors', 'progress'].flatMap((w) => /** @type {[string, string, any][]} */ ([
    [`dashboard.${w}`, '30 days', { from: month }],
    [`dashboard.${w}`, 'all time', { from: 0 }],
    [`dashboard.${w}`, '30 days, one category', { from: month, categoryKey: 'c0' }],
  ])),
  ['dashboard.favorites', '', {}],
  ['dashboard.charts', '', {}],
  ...['category', 'feed', 'type', 'author', 'month', 'weekday'].map((grouping) => /** @type {[string, string, any]} */ (['dashboard.chart', `items by ${grouping}, all time`, { grouping, measure: 'items', from: 0 }])),
  ['dashboard.chart', 'unread by month, all time', { grouping: 'month', measure: 'unread', from: 0 }],
  ['searches.all', '', {}],
  ['items.search', `a word in nearly every item (${common})`, { match: `"${common}"` }],
  ['items.search', 'podcast (in 10% of items)', { match: '"podcast"' }],
  ['items.search', 'a phrase ("open source")', { match: '"open source"' }],
  ['items.search', 'an accent (zurich)', { match: '"zurich"' }],
  ['items.search', 'a prefix (secu*)', { match: '"secu"*' }],
  ['items.search', 'a two-letter prefix (se*)', { match: '"se"*' }],
  ['items.search', 'an exclusion (podcast -security)', { match: '("podcast") NOT "security"' }],
  ['items.search', 'titles only', { match: `{Name} : "${common}"` }],
  ['trash.items', '', {}],
  ['trash.feeds', '', {}],
  ['trash.categories', '', {}],
  ['trash.tags', '', {}],
  ['trash.counts', '', {}],
  ['sync.deletedItems', '', {}],
  ['rules.all', '', {}],
  ['items.forRules', 'a page of 500 (a rule reads four for 2,000)', {}],
  ['items.forRules', 'the fourth page', { page: 3 }],
  ['logs.recent', '', {}],
  ['problems.open', '', {}],
];

// Every list on the Items screen opens with its first 50 rows (app/screens/Items.jsx), so
// that's what these measure; the quick views above show the 200 they widen to as well.
const OPENS = new Set(['items.feed', 'items.category', 'items.type', 'items.tag', 'items.filtered', 'items.search']);
for (const c of CASES) if (OPENS.has(c[0]) && c[2].limit == null) { c[2] = { ...c[2], limit: 50 }; c[1] = `${c[1]}, opening (50)`.replace(/^, /, ''); }

const missing = Object.keys(QUERIES).filter((n) => !CASES.some(([c]) => c === n));
if (missing.length) console.warn(`Not measured (add a case): ${missing.join(', ')}`);

/** @type {any[]} */ const results = [];
for (const [name, variant, params] of CASES) {
  const q = QUERIES[name];
  if (!q) { console.warn(`No query ${name}`); continue; }
  const bind = q.bind(params);
  const sql = typeof q.sql === 'function' ? q.sql(params) : q.sql;
  // Exactly as the library worker runs it (workers/library-ops.js), rows and all.
  const run = () => { const r = ops.query(name, params); return Array.isArray(r) ? r.length : r == null ? 0 : 1; };
  const rows = run();
  const times = [];
  for (let r = 0; r < RUNS; r += 1) { const t = performance.now(); run(); times.push(performance.now() - t); }
  const plan = db.selectObjects(`EXPLAIN QUERY PLAN ${sql}`, bind).map((r) => /** @type {string} */ (r.detail));
  const flags = [...new Set(plan.filter((d) => /^SCAN (Items|ItemBodies|Feeds|Logs|ItemTags)\b(?! USING (COVERING )?INDEX)|USE TEMP B-TREE/.test(d)).map((d) => d.replace(/ USING .*/, '')))];
  const ms = median(times);
  const target = targetOf(name, variant);
  results.push({ name, variant, rows, ms, phone: ms * PHONE, target, over: ms * PHONE > target, flags });
}

const pad = (/** @type {string} */ s, /** @type {number} */ n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s.padEnd(n));
console.log(`Library: ${db.selectValue('SELECT count(*) FROM Items').toLocaleString('en-US')} items, ${db.selectValue('SELECT count(*) FROM Feeds').toLocaleString('en-US')} feeds, ${process.env.LIBRARY ? 'loaded' : 'built'} in ${(built.ms / 1000).toFixed(1)} s.`);
console.log(`Times are medians of ${RUNS} runs here; "phone" is ${PHONE} times that, the Pixel 3a estimate.\n`);
console.log(`${pad('query', 22)} ${pad('variant', 36)} ${'rows'.padStart(6)} ${'here'.padStart(8)} ${'phone'.padStart(8)} ${'target'.padStart(7)}  plan`);
for (const r of results) {
  console.log(`${r.over ? '✗' : ' '}${pad(r.name, 21)} ${pad(r.variant, 36)} ${String(r.rows).padStart(6)} ${r.ms.toFixed(2).padStart(6)} ms ${r.phone.toFixed(1).padStart(6)} ms ${String(r.target).padStart(4)} ms  ${r.flags.join('; ')}`);
}
const over = results.filter((r) => r.over);
console.log(`\n${over.length ? `${over.length} over target on the phone estimate: ${[...new Set(over.map((r) => r.name))].join(', ')}` : 'Every query is within its target on the phone estimate.'}`);
if (json) console.log(JSON.stringify(results, null, 1));
db.close();
