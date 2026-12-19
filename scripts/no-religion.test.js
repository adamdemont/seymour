// No religion in Seymour (Adam, December 19, 2026; core/no-religion.js): the words, help pages,
// standard lists, starter feeds, schema and design specs hold no religious modules, observances,
// texts, groups or labels. Place names (airports) and legal holidays are allowed.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { RELIGIOUS, ALLOWED } from '../core/no-religion.js';

const ROOTS = ['app', 'core', 'db/v2', 'relay/src', 'design/everything/specs', 'design/everything/proto'];
const SKIP = new Set(['core/no-religion.js', 'core/airports.json']);
/** @param {string} d @returns {string[]} */
const walk = (d) => (statSync(d).isDirectory() ? readdirSync(d).flatMap((f) => (f === 'node_modules' || f.startsWith('.') ? [] : walk(path.join(d, f)))) : [d]);

test('No religion: nothing religious in words, lists, schema, help or specs', () => {
  const found = [];
  for (const root of ROOTS) for (const f of walk(root)) {
    if (SKIP.has(f) || !/\.(js|jsx|mjs|json|html|md|sql|txt)$/.test(f)) continue;
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
      let s = line;
      for (const a of ALLOWED) s = s.replace(new RegExp(a.source, 'gi'), ' ');
      const m = s.match(RELIGIOUS);
      if (m) found.push(`${f}:${i + 1}: ${m[0]}`);
    });
  }
  assert.deepEqual(found, []);
});
