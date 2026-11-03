import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withNeeds } from './backup-tables.js';

test('ticking Items brings its feeds and categories; order follows the spec', () => {
  assert.deepEqual(withNeeds(['Items']), ['Categories', 'Feeds', 'Items']);
  assert.deepEqual(withNeeds(['ItemTags']), ['Categories', 'Tags', 'Feeds', 'Items', 'ItemTags']);
  assert.deepEqual(withNeeds(['Settings']), ['Settings']);
});
