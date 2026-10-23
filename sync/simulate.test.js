// A quick share of sync/simulate.js for every test run: 15 randomized runs of 2 to 6
// devices. `npm run simulate:sync` does 300.

import test from 'node:test';
import assert from 'node:assert/strict';
import { run } from './simulate.js';

test('15 randomized runs: every device ends identical to every other and to a fresh replay', async () => {
  for (let seed = 1000; seed < 1015; seed += 1) {
    const res = await run(seed, { steps: 300 });
    assert.deepEqual(res.problems, [], `seed ${seed}`);
  }
});
