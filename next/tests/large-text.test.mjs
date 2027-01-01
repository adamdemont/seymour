// Someone who set larger text in the browser gets larger text here too, and nothing in the page's frame takes that away.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL(`../app/${f}`, import.meta.url), 'utf8');

test('the text size is a share of the browser\'s own, never a fixed number of pixels', () => {
  const theme = read('ui/theme.js'); assert.match(theme, /style\.fontSize = `\$\{n \/ 0\.16\}%`/); assert.doesNotMatch(theme, /fontSize = `[^`]*px`/);
  for (const m of read('app.css').matchAll(/(?:^|[},])\s*(html|:root)\{([^}]*)\}/g)) assert.doesNotMatch(m[2], /font(?:-size)?:[^;]*\dpx/);
});
test('the skip link leads to the page, and wide tables can be scrolled by keyboard', () => {
  const main = read('ui/main.js'); assert.match(main, /class="skip" href="#main"/); assert.match(main, /id="main"/);
  for (const f of ['ui/module.js', 'ui/blocks.js', 'ui/screens2.js']) assert.doesNotMatch(read(f), /<div class="scroll"><table/, f);
});
