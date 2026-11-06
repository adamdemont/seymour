// Checks the log design: the catalog reads correctly, problems open once, count, rise
// and end, repeats fold, addresses are cleaned, and old details are removed on time.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openLibrary } from './testing.js';
import { CATALOG, AREAS, LEVELS, render, help, renderRequest, formatSize } from './log-catalog.js';
import { Logbook, cleanAddress, searchLog } from './logbook.js';

const DOC = readFileSync(new URL('../docs/logs.md', import.meta.url), 'utf8');
const MIN = 60_000;
const DAY = 86_400_000;

function clock(start = Date.UTC(2026, 9, 1)) {
  let t = start;
  const now = () => t;
  now.add = (ms) => { t += ms; };
  return now;
}

async function setup(options = {}) {
  const db = await openLibrary();
  const now = clock();
  return { db, now, log: new Logbook(db, { now, ...options }) };
}

const entries = (db) => db.selectObjects('SELECT * FROM Logs ORDER BY ID');
const problems = (db) => db.selectObjects('SELECT * FROM Problems ORDER BY ID');

/* ------------------------------------------------------------------ the catalog */

test('every catalog entry is complete and every message fills in', () => {
  const codes = Object.keys(CATALOG);
  assert.ok(codes.length >= 60);
  for (const [code, e] of Object.entries(CATALOG)) {
    assert.match(code, /^[a-z]+(\.[a-z-]+)+$/, code);
    assert.ok(AREAS.includes(e.area), `${code}: area`);
    assert.ok(LEVELS.includes(e.level), `${code}: level`);
    const templates = [e.message, e.tip, e.resolved, ...(e.fixes ?? []).map((f) => f[1])].filter(Boolean);
    const names = new Set(templates.flatMap((t) => [...t.matchAll(/\{(\w+)/g)].map((m) => m[1])));
    const params = Object.fromEntries([...names].map((n) => [n, 2]));
    for (const phase of e.subject ? ['opened', 'raised', 'resolved', 'dismissed', 'expired'] : [undefined]) {
      const text = render(code, { ...params, phase });
      assert.doesNotMatch(text, /[{}[\]]/, `${code} ${phase ?? ''}: ${text}`);
    }
    if (e.subject) {
      assert.ok(['Warning', 'Error'].includes(e.level), `${code}: problems are warnings or errors`);
      assert.ok(e.tip && e.resolved && e.clears, `${code}: a problem needs a tip, a resolved message and what clears it`);
      assert.ok(Array.isArray(e.fixes) && e.fixes.length <= 2, `${code}: up to two fixes`);
      if (e.level === 'Error') assert.ok(e.fixes.length >= 1, `${code}: an error always offers a fix`);
      assert.doesNotMatch(help(code, params).tip, /[{}]/);
      assert.equal(e.fold, undefined, `${code}: problems count instead of folding`);
    } else {
      assert.ok(['Normal', 'Debug'].includes(e.level), `${code}: events are normal or debug`);
      assert.equal(e.tip, undefined, `${code}: events have no tip`);
    }
  }
});

test('the catalog is in US English and plain about counts', () => {
  const text = JSON.stringify(CATALOG);
  for (const word of ['colour', 'favourite', 'organis', 'cancelled', 'licence', 'behaviour', 'centre']) {
    assert.ok(!text.includes(word), word);
  }
  assert.equal(render('feeds.checked', { checked: 1, newItems: 1 }), 'Checked 1 feed and found 1 new item');
  assert.equal(render('feeds.checked', { checked: 200, newItems: 0, failed: 0 }), 'Checked 200 feeds and found 0 new items');
  assert.equal(render('feeds.checked', { checked: 1200, newItems: 37, failed: 2 }), 'Checked 1,200 feeds and found 37 new items; 2 couldn\'t be checked');
  assert.equal(render('storage.low', { free: 734_003_200 }), 'Seymour has 700 MB of space left on this device');
  assert.equal(formatSize(1536), '1.5 KB');
  assert.equal(render('feed.unreachable', { feed: 'Example', reason: 'no answer', phase: 'resolved', count: 14 }), 'Example is working again (it happened 14 times)');
  assert.equal(render('no.such-code', { a: 1 }), 'no.such-code {"a":1}', 'an unknown code still shows something useful');
  assert.equal(renderRequest({ Purpose: 'Feed', Host: 'example.com', Path: '/feed.xml', Status: 304, Ms: 120, Via: 'Relay', Note: 'Not modified' }),
    'Feed: example.com/feed.xml answered 304 in 120 ms through Seymour\'s server; Not modified');
});

test('docs/logs.md lists every code in the catalog', () => {
  const missing = Object.keys(CATALOG).filter((code) => !DOC.includes(`\`${code}\``));
  assert.deepEqual(missing, []);
});

/* ------------------------------------------------------------------ problems */

test('a problem opens once, counts repeats, rises to an error, and ends when the feed works', async () => {
  const { db, now, log } = await setup();
  const first = log.problem('feed.unreachable', { feed: 'Example', reason: 'timed out after 30 seconds' }, { feedId: 7 });
  assert.deepEqual([first.opened, first.level, first.count], [true, 'Warning', 1]);
  now.add(60 * MIN);
  const second = log.problem('feed.unreachable', { feed: 'Example', reason: 'no answer' }, { feedId: 7 });
  assert.deepEqual([second.opened, second.raised, second.count, second.id], [false, false, 2, first.id]);
  assert.equal(entries(db).length, 1, 'repeats don\'t add timeline entries');

  now.add(DAY);
  const third = log.problem('feed.unreachable', { feed: 'Example', reason: 'no answer' }, { feedId: 7 });
  assert.deepEqual([third.raised, third.level], [true, 'Error'], 'three failures over a day');
  const [opened, raised] = entries(db);
  assert.deepEqual([opened.LogLevel, raised.LogLevel], ['Warning', 'Error']);
  assert.equal(render(raised.Code, JSON.parse(raised.Params)), 'Example couldn\'t be reached: no answer (still happening, now needs attention)');

  // Another feed's problem is separate.
  log.problem('feed.unreachable', { feed: 'Other', reason: 'no answer' }, { feedId: 8 });
  assert.equal(problems(db).filter((p) => p.ResolvedAt == null).length, 2);

  now.add(MIN);
  const ended = log.clear('feed-ok', { feedId: 7 });
  assert.deepEqual(ended, [first.id]);
  const p = problems(db).find((x) => x.ID === first.id);
  assert.deepEqual([p.ResolvedBy, p.Count, p.LogLevel], ['Seymour', 3, 'Error']);
  const resolved = entries(db).at(-1);
  assert.equal(resolved.LogLevel, 'Normal');
  assert.equal(render(resolved.Code, JSON.parse(resolved.Params)), 'Example is working again (it happened 3 times)');

  // It happening again later is a new problem with its own history.
  now.add(DAY);
  const again = log.problem('feed.unreachable', { feed: 'Example', reason: 'no answer' }, { feedId: 7 });
  assert.ok(again.opened && again.id !== first.id);
  assert.throws(() => db.exec("INSERT INTO Problems (Code, Subject, Source, LogLevel, FirstSeenAt, LastSeenAt) VALUES ('feed.unreachable', 'feed:7', 'Feeds', 'Warning', 1, 1)"),
    /UNIQUE/, 'only one open problem per code and subject');
  db.close();
});

test('a problem keeps the requests that led to it, with addresses cleaned', async () => {
  const { db, log } = await setup();
  for (let i = 0; i < 8; i += 1) {
    log.request({ url: `https://example.com/private-ab12cd34ef56gh78ij90/basic.ics?token=secret${i}`, purpose: 'Feed', status: 503, ms: 30_000 + i, feedId: 7 });
    log.request({ url: 'https://other.example/feed', purpose: 'Feed', status: 200, ms: 90, feedId: 8 });
  }
  log.problem('feed.unreachable', { feed: 'Calendar', reason: 'the server is busy (503)' }, { feedId: 7, detail: 'HTTP 503 Service Unavailable' });
  const trail = JSON.parse(problems(db)[0].Trail);
  assert.equal(trail.length, 5, 'the last five requests about that feed');
  assert.ok(trail.every((r) => r.host === 'example.com' && r.path === '/•••/basic.ics'));
  assert.ok(!problems(db)[0].Trail.includes('secret'), 'no query strings');
  assert.deepEqual(cleanAddress('https://user:pass@example.com/feed.xml?key=1#top'), { host: 'example.com', path: '/feed.xml' });
  assert.deepEqual(cleanAddress('https://www.youtube.com/feeds/videos.xml'), { host: 'www.youtube.com', path: '/feeds/videos.xml' });
  assert.deepEqual(cleanAddress('not a url'), { host: '(invalid address)', path: null });
  db.close();
});

test('a used-up shared allowance ends when the service answers or when Seymour\'s server stops marking it; a pause only when it stops', async () => {
  const { db, log } = await setup();
  const limit = () => log.problem('connection.shared-limit', { service: 'YouTube', time: '8:00 PM', paused: 'Video lengths' }, { about: 'youtube' }).id;
  const pause = () => log.problem('connection.paused', { service: 'YouTube', why: 'it isn\'t working right now' }, { about: 'youtube' }).id;
  let a = limit();
  assert.deepEqual(log.clear('connection-unpaused', { about: 'youtube' }), [a]);
  a = limit();
  assert.deepEqual(log.clear('connection-ok', { about: 'youtube' }), [a]);
  const b = pause();
  assert.deepEqual(log.clear('connection-ok', { about: 'youtube' }), [], 'a request that worked doesn\'t end a pause');
  assert.deepEqual(log.clear('connection-unpaused', { about: 'youtube' }), [b]);
  db.close();
});

test('dismissing hides a problem until it ends and comes back', async () => {
  const { db, now, log } = await setup();
  const p = log.problem('feed.quiet', { feed: 'Example', date: 'March 3' }, { feedId: 3 });
  log.dismiss(p.id);
  log.problem('feed.quiet', { feed: 'Example', date: 'March 3' }, { feedId: 3 });
  const row = problems(db)[0];
  assert.ok(row.DismissedAt != null && row.ResolvedAt == null && row.Count === 2);
  assert.equal(render(entries(db).at(-1).Code, JSON.parse(entries(db).at(-1).Params)), 'Hid "Example hasn\'t posted anything since March 3"');
  log.clear('feed-new-item', { feedId: 3 });
  now.add(DAY * 100);
  const back = log.problem('feed.quiet', { feed: 'Example', date: 'June 1' }, { feedId: 3 });
  assert.ok(back.opened);
  assert.equal(problems(db).at(-1).DismissedAt, null, 'comes back undismissed');
  db.close();
});

test('you can close a problem yourself; an explicit level only ever rises', async () => {
  const { db, log } = await setup();
  const low = log.problem('storage.low', { free: 900e6 });
  const lower = log.problem('storage.low', { free: 400e6 }, { level: 'Error' });
  assert.deepEqual([lower.raised, lower.level], [true, 'Error']);
  const again = log.problem('storage.low', { free: 950e6 }, { level: 'Warning' });
  assert.equal(again.level, 'Error');
  log.close(low.id);
  assert.equal(problems(db)[0].ResolvedBy, 'You');
  assert.throws(() => log.event('storage.low', {}), /is a problem/);
  assert.throws(() => log.problem('feeds.checked', {}), /isn't a problem/);
  db.close();
});

/* ------------------------------------------------------------------ events */

test('repeats within a code\'s window fold into one entry, adding up what adds up', async () => {
  const { db, now, log } = await setup();
  log.event('sync.synced', { provider: 'Dropbox', sent: 3, received: 1 }, { durationMs: 400 });
  now.add(MIN);
  log.event('sync.synced', { provider: 'Dropbox', sent: 5, received: 0 }, { durationMs: 300 });
  now.add(20 * MIN);
  log.event('sync.synced', { provider: 'Dropbox', sent: 1, received: 2 }, { durationMs: 200 });
  let rows = entries(db);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].Count, 3);
  assert.equal(rows[0].DurationMs, 900);
  assert.equal(render(rows[0].Code, JSON.parse(rows[0].Params)), 'Synced with Dropbox: sent 9 changes, received 3 changes');
  now.add(61 * MIN);
  log.event('sync.synced', { provider: 'Dropbox', sent: 1, received: 0 });
  assert.equal(entries(db).length, 2, 'a new entry after the hour');

  log.event('settings.changed', { setting: 'Items per page', from: 200, to: 100 }, { about: 'items_per_page' });
  log.event('settings.changed', { setting: 'Items per page', from: 100, to: 50 }, { about: 'items_per_page' });
  log.event('settings.changed', { setting: 'Theme', from: 'Midnight', to: 'Paper' }, { about: 'theme' });
  rows = entries(db);
  assert.equal(render(rows[2].Code, JSON.parse(rows[2].Params)), 'Changed Items per page from 200 to 50');
  assert.equal(rows.length, 4, 'a different setting is its own entry');

  // Codes without a window never fold.
  log.event('feeds.checked', { checked: 10, newItems: 1 });
  log.event('feeds.checked', { checked: 10, newItems: 2 });
  assert.equal(entries(db).length, 6);
  db.close();
});

test('a burst of one code folds after 30 a minute, so a runaway can\'t flood the log', async () => {
  const { db, now, log } = await setup();
  for (let i = 0; i < 500; i += 1) { log.event('feed.added', { feed: `Feed ${i}` }, { feedId: i }); now.add(10); }
  const rows = entries(db);
  assert.equal(rows.length, 30);
  assert.equal(rows.at(-1).Count, 471);
  db.close();
});

test('"What to record" decides what is written; problems keep their trail either way', async () => {
  const { db, log } = await setup({ record: 'Warnings and errors' });
  log.request({ url: 'https://example.com/feed', purpose: 'Feed', status: 404, ms: 80, feedId: 1 });
  log.event('feeds.checked', { checked: 1, newItems: 0 });
  log.event('app.debug', { text: 'detail' });
  log.problem('feed.gone', { feed: 'Example', status: 404 }, { feedId: 1 });
  assert.equal(db.selectValue('SELECT count(*) FROM Requests'), 0);
  assert.deepEqual(entries(db).map((e) => e.LogLevel), ['Error']);
  assert.equal(JSON.parse(problems(db)[0].Trail)[0].status, 404);
  log.setRecord('Errors only');
  log.problem('feed.slow', { feed: 'Example', seconds: 12 }, { feedId: 1 });
  assert.equal(problems(db).length, 2, 'the problem is still tracked');
  assert.equal(entries(db).length, 1, 'but its warning isn\'t written to the timeline');
  db.close();
});

test('0.14.3: the Logs setting\'s levels record what they say, and the library worker\'s logbook follows the setting', async () => {
  const { LibraryOps } = await import('../workers/library-ops.js');
  const db = await openLibrary();
  const ops = new LibraryOps(db);
  const written = () => db.selectObjects('SELECT LogLevel AS level FROM Logs ORDER BY ID').map((r) => r.level);
  const requests = () => db.selectValue('SELECT count(*) FROM Requests');
  // The setting keeps the lowest level written: Error, Warning, Normal or Debug (everything).
  for (const [record, want] of [['Error', []], ['Warning', ['Warning']], ['Normal', ['Normal', 'Warning']], ['Debug', ['Debug', 'Normal', 'Warning']]]) {
    db.exec('DELETE FROM Logs; DELETE FROM Requests; DELETE FROM Problems');
    ops.log.openSubjects.clear();
    assert.deepEqual(ops.logRecord(record), { record });
    ops.logEvent('feed.type-detected', { feed: 'F', type: 'Blogs', reason: 'r' }, {});
    ops.logEvent('feeds.checked', { checked: 1, newItems: 0 }, {});
    ops.logProblem('feed.slow', { feed: 'F', seconds: 12 }, { feedId: 1 });
    ops.logRequest({ url: 'https://example.com/feed', purpose: 'Feed', status: 200, ms: 5 });
    assert.deepEqual(written(), want, record);
    assert.equal(requests(), record === 'Debug' ? 1 : 0, `${record}: request details only with everything`);
    assert.equal(db.selectValue('SELECT count(*) FROM Problems'), 1, `${record}: the problem is tracked whatever it says`);
  }
  assert.equal(ops.record, 'Debug', 'kept for the logbook a snapshot starts again');
  ops.close(); db.close();
});

/* ------------------------------------------------------------------ keeping it small */

test('request details and debug entries go after their days; open problems stay', async () => {
  const { db, now, log } = await setup();
  for (let day = 0; day < 10; day += 1) {
    for (let i = 0; i < 20; i += 1) log.request({ url: 'https://example.com/feed', purpose: 'Feed', status: 200, ms: 50, feedId: 1 });
    log.event('app.debug', { text: `day ${day}` });
    log.event('feeds.checked', { checked: 20, newItems: day });
    now.add(DAY);
  }
  log.problem('feed.gone', { feed: 'Old', status: 410 }, { feedId: 2 });
  now.add(DAY);
  log.clear('feed-ok', { feedId: 2 });
  now.add(400 * DAY);
  const kept = log.problem('feed.unreachable', { feed: 'Still failing', reason: 'no answer' }, { feedId: 3 });
  log.problem('feed.slow', { feed: 'Recent', seconds: 11 }, { feedId: 4 });
  now.add(10 * DAY);
  log.request({ url: 'https://example.com/feed', purpose: 'Feed', status: 200, ms: 50, feedId: 1 });

  log.purge({ keepDays: null, keepRequestDays: 7 });
  assert.equal(db.selectValue('SELECT count(*) FROM Requests'), 1, 'only the last week of requests');
  assert.equal(db.selectValue("SELECT count(*) FROM Logs WHERE LogLevel = 'Debug'"), 0);
  assert.equal(db.selectValue("SELECT count(*) FROM Logs WHERE Code = 'feeds.checked'"), 10, 'normal entries kept forever by default');

  log.purge({ keepDays: 30, keepRequestDays: 7 });
  assert.equal(db.selectValue("SELECT count(*) FROM Logs WHERE Code = 'feeds.checked'"), 0);
  assert.deepEqual(problems(db).map((p) => p.Code), ['feed.unreachable', 'feed.slow'], 'the old resolved problem is gone');
  assert.equal(db.selectValue('SELECT count(*) FROM Logs WHERE ProblemID = ?', [kept.id]), 1, 'an open problem keeps its story');

  for (let i = 0; i < 120; i += 1) log.request({ url: 'https://example.com/feed', purpose: 'Feed', status: 200, ms: 50 });
  log.purge({ keepRequestDays: 7, maxRequests: 100 });
  assert.equal(db.selectValue('SELECT count(*) FROM Requests'), 100, 'and never more than the cap');

  log.clearAll();
  assert.equal(db.selectValue('SELECT count(*) FROM Requests'), 0);
  assert.deepEqual(problems(db).map((p) => p.Code), ['feed.unreachable', 'feed.slow'], 'Clear keeps what is still happening');
  db.close();
});

test('a warning that stops happening closes itself after 30 days; an error waits for you', async () => {
  const { db, now, log } = await setup();
  log.problem('item.full-text-failed', { site: 'news.example.com' }, { about: 'news.example.com', itemId: 5 });
  log.problem('item.full-text-failed', { site: 'news.example.com' }, { about: 'news.example.com', itemId: 6 });
  assert.equal(problems(db).length, 1, 'one problem per site, however many items');
  log.problem('feed.gone', { feed: 'Example', status: 404 }, { feedId: 1 });
  now.add(31 * DAY);
  log.purge();
  const [warning, error] = problems(db);
  assert.deepEqual([warning.ResolvedBy, error.ResolvedAt], ['Seymour', null]);
  assert.equal(render(entries(db).at(-1).Code, JSON.parse(entries(db).at(-1).Params)),
    'No longer happening: Whole articles from news.example.com couldn\'t be fetched, so its items show the feed\'s summary');
  db.close();
});

test('search finds problems, entries and request details by any words they show', async () => {
  const { db, now, log } = await setup();
  log.problem('feed.gone', { feed: 'The Daily Planet', status: 404 }, { feedId: 1 });
  now.add(200 * DAY);
  log.event('feed.added', { feed: 'Planet Money', items: 12 }, { feedId: 2 });
  log.event('sync.synced', { provider: 'Dropbox', sent: 4, received: 0 });
  log.request({ url: 'https://feeds.npr.org/510289/podcast.xml', purpose: 'Feed', status: 200, ms: 95, feedId: 2 });
  log.request({ url: 'https://example.com/other', purpose: 'Feed', failure: 'Timeout', ms: 30_000, feedId: 3 });
  const since = now() - 90 * DAY;
  const find = (q) => searchLog(db, q, { since }).map((h) => `${h.kind}:${h.kind === 'request' ? h.row.Host : h.row.Code}`);
  assert.deepEqual(find('planet'), ['problem:feed.gone', 'entry:feed.added'], 'the open problem first, though it began long ago');
  assert.deepEqual(find('daily planet gone'), ['problem:feed.gone'], 'every word must match');
  assert.deepEqual(find('Subscribed money'), ['entry:feed.added'], 'message words and values together');
  assert.deepEqual(find('npr.org'), ['request:feeds.npr.org']);
  assert.deepEqual(find('timeout'), ['request:example.com']);
  assert.deepEqual(find('dropbox sent'), ['entry:sync.synced']);
  assert.deepEqual(find('100%_'), [], 'LIKE wildcards are taken literally');
  assert.deepEqual(find('   '), []);
  db.close();
});

test('long technical detail is cut to 4 KB', async () => {
  const { db, log } = await setup();
  log.problem('app.error', { where: 'Organize', reason: 'TypeError' }, { about: 'organize-typeerror', detail: 'x'.repeat(20_000) });
  assert.equal(problems(db)[0].Detail.length, 4096);
  db.close();
});
