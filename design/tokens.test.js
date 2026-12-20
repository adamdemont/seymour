// The design system's colors stay legible in every theme. design/tokens.json is the
// design system's own token file (decision 10); this checks the pairs its usage notes
// promise, so a hand edit or a new theme can't slip below a floor unnoticed.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shortfalls, TYPES, contrast as contrastOf, rgb, luminance } from './contrast.js';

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

test('Daylight and Midnight keep Seymour green; the other themes each have their own accent', () => {
  assert.equal(value('accent', 'daylight'), '#267937');
  const own = ['daylight', 'paper', 'sepia', 'meadow', 'sky', 'night', 'forest', 'graphite', 'dusk'].map((t) => value('accent', t));
  assert.equal(new Set(own).size, own.length, 'two themes share an accent');
});

// December 20 rebuild: a theme is a whole look (fonts, corners, heading weight), not a background.
test('every theme names its fonts, corners and heading weight, from the choices the app offers', () => {
  const { choices } = tokens.type;
  for (const th of tokens.color.themes) {
    assert.ok(choices.ui.includes(th.ui), `${th.id} ui ${th.ui}`);
    assert.ok(choices.headings.includes(th.headings), `${th.id} headings ${th.headings}`);
    assert.ok(choices.reading.includes(th.reading), `${th.id} reading ${th.reading}`);
    assert.ok(tokens.corners[th.corners], `${th.id} corners ${th.corners}`);
    assert.ok(th.headingWeight >= 400 && th.headingWeight <= 900);
    assert.ok(th.blurb && th.name);
  }
  const looks = tokens.color.themes.filter((th) => !th.high).map((th) => `${th.ui}/${th.headings}/${th.corners}/${value('canvas', th.id)}`);
  assert.equal(new Set(looks).size, looks.length, 'two themes look the same');
});

test('every font a choice offers has a stack, and every face file is a font the app ships', () => {
  const { choices, fonts } = tokens.type;
  for (const id of [...choices.ui, ...choices.headings, ...choices.reading]) assert.ok(choices.stacks[id] && choices.names[id], id);
  for (const f of fonts) assert.ok(readFileSync(new URL(`../app/public/${f.file}`, import.meta.url)).length > 10000, f.file);
});

// Module groups (Adam, December 20): each its own meaningful color, legible in every theme.
const groups = tokens.groups.map((g) => g.id);
test('each group has a mark, a text tone and a tint in every theme, all legible', () => {
  assert.equal(groups.length, 19);
  const bad = [];
  for (const t of themes) {
    const hc = high.has(t);
    for (const g of groups) {
      for (const ground of ['canvas', 'nav', 'surface', 'surface-2']) {
        const c = contrastOf(value(`group-${g}`, t), value(ground, t));
        if (c < (hc ? 4.5 : 3)) bad.push(`${t} group-${g} on ${ground} ${c.toFixed(2)}`);
        const w = contrastOf(value(`group-${g}-text`, t), value(ground, t));
        if (w < (hc ? 7 : 4.5)) bad.push(`${t} group-${g}-text on ${ground} ${w.toFixed(2)}`);
      }
      const soft = value(`group-${g}-soft`, t);
      for (const fg of ['ink', `group-${g}-text`]) { const c = contrastOf(value(fg, t), soft); if (c < (hc ? 7 : 4.5)) bad.push(`${t} ${fg} on group-${g}-soft ${c.toFixed(2)}`); }
    }
  }
  assert.deepEqual(bad, []);
});

test('Finances, Nature and Health are the colors Adam named: two different greens and a light blue', () => {
  const hex = Object.fromEntries(tokens.groups.map((g) => [g.id, g.hex]));
  const hue = (h) => { const [r, g, b] = rgb(h); const mx = Math.max(r, g, b), mn = Math.min(r, g, b); const d = mx - mn; const x = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (x * 60 + 360) % 360; };
  for (const g of ['finances', 'nature']) assert.ok(hue(hex[g]) > 75 && hue(hex[g]) < 160, `${g} is green`);
  assert.notEqual(hex.finances, hex.nature);
  assert.ok(hue(hex.health) > 185 && hue(hex.health) < 215 && luminance(hex.health) > 0.35, 'health is a light blue');
  assert.equal(new Set(Object.values(hex)).size, groups.length, 'two groups share a color');
});

// The accents people can choose (0.16.1; design/accents.py): every pair the default green
// keeps, kept by each, in every theme.
const accents = JSON.parse(readFileSync(new URL('./accents.json', import.meta.url), 'utf8')).accents;

test('each accent you can choose reads as well as the default green, in every theme', () => {
  assert.deepEqual(Object.keys(accents), ['green', 'blue', 'purple', 'rose', 'orange', 'teal']);
  const found = Object.entries(accents).flatMap(([name, per]) => themes.flatMap((t) => {
    const get = (n) => (n === 'focus' ? per[t]['accent-text'] : per[t][n] ?? value(n, t));
    return shortfalls(get, { highContrast: high.has(t), dark: dark.has(t) }).map((x) => `${name} ${said(t, x)}`);
  }));
  assert.deepEqual(found, []);
});
