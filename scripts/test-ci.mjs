// One part of the test suite, as the checks run it (December 16): the same files as `npm test`,
// in four parts that GitHub runs on four machines at once. The browser tests
// (app/frame.test.js, one long file whose tests run one after another) are split three ways by
// the first letter of each test's name; the fourth part is every other test file. Each part has
// a machine to itself: run side by side on one machine, a few tests that wait on timing failed.
// Every test is in exactly one part: a name that doesn't start with a letter stops the run, and
// a browser part that runs fewer tests than its letters hold fails.
// December 19: the in-depth design's tests (a walk of every new module, every tool sheet) took the
// G-R part past its 45 minutes, so they run in eight parts of their own: the module walks by their
// group (about eight modules a part, some 25 minutes on GitHub's machines), and the tool tests in
// two. Parts 1 and 2 leave them out.
// Build first (`npm run build`): the browser tests run on dist/.
// Run: node scripts/test-ci.mjs units|1|2|3|4|5|6|7|8|9|10|11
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
const WALK = 'In-depth modules \\(December 19\\): ';
const TOOLS = 'In-depth tools \\(December 19\\): ';
const PARTS = /** @type {const} */ ({
  1: '(?!In-depth )[A-Fa-f]', 2: '(?!In-depth )[G-Rg-r]', 3: '[S-Zs-z]',
  4: `${WALK}[a-c]`, 5: `${WALK}[d-g]`, 6: `${WALK}h(?!om)`, 7: `${WALK}hom`, 8: `${WALK}[i-p]`, 9: `${WALK}[q-z]`,
  10: `${TOOLS}[A-La-l]`, 11: `${TOOLS}[M-Zm-z]`,
});
/** The walk parts' tests are made in a loop, one per module: how many each part holds. */
const WALKS = /** @type {Record<string, RegExp>} */ ({ 4: /^[a-c]/, 5: /^[d-g]/, 6: /^h(?!om)/, 7: /^hom/, 8: /^[i-p]/, 9: /^[q-z]/ });

const part = process.argv[2];
if (part !== 'units' && !(part in PARTS)) {
  console.error('usage: node scripts/test-ci.mjs units|1|2|3|4|5|6|7|8|9|10|11');
  process.exit(2);
}
if (!existsSync(join(root, 'dist', 'index.html'))) {
  console.error('Build first (npm run build): the browser tests run on dist/.');
  process.exit(2);
}
const source = readFileSync(join(root, BROWSER), 'utf8');
const names = [...source.matchAll(/^(?:for .*?\)\s*)?test\((['"`])([^'"`]{1,40})/gm)].map((m) => m[2]);
const firsts = names.map((n) => n[0]);
const loose = names.filter((n) => n.startsWith('In-depth ') && !/^In-depth (modules|tools) \(December 19\): /.test(n));
if (loose.length) {
  console.error(`A test named "In-depth …" must be an "In-depth modules (December 19): " walk or an "In-depth tools (December 19): " test, to be in a part: ${loose.join(' | ')}`);
  process.exit(2);
}
// A top-level await in the browser tests' file lets node:test run its after() (which closes the browser)
// before the tests made after the await, which then leave a browser open and the part never ends.
const waits = source.split('\n').filter((l) => /^(?:(?:export )?(?:const|let|var) [^=]+= )?\(?await /.test(l));
if (waits.length) {
  console.error(`No top-level await in ${BROWSER} (import at the top instead): ${waits.join(' | ')}`);
  process.exit(2);
}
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
const walks = WALKS[part];
const written = walks
  ? (await import('../app/spec/manifest.js')).SPEC_MODULES.filter((M) => walks.test(M.key)).length
  : names.filter((n) => new RegExp(`^${letters}`).test(n)).length;
if (written > ran) {
  console.error(`Part ${part} ran ${ran} tests, but ${BROWSER} has ${written} whose names start with ${letters}.`);
  process.exit(1);
}
process.exit(code);
