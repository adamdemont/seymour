// Every screen's queries at full size (Quality step 2; docs/quality-plan.md): a library of
// 100,000 items with every section filled (db/v2/sample-library.js, everything), and each
// named query in db/v2/queries.js run the way the page runs it (the library worker's
// prepared statements), timed. The Pixel 3a measured about 5 times slower than a computer
// on the first build's schema, so a query's budget here is a fifth of the phone's. The
// library gathers the planner's statistics when it opens, so they're gathered here too.
//   node db/v2/measure-screens.js             (about two minutes)
//   ITEMS=20000 node db/v2/measure-screens.js
//   node db/v2/measure-screens.js --check     (exits 1 when any query is over its budget)

import { syncDevice } from './testing.js';
import { QUERIES } from './queries.js';
import { buildLibrary } from './sample-library.js';

const ITEMS = Number(process.env.ITEMS || 100_000);
const NOW = Date.UTC(2026, 10, 11, 15);
const DAY = 86_400_000;
/**
 * How long a query may take on the Pixel 3a: a screen's list, count or search as you type
 * 100 ms (it feels immediate); one you open now and then (statistics, People and its Same
 * person? suggestions, Following, the Trash, Storage) 300 ms; one that runs in the background,
 * for a file or for Mark all read (checking, keeping favorites, exports and Take it all out,
 * whose sheet fills its counts in as they come, every unread key) 1,500 ms.
 */
const PHONE_BUDGET_MS = 100;
const OCCASIONAL = /^(articles\.(stats|statsBySource|readTimes|authors)|home\.stats|people\.(list|items|questions|candidates)|panel\.peopleQuestions|frame\.(following|trashedWith)|social\.facets|saved\.dusty|storage\.parts)$/;
const BACKGROUND = /^(takeout\.|offline\.|occasions\.|checker\.|.*\.export$|.*\.un(read|played|watched)Keys$|saved\.tagsToClear|home\.fits)/;
const budgetOf = (/** @type {string} */ name) => (BACKGROUND.test(name) ? 1500 : OCCASIONAL.test(name) ? 300 : PHONE_BUDGET_MS);
const PHONE_FACTOR = 5;
const median = (/** @type {number[]} */ xs) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];

const d = await syncDevice(0, { now: () => NOW });
const t0 = performance.now();
buildLibrary(d.db, { items: ITEMS, everything: true });
console.log(`Built ${ITEMS.toLocaleString()} items with every section in ${((performance.now() - t0) / 1000).toFixed(0)} s`);
// What the library does when it opens (workers/library-host.js): the planner's statistics.
if (!process.env.NO_STATS) {
  const t1 = performance.now();
  d.db.exec('PRAGMA analysis_limit = 1000; PRAGMA optimize = 0x10002');
  console.log(`The planner's statistics, as the library gathers them when it opens: ${(performance.now() - t1).toFixed(0)} ms`);
}

const day = new Date(NOW).toISOString().slice(0, 10);
/** What every query may ask for; each takes the parts it uses. */
const base = {
  now: NOW, todayEnd: NOW + DAY, today: day, day, tomorrow: NOW + DAY, limit: 50, lo: NOW, hi: NOW + 7 * DAY, from: NOW - 30 * DAY, to: NOW + 30 * DAY,
  start: NOW - 7 * DAY, end: NOW + 7 * DAY, since: NOW - 30 * DAY, until: NOW + 4 * DAY, before: NOW, doneBefore: NOW - 30 * DAY,
  retryAfter: NOW - 3600_000, quietBefore: NOW - 30 * DAY, minutes: 20, country: 'US', which: 'all', articles: 1, episodes: 1,
  fresh: NOW - 3 * DAY, followedBefore: NOW - 7 * DAY, order: 'newest',
};
/** What a few queries need that would narrow the others' lists (a kind, a tag, a name). */
const own = /** @type {Record<string, any>} */ ({
  'tmdb.cached': { kind: 'tv', id: '1' }, 'people.byName': { name: 'Person 10' }, 'people.byTmdb': { id: '21' },
  // Unfiled holds most of a library: the hardest case for a category's or tag's page.
  'taxonomy.items': { kind: 'unfiled' }, 'taxonomy.sections': { kind: 'unfiled' },
  // A back catalog is offered in Podcasts and Videos only.
  'backlog.keys': { section: 'Podcasts' },
});
for (const name of Object.keys(QUERIES)) if (/^saved\.tag|^tags?\./.test(name)) own[name] = { tag: 'tag1', ...own[name] };
/** What you typed, for the queries that search: a section's list opens without it, as it does on screen. */
const typed = { q: 'telescope', fts: '"telescope"*', like: '%telescope%' };
/** The key a query is about, by what it's about. @param {string} name */
function keyFor(name) {
  if (/^(source|sources|following|attention|channel|show|forum\.source|social\.account)/.test(name) || name === 'screen.episodes' || name === 'screen.show') return name.startsWith('screen.') ? 'show1' : 'src3';
  if (name.startsWith('people.') || name.startsWith('person')) return 'p10';
  if (name.startsWith('project')) return 'pr1';
  if (name.startsWith('journal.')) return 'j5';
  if (name.startsWith('task')) return 't40';
  if (name.startsWith('tag')) return 'tag1';
  return 'i100';
}

const rows = [];
const failed = [];
for (const [name, q] of Object.entries(QUERIES)) {
  const sql = typeof q.sql === 'function' ? q.sql({}) : q.sql;
  const params = { ...base, ...(/search|find|byName|byUrl|lookup/i.test(name) ? typed : {}), ...own[name], key: keyFor(name), section: own[name]?.section ?? (/lower\(i?\.?Section\) = \?/.test(sql) ? 'articles' : 'Articles') };
  try {
    const ts = [];
    for (let r = 0; r < 5; r += 1) {
      const t = performance.now();
      d.ops.query(name, params);
      ts.push(performance.now() - t);
    }
    rows.push({ name, ms: median(ts) });
  } catch (e) {
    failed.push(`${name}: ${String(/** @type {any} */ (e)?.message ?? e).slice(0, 120)}`);
  }
}
rows.sort((a, b) => b.ms - a.ms);
// --plans a,b: how SQLite runs those queries, to find what they scan.
const planned = process.argv.find((x) => x.startsWith('--plans='))?.slice(8).split(',') ?? [];
for (const name of planned) {
  const q = QUERIES[name];
  const sql = typeof q.sql === 'function' ? q.sql({}) : q.sql;
  const params = { ...base, key: keyFor(name), section: 'Articles' };
  try {
    const plan = d.db.selectObjects(`EXPLAIN QUERY PLAN ${sql}`, q.bind(params));
    console.log(`\n${name}:\n${plan.map((x) => `  ${x.detail}`).join('\n')}`);
  } catch (e) { console.log(`${name}: ${e}`); }
}
const over = rows.filter((r) => r.ms * PHONE_FACTOR > budgetOf(r.name));
const pages = d.db.selectValue('PRAGMA page_count') * d.db.selectValue('PRAGMA page_size');
console.log(`\n${ITEMS.toLocaleString()} items: ${(pages / 1e6).toFixed(0)} MB; ${rows.length} queries; budgets on the Pixel 3a: ${PHONE_BUDGET_MS} ms for a screen, 300 now and then, 1,500 in the background\n`);
console.log('| Query | Here (ms) | Pixel 3a, estimated (ms) | Budget (ms) |\n| --- | ---: | ---: | ---: |');
for (const r of rows.slice(0, Number(process.env.TOP || 25))) console.log(`| ${r.name} | ${r.ms.toFixed(2)} | ${(r.ms * PHONE_FACTOR).toFixed(1)} | ${budgetOf(r.name)} |`);
if (failed.length) console.log(`\nCouldn't run:\n${failed.join('\n')}`);
console.log(over.length ? `\nOver budget: ${over.map((r) => r.name).join(', ')}` : '\nEvery query is within budget.');
d.close();
if (process.argv.includes('--check') && (over.length || failed.length)) process.exit(1);
