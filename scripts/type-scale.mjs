// The interface's type scale (December 20). Every font size in the app's own stylesheets is
// a step of design/tokens.json's scale (var(--text-…)), so a theme, Text size and Heading scale
// move all of them together, and no screen invents a size of its own. This rewrites any rem
// size to its nearest step and any heading weight on the headings' face to the theme's own:
//   node scripts/type-scale.mjs          (rewrites app/*.css)
// scripts/type-scale.test.js fails when a stylesheet has a size that isn't a step.

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
/** rem → step. Sizes between two steps go to the nearer one. */
const STEPS = [['2xs', 0.6875], ['xs', 0.75], ['sm', 0.8125], ['md', 0.875], ['base', 0.9375], ['lg', 1], ['xl', 1.125], ['2xl', 1.3125], ['3xl', 1.5], ['4xl', 1.75]];
export const stepOf = (/** @type {number} */ rem) => STEPS.reduce((best, s) => (Math.abs(s[1] - rem) < Math.abs(best[1] - rem) ? s : best))[0];

export const sheets = () => readdirSync(new URL('app/', root)).filter((f) => f.endsWith('.css')).map((f) => new URL(`app/${f}`, root));

/** One stylesheet's text, with its sizes on the scale and its heading weights the theme's. @param {string} css */
export function onScale(css) {
  return css
    // font-size: 0.85rem → font-size: var(--text-md)
    .replace(/font-size:\s*(\d*\.?\d+)rem/g, (_, n) => `font-size: var(--text-${stepOf(Number(n))})`)
    // font: 600 1.25rem/1.2 var(--font-display) → font: var(--heading-weight) var(--text-2xl)/1.2 var(--font-display)
    .replace(/font:\s*((?:(?:var\(--heading-weight\)|\d{3}|italic|normal)\s+)*)(\d*\.?\d+)rem/g, (_, pre, n) => `font: ${pre}var(--text-${stepOf(Number(n))})`)
    .replace(/font:\s*(?:600|700|500)\s+([^;{}]*var\(--font-display\))/g, (_, rest) => `font: var(--heading-weight) ${rest}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const f of sheets()) {
    const was = readFileSync(f, 'utf8');
    const now = onScale(was);
    if (now !== was) { writeFileSync(f, now); console.log(`${f.pathname.split('/').slice(-2).join('/')} put on the scale.`); }
  }
}
