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

function themeBlock(theme) {
  const lines = tokens.color.tokens.map((t) => `--${t.name}:${ref(value(t.value, theme))}`);
  for (const t of tokens.shadow.tokens) lines.push(`--${t.name}:${value(t.value, theme)}`);
  return lines.join(';');
}

export function tokensCss() {
  const out = ['/* Written by scripts/tokens.mjs from design/tokens.json. Edit those, not this file. */'];
  // The three faces Seymour serves itself (R2): Atkinson Hyperlegible Next, Literata, Fraunces.
  for (const f of tokens.type.fonts) {
    out.push(`@font-face{font-family:"${f.family}";src:url("/fonts/${f.file.replace(/^fonts\//, '')}") format("woff2");font-weight:${f.weight};font-style:${f.style};font-display:swap}`);
  }
  const fixed = [];
  for (const group of ['spacing', 'radius', 'size']) for (const t of tokens[group].tokens) fixed.push(`--${t.name}:${t.value}`);
  for (const [k, v] of Object.entries(tokens.type.families)) fixed.push(`--font-${k}:${v}`);
  out.push(`:root{${themeBlock(themes[0])};${fixed.join(';')}}`);
  for (const theme of themes) out.push(`[data-theme="${theme}"]{${themeBlock(theme)}}`);
  // A chosen accent on the page, and inside a part with its own theme (the reader's colors).
  for (const [name, per] of Object.entries(accents)) {
    for (const theme of themes) {
      const props = Object.entries(per[theme]).map(([k, v]) => `--${k}:${v}`).join(';');
      out.push(`[data-accent="${name}"][data-theme="${theme}"],[data-accent="${name}"] [data-theme="${theme}"]{${props}}`);
    }
  }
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

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(target, tokensCss());
  console.log('app/styles/tokens.css written.');
}
