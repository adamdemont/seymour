// The design system's colors stay legible in every theme. design/tokens.json is the
// design system's own token file (decision 10); this checks the pairs its usage notes
// promise, so a hand edit or a new theme can't slip below a floor unnoticed.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shortfalls, TYPES } from './contrast.js';

const tokens = JSON.parse(readFileSync(new URL('./tokens.json', import.meta.url), 'utf8'));
const themes = tokens.color.themes.map((t) => t.id);
const byName = Object.fromEntries(tokens.color.tokens.map((t) => [t.name, t.value]));

function value(name, theme) {
  const v = byName[name];
  assert.ok(v !== undefined, `no token ${name}`);
  const raw = typeof v === 'string' ? v : (v[theme] ?? v[themes[0]]);
  return raw.startsWith('{') ? value(raw.slice(1, -1), theme) : raw;
}

const dark = new Set(['midnight', 'night', 'forest', 'graphite', 'dusk', 'contrast-dark']);
const high = new Set(['contrast', 'contrast-dark']);
const types = tokens.color.tokens.map((t) => t.name).filter((n) => n.startsWith('type-'));
// Each theme's shortfalls by design/contrast.js: the same check the custom theme editor runs.
const short = Object.fromEntries(themes.map((t) => [t, shortfalls((n) => value(n, t), { highContrast: high.has(t), dark: dark.has(t) })]));
const said = (t, s) => `${t}: ${s.fg} on ${s.bg} is ${s.ratio.toFixed(2)}`;
const MARKS = new Set(['rule-strong', 'accent', 'focus', ...TYPES]);

test('there are twelve themes, Midnight first', () => {
  assert.equal(themes.length, 12);
  assert.equal(themes[0], 'midnight');
});

test('every text color reads on the grounds its note names, in every theme', () => {
  assert.deepEqual(themes.flatMap((t) => short[t].filter((x) => !MARKS.has(x.fg)).map((x) => said(t, x))), []);
});

test('control edges, fills, the focus ring and type colors stand out from every ground', () => {
  assert.deepEqual(themes.flatMap((t) => short[t].filter((x) => MARKS.has(x.fg)).map((x) => said(t, x))), []);
});

test('the contrast check covers every feed type the tokens have', () => {
  assert.deepEqual([...types].sort(), [...TYPES].sort());
});

test('each of the six section types has a color', () => {
  assert.deepEqual(types.sort(), ['type-blogs', 'type-calendars', 'type-forums', 'type-podcasts', 'type-social', 'type-video']);
});

test('the default accent is #267937 wherever it can be', () => {
  for (const t of ['daylight', 'paper', 'sepia', 'meadow', 'sky']) assert.equal(value('accent', t), '#267937');
});

// The accents people can choose (0.16.1; design/accents.py): every pair the default green
// keeps, kept by each, in every theme.
const accents = JSON.parse(readFileSync(new URL('./accents.json', import.meta.url), 'utf8')).accents;

test('each accent you can choose reads as well as the default green, in every theme', () => {
  assert.deepEqual(Object.keys(accents), ['blue', 'purple', 'rose', 'orange', 'teal']);
  const found = Object.entries(accents).flatMap(([name, per]) => themes.flatMap((t) => {
    const get = (n) => (n === 'focus' ? per[t]['accent-text'] : per[t][n] ?? value(n, t));
    return shortfalls(get, { highContrast: high.has(t), dark: dark.has(t) }).map((x) => `${name} ${said(t, x)}`);
  }));
  assert.deepEqual(found, []);
});
