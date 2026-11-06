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

const dark = new Set(['midnight', 'night', 'forest']);
const types = tokens.color.tokens.map((t) => t.name).filter((n) => n.startsWith('type-'));
// Each theme's shortfalls by design/contrast.js: the same check the custom theme editor runs.
const short = Object.fromEntries(themes.map((t) => [t, shortfalls((n) => value(n, t), { highContrast: t === 'contrast', dark: dark.has(t) })]));
const said = (t, s) => `${t}: ${s.fg} on ${s.bg} is ${s.ratio.toFixed(2)}`;
const MARKS = new Set(['rule-strong', 'accent', 'focus', ...TYPES]);

test('there are eight themes, Midnight first', () => {
  assert.equal(themes.length, 8);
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

test('each of the fourteen feed types has a color', () => {
  assert.deepEqual(types.sort(), [
    'type-alerts', 'type-blogs', 'type-books', 'type-calendars', 'type-collections', 'type-forums',
    'type-images', 'type-papers', 'type-podcasts', 'type-recipes', 'type-social', 'type-software',
    'type-status', 'type-video',
  ]);
});

test('the default accent is #267937 wherever it can be', () => {
  for (const t of ['daylight', 'paper', 'sepia', 'meadow']) assert.equal(value('accent', t), '#267937');
});
