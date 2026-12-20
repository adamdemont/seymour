// How Seymour looks on this device (round 16; 12.3, 12.14; rebuilt December 20): its theme, accent,
// fonts, corners, density, labels on icons, the size of its own words, contrast, motion and larger
// controls, set as attributes on the page that app/styles/tokens.css and app/frame.css read. Each
// theme brings its own colors, fonts and corners (design/themes.py); a font, corners or accent
// chosen in Settings replaces the theme's own, and Your theme brings its own look too.
// Contrast and motion follow the device's own settings unless Settings says More or Less.
// Run in an effect, so a change shows at once; previewTheme() shows a theme without choosing it.

import { pref, setPref } from './prefs.js';
import { makeTheme, TOKENS } from './theme-maker.js';
import { THEME_LOOKS } from './theme-data.js';

const dark = matchMedia('(prefers-color-scheme: dark)');
const moreContrast = matchMedia('(prefers-contrast: more)');
const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Settings' option ids → the themes' own ids. Light (Daylight) and Dark (Midnight) keep their first names.
export const THEMES = /** @type {Record<string, string>} */ ({ light: 'daylight', paper: 'paper', sepia: 'sepia', meadow: 'meadow', sky: 'sky', night: 'night', forest: 'forest', dark: 'midnight', graphite: 'graphite', dusk: 'dusk', contrast: 'contrast', contrastDark: 'contrast-dark', custom: 'custom' });
/** Settings' option for a theme id. */
export const OPTION_OF = /** @type {Record<string, string>} */ (Object.fromEntries(Object.entries(THEMES).map(([o, id]) => [id, o])));
export const DARK_THEMES = new Set(Object.entries(THEME_LOOKS).filter(([, l]) => l.dark).map(([id]) => id));
export const SIZES = /** @type {Record<string, string>} */ ({ small: '93.75%', normal: '', large: '112.5%', larger: '125%', largest: '150%' });

/** The look a theme of yours carries (fonts, corners, scale), as the maker saved it. @typedef {{ font?: string, headings?: string, reading?: string, corners?: string, scale?: string }} Look */

/** Your theme's colors on an element (the page, or the maker's preview), or taken off it. @param {HTMLElement} el @param {any} picks @param {boolean} high */
export function paintCustom(el, picks, high) {
  if (!picks) { for (const k of TOKENS) el.style.removeProperty(`--${k}`); el.style.removeProperty('color-scheme'); return null; }
  const made = makeTheme(picks, { high });
  for (const [k, v] of Object.entries(made.vars)) el.style.setProperty(`--${k}`, v);
  el.style.setProperty('color-scheme', made.dark ? 'dark' : 'light');
  return made;
}

/** @type {null | { option: string, custom?: any }} */
let previewing = null;
/**
 * Shows a theme on the page without choosing it (the theme switcher, as you point at or
 * arrow to one); null goes back to the chosen one. custom: one of your saved themes.
 * @param {null | { option: string, custom?: any }} what
 */
export function previewTheme(what) {
  previewing = what;
  applyLooks();
}

/** The theme id on the page for a Settings option (system follows the device). @param {string} option */
export const themeIdOf = (option) => (option !== 'custom' && THEMES[option] ? THEMES[option] : (dark.matches ? 'midnight' : 'daylight'));

export function applyLooks() {
  const root = document.documentElement;
  const chosen = previewing?.option ?? pref('appearance.theme');
  const custom = chosen === 'custom' ? (previewing?.custom ?? pref('appearance.custom')) : null;
  const high = pref('access.contrast') === 'more' || moreContrast.matches;
  root.dataset.theme = custom ? 'custom' : themeIdOf(chosen);
  paintCustom(root, custom, high);
  // The phone's own bar above the page takes the theme's background, so it runs into the header.
  const bar = document.querySelector('meta[name="theme-color"]');
  const canvas = getComputedStyle(root).getPropertyValue('--canvas').trim();
  if (bar && canvas) bar.setAttribute('content', canvas);
  root.style.fontSize = SIZES[pref('appearance.textSize')] ?? '';
  if (high) root.dataset.contrast = 'more'; else delete root.dataset.contrast;
  if (pref('access.motion') === 'less' || lessMotion.matches) root.dataset.motion = 'less'; else delete root.dataset.motion;
  if (pref('access.largeControls') === true) root.dataset.controls = 'large'; else delete root.dataset.controls;
  // Where the keyboard is, always and plainly (12.14), not only when the browser thinks it helps.
  if (pref('access.focus') === 'always') root.dataset.focus = 'always'; else delete root.dataset.focus;
  // While a theme is only being looked at, its own accent shows, so you see the theme as it comes.
  const accent = previewing && !custom ? 'theme' : pref('appearance.accent');
  if (accent && accent !== 'theme' && !custom) root.dataset.accent = String(accent); else delete root.dataset.accent;
  const density = pref('appearance.density');
  if (density === 'compact' || density === 'roomy') root.dataset.density = density; else delete root.dataset.density;
  // Fonts, corners and heading scale: Settings' choice, else your theme's own, else the theme's (tokens.css).
  const look = /** @type {Look} */ (custom?.look ?? {});
  for (const [key, attr, own] of /** @type {const} */ ([['appearance.font', 'font', look.font], ['appearance.headings', 'headings', look.headings], ['appearance.reading', 'reading', look.reading], ['appearance.corners', 'corners', look.corners], ['appearance.scale', 'scale', look.scale]])) {
    const mine = pref(key);
    const v = mine && mine !== 'theme' && !(key === 'appearance.scale' && mine === 'standard' && own) ? mine : own;
    if (v && v !== 'theme') root.dataset[attr] = String(v); else delete root.dataset[attr];
  }
  if (pref('appearance.iconLabels') === true) root.dataset.labels = 'on'; else delete root.dataset.labels;
}

/** Whether things should move less now (for a scroll the page makes itself). */
export const moveLess = () => document.documentElement.dataset.motion === 'less';

/**
 * Once, after the December 20 rebuild: the old defaults (Atkinson, Fraunces, Soft) were written by
 * the first theme maker even when untouched; they become "the theme's own", so each theme shows
 * its fonts. Literata keeps its new id.
 */
export async function moveOldLooks() {
  if (pref('appearance.v') === 2) return;
  const was = { font: pref('appearance.font'), headings: pref('appearance.headings'), corners: pref('appearance.corners') };
  if (was.font === 'atkinson' || was.font === 'serif') await setPref('appearance.font', was.font === 'serif' ? 'literata' : 'theme');
  if (was.headings === 'fraunces' || was.headings === 'serif') await setPref('appearance.headings', was.headings === 'serif' ? 'literata' : 'theme');
  if (was.corners === 'soft') await setPref('appearance.corners', 'theme');
  await setPref('appearance.v', 2);
}

/** Follows the device's own settings as they change. */
export function startLooks() {
  for (const m of [dark, moreContrast, lessMotion]) m.addEventListener('change', applyLooks);
}
