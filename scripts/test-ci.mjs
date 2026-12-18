// One part of the test suite, as the checks run it (December 16): the same files as `npm test`,
// in four parts that GitHub runs on four machines at once. The browser tests
// (app/frame.test.js, one long file whose tests run one after another) are split three ways by
// the first letter of each test's name; the fourth part is every other test file. Each part has
// a machine to itself: run side by side on one machine, a few tests that wait on timing failed.
// Every test is in exactly one part: a name that doesn't start with a letter stops the run, and
// a browser part that runs fewer tests than its letters hold fails.
// Build first (`npm run build`): the browser tests run on dist/.
// Run: node scripts/test-ci.mjs units|1|2|3
import { spawn } from 'node:child_process';
import { globSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const BROWSER = 'app/frame.test.js';
/** What `npm test` runs (package.json), less the browser tests run in parts. */
const GLOBS = ['scripts/**/*.test.js', 'app/**/*.test.js', 'core/**/*.test.js', 'design/**/*.test.js', 'docs/**/*.test.js',
  'db/**/*.test.js', 'workers/**/*.test.js', 'sync/**/*.test.js', 'relay/**/*.test.js', 'security/**/*.test.js',
  'spikes/02-sync/test/folder.test.js', 'spikes/02-sync/test/merge.test.js', 'spikes/02-sync/test/providers.test.js', 'spikes/02-sync/test/sync.test.js'];
/** The browser tests' parts, by a name's first letter. (A part no test is in never ends: its
 * browser opens and nothing closes it, so there's no catch-all part.) */
const PARTS = /** @type {const} */ ({ 1: '[A-Fa-f]', 2: '[G-Rg-r]', 3: '[S-Zs-z]' });

const part = process.argv[2];
if (part !== 'units' && !(part in PARTS)) {
  console.error('usage: node scripts/test-ci.mjs units|1|2|3');
  process.exit(2);
}
if (!existsSync(join(root, 'dist', 'index.html'))) {
  console.error('Build first (npm run build): the browser tests run on dist/.');
  process.exit(2);
}
const source = readFileSync(join(root, BROWSER), 'utf8');
const firsts = [...source.matchAll(/^(?:for .*?\)\s*)?test\((['"`])(.)/gm)].map((m) => m[2]);
const odd = firsts.filter((c) => !/[A-Za-z]/.test(c));
if (odd.length) {
  console.error(`Every browser test's name must start with a letter, to be in a part: ${odd.join(' ')}`);
  process.exit(2);
}

/** Runs node --test with these arguments; resolves with its exit code and how many tests ran. @param {string[]} args */
function run(args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--test', ...args], { cwd: root, env: process.env, stdio: ['ignore', 'pipe', 'inherit'] });
    let text = '';
    child.stdout.on('data', (d) => { process.stdout.write(d); text += d; });
    child.on('close', (code) => resolve({ code: code ?? 1, ran: Number(text.match(/^# tests (\d+)/m)?.[1] ?? 0) }));
  });
}

if (part === 'units') {
  const files = [...new Set(GLOBS.flatMap((g) => globSync(g, { cwd: root })))].filter((f) => f !== BROWSER && !f.includes('node_modules')).sort();
  process.exit((await run(files)).code);
}
const letters = PARTS[/** @type {keyof typeof PARTS} */ (part)];
const { code, ran } = await run([`--test-name-pattern=^${letters}`, BROWSER]);
// At least the tests written with these letters ran (a test made in a loop runs more than once).
const written = firsts.filter((c) => new RegExp(letters).test(c)).length;
if (written > ran) {
  console.error(`Part ${part} ran ${ran} tests, but ${BROWSER} has ${written} whose names start with ${letters}.`);
  process.exit(1);
}
process.exit(code);
