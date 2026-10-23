// Spike 5 must run exactly the code in security/, and the site's headers must be the
// ones security/csp.js describes.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { expected } from './build-spike.js';

test('spike 5\'s copies and spikes/_headers are up to date (npm run build:spike5)', () => {
  for (const [path, text] of Object.entries(expected())) assert.equal(readFileSync(path, 'utf8'), text, `${path} is out of date: run npm run build:spike5`);
});
