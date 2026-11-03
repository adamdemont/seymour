// Every named query prepares and runs against the real schema with typical values, so a
// column rename in db/schema.sql fails here, not on a device. Each query's tables must
// be real tables it reads, so the page re-runs it when they change.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openLibrary } from '../db/testing.js';
import { QUERIES, VIEWS, queriesReading } from './queries.js';

const sqlOf = (q, p) => (typeof q.sql === 'function' ? q.sql(p) : q.sql);
const SAMPLE = { match: '"x"*', since: 0, from: 0,  view: 'unread', page: 0, limit: 10, feedKey: 'f1', unreadOnly: true, key: 'k1', url: 'https://example.com/feed' };

test('every query runs on an empty library', async () => {
  const db = await openLibrary();
  const tables = new Set(db.selectValues("SELECT name FROM sqlite_schema WHERE type IN ('table', 'view')"));
  for (const [name, q] of Object.entries(QUERIES)) {
    const bind = q.bind(SAMPLE);
    const sql = sqlOf(q, SAMPLE);
    const rows = db.selectObjects(sql, bind);
    if (q.shape === 'row') assert.ok(rows.length <= 1, `${name} gives one row`);
    for (const t of q.tables) assert.ok(tables.has(t), `${name} reads a real table: ${t}`);
    // What the query reads is what it says it reads: the plan names only those tables.
    const plan = db.selectObjects(`EXPLAIN QUERY PLAN ${sql}`, bind).map((r) => r.detail).join('\n');
    for (const m of plan.matchAll(/(?:SCAN|SEARCH) (\w+)/g)) {
      const t = m[1];
      if (tables.has(t) && !/^(ItemSearch|TitleSearch)/.test(t) && !t.startsWith('sqlite')) assert.ok(q.tables.includes(t), `${name} reads ${t} but doesn't list it`);
    }
  }
  db.close();
});

test('every quick view runs through items.view', async () => {
  const db = await openLibrary();
  for (const view of Object.keys(VIEWS)) db.selectObjects(sqlOf(QUERIES['items.view'], { view }), QUERIES['items.view'].bind({ view }));
  db.close();
});

test('a changed table names the queries to re-run', () => {
  assert.ok(queriesReading(['Items']).includes('items.view'));
  assert.ok(!queriesReading(['Tags']).includes('items.view'));
});

test('the filter panel builds only the filters that are set, and every combination and sort runs', async () => {
  const { SORTS } = await import('./queries.js');
  const db = await openLibrary();
  const q = QUERIES['items.filtered'];
  const all = { categoryKey: 'c1', feedKey: 'f1', tagKey: 't1', type: 'Article', unread: true, favorites: true, saved: true, notes: true, from: 0, until: 9e12, author: 'A_%\\b' };
  for (const sort of Object.keys(SORTS)) {
    for (const p of [{}, all, { unread: true }, { categoryKey: 'c1' }, { author: 'x' }]) {
      const params = { ...p, sort };
      const sql = sqlOf(q, params);
      const bind = q.bind(params);
      assert.equal((sql.match(/\?/g) ?? []).length, bind.length, `${sort} ${JSON.stringify(p)}: one bind per ?`);
      db.selectObjects(sql, bind);
    }
  }
  assert.doesNotMatch(sqlOf(q, {}), /ItemTags|Feeds WHERE Key|LIKE/);
  db.close();
});

test('each sort order and the busy lists read from an index instead of sorting every item', async () => {
  const { SORTS } = await import('./queries.js');
  const db = await openLibrary();
  const plan = (name, p) => db.selectObjects(`EXPLAIN QUERY PLAN ${sqlOf(QUERIES[name], p)}`, QUERIES[name].bind(p)).map((r) => r.detail).join('; ');
  const index = { newest: 'ItemsPublished', oldest: 'ItemsPublished', title: 'ItemsName', author: 'ItemsAuthor', longest: 'ItemsLength', shortest: 'ItemsLength', feed: 'FeedsName' };
  for (const sort of Object.keys(SORTS)) assert.match(plan('items.filtered', { sort }), new RegExp(`INDEX ${index[sort]}\\b`), sort);
  for (const view of Object.keys(VIEWS)) assert.doesNotMatch(plan('items.view', { view }), /TEMP B-TREE/, view);
  assert.match(plan('totals.sidebar', {}), /ItemsTrash/);
  db.close();
});

test('the player\'s lists read their indexes: half-finished items through ItemsHalfFinished, the next episode through its feed', async () => {
  const db = await openLibrary();
  const plan = (name, p) => db.selectObjects(`EXPLAIN QUERY PLAN ${sqlOf(QUERIES[name], p)}`, QUERIES[name].bind(p)).map((r) => r.detail).join('; ');
  assert.match(plan('items.halfFinished', { type: 'Episode' }), /INDEX ItemsHalfFinished\b/);
  assert.doesNotMatch(plan('items.halfFinished', { type: 'Episode' }), /TEMP B-TREE/);
  assert.match(plan('player.next', { key: 'k' }), /INDEX ItemsFeed\b/);
  db.close();
});
