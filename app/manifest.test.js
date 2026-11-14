// The installed app's manifest (0.9.6): touching and holding the app's icon offers
// Home, Saved and Tasks, each an address of a screen the app has.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { match } from './router.js';

const manifest = JSON.parse(readFileSync(new URL('./public/manifest.webmanifest', import.meta.url), 'utf8'));

test('the app icon\'s shortcuts open Home, Saved and Tasks, inside the app', () => {
  assert.deepEqual(manifest.shortcuts.map((s) => s.url), ['/home', '/saved', '/tasks']);
  for (const s of manifest.shortcuts) {
    assert.ok(s.url.startsWith(manifest.scope), `${s.url} is inside the app`);
    assert.ok(s.name && s.name.length <= 30, `${s.url} has a name a launcher can show`);
    assert.notEqual(match(s.url).screen, 'notFound', `${s.url} is a screen`);
  }
  assert.deepEqual(manifest.shortcuts.map((s) => match(s.url).screen), ['home', 'saved', 'tasks']);
});
