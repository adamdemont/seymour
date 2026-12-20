// Every font size in the app's own stylesheets is a step of the type scale (December 20), so a
// theme, Text size and Heading size move them together. `node scripts/type-scale.mjs` fixes a
// stylesheet this fails on.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sheets, onScale, stepOf } from './type-scale.mjs';

test('every font size in app/*.css is on the type scale', () => {
  const off = sheets().filter((f) => { const css = readFileSync(f, 'utf8'); return onScale(css) !== css; }).map((f) => f.pathname.split('/').at(-1));
  assert.deepEqual(off, []);
});

test('sizes go to the nearest step', () => {
  assert.equal(stepOf(0.85), 'md');
  assert.equal(stepOf(0.7), '2xs');
  assert.equal(stepOf(1.7), '4xl');
  assert.equal(stepOf(1), 'lg');
});
