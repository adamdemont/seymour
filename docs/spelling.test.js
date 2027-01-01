// Seymour is written in American English: in the app, the docs, the comments and the
// tests. This keeps British spellings from creeping back in. core/topic-words.json is left out:
// it's words from the IPTC and IAB topic lists, which match British feeds too; so is core/airports.json:
// airports' own names ("Centre"); so is core/lists/jobTitles.json: the job titles as the Census lists them ("Catalogue Clerk");
// so is design/everything/commons/shapes.json: commons' own definitions, word for word.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
// dist and out are build output (out: next/tools/site.mjs), not source. .claude holds other checkouts of this repository (an agent's worktree), not more of it.
const SKIP = new Set(['node_modules', '.git', '.wrangler', 'vendor', 'lib', 'dist', 'out', '.claude']);
const TEXT = /\.(md|js|mjs|html|css|json|jsonc|txt)$/;
const IGNORE_FILES = new Set(['package-lock.json', 'core/topic-words.json', 'core/airports.json', 'core/lists/jobTitles.json', 'core/lists/colleges.json', 'core/lists/banks.json', 'core/lists/breeds.json', 'core/lists/vehicles.json', 'design/everything/commons/shapes.json', 'docs/spelling.test.js', 'db/logs.test.js', 'app/public/fonts/LICENSE-AtkinsonHyperlegibleNext.txt', 'app/public/fonts/LICENSE-Literata.txt', 'app/public/fonts/LICENSE-Fraunces.txt']);

const ise = 'recogni|priori|customi|summari|optimi|minimi|maximi|apologi|reali|utili|finali|initiali|normali|seriali|authori|categori|synchroni|visuali|organi';
const BRITISH = new RegExp(`\\b(licence|colours?|coloured|favourites?|behaviours?|centres?|catalogues?|cancell(ed|ing)|labell(ed|ing)|travell(ed|ing|er)|modell(ed|ing)|analys(e|ed|ing)|programmes?|defence|honour|grey|whilst|amongst|(${ise})s(e|ed|es|ing|ation|ations))\\b`, 'i');

// The new app understands what people type, British spellings too ("flight cancelled", "pale and grey"), reads the
// calendar format's own CANCELLED, and quotes the Constitution. Only these words, only in these files.
const READS = new Map([
  ['next/app/core/concepts.js', ['grey']],
  ['next/app/core/danger.js', ['grey']],
  ['next/app/core/dangermore.js', ['grey']],
  ['next/app/core/everyday.js', ['cancelled']],
  ['next/app/core/letters.js', ['cancelled']],
  ['next/app/core/plain.js', ['travelling']],
  ['next/app/core/sayings.js', ['cancelled']],
  ['next/app/core/spoken.js', ['cancelled']],
  ['next/app/core/words.js', ['cancelled']],
  ['next/app/modules/C02.js', ['grey']],
  ['next/app/modules/C08.js', ['travelling']],
  ['next/app/modules/community.js', ['centre']],
  ['next/app/modules/dates-in.js', ['cancelled']],
  ['next/app/modules/events.js', ['cancelled']],
  ['next/app/modules/giving.js', ['centre']],
  ['next/app/modules/typed-work.js', ['cancelled']],
  ['next/sample/e-government.json', ['defence']],
  ['next/sample/f-health.json', ['colour']], // in a source's web address
  ['next/sample/h-legal.json', ['traveller']],
  ['next/tests/live-shows.test.mjs', ['cancelled']],
  ['next/tests/search-words.txt', ['cancelled']],
  ['next/tests/typed-money-law.txt', ['cancelled']],
]);

function* files(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (TEXT.test(name)) yield path;
  }
}

test('the repository uses American spelling', () => {
  const found = [];
  for (const path of files(root)) {
    const rel = relative(root, path);
    if (IGNORE_FILES.has(rel)) continue;
    readFileSync(path, 'utf8').split('\n').forEach((line, i) => {
      // An outside API's own name for something (Mastodon's "favourite"), marked as such.
      if (/\(its API's spelling\)/.test(line)) return;
      // Names of things, spelled as their owners spell them.
      // Commons stores the option "Cancelled" (its value, kept as commons spells it); Seymour shows it as "Canceled".
      const reads = READS.get(rel);
      const own = reads ? line.replace(new RegExp(`\\b(${reads.join('|')})\\b`, 'gi'), '') : line;
      const m = own.replace(/Catalogue of Life|Earl Grey|Grey\\?'s Anatomy/g, '').replace(/"frame\.[\w.]+\.Cancelled": "Canceled"/g, '').replace(/(["'])Cancelled\1/g, '').match(BRITISH);
      if (m) found.push(`${rel}:${i + 1}: ${m[0]}`);
    });
  }
  assert.deepEqual(found, []);
});
