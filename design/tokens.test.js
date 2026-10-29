// The design system's colors stay legible in every theme. design/tokens.json is the
// design system's own token file (decision 10); this checks the pairs its usage notes
// promise, so a hand edit or a new theme can't slip below a floor unnoticed.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const tokens = JSON.parse(readFileSync(new URL('./tokens.json', import.meta.url), 'utf8'));
const themes = tokens.color.themes.map((t) => t.id);
const byName = Object.fromEntries(tokens.color.tokens.map((t) => [t.name, t.value]));

function value(name, theme) {
  const v = byName[name];
  assert.ok(v !== undefined, `no token ${name}`);
  const raw = typeof v === 'string' ? v : (v[theme] ?? v[themes[0]]);
  return raw.startsWith('{') ? value(raw.slice(1, -1), theme) : raw;
}

function rgb(hex) {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
}

function luminance(hex) {
  const [r, g, b] = rgb(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** A color laid over a ground at an opacity, as the hover overlay is. */
function over(hex, alpha, ground) {
  const f = rgb(hex);
  const g = rgb(ground);
  return '#' + f.map((c, i) => Math.round((alpha * c + (1 - alpha) * g[i]) * 255).toString(16).padStart(2, '0')).join('');
}

const dark = new Set(['midnight', 'night', 'forest']);
const grounds = (t) => ['canvas', 'surface', 'surface-2'].map((n) => value(n, t));
const types = tokens.color.tokens.map((t) => t.name).filter((n) => n.startsWith('type-'));

test('there are eight themes, Midnight first', () => {
  assert.equal(themes.length, 8);
  assert.equal(themes[0], 'midnight');
});

test('every text color reads on the grounds its note names, in every theme', () => {
  const short = [];
  for (const t of themes) {
    const floor = t === 'contrast' ? 7 : 4.5;
    const hovered = over(dark.has(t) ? '#ffffff' : '#000000', 0.06, value('surface', t));
    for (const text of ['ink', 'ink-2', 'muted']) {
      for (const g of [...grounds(t), value('accent-soft', t), hovered]) {
        const c = contrast(value(text, t), g);
        if (c < floor) short.push(`${t}: ${text} on ${g} is ${c.toFixed(2)}`);
      }
    }
    for (const g of [...grounds(t), value('accent-soft', t)]) {
      const c = contrast(value('accent-text', t), g);
      if (c < floor) short.push(`${t}: accent-text on ${g} is ${c.toFixed(2)}`);
    }
    for (const s of ['danger', 'warn', 'ok']) {
      for (const g of [...grounds(t), value(`${s}-soft`, t)]) {
        const c = contrast(value(s, t), g);
        if (c < floor) short.push(`${t}: ${s} on ${g} is ${c.toFixed(2)}`);
      }
    }
    for (const [fg, bg] of [['on-accent', 'accent'], ['on-danger', 'danger']]) {
      const c = contrast(value(fg, t), value(bg, t));
      if (c < floor) short.push(`${t}: ${fg} on ${bg} is ${c.toFixed(2)}`);
    }
  }
  assert.deepEqual(short, []);
});

test('control edges, fills, the focus ring and type colors stand out from every ground', () => {
  const short = [];
  for (const t of themes) {
    for (const g of grounds(t)) {
      for (const mark of ['rule-strong', 'accent', 'focus']) {
        const c = contrast(value(mark, t), g);
        if (c < 3) short.push(`${t}: ${mark} on ${g} is ${c.toFixed(2)}`);
      }
    }
    const floor = t === 'contrast' ? 4.5 : 3;
    for (const type of types) {
      for (const g of [...grounds(t), value('accent-soft', t)]) {
        const c = contrast(value(type, t), g);
        if (c < floor) short.push(`${t}: ${type} on ${g} is ${c.toFixed(2)}`);
      }
    }
  }
  assert.deepEqual(short, []);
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
