// The design system's contrast math and its floors (design/README.md, "The floors"), in one
// place: design/tokens.test.js checks the eight themes with it, and the app's custom theme
// editor (0.8.6) checks your colors with it, so a theme you make is held to exactly the
// pairs the built-in ones are. design/colorlib.py is the same math for the token build.

/** '#rgb' or '#rrggbb' → [r, g, b] from 0 to 1. */
export function rgb(/** @type {string} */ hex) {
  let h = String(hex).trim().replace('#', '');
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
}

/** WCAG relative luminance. */
export function luminance(/** @type {string} */ hex) {
  const [r, g, b] = rgb(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1 to 21. */
export function contrast(/** @type {string} */ a, /** @type {string} */ b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** A color laid over a ground at an opacity, as the hover overlay and the soft fills are. */
export function over(/** @type {string} */ hex, /** @type {number} */ alpha, /** @type {string} */ ground) {
  const f = rgb(hex);
  const g = rgb(ground);
  return '#' + f.map((c, i) => Math.round((alpha * c + (1 - alpha) * g[i]) * 255).toString(16).padStart(2, '0')).join('');
}

/** A ground is dark when white text reads on it better than black. */
export const isDark = (/** @type {string} */ ground) => contrast('#ffffff', ground) > contrast('#000000', ground);

export const GROUNDS = ['canvas', 'nav', 'surface', 'surface-2'];
export const STATUS = ['danger', 'warn', 'ok'];
import { GROUP_HEX } from '../app/theme-data.js';

/** The module groups' colors (December 20): every theme carries a mark, a text tone and a tint of each. */
export const GROUP_IDS = Object.keys(GROUP_HEX);
export const TYPES = ['blogs', 'social', 'forums', 'podcasts', 'video', 'calendars'].map((x) => `type-${x}`);

let counted = 0;
/** How many pairs the last shortfalls() call checked. */
export const checkedPairs = () => counted;

/**
 * @typedef {{ fg: string, bg: string, ratio: number, floor: number }} Shortfall
 *   fg and bg are token names ("hover" is a hovered row), ratio the pair's contrast
 */

/**
 * Every pair the floors promise that falls short, for one theme's colors.
 * @param {(name: string) => string} value a token's color as #rrggbb
 * @param {{ highContrast?: boolean, dark?: boolean }} [o] High contrast's floors are 7:1 for text and 4.5:1 for type colors
 * @returns {Shortfall[]}
 */
export function shortfalls(value, { highContrast = false, dark = isDark(value('surface')) } = {}) {
  /** @type {Shortfall[]} */ const short = [];
  counted = 0;
  const text = highContrast ? 7 : 4.5;
  const typeFloor = highContrast ? 4.5 : 3;
  const hovered = over(dark ? '#ffffff' : '#000000', 0.06, value('surface'));
  /** @param {string} fg @param {string} bg @param {number} floor @param {string} [bgHex] */
  const pair = (fg, bg, floor, bgHex) => {
    counted += 1;
    const ratio = contrast(value(fg), bgHex ?? value(bg));
    if (ratio < floor) short.push({ fg, bg, ratio, floor });
  };
  for (const fg of ['ink', 'ink-2', 'muted']) {
    for (const g of [...GROUNDS, 'accent-soft']) pair(fg, g, text);
    pair(fg, 'hover', text, hovered);
  }
  for (const g of [...GROUNDS, 'accent-soft']) pair('accent-text', g, text);
  for (const s of STATUS) for (const g of [...GROUNDS, `${s}-soft`]) pair(s, g, text);
  pair('on-accent', 'accent', text);
  pair('on-danger', 'danger', text);
  for (const g of GROUNDS) for (const mark of ['rule-strong', 'accent', 'focus']) pair(mark, g, 3);
  for (const type of TYPES) for (const g of [...GROUNDS, 'accent-soft']) pair(type, g, typeFloor);
  for (const id of GROUP_IDS) {
    for (const g of GROUNDS) pair(`group-${id}`, g, typeFloor);
    for (const g of [...GROUNDS, `group-${id}-soft`]) pair(`group-${id}-text`, g, text);
    pair('ink', `group-${id}-soft`, text);
  }
  return short;
}
