// Appearance and Accessibility's own logic (docs/modules/core.md, 0.8, v0.5), away from the
// page: a custom theme's colors, file and contrast check (0.8.6), Google Fonts' style
// sheets (0.8.7), a setting another decides, the old text size, and the shortcut keys
// (0.8.17). app/app.test.js checks each on screen.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';

// The library client imports its worker's address (`?worker&url`); in Node it's only the address.
register(`data:text/javascript,${encodeURIComponent(`
  export async function resolve(specifier, context, next) {
    const q = specifier.indexOf('?');
    if (q > 0 && /\\?worker&url$/.test(specifier)) { const r = await next(specifier.slice(0, q), context); return { url: r.url + specifier.slice(q), format: 'module', shortCircuit: true }; }
    return next(specifier, context);
  }
  export async function load(url, context, next) {
    if (url.endsWith('?worker&url')) return { format: 'module', source: 'export default ' + JSON.stringify(url.replace(/\\?.*$/, '')) + ';', shortCircuit: true };
    return next(url, context);
  }`)}`);
const { fullColors, checkTheme, readThemeFile, themeFile, paintColors, EDITABLE } = await import('./custom-themes.js');
const { facesOf } = await import('./fonts.js');
const { fontStack } = await import('./appearance.js');
const { values, setting } = await import('./settings.js');
const { keyFor, clash, keysOf, SHORTCUTS } = await import('./shortcuts.js');

// Midnight's colors, as tokens.css has them.
const tokens = JSON.parse(readFileSync(new URL('../design/tokens.json', import.meta.url), 'utf8'));
const byName = Object.fromEntries(tokens.color.tokens.map((t) => [t.name, t.value]));
const midnight = (/** @type {string} */ n) => { const v = byName[n]; const raw = typeof v === 'string' ? v : v.midnight; return raw.startsWith('{') ? midnight(raw.slice(1, -1)) : raw; };
const own = Object.fromEntries(EDITABLE.map((k) => [k, midnight(k)]));

test('0.8.6: a theme that is its base theme passes, and adds nothing of its own beyond the colors', () => {
  assert.deepEqual(checkTheme(own, 'midnight', midnight), []);
  const all = fullColors(own, midnight);
  assert.deepEqual(Object.keys(all).sort(), [...EDITABLE].sort());
});

test('0.8.6: changing a color works out what follows from it, and the check names a pair that falls short', () => {
  const all = fullColors({ ...own, accent: '#3355cc' }, midnight);
  assert.ok(all['accent-soft'] && all['accent-soft'] !== midnight('accent-soft'));
  assert.equal(all.focus, undefined, 'links unchanged, so the focus ring is the base theme\'s');
  const short = checkTheme({ ...own, ink: own.surface }, 'midnight', midnight);
  assert.ok(short.some((s) => s.fg === 'ink' && s.bg === 'surface' && s.ratio < 1.01 && s.floor === 4.5));
  // A theme made from High contrast is held to its floors: 7 to 1 for text.
  assert.ok(checkTheme({ ...own }, 'contrast', midnight).some((s) => s.fg === 'muted' && s.floor === 7));
});

test('0.8.6: a theme\'s file goes out and comes back the same; anything else is refused', () => {
  const back = readThemeFile(themeFile({ name: 'Dusk', base: 'paper', colors: { ...own, 'accent-soft': '#000000' } }));
  assert.deepEqual(back, { name: 'Dusk', base: 'paper', colors: own });
  assert.throws(() => readThemeFile('{"hello":1}'), /notTheme/);
  assert.throws(() => readThemeFile('not json'), /notTheme/);
  assert.throws(() => readThemeFile(JSON.stringify({ seymour: 'theme', name: 'X', base: 'midnight', colors: { ink: 'red' } })), /badColor/);
  assert.equal(readThemeFile(JSON.stringify({ seymour: 'theme', name: 'X', base: 'mauve', colors: {} })).base, 'midnight');
  assert.deepEqual(paintColors({ ink: '#ffffff', hover: '#101010', 'font-ui': 'Comic Sans', canvas: 'url(x)' }), { ink: '#ffffff', hover: '#101010' });
});

test('0.8.7: a Google Fonts style sheet gives Latin\'s faces from Google\'s file host only', () => {
  const face = (sub, url, w = 400) => `/* ${sub} */\n@font-face {\n  font-family: 'Lora';\n  font-style: normal;\n  font-weight: ${w};\n  src: url(${url}) format('woff2');\n  unicode-range: U+0000-00FF;\n}\n`;
  const css = face('cyrillic', 'https://fonts.gstatic.com/c.woff2') + face('latin-ext', 'https://fonts.gstatic.com/e.woff2') + face('latin', 'https://fonts.gstatic.com/l.woff2', 700) + face('latin', 'https://evil.example/x.woff2');
  assert.deepEqual(facesOf(css).map((f) => [f.url, f.weight, f.range]), [['https://fonts.gstatic.com/e.woff2', '400', 'U+0000-00FF'], ['https://fonts.gstatic.com/l.woff2', '700', 'U+0000-00FF']]);
  // Not split by alphabet (TrueType for an unknown browser): every face.
  assert.equal(facesOf("@font-face { font-family: 'Lora'; font-style: italic; font-weight: 400; src: url(https://fonts.gstatic.com/a.ttf) format('truetype'); }").length, 1);
  assert.equal(fontStack('google:Lora', 'serif').split(',')[0], '"Lora"');
  assert.match(fontStack('google:Lora"; color: red', 'sans'), /^"Atkinson Hyperlegible Next"/, 'a family name is letters, digits and spaces');
  assert.match(fontStack('mono', 'sans'), /^ui-monospace/);
  assert.match(fontStack('literata', 'serif'), /^"Literata", ui-serif/);
});

test('a setting another decides shows that one\'s value; an old text size reads as pixels', () => {
  values.value = { no_autoplay: true, play_next: true, text_size: 120 };
  assert.equal(setting('play_next'), false);
  assert.equal(setting('text_size'), 18);
  values.value = { keyboard_shortcuts: false };
  assert.equal(setting('single_key_shortcuts'), false);
  values.value = { hyperlegible_font: true, reading_font: 'serif' };
  assert.deepEqual([setting('ui_font'), setting('reading_font')], ['atkinson', 'atkinson']);
  values.value = { ui_font: 'ubuntu', reading_font: 'ubuntu' };
  assert.deepEqual([setting('ui_font'), setting('reading_font')], ['atkinson', 'literata'], 'Ubuntu, built in until R2, reads as the new built-in fonts');
  values.value = {};
  assert.equal(setting('play_next'), true);
  assert.equal(setting('text_size'), 15);
});

test('0.8.17: a single key can move; a key another has, g, ? and more than one key are refused', () => {
  values.value = { shortcut_keys: { star: 'f' } };
  assert.equal(keyFor('star'), 'f');
  assert.equal(keyFor('later'), 'b');
  assert.equal(clash('later', 'f'), 'star');
  assert.equal(clash('later', 'g'), 'reserved');
  assert.equal(clash('later', '?'), 'reserved');
  assert.equal(clash('later', 'Tab'), 'notAKey');
  assert.equal(clash('later', 'x'), null);
  assert.equal(keysOf(SHORTCUTS.find((s) => s.action === 'open')), 'o, Enter');
  values.value = {};
});
