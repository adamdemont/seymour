// How Seymour looks on this device (round 16; 12.3, 12.14): its theme, accent, density, labels on icons,
// the size of its own words, contrast, motion and larger controls, set as attributes on the page that
// app/frame.css reads. Contrast and motion follow the device's own settings unless
// Settings says More or Less. Run in an effect, so a change shows at once.

import { pref } from './prefs.js';
import { makeTheme, TOKENS } from './theme-maker.js';

const dark = matchMedia('(prefers-color-scheme: dark)');
const moreContrast = matchMedia('(prefers-contrast: more)');
const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Light (Daylight) and Dark (Midnight) keep their first names; the rest are the themes' own (the prototype's eight).
// December 20: Sky, Graphite, Dusk and High contrast dark; Custom is yours (app/theme-maker.js).
export const THEMES = /** @type {Record<string, string>} */ ({ light: 'daylight', paper: 'paper', sepia: 'sepia', meadow: 'meadow', sky: 'sky', night: 'night', forest: 'forest', dark: 'midnight', graphite: 'graphite', dusk: 'dusk', contrast: 'contrast', contrastDark: 'contrast-dark', custom: 'custom' });
export const DARK_THEMES = new Set(['midnight', 'night', 'forest', 'graphite', 'dusk', 'contrast-dark']);
export const SIZES = /** @type {Record<string, string>} */ ({ small: '93.75%', normal: '', large: '112.5%', larger: '125%', largest: '150%' });

/** Your theme's colors on an element (the page, or the maker's preview), or taken off it. @param {HTMLElement} el @param {any} picks @param {boolean} high */
export function paintCustom(el, picks, high) {
  if (!picks) { for (const k of TOKENS) el.style.removeProperty(`--${k}`); el.style.removeProperty('color-scheme'); return null; }
  const made = makeTheme(picks, { high });
  for (const [k, v] of Object.entries(made.vars)) el.style.setProperty(`--${k}`, v);
  el.style.setProperty('color-scheme', made.dark ? 'dark' : 'light');
  return made;
}

export function applyLooks() {
  const root = document.documentElement;
  const chosen = pref('appearance.theme');
  const custom = chosen === 'custom' ? pref('appearance.custom') : null;
  root.dataset.theme = custom ? 'custom' : chosen !== 'custom' && THEMES[chosen] ? THEMES[chosen] : (dark.matches ? 'midnight' : 'daylight');
  paintCustom(root, custom, pref('access.contrast') === 'more' || moreContrast.matches);
  // The phone's own bar above the page takes the theme's background, so it runs into the header
  // (it stayed Midnight's navy on the light themes).
  const bar = document.querySelector('meta[name="theme-color"]');
  const canvas = getComputedStyle(root).getPropertyValue('--canvas').trim();
  if (bar && canvas) bar.setAttribute('content', canvas);
  root.style.fontSize = SIZES[pref('appearance.textSize')] ?? '';
  const contrast = pref('access.contrast') === 'more' || moreContrast.matches;
  if (contrast) root.dataset.contrast = 'more'; else delete root.dataset.contrast;
  if (pref('access.motion') === 'less' || lessMotion.matches) root.dataset.motion = 'less'; else delete root.dataset.motion;
  if (pref('access.largeControls') === true) root.dataset.controls = 'large'; else delete root.dataset.controls;
  // Where the keyboard is, always and plainly (12.14), not only when the browser thinks it helps.
  if (pref('access.focus') === 'always') root.dataset.focus = 'always'; else delete root.dataset.focus;
  const accent = pref('appearance.accent');
  if (accent && accent !== 'green') root.dataset.accent = String(accent); else delete root.dataset.accent;
  const density = pref('appearance.density');
  if (density === 'compact' || density === 'roomy') root.dataset.density = density; else delete root.dataset.density;
  // The interface's font, the headings' and the corners (December 20), on any theme.
  for (const [key, attr, plain] of /** @type {const} */ ([['appearance.font', 'font', 'atkinson'], ['appearance.headings', 'headings', 'fraunces'], ['appearance.corners', 'corners', 'soft']])) {
    const v = pref(key);
    if (v && v !== plain) root.dataset[attr] = String(v); else delete root.dataset[attr];
  }
  if (pref('appearance.iconLabels') === true) root.dataset.labels = 'on'; else delete root.dataset.labels;
}

/** Whether things should move less now (for a scroll the page makes itself). */
export const moveLess = () => document.documentElement.dataset.motion === 'less';

/** Follows the device's own settings as they change. */
export function startLooks() {
  for (const m of [dark, moreContrast, lessMotion]) m.addEventListener('change', applyLooks);
}
