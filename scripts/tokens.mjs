// Writes app/styles/tokens.css from design/tokens.json (decision 10), so the app's colors,
// type, spacing and sizes are exactly the design system's. Every theme is a [data-theme]
// block of custom properties; Midnight, the default, is also :root. The type styles are
// classes by name (screen-title, body, meta...). Run: npm run tokens. A test fails when
// the file is out of date.

import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const tokens = JSON.parse(readFileSync(new URL('design/tokens.json', root), 'utf8'));
// The accents people can choose (0.16.1), worked out per theme by design/accents.py.
const accents = JSON.parse(readFileSync(new URL('design/accents.json', root), 'utf8')).accents;
const themes = tokens.color.themes.map((t) => t.id);

const value = (v, theme) => (typeof v === 'string' ? v : (v[theme] ?? v[themes[0]]));
const ref = (v) => (v.startsWith('{') ? `var(--${v.slice(1, -1)})` : v);

const byTheme = Object.fromEntries(tokens.color.themes.map((t) => [t.id, t]));
const { choices } = tokens.type;

function themeBlock(theme) {
  const lines = tokens.color.tokens.map((t) => `--${t.name}:${ref(value(t.value, theme))}`);
  for (const t of tokens.shadow.tokens) lines.push(`--${t.name}:${value(t.value, theme)}`);
  // The theme's own look (December 20): its fonts, corners and headings. Settings can override each.
  const look = byTheme[theme];
  lines.push(`--font-ui:var(--ff-${look.ui})`, `--font-display:var(--ff-${look.headings})`, `--font-reading:var(--ff-${look.reading})`);
  for (const [k, v] of Object.entries(tokens.corners[look.corners])) lines.push(`--${k}:${v}`);
  lines.push(`--heading-weight:${look.headingWeight}`, `--heading-tracking:${look.headingTracking}`, `color-scheme:${look.dark ? 'dark' : 'light'}`);
  return lines.join(';');
}

export function tokensCss() {
  const out = ['/* Written by scripts/tokens.mjs from design/tokens.json. Edit those, not this file. */'];
  // Every face Seymour serves itself. A browser fetches a face only when something on the page uses it.
  for (const f of tokens.type.fonts) {
    out.push(`@font-face{font-family:"${f.family}";src:url("/${f.file}") format("woff2");font-weight:${f.weight};font-style:${f.style};font-display:swap}`);
  }
  const fixed = [];
  for (const group of ['spacing', 'radius', 'size']) for (const t of tokens[group].tokens) fixed.push(`--${t.name}:${t.value}`);
  for (const t of tokens.type.scale) fixed.push(`--${t.name}:${t.value}`);
  for (const [id, stack] of Object.entries(choices.stacks)) fixed.push(`--ff-${id}:${stack}`);
  for (const [k, v] of Object.entries(tokens.type.families)) fixed.push(`--font-${k}:${v}`);
  out.push(`:root{${fixed.join(';')};${themeBlock(themes[0])}}`);
  for (const theme of themes) out.push(`[data-theme="${theme}"]{${themeBlock(theme)}}`);
  // A chosen accent on the page, and inside a part with its own theme (the reader's colors).
  for (const [name, per] of Object.entries(accents)) {
    for (const theme of themes) {
      const props = Object.entries(per[theme]).map(([k, v]) => `--${k}:${v}`).join(';');
      out.push(`[data-accent="${name}"][data-theme="${theme}"],[data-accent="${name}"] [data-theme="${theme}"]{${props}}`);
    }
  }
  // Settings' overrides of a theme's look, on the page or on a preview (after the themes, so they win).
  const pair = (attr, v) => `:root[data-${attr}="${v}"],[data-${attr}="${v}"]`;
  for (const id of choices.ui) out.push(`${pair('font', id)}{--font-ui:var(--ff-${id})}`);
  for (const id of choices.headings) out.push(`${pair('headings', id)}{--font-display:var(--ff-${id})}`);
  out.push(`${pair('headings', 'same')}{--font-display:var(--font-ui)}`);
  for (const id of choices.reading) out.push(`${pair('reading', id)}{--font-reading:var(--ff-${id})}`);
  for (const [name, set] of Object.entries(tokens.corners)) out.push(`${pair('corners', name)}{${Object.entries(set).map(([k, v]) => `--${k}:${v}`).join(';')}}`);
  for (const [name, k] of [['compact', 0.9], ['standard', 1], ['large', 1.15]]) out.push(`${pair('scale', name)}{--heading-scale:${k}}`);
  for (const group of tokens.type.groups) {
    for (const s of group.styles) {
      const props = [`font-family:var(--font-${group.family})`, `font-size:${s.fontSize}`, `line-height:${s.lineHeight}`, `font-weight:${s.fontWeight}`];
      if (s.letterSpacing) props.push(`letter-spacing:${s.letterSpacing}`);
      if (s.fontStyle) props.push(`font-style:${s.fontStyle}`);
      out.push(`.${s.name}{${props.join(';')}}`);
    }
  }
  return out.join('\n') + '\n';
}

export const target = new URL('app/styles/tokens.css', root);
export const dataTarget = new URL('app/theme-data.js', root);

/** app/theme-data.js: what the app needs to know about the themes without reading CSS. */
export function themeData() {
  const looks = Object.fromEntries(tokens.color.themes.map((t) => [t.id, { name: t.name, blurb: t.blurb, dark: t.dark, high: t.high, ui: t.ui, headings: t.headings, reading: t.reading, corners: t.corners }]));
  const groups = Object.fromEntries(tokens.groups.map((g) => [g.id, g.hex]));
  const j = (v) => JSON.stringify(v);
  return [
    '// Written by scripts/tokens.mjs from design/tokens.json (npm run tokens). Edit those, not this file.',
    '// The themes\' own looks, the font choices, corner sets and group colors as meant.',
    '',
    `/** @type {Record<string, { name: string, blurb: string, dark: boolean, high: boolean, ui: string, headings: string, reading: string, corners: string }>} */`,
    `export const THEME_LOOKS = ${j(looks)};`,
    `export const FONT_CHOICES = ${j({ ui: choices.ui, headings: choices.headings, reading: choices.reading })};`,
    `/** @type {Record<string, string>} */`,
    `export const FONT_NAMES = ${j(choices.names)};`,
    `/** @type {Record<string, string>} */`,
    `export const FONT_STACKS = ${j(choices.stacks)};`,
    `export const CORNERS = ${j(tokens.corners)};`,
    `/** @type {Record<string, string>} */`,
    `export const GROUP_HEX = ${j(groups)};`,
    '',
  ].join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(target, tokensCss());
  writeFileSync(dataTarget, themeData());
  console.log('app/styles/tokens.css and app/theme-data.js written.');
}
