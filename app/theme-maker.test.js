// Your own theme (app/theme-maker.js): whatever colors you pick, every pair the built-in themes
// promise still reads, and a theme code goes out and comes back the same.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeTheme, themeCode, readThemeCode, cleanHex, TOKENS } from './theme-maker.js';

// A small fixed random, so a failure can be run again exactly.
let seed = 20261220;
const rand = () => { seed = (seed * 1664525 + 1013904223) % 2 ** 32; return seed / 2 ** 32; };
const color = () => '#' + Array.from({ length: 3 }, () => Math.floor(rand() * 256).toString(16).padStart(2, '0')).join('');

test('any colors you pick come out legible: 400 random themes, at the usual floors and at High contrast\'s', () => {
  const failed = [];
  for (let i = 0; i < 400; i++) {
    const picks = { canvas: color(), surface: color(), ink: color(), accent: color() };
    if (i % 3 === 0) Object.assign(picks, { muted: color(), 'rule-strong': color(), danger: color(), warn: color(), ok: color() });
    for (const high of [false, true]) {
      const made = makeTheme(picks, { high });
      if (made.short.length) failed.push(`${JSON.stringify(picks)} high=${high}: ${made.short.map((s) => `${s.fg} on ${s.bg} ${s.ratio.toFixed(2)}`).join(', ')}`);
    }
  }
  assert.deepEqual(failed.slice(0, 5), []);
});

test('a theme sets every token a built-in one does, and keeps colors that already read', () => {
  const made = makeTheme({ canvas: '#e9ecef', surface: '#fbfcfd', ink: '#1a2029', accent: '#267937' });
  assert.deepEqual(TOKENS.filter((k) => !(k in made.vars)), []);
  assert.equal(made.dark, false);
  assert.equal(made.vars.ink, '#1a2029');
  assert.equal(made.vars.accent, '#267937');
  assert.equal(made.vars['on-accent'], '#ffffff');
  assert.equal(makeTheme({ canvas: '#0c1424', surface: '#111c31', ink: '#d9e2f2', accent: '#2c7e3b' }).dark, true);
  assert.deepEqual(made.moved, []);
  assert.equal(made.checks, 272); // December 20: the side panel's ground and the 19 group colors are checked too
});

test('a color that falls short moves, keeps its hue, and is listed', () => {
  const made = makeTheme({ canvas: '#ffffff', surface: '#ffffff', ink: '#bbbbbb', accent: '#ffe066' });
  const keys = made.moved.map((m) => m.key);
  assert.ok(keys.includes('ink') && keys.includes('accent'), keys.join());
  assert.deepEqual(made.short, []);
});

test('a theme code goes out and comes back; anything else is refused', () => {
  const picks = { canvas: '#101820', surface: '#18222c', ink: '#eeeeee', accent: '#c33c68', warn: '#e2b15e' };
  const code = themeCode(picks);
  assert.match(code, /^seymour-theme canvas=#101820 /);
  assert.deepEqual(readThemeCode(code), picks);
  assert.equal(readThemeCode('canvas=#000000'), null);
  assert.equal(readThemeCode('seymour-theme canvas=#000000'), null, 'needs the four main colors');
  assert.deepEqual(readThemeCode('seymour-theme canvas=#000 surface=#111 ink=#fff accent=#0f0 evil=<script>'), { canvas: '#000000', surface: '#111111', ink: '#ffffff', accent: '#00ff00' });
  assert.equal(cleanHex('url(x)'), null);
});
