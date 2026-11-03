// Every named query prepares and runs against the real schema with typical values, so a
// column rename in db/schema.sql fails here, not on a device. Each query's tables must
// be real tables it reads, so the page re-runs it when they change.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openLibrary } from '../db/testing.js';
import { QUERIES, VIEWS, queriesReading } from './queries.js';

const SAMPLE = { match: '"x"*', since: 0, from: 0,  view: 'unread', page: 0, limit: 10, feedKey: 'f1', unreadOnly: true, key: 'k1', url: 'https://example.com/feed' };

test('every query runs on an empty library', async () => {
  const db = await openLibrary();
  const tables = new Set(db.selectValues("SELECT name FROM sqlite_schema WHERE type IN ('table', 'view')"));
  for (const [name, q] of Object.entries(QUERIES)) {
    const bind = q.bind(SAMPLE);
    const rows = db.selectObjects(q.sql, bind);
    if (q.shape === 'row') assert.ok(rows.length <= 1, `${name} gives one row`);
    for (const t of q.tables) assert.ok(tables.has(t), `${name} reads a real table: ${t}`);
    // What the query reads is what it says it reads: the plan names only those tables.
    const plan = db.selectObjects(`EXPLAIN QUERY PLAN ${q.sql}`, bind).map((r) => r.detail).join('\n');
    for (const m of plan.matchAll(/(?:SCAN|SEARCH) (\w+)/g)) {
      const t = m[1];
      if (tables.has(t) && !/^(ItemSearch|TitleSearch)/.test(t) && !t.startsWith('sqlite')) assert.ok(q.tables.includes(t), `${name} reads ${t} but doesn't list it`);
    }
  }
  db.close();
});

test('every quick view runs through items.view', async () => {
  const db = await openLibrary();
  for (const view of Object.keys(VIEWS)) db.selectObjects(QUERIES['items.view'].sql, QUERIES['items.view'].bind({ view }));
  db.close();
});

test('a changed table names the queries to re-run', () => {
  assert.ok(queriesReading(['Items']).includes('items.view'));
  assert.ok(!queriesReading(['Tags']).includes('items.view'));
});
