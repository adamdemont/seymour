// Garden's zone by ZIP code (December 16; from commons' places data December 20).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zoneFrom } from './hardiness.js';

test("the relay's answer about a ZIP read as a zone and its range; anything else is none", () => {
  assert.deepEqual(zoneFrom({ zip: '33901', hardiness: { zone: '10b', rangeF: '35 to 40' } }), { zone: '10b', range: '35 to 40' });
  assert.deepEqual(zoneFrom({ hardiness: { zone: '3a', rangeF: '-40 to -35' } }), { zone: '3a', range: '-40 to -35' });
  assert.deepEqual(zoneFrom({ hardiness: { zone: '9a', rangeF: null } }), { zone: '9a', range: null });
  assert.equal(zoneFrom({ hardiness: { zone: '<b>9</b>' } }), null);
  assert.equal(zoneFrom({ hardiness: null }), null);
  assert.equal(zoneFrom(null), null);
});
