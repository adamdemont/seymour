// app/styles/tokens.css is written from design/tokens.json; a hand edit or a token change
// without `npm run tokens` fails here.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tokensCss, target } from './tokens.mjs';

test('app/styles/tokens.css matches design/tokens.json', () => {
  assert.equal(readFileSync(target, 'utf8'), tokensCss());
});

test('the eight themes and the thirteen type styles are in it', () => {
  const css = tokensCss();
  for (const t of ['midnight', 'daylight', 'paper', 'sepia', 'meadow', 'night', 'forest', 'contrast']) assert.match(css, new RegExp(`\\[data-theme="${t}"\\]`));
  for (const s of ['screen-title', 'section-title', 'item-title', 'body', 'label', 'meta', 'caption', 'reader-title', 'reader-heading', 'reader-body', 'reader-quote', 'code', 'wordmark']) assert.match(css, new RegExp(`\\.${s}\\{`));
});
