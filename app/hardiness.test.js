// Garden's zone by ZIP code (December 16).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zoneFrom } from './hardiness.js';

test("phzmapi.org's answer read as a zone and its range; anything else is none", () => {
  assert.deepEqual(zoneFrom({ zone: '10b', temperature_range: '35 to 40', coordinates: { lat: '26.6', lon: '-81.8' } }), { zone: '10b', range: '35 to 40' });
  assert.deepEqual(zoneFrom({ zone: '3a', temperature_range: '-40 to -35' }), { zone: '3a', range: '-40 to -35' });
  assert.equal(zoneFrom({ zone: '<b>9</b>' }), null);
  assert.equal(zoneFrom(null), null);
});
