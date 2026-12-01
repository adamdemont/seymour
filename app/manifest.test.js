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

// Install screenshots (December 1, 2026): what a browser's install sheet shows, four on a
// phone and two on a computer, made by scripts/screenshots.mjs. Each is named here as it
// was captured, at its real size, and within what Chrome takes for its richer install sheet.
test('the install screenshots: four narrow and two wide, each a file at the size it says, labeled', async () => {
  const { SHOTS } = await import('../scripts/screenshots.mjs');
  const shots = manifest.screenshots;
  assert.deepEqual(shots.map((s) => [s.src, s.form_factor, s.label]), SHOTS.map((s) => [`/screenshots/${s.file}`, s.form, s.label]));
  assert.equal(shots.filter((s) => s.form_factor === 'narrow').length, 4);
  assert.equal(shots.filter((s) => s.form_factor === 'wide').length, 2);
  for (const s of shots) {
    const png = readFileSync(new URL(`./public${s.src}`, import.meta.url));
    const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)];
    assert.equal(s.sizes, `${w}x${h}`, `${s.src} is the size it says`);
    assert.equal(s.type, 'image/png');
    assert.ok(Math.min(w, h) >= 320 && Math.max(w, h) <= 3840 && Math.max(w, h) / Math.min(w, h) <= 2.3, `${s.src} is a size Chrome shows`);
    assert.ok(s.form_factor === 'wide' ? w > h : h > w, `${s.src} is ${s.form_factor}`);
    assert.ok(s.label && s.label.length <= 100, `${s.src} has a label`);
  }
});

test('the screenshots aren\'t part of the first download or the offline copy', () => {
  // The service worker keeps only the files the build names (scripts/build.mjs), and the
  // 250 KB budget counts only the scripts the page loads at once.
  const build = readFileSync(new URL('../scripts/build.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(build, /screenshots/);
  const page = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /screenshots/);
});
