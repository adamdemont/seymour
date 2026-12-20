// Go anywhere knows every module's tabs (app/go-tabs.js, written by scripts/go-tabs.mjs): a module
// added or renamed without running the script again fails here, with the command to run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GO_TABS, ONE_SCREEN } from '../app/go-tabs.js';
import { MODULES, isBuilt } from '../app/modules/registry.js';

test('Go anywhere: every module was looked at for its tabs', () => {
  const seen = new Set([...GO_TABS.map((x) => x.s), ...ONE_SCREEN]);
  const missing = [...new Set(MODULES.filter((m) => isBuilt(m) && typeof m.section === 'string').map((m) => m.section))].filter((s) => !seen.has(/** @type {string} */ (s)));
  assert.deepEqual(missing, [], 'Run `npm run build && node scripts/go-tabs.mjs` to index these modules\' tabs for Go anywhere.');
  for (const x of GO_TABS) assert.ok(x.path.startsWith(`/${x.s}/`) && x.label, `${x.s}: ${x.label} ${x.path}`);
});
