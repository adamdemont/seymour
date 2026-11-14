// sqlite-wasm deletes a storage pool's files when it fails to open the pool (removeVfs()),
// unless told to keep them, and failing to open is what a take-over meets while another tab
// still holds the files. It also answers every later try with the first failure unless told
// to try afresh. So every place that opens a pool must say both (workers/library-host.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const SKIP = new Set(['node_modules', 'dist', 'vendor', '.git', '.claude']);

function* sources(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* sources(path);
    else if (/\.(js|jsx|mjs)$/.test(name) && !name.endsWith('.test.js')) yield path;
  }
}

test('every pool is opened so that a failed try keeps the files and the next try tries again', () => {
  const calls = [];
  for (const path of sources(root)) {
    const text = readFileSync(path, 'utf8');
    for (const m of text.matchAll(/installOpfsSAHPoolVfs\(\{([^}]*)\}/g)) calls.push([path.slice(root.length), m[1]]);
  }
  assert.ok(calls.length >= 4, `found ${calls.length} places`);
  const SAFE = readFileSync(join(root, 'workers/library-host.js'), 'utf8').match(/const SAFE_RETRIES = \{([^}]*)\}/)?.[1] ?? '';
  for (const [path, options] of calls) {
    const all = options.includes('...SAFE_RETRIES') ? `${options} ${SAFE}` : options;
    assert.match(all, /preserveOnInitFailure: true/, `${path} keeps the files when it fails`);
    assert.match(all, /forceReinitIfPreviouslyFailed: true/, `${path} tries again for real`);
  }
});
