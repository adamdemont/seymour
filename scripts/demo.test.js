// Demo Mode (docs/demo.md), the parts that run in Node: every column of every records table gets a
// value its own check keeps, so a table or column added later has sample data without anyone writing
// it; the pop culture banks are religion-free (core/no-religion.js); the core rows (sources, tasks,
// journal, people…) go into a library through the same path a person's changes do; and every tab of
// the design has sample rows (scripts/demo-rows.mjs). The browser test (app/frame.test.js, "Demo
// mode") opens the demo and checks that every tab of every module shows rows.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TABLES, cleanValue } from '../db/v2/records.js';
import { isReligious } from '../core/no-religion.js';
import * as values from '../app/demo/values.js';
import { openLibrary } from '../db/testing.js';
import { LibraryOps } from '../workers/library-ops.js';
import { coreChanges } from '../app/demo/core.js';
import { designTabs, demoRowsFile } from './demo-rows.mjs';
import { readFileSync } from 'node:fs';

const today = new Date('2026-12-20T12:00:00Z');

test('Demo mode: every column of every records table gets a value its check keeps', () => {
  const bad = [];
  for (const [table, spec] of Object.entries(TABLES)) {
    for (const [col, f] of Object.entries(spec.fields)) {
      if (f.type === 'ref' || f.type === 'multi') continue; // rows made earlier, picked by the builder
      for (let i = 0; i < 3; i += 1) {
        const v = values.demoValue(table, col, f, i, { today });
        const kept = cleanValue(f, v);
        // An ending (a death date) is left empty on purpose unless the table needs it.
        if (v == null && !f.required && /Death|Died|Deceased|Passed|Stolen|Disposed|Sold|Ended|EndDate|Closed|Cancel|Archiv|Trashed|Retired|Left|Divorce|Lost/.test(col)) continue;
        if (!kept.ok || kept.value == null) bad.push(`${table}.${col} (${f.type}): ${JSON.stringify(v)}`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('Demo mode: the pop culture banks are religion-free', () => {
  const all = ['PEOPLE', 'ORGS', 'PLACES', 'TITLES', 'BOOKS', 'FILMS', 'SHOWS', 'GAMES', 'FOODS', 'THINGS', 'PETS'].flatMap((k) => /** @type {any} */ (values)[k]);
  all.push(...Object.values(values.KINGDOMS).flat());
  assert.ok(all.length > 150);
  assert.deepEqual(all.filter((x) => isReligious(x)), []);
  // The Twilight Zone, as Adam asked (December 20).
  assert.ok(values.TITLES.includes('Time Enough at Last') && values.SHOWS.some((x) => x.startsWith('The Twilight Zone')));
});

test('Demo mode: the core rows go in through the same checks as a person\'s changes, and show', async () => {
  const db = await openLibrary();
  const ops = new LibraryOps(db);
  const changes = await coreChanges(today.getTime(), '2026-12-20');
  assert.ok(changes.length > 100);
  ops.change('demo-core', changes);
  const count = (/** @type {string} */ sql) => Number(db.selectValue(sql));
  assert.ok(count("SELECT count(*) FROM Posts WHERE Section = 'Articles'") >= 10);
  for (const section of ['Podcasts', 'Videos', 'Forums', 'Social', 'Events']) assert.ok(count(`SELECT count(*) FROM Posts WHERE Section = '${section}'`) > 0, section);
  assert.ok(count('SELECT count(*) FROM Tasks') >= 5);
  assert.ok(count('SELECT count(*) FROM JournalEntries') >= 3);
  assert.ok(count("SELECT count(*) FROM Feeds WHERE SourceKind = 'Team'") === 2);
  // Every address is on an example domain: nothing in the demo points at a real site's feed.
  assert.deepEqual(db.selectValues("SELECT FeedURL FROM Feeds WHERE FeedURL NOT LIKE 'https://%.example.com/%'"), []);
  // Nothing in it is religious.
  const words = db.selectValues("SELECT Name FROM Posts UNION ALL SELECT Title FROM Tasks UNION ALL SELECT Name FROM Feeds").map(String);
  assert.deepEqual(words.filter((x) => isReligious(x)), []);
});

test('Demo mode: every tab of the design has sample rows, and the app\'s copy is current', () => {
  const missing = designTabs().filter((t) => !t.rows.length).map((t) => t.id);
  assert.deepEqual(missing, [], 'add rows for these tabs in design/everything/specs/samples.js');
  assert.equal(readFileSync(new URL('../app/demo/design-rows.js', import.meta.url), 'utf8'), demoRowsFile(), 'run node scripts/demo-rows.mjs');
  // The design's rows are religion-free too.
  const cells = designTabs().flatMap((t) => t.rows.flatMap((r) => Object.values(r).filter((v) => typeof v === 'string')));
  assert.deepEqual(cells.filter((x) => isReligious(/** @type {string} */ (x))), []);
});
