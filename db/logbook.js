// @ts-nocheck: Phase 1 code, proven by its tests; typed as it is touched.
// Writes Seymour's log: events, problems and request details (docs/logs.md).
//
// Works on an @sqlite.org/sqlite-wasm database with schema.sql loaded. It doesn't open
// transactions itself: the app writes log entries in the same transaction as the work
// they describe, or flushes them within a couple of seconds, so logging never adds a
// write of its own to a refresh.

import { CATALOG, render, renderRequest } from './log-catalog.js';

const RANK = { Debug: 0, Normal: 1, Warning: 2, Error: 3 };
// "What to record" setting: the lowest level written.
export const RECORD = { 'Errors only': 'Error', 'Warnings and errors': 'Warning', Normal: 'Normal', Everything: 'Debug' };

const DETAIL_LIMIT = 4096;
const TRAIL_LENGTH = 5;
const RECENT_REQUESTS = 300; // kept in memory for trails, even when request details aren't recorded
const STORM_PER_MINUTE = 30; // more entries than this for one code in a minute fold together

const clip = (text) => (text == null ? null : String(text).length > DETAIL_LIMIT ? `${String(text).slice(0, DETAIL_LIMIT - 1)}…` : String(text));
const json = (value) => (value == null ? null : JSON.stringify(value));

// An address as the log keeps it: host and path only. The query string, any user name or
// password, and path parts that look like keys or tokens are left out, so a log can be
// exported or shared without giving away a private feed.
export function cleanAddress(url) {
  let u;
  try { u = new URL(url); } catch { return { host: '(invalid address)', path: null }; }
  const path = u.pathname.split('/').map((part) => (
    part.length >= 16 && /\d/.test(part) && /[a-z]/i.test(part) ? '•••' : part
  )).join('/');
  return { host: u.host, path: path === '/' ? null : path };
}

export class Logbook {
  // sourceColumn: what the log tables call a source (SourceID; FeedID was version 1's).
  constructor(db, { now = () => Date.now(), record = 'Everything', sourceColumn = 'SourceID' } = {}) {
    this.src = sourceColumn;
    this.db = db;
    this.now = now;
    this.setRecord(record);
    this.lastEntry = new Map(); // fold key -> { id, at }
    this.minute = { start: 0, counts: new Map() };
    this.recent = []; // recent requests, newest last
    // What open problems are about, so a check that worked costs nothing when nothing
    // was wrong (nearly always).
    this.openSubjects = new Map();
    for (const { Subject, n } of db.selectObjects('SELECT Subject, count(*) AS n FROM Problems WHERE ResolvedAt IS NULL GROUP BY Subject')) {
      this.openSubjects.set(Subject, n);
    }
  }

  // record: a "What to record" choice by its words (Errors only...), or the lowest level
  // itself, as the log_level setting keeps it (Error, Warning, Normal, Debug).
  setRecord(record) {
    this.lowest = RANK[RECORD[record] ?? record] ?? RANK.Debug;
  }

  records(level) { return RANK[level] >= this.lowest; }

  /* ---------------------------------------------------------------- events */

  // Something Seymour did (Normal) or a detail for diagnosis (Debug). Repeats of the same
  // code about the same thing within the code's fold window join one entry, as do
  // bursts of one code beyond 30 a minute.
  event(code, params = {}, { detail, durationMs, feedId, itemId, about } = {}) {
    const entry = CATALOG[code];
    if (entry?.subject) throw new Error(`${code} is a problem: use problem()`);
    const level = entry?.level ?? 'Debug';
    if (!this.records(level)) return null;
    const at = this.now();
    const key = `${code}|${about ?? feedId ?? itemId ?? ''}`;
    const windowMs = (entry?.fold ?? 0) * 60_000;
    const same = this.lastEntry.get(key);
    // A burst of one code folds into its latest entry, whatever each one is about.
    const last = same && windowMs > 0 && at - same.at <= windowMs ? same : this.storming(code, at) ? this.lastEntry.get(code) : null;
    if (last) {
      const merged = foldParams(last.params, params, entry?.adds ?? []);
      this.db.exec({
        sql: 'UPDATE Logs SET Count = Count + 1, LastAt = ?, Params = ?, Detail = coalesce(?, Detail), DurationMs = coalesce(DurationMs, 0) + coalesce(?, 0) WHERE ID = ?',
        bind: [at, json(merged), clip(detail), durationMs ?? null, last.id],
      });
      const folded = { id: last.id, at, params: merged };
      this.lastEntry.set(key, folded);
      this.lastEntry.set(code, folded);
      return last.id;
    }
    const id = this.insertLog({ at, level, code, params, detail, durationMs, feedId, itemId });
    const written = { id, at, params };
    this.lastEntry.set(key, written);
    this.lastEntry.set(code, written);
    return id;
  }

  storming(code, at) {
    if (at - this.minute.start >= 60_000) this.minute = { start: at, counts: new Map() };
    const n = (this.minute.counts.get(code) ?? 0) + 1;
    this.minute.counts.set(code, n);
    return n > STORM_PER_MINUTE;
  }

  insertLog({ at, level, code, params, detail, durationMs, feedId, itemId, problemId }) {
    const area = CATALOG[code]?.area ?? 'App';
    return this.db.selectValue(`INSERT INTO Logs (Timestamp, LogLevel, Source, Code, Params, Detail, DurationMs, ${this.src}, ItemID, ProblemID)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING ID`,
    [at, level, area, code, json(params), clip(detail), durationMs ?? null, feedId ?? null, itemId ?? null, problemId ?? null]);
  }

  /* ---------------------------------------------------------------- requests */

  // One network request. Always remembered briefly in memory (for problem trails);
  // written to Requests when the Debug level is recorded, or when the requests log in
  // Settings, Privacy is on (keep; 0.18.2).
  request({ url, purpose, via = 'Relay', status = null, failure = null, ms, bytes = null, feedId = null, itemId = null, note = null, keep = false }) {
    const at = this.now();
    const { host, path } = cleanAddress(url);
    const row = { at, purpose, via, host, path, status, failure, ms: Math.round(ms), bytes, feedId, itemId, note };
    this.recent.push(row);
    if (this.recent.length > RECENT_REQUESTS) this.recent.splice(0, this.recent.length - RECENT_REQUESTS);
    if (!keep && !this.records('Debug')) return;
    this.db.exec({
      sql: `INSERT INTO Requests (Timestamp, Purpose, Via, Host, Path, Status, Failure, Ms, Bytes, ${this.src}, ItemID, Note)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      bind: [at, purpose, via, host, path, status, failure, row.ms, bytes, feedId, itemId, note],
    });
  }

  trail({ feedId, itemId, purpose }) {
    const match = (r) => (feedId != null ? r.feedId === feedId : itemId != null ? r.itemId === itemId : purpose ? r.purpose === purpose : false);
    const rows = this.recent.filter(match).slice(-TRAIL_LENGTH);
    return rows.length ? rows.map(({ at, purpose: p, via, host, path, status, failure, ms }) => ({ at, purpose: p, via, host, path, status, failure, ms })) : null;
  }

  /* ---------------------------------------------------------------- problems */

  // Something went wrong. The first time, it opens a problem and a timeline entry; after
  // that it only counts, until the problem ends. A warning that keeps happening (the
  // code's "raise" rule) becomes an error, with one more timeline entry.
  problem(code, params = {}, { about, feedId = null, itemId = null, detail, level, trailOf } = {}) {
    const entry = CATALOG[code];
    if (!entry?.subject) throw new Error(`${code} isn't a problem in the log catalog`);
    const at = this.now();
    const subject = subjectFor(entry, { about, feedId, itemId });
    const trail = this.trail(trailOf ?? { feedId, itemId });
    const startLevel = level ?? entry.level;
    const row = this.db.selectObject(`INSERT INTO Problems (Code, Subject, Source, LogLevel, ${this.src}, ItemID, Params, Detail, Trail, FirstSeenAt, LastSeenAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (Code, Subject) WHERE ResolvedAt IS NULL DO UPDATE SET
        Count = Count + 1, LastSeenAt = excluded.LastSeenAt, Params = excluded.Params,
        Detail = coalesce(excluded.Detail, Detail), Trail = coalesce(excluded.Trail, Trail)
      RETURNING ID, Count, FirstSeenAt, LogLevel, DismissedAt`,
    [code, subject, entry.area, startLevel, feedId, itemId, json(params), clip(detail), json(trail), at, at]);

    const opened = row.Count === 1;
    if (opened) this.openSubjects.set(subject, (this.openSubjects.get(subject) ?? 0) + 1);
    let raised = false;
    if (!opened) {
      const wanted = level ?? (entry.raise && row.Count >= entry.raise.count && at - row.FirstSeenAt >= entry.raise.minutes * 60_000 ? 'Error' : row.LogLevel);
      if (RANK[wanted] > RANK[row.LogLevel]) {
        this.db.exec({ sql: 'UPDATE Problems SET LogLevel = ? WHERE ID = ?', bind: [wanted, row.ID] });
        raised = true;
        row.LogLevel = wanted;
      }
    }
    if ((opened || raised) && this.records(row.LogLevel)) {
      this.insertLog({ at, level: row.LogLevel, code, params: { ...params, phase: opened ? 'opened' : 'raised' }, detail, feedId, itemId, problemId: row.ID });
    }
    return { id: row.ID, count: row.Count, opened, raised, level: row.LogLevel };
  }

  // Something that worked: ends every open problem it clears (e.g. a feed checked fine
  // ends that feed's "couldn't be reached" and "address gone" problems).
  clear(signal, { about, feedId = null, itemId = null } = {}) {
    const codes = Object.entries(CATALOG).filter(([, e]) => [e.clears].flat().includes(signal)).map(([c]) => c);
    if (!codes.length) return [];
    const ended = [];
    for (const code of codes) {
      const subject = subjectFor(CATALOG[code], { about, feedId, itemId });
      if (!this.openSubjects.has(subject)) continue;
      const p = this.db.selectObject(`SELECT ID, Params, Count, FirstSeenAt, ${this.src} AS FeedID, ItemID FROM Problems WHERE Code = ? AND Subject = ? AND ResolvedAt IS NULL`, [code, subject]);
      if (p) ended.push({ code, subject, ...p });
    }
    return ended.map((p) => this.resolve(p, 'Seymour'));
  }

  resolve(problem, by, phase = 'resolved') {
    const at = this.now();
    const subject = problem.subject ?? this.db.selectValue('SELECT Subject FROM Problems WHERE ID = ?', [problem.ID]);
    this.db.exec({ sql: 'UPDATE Problems SET ResolvedAt = ?, ResolvedBy = ? WHERE ID = ?', bind: [at, by, problem.ID] });
    const left = (this.openSubjects.get(subject) ?? 1) - 1;
    if (left > 0) this.openSubjects.set(subject, left); else this.openSubjects.delete(subject);
    const params = { ...JSON.parse(problem.Params ?? '{}'), phase, count: problem.Count, since: problem.FirstSeenAt };
    if (this.records('Normal')) {
      this.insertLog({ at, level: 'Normal', code: problem.code, params, feedId: problem.FeedID, itemId: problem.ItemID, problemId: problem.ID });
    }
    return problem.ID;
  }

  // You closed it yourself (for example after fixing a feed's address by hand).
  close(problemId) {
    const p = this.db.selectObject(`SELECT ID, Code AS code, Params, Count, FirstSeenAt, ${this.src} AS FeedID, ItemID FROM Problems WHERE ID = ? AND ResolvedAt IS NULL`, [problemId]);
    return p ? this.resolve(p, 'You') : null;
  }

  // You hid it: it stays open (and counted) but leaves Needs attention. If it ends and
  // later happens again, it comes back as a new problem.
  dismiss(problemId) {
    const p = this.db.selectObject(`SELECT Code, Params, ${this.src} AS FeedID, ItemID, LogLevel FROM Problems WHERE ID = ? AND ResolvedAt IS NULL`, [problemId]);
    if (!p) return;
    this.db.exec({ sql: 'UPDATE Problems SET DismissedAt = ? WHERE ID = ?', bind: [this.now(), problemId] });
    if (this.records('Normal')) {
      this.insertLog({ at: this.now(), level: 'Normal', code: p.Code, params: { ...JSON.parse(p.Params ?? '{}'), phase: 'dismissed' }, feedId: p.FeedID, itemId: p.ItemID, problemId });
    }
  }

  /* ---------------------------------------------------------------- keeping it small */

  // Daily and at start-up. keepDays: null keeps entries forever. Open problems and the
  // entries that tell their story are always kept. A warning that hasn't happened for
  // 30 days closes itself; errors stay until they're fixed or you close them.
  purge({ keepDays = null, keepRequestDays = 7, maxRequests = 50_000, quietDays = 30 } = {}) {
    const now = this.now();
    const stale = this.db.selectObjects(`SELECT ID, Code AS code, Params, Count, FirstSeenAt, ${this.src} AS FeedID, ItemID FROM Problems
      WHERE ResolvedAt IS NULL AND LogLevel = 'Warning' AND LastSeenAt < ?`, [now - quietDays * 86_400_000]);
    for (const p of stale) this.resolve(p, 'Seymour', 'expired');
    const requestCutoff = now - keepRequestDays * 86_400_000;
    // Requests are in time order: everything before the first one inside the window goes.
    this.db.exec({
      sql: `DELETE FROM Requests WHERE ID < coalesce(
        (SELECT ID FROM Requests WHERE Timestamp >= ? ORDER BY ID LIMIT 1),
        (SELECT max(ID) + 1 FROM Requests))`,
      bind: [requestCutoff],
    });
    this.db.exec({ sql: 'DELETE FROM Requests WHERE ID <= (SELECT max(ID) FROM Requests) - ?', bind: [maxRequests] });
    this.db.exec({ sql: "DELETE FROM Logs WHERE Timestamp < ? AND LogLevel = 'Debug'", bind: [requestCutoff] });
    if (keepDays != null) {
      const cutoff = now - keepDays * 86_400_000;
      this.db.exec({
        sql: `DELETE FROM Logs WHERE Timestamp < ? AND (ProblemID IS NULL OR ProblemID NOT IN (SELECT ID FROM Problems WHERE ResolvedAt IS NULL))`,
        bind: [cutoff],
      });
      this.db.exec({ sql: 'DELETE FROM Problems WHERE ResolvedAt < ?', bind: [cutoff] });
    }
    this.lastEntry.clear();
  }

  // The Logs tab's Clear: everything except problems that are still happening.
  clearAll() {
    this.db.exec(`DELETE FROM Logs WHERE ProblemID IS NULL OR ProblemID NOT IN (SELECT ID FROM Problems WHERE ResolvedAt IS NULL);
      DELETE FROM Requests; DELETE FROM Problems WHERE ResolvedAt IS NOT NULL;`);
    this.lastEntry.clear();
  }
}

// What a problem is about, as stored in Problems.Subject: one open problem per code and
// subject. Feeds and items by their ID; everything else by kind, plus a name if given
// (a site's host, a service, a file).
function subjectFor(entry, { about, feedId, itemId }) {
  if (entry.subject === 'feed') return `feed:${feedId ?? about}`;
  if (entry.subject === 'item') return `item:${itemId ?? about}`;
  return about != null ? `${entry.subject}:${about}` : entry.subject;
}

// Folding repeats: the code's "adds" values add up ("sent 212 changes"), "from" keeps
// its first value, and everything else takes the latest.
function foldParams(before = {}, after = {}, adds = []) {
  const out = { ...before };
  for (const [k, v] of Object.entries(after)) {
    if (adds.includes(k) && typeof v === 'number' && typeof before[k] === 'number') out[k] = before[k] + v;
    else if (k !== 'from' || !(k in before)) out[k] = v;
  }
  return out;
}

/* ------------------------------------------------------------------ searching */

// The Logs tab's search box. Entries are stored as codes and values, so the database
// first narrows them to entries whose values or message wording contain every word,
// then only those are put into words and checked. Matching problems come first (open
// ones, then those seen within the range), then entries and request details, newest
// first.
export function searchLog(db, text, { since = 0, limit = 200, debug = true } = {}) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const wording = Object.entries(CATALOG).map(([code, e]) => [code, [e.message, e.resolved ?? '', 'no longer happening hid still happening now needs attention'].join(' ').toLowerCase()]);
  const like = (w) => `%${w.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const clauses = []; const bind = [since];
  for (const w of words) {
    const codes = wording.filter(([, t]) => t.includes(w)).map(([c]) => c);
    clauses.push(`(Params LIKE ? ESCAPE '\\' OR Code IN (${codes.map(() => '?').join(',') || "''"}))`);
    bind.push(like(w), ...codes);
  }
  const hits = [];
  // Problems first: still happening, or seen within the range.
  const problemRows = db.selectObjects(`SELECT * FROM Problems WHERE (ResolvedAt IS NULL OR LastSeenAt >= ?) AND ${clauses.join(' AND ')}
    ORDER BY ResolvedAt IS NULL DESC, LastSeenAt DESC`, bind);
  const problems = problemRows.filter((p) => {
    const t = render(p.Code, JSON.parse(p.Params ?? '{}')).toLowerCase();
    return words.every((w) => t.includes(w));
  }).map((row) => ({ kind: 'problem', at: row.LastSeenAt, row }));
  const rows = db.selectObjects(`SELECT * FROM Logs WHERE Timestamp >= ? AND ${clauses.join(' AND ')} ORDER BY Timestamp DESC`, bind);
  for (const row of rows) {
    const words_ = render(row.Code, JSON.parse(row.Params ?? '{}')).toLowerCase();
    if (words.every((w) => words_.includes(w))) hits.push({ kind: 'entry', at: row.Timestamp, row });
    if (hits.length >= limit) break;
  }
  if (debug) {
    const fixed = renderRequest({ Purpose: '', Host: '', Status: 0, Ms: 0, Via: 'Relay' }).toLowerCase() + renderRequest({ Purpose: '', Host: '', Ms: 0, Via: 'Direct' }).toLowerCase();
    const reqClauses = []; const reqBind = [since];
    for (const w of words) {
      if (fixed.includes(w)) continue; // a word every request's description has
      reqClauses.push("(Host LIKE ?1x ESCAPE '\\' OR Path LIKE ?1x ESCAPE '\\' OR Purpose LIKE ?1x ESCAPE '\\' OR Note LIKE ?1x ESCAPE '\\' OR Failure LIKE ?1x ESCAPE '\\' OR CAST(Status AS TEXT) LIKE ?1x ESCAPE '\\')".replaceAll('?1x', `?${reqBind.length + 1}`));
      reqBind.push(like(w));
    }
    const reqs = db.selectObjects(`SELECT * FROM Requests WHERE Timestamp >= ?1${reqClauses.length ? ` AND ${reqClauses.join(' AND ')}` : ''} ORDER BY ID DESC LIMIT ${limit * 5}`, reqBind);
    for (const r of reqs) {
      const t = renderRequest(r).toLowerCase();
      if (words.every((w) => t.includes(w))) hits.push({ kind: 'request', at: r.Timestamp, row: r });
    }
  }
  return [...problems, ...hits.sort((a, b) => b.at - a.at).slice(0, limit)];
}
