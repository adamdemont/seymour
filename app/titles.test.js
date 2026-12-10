// Every screen has a name for the browser tab and the phone's header (app/Frame.jsx
// screenName), so no title ever shows a catalog key (site reorganization, December 10).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import en from './catalog/en.js';
import { BY_ID } from './sections.js';

test('every screen the router knows has a name in the catalog', () => {
  const router = readFileSync(new URL('./router.js', import.meta.url), 'utf8');
  const screens = new Set([...router.matchAll(/\['\/[^']*', '([a-zA-Z]+)'\]/g)].map((m) => m[1]));
  assert.ok(screens.size > 20);
  for (const s of screens) {
    if (['section', 'source', 'item'].includes(s) || BY_ID[s]) continue;
    assert.ok(`frame.screen.${s}` in en, `frame.screen.${s} names the ${s} screen`);
  }
  for (const id of Object.keys(BY_ID)) assert.ok(`frame.section.${id}` in en, `frame.section.${id} names a section`);
  assert.ok('frame.notFound.title' in en);
});
