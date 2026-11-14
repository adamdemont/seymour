// A year of logs for a 200-feed library, the designed way and the plain way.
//   npm run measure:logs     (about a minute)
//
// The designed way (docs/logs.md): problems counted instead of repeated, routine events
// folded, request details kept for 7 days, everything else forever. The plain way: one
// row with its message written out for every request, event and failure, kept forever,
// which is what "record everything, keep it forever" means without that design.
//
// The day modeled: Seymour open 8 hours, 200 feeds checked hourly, sync checking every
// minute, a few dozen article fetches, lookups and downloads, and a realistic share of
// trouble: 5 feeds that keep failing, 6 that fail now and then, slow feeds, failed
// article fetches, and a sync sign-out, low storage and an app error now and then.

import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { openLibrary } from './testing.js';
import { Logbook, cleanAddress, searchLog } from './logbook.js';
import { render, renderRequest } from './log-catalog.js';

const DAYS = Number(process.env.DAYS || 365);
const FEEDS = 200;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const START = Date.UTC(2026, 0, 1, 12);

let seed = 11;
const rand = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const int = (n) => Math.floor(rand() * n);

const feedName = (f) => `Feed number ${f}`;
const feedUrl = (f) => `https://site${f}.example.com/feeds/items/default?alt=rss&key=abc${f}`;
const CHRONIC = new Set([3, 17, 42, 99, 150]); // keep failing all year
const FLAKY = new Set([5, 8, 60, 77, 120, 181]); // fail 5% of checks
const SLOW = new Set([11, 12]); // usually over 10 seconds

/* ------------------------------------------------------------------ the plain way */

async function plainDb() {
  const sqlite3 = await sqlite3InitModule();
  const db = new sqlite3.oo1.DB(':memory:');
  db.exec(`CREATE TABLE Logs (ID INTEGER PRIMARY KEY AUTOINCREMENT, Timestamp INTEGER NOT NULL, Source TEXT NOT NULL, LogLevel TEXT NOT NULL,
      Description TEXT NOT NULL, Detail TEXT, DurationMs INTEGER, FeedID INTEGER, ItemID INTEGER) STRICT;
    CREATE INDEX LogsTime ON Logs (Timestamp);
    CREATE INDEX LogsProblems ON Logs (Timestamp) WHERE LogLevel IN ('Warning', 'Error');`);
  const stmt = db.prepare('INSERT INTO Logs (Timestamp, Source, LogLevel, Description, Detail, DurationMs, FeedID, ItemID) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  return {
    db,
    write: (t, source, level, text, detail, ms = null, feedId = null, itemId = null) => stmt.bind([t, source, level, text, detail, ms, feedId, itemId]).stepReset(),
    close: () => { stmt.finalize(); db.close(); },
  };
}

/* ------------------------------------------------------------------ one simulated year */

async function simulate() {
  const db = await openLibrary();
  let t = START;
  const now = () => t;
  const log = new Logbook(db, { now });
  const plain = await plainDb();

  const request = (r) => {
    log.request(r);
    const { host, path } = cleanAddress(r.url);
    const detail = `${r.purpose} ${r.via ?? 'Relay'} ${host}${path ?? ''} ${r.status ?? r.failure} ${Math.round(r.ms)} ms ${r.bytes ?? ''} bytes ${r.note ?? ''}`;
    plain.write(t, 'Feeds', 'Debug', `Requested ${host}${path ?? ''}: ${r.status ?? r.failure} in ${Math.round(r.ms)} ms`, detail, Math.round(r.ms), r.feedId ?? null, r.itemId ?? null);
  };
  const problem = (code, params, opts, source = 'Feeds', level = 'Warning') => {
    log.problem(code, params, opts);
    plain.write(t, source, level, render(code, params), opts?.detail ?? null, null, opts?.feedId ?? null, opts?.itemId ?? null);
  };
  const event = (code, params, opts = {}, source = 'Feeds', level = 'Normal') => {
    log.event(code, params, opts);
    plain.write(t, source, level, render(code, params), opts.detail ?? null, opts.durationMs ?? null, opts.feedId ?? null, opts.itemId ?? null);
  };
  const clear = (signal, opts) => log.clear(signal, opts);

  for (let day = 0; day < DAYS; day += 1) {
    const dayStart = START + day * DAY;
    db.exec('BEGIN'); plain.db.exec('BEGIN');
    for (let hour = 0; hour < 8; hour += 1) {
      // A refresh run: every feed, one transaction.
      t = dayStart + hour * HOUR;
      let newItems = 0; let failed = 0;
      for (let f = 0; f < FEEDS; f += 1) {
        t += 150;
        const fails = CHRONIC.has(f) || (FLAKY.has(f) && rand() < 0.05);
        const ms = SLOW.has(f) ? 11_000 + int(5000) : 80 + int(900);
        if (fails) {
          failed += 1;
          const gone = f === 42 || f === 150;
          request({ url: feedUrl(f), purpose: 'Feed', status: gone ? 404 : null, failure: gone ? null : 'Timeout', ms: gone ? 300 : 30_000, feedId: f });
          if (gone) problem('feed.gone', { feed: feedName(f), status: 404 }, { feedId: f, detail: 'HTTP 404 Not Found' }, 'Feeds', 'Error');
          else problem('feed.unreachable', { feed: feedName(f), reason: 'no answer within 30 seconds' }, { feedId: f, detail: 'Timed out after 30,000 ms' });
        } else {
          const changed = rand() < 0.15;
          request({ url: feedUrl(f), purpose: 'Feed', status: changed ? 200 : 304, ms, bytes: changed ? 20_000 + int(200_000) : null, feedId: f, note: changed ? null : 'Not modified' });
          if (changed) newItems += 1 + int(4);
          clear('feed-ok', { feedId: f });
          if (SLOW.has(f)) problem('feed.slow', { feed: feedName(f), seconds: Math.round(ms / 1000) }, { feedId: f });
        }
      }
      event('feeds.checked', { checked: FEEDS, newItems, failed }, { durationMs: 40_000 + int(20_000) });

      // Everything else in the hour: sync every minute, reading, fetching.
      for (let m = 0; m < 60; m += 1) {
        t = dayStart + hour * HOUR + m * 60_000 + 30_000;
        request({ url: 'https://content.dropboxapi.com/2/files/list_folder', purpose: 'Sync', ms: 150 + int(300), status: 200, bytes: 400 });
        if (rand() < 0.12) event('sync.synced', { provider: 'Dropbox', sent: 1 + int(20), received: int(10) }, { durationMs: 300 + int(900) }, 'Sync');
        if (rand() < 0.04) event('items.marked', { count: 1 + int(40), state: 'read' }, {}, 'Items');
        if (rand() < 0.1) {
          const itemId = 100_000 + int(900_000);
          const site = `news${int(50)}.example.org`;
          const ok = site !== 'news7.example.org' && rand() > 0.02; // one site blocks it; others fail now and then
          request({ url: `https://${site}/2026/story-${itemId}`, purpose: 'Full text', status: ok ? 200 : 403, ms: 400 + int(2000), bytes: ok ? 80_000 : 300, itemId });
          if (ok) clear('site-full-text-ok', { about: site });
          else problem('item.full-text-failed', { site }, { about: site, itemId, detail: 'HTTP 403 Forbidden' }, 'Items');
        }
        if (rand() < 0.06) request({ url: 'https://www.googleapis.com/youtube/v3/videos?id=abc&part=contentDetails', purpose: 'Lookup', status: 200, ms: 120 + int(200), bytes: 2000 });
        if (rand() < 0.04) event('app.debug', { text: 'Detected a feed type: podcast, audio enclosures in 20 of 20 items' }, {}, 'Feeds', 'Debug');
      }
      if (rand() < 0.4) {
        const itemId = 200_000 + int(9000);
        request({ url: `https://traffic.megaphone.fm/EPISODE${itemId}.mp3`, purpose: 'Media', status: 206, ms: 9000, bytes: 80_000_000, itemId });
        event('download.done', { item: `Episode ${itemId}`, size: 80_000_000 }, { itemId }, 'Downloads');
      }
    }
    // Now and then.
    if (day % 30 === 10) { problem('sync.signed-out', { provider: 'Dropbox' }, {}, 'Sync', 'Error'); t += HOUR; clear('sync-ok'); }
    if (day % 90 === 45) { problem('storage.low', { free: 800e6 }, {}, 'Offline and storage'); t += DAY / 4; clear('storage-ok'); }
    if (day % 30 === 20) problem('app.error', { where: 'Organize', reason: 'a list didn\'t load' }, { about: 'organize-list', detail: 'TypeError: x is undefined\n    at render (organize.js:120:5)' }, 'App', 'Error');
    if (day % 7 === 3) event('settings.changed', { setting: 'Theme', from: 'Midnight', to: 'Paper' }, { about: 'theme' }, 'App');
    if (day % 3 === 0) event('feed.added', { feed: `New feed ${day}`, items: 20 + int(200) }, { feedId: 1000 + day });
    log.purge({ keepDays: null, keepRequestDays: 7 });
    db.exec('COMMIT'); plain.db.exec('COMMIT');
  }
  t = START + DAYS * DAY;
  return { db, log, plain };
}

/* ------------------------------------------------------------------ results */

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
function time(fn, runs = 5) {
  const times = []; let value;
  for (let r = 0; r < runs; r += 1) { const s = performance.now(); value = fn(); times.push(performance.now() - s); }
  return { ms: median(times), value };
}
function bytesOf(db, tables) {
  const rows = db.selectObjects('SELECT name, sum(pgsize) AS bytes FROM dbstat GROUP BY name');
  return rows.filter((r) => tables.some((tb) => r.name === tb || r.name.startsWith(tb))).reduce((s, r) => s + r.bytes, 0);
}
const mb = (b) => `${(b / 1e6).toFixed(1)} MB`;

const t0 = performance.now();
const { db, log, plain } = await simulate();
const simMs = performance.now() - t0;
const now = START + DAYS * DAY;

const counts = {
  timeline: db.selectValue('SELECT count(*) FROM Logs'),
  problems: db.selectValue('SELECT count(*) FROM Problems'),
  open: db.selectValue('SELECT count(*) FROM Problems WHERE ResolvedAt IS NULL'),
  requests: db.selectValue('SELECT count(*) FROM Requests'),
  plain: plain.db.selectValue('SELECT count(*) FROM Logs'),
};
const designed = bytesOf(db, ['Logs', 'Problems', 'Requests', 'sqlite_autoindex_Problems']);
const plainBytes = bytesOf(plain.db, ['Logs']);

console.log(`${DAYS} days, ${FEEDS} feeds (simulated in ${(simMs / 1000).toFixed(0)} s)\n`);
console.log('Size after a year');
console.log(`  Designed: ${mb(designed)}  (${counts.timeline.toLocaleString()} timeline entries, ${counts.problems.toLocaleString()} problems of which ${counts.open} open, ${counts.requests.toLocaleString()} request details from the last 7 days)`);
console.log(`  Plain:    ${mb(plainBytes)}  (${counts.plain.toLocaleString()} rows)`);
console.log(`  The plain way is ${(plainBytes / designed).toFixed(0)} times bigger, and grows by about that much every year.\n`);

// One refresh written the designed way only: 200 request details, the problems of the
// failing feeds, and the summary, in the run's own transaction.
const refresh = time(() => {
  db.exec('BEGIN');
  for (let f = 0; f < FEEDS; f += 1) {
    if (CHRONIC.has(f)) {
      log.request({ url: feedUrl(f), purpose: 'Feed', failure: 'Timeout', ms: 30_000, feedId: f });
      log.problem('feed.unreachable', { feed: feedName(f), reason: 'no answer within 30 seconds' }, { feedId: f });
    } else {
      log.request({ url: feedUrl(f), purpose: 'Feed', status: 304, ms: 200, feedId: f, note: 'Not modified' });
      log.clear('feed-ok', { feedId: f });
    }
  }
  log.event('feeds.checked', { checked: FEEDS, newItems: 12, failed: CHRONIC.size });
  db.exec('ROLLBACK');
});
console.log('Writing');
console.log(`  A refresh of ${FEEDS} feeds, with its request details and problems: ${refresh.ms.toFixed(1)} ms`);
const purge = time(() => { db.exec('BEGIN'); log.purge({ keepRequestDays: 7 }); db.exec('ROLLBACK'); }, 3);
console.log(`  The daily clean-up: ${purge.ms.toFixed(1)} ms\n`);

const queries = [
  ['Needs attention: open problems, errors first', `SELECT * FROM Problems WHERE ResolvedAt IS NULL AND DismissedAt IS NULL
    ORDER BY LogLevel = 'Error' DESC, LastSeenAt DESC`],
  ['Recent problems widget (last 7 days)', `SELECT * FROM Problems WHERE LastSeenAt >= ${now - 7 * DAY} ORDER BY LastSeenAt DESC LIMIT 20`],
  ['Timeline, newest 200', 'SELECT * FROM Logs ORDER BY Timestamp DESC LIMIT 200'],
  ['Timeline with request details, newest 200', `SELECT * FROM (SELECT ID, Timestamp, 'log' AS k FROM Logs ORDER BY Timestamp DESC LIMIT 200)
    UNION ALL SELECT * FROM (SELECT ID, Timestamp, 'request' FROM Requests ORDER BY ID DESC LIMIT 200) ORDER BY Timestamp DESC LIMIT 200`],
  ['Errors only, the whole year', "SELECT * FROM Logs WHERE LogLevel = 'Error' ORDER BY Timestamp DESC LIMIT 200"],
  ['Sync area, last 30 days', `SELECT * FROM Logs WHERE Source = 'Sync' AND Timestamp >= ${now - 30 * DAY} ORDER BY Timestamp DESC LIMIT 200`],
  ['One feed: its problems, entries and requests', `SELECT (SELECT count(*) FROM Problems WHERE SourceID = 3 AND ResolvedAt IS NULL),
    (SELECT count(*) FROM (SELECT * FROM Logs WHERE SourceID = 3 ORDER BY Timestamp DESC LIMIT 50)),
    (SELECT count(*) FROM (SELECT * FROM Requests WHERE SourceID = 3 ORDER BY ID DESC LIMIT 50))`],
  ['Needs attention per source (open problems per source)', 'SELECT SourceID, max(LogLevel) FROM Problems WHERE ResolvedAt IS NULL AND SourceID IS NOT NULL GROUP BY SourceID'],
];
console.log('Logs tab, after a year');
for (const [label, sql] of queries) {
  const r = time(() => db.selectObjects(sql));
  console.log(`  ${r.ms.toFixed(2).padStart(7)} ms  ${label} (${r.value.length} rows)`);
}
const searches = [['number 42', 'a feed\'s name'], ['gone', 'a word from a message'], ['timeout', 'a word from request details'], ['dropboxapi', 'a host']];
for (const [q, what] of searches) {
  const r = time(() => searchLog(db, q, { since: now - 90 * DAY }));
  console.log(`  ${r.ms.toFixed(2).padStart(7)} ms  Search the last 90 days for ${what}, "${q}" (${r.value.length} shown)`);
}
const plainSearch = time(() => plain.db.selectValue(`SELECT count(*) FROM Logs WHERE Timestamp >= ${now - 90 * DAY} AND Description LIKE '%number 42%'`), 3);
console.log(`  ${plainSearch.ms.toFixed(2).padStart(7)} ms  The same search the plain way`);
const plainErrors = time(() => plain.db.selectObjects("SELECT * FROM Logs WHERE LogLevel = 'Error' ORDER BY Timestamp DESC LIMIT 200"), 3);
console.log(`  ${plainErrors.ms.toFixed(2).padStart(7)} ms  Errors only, the plain way (${plain.db.selectValue("SELECT count(*) FROM Logs WHERE LogLevel = 'Error'").toLocaleString()} error rows to read through)`);

console.log('\nWhat Needs attention shows at the end of the year');
for (const p of db.selectObjects("SELECT * FROM Problems WHERE ResolvedAt IS NULL ORDER BY LogLevel = 'Error' DESC, LastSeenAt DESC LIMIT 8")) {
  console.log(`  ${p.LogLevel.padEnd(7)} ${render(p.Code, JSON.parse(p.Params))}  (${p.Count.toLocaleString()} times)`);
}
plain.close();
db.close();
