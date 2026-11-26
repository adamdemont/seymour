// Prompts on a blank journal entry (14.1.4): every prompt the screen can pick is in the
// catalog, and each is a question or a gentle ask, never a count or a goal.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import words from './catalog/en-prompts.js';

test('the prompts the entry screen picks from are all in the catalog, as gentle asks', () => {
  const src = readFileSync(new URL('./screens/JournalEntry.jsx', import.meta.url), 'utf8');
  const n = Number(/export const PROMPTS = (\d+);/.exec(src)?.[1]);
  const qs = Object.keys(words).filter((k) => /^frame\.prompt\.q\d+$/.test(k));
  assert.equal(qs.length, n, 'PROMPTS matches the catalog');
  for (let i = 1; i <= n; i++) {
    const q = String(words[`frame.prompt.q${i}`] ?? '');
    assert.match(q, /[?.]$/, `q${i} is a question or an ask`);
    assert.doesNotMatch(q, /\b(should|must|goal|streak|how many|how much)\b/i, `q${i} asks nothing of you`);
  }
});
