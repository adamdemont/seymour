// app/styles/tokens.css is written from design/tokens.json; a hand edit or a token change
// without `npm run tokens` fails here.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tokensCss, target, themeData, dataTarget } from './tokens.mjs';

test('app/styles/tokens.css matches design/tokens.json', () => {
  assert.equal(readFileSync(target, 'utf8'), tokensCss());
});

test('app/theme-data.js matches design/tokens.json', () => {
  assert.equal(readFileSync(dataTarget, 'utf8'), themeData());
});

test('every theme sets its own fonts, corners and color scheme, and every group its three tones', () => {
  const css = tokensCss();
  for (const t of ['midnight', 'paper', 'graphite', 'meadow']) assert.match(css, new RegExp(`\\[data-theme="${t}"\\]\\{[^}]*--font-ui:var\\(--ff-[a-z]+\\)[^}]*--radius-md:[^}]*color-scheme:`));
  for (const g of ['finances', 'nature', 'health']) for (const s of ['', '-text', '-soft']) assert.match(css, new RegExp(`--group-${g}${s}:#`));
});

test('the eight themes and the thirteen type styles are in it', () => {
  const css = tokensCss();
  for (const t of ['midnight', 'daylight', 'paper', 'sepia', 'meadow', 'night', 'forest', 'contrast']) assert.match(css, new RegExp(`\\[data-theme="${t}"\\]`));
  for (const s of ['screen-title', 'section-title', 'item-title', 'body', 'label', 'meta', 'caption', 'reader-title', 'reader-heading', 'reader-body', 'reader-quote', 'code', 'wordmark']) assert.match(css, new RegExp(`\\.${s}\\{`));
});
