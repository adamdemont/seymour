// How Seymour looks on this device (round 16; 12.3, 12.14): its theme, accent, density, labels on icons,
// the size of its own words, contrast, motion and larger controls, set as attributes on the page that
// app/frame.css reads. Contrast and motion follow the device's own settings unless
// Settings says More or Less. Run in an effect, so a change shows at once.

import { pref } from './prefs.js';

const dark = matchMedia('(prefers-color-scheme: dark)');
const moreContrast = matchMedia('(prefers-contrast: more)');
const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Light (Daylight) and Dark (Midnight) keep their first names; the rest are the themes' own (the prototype's eight).
export const THEMES = /** @type {Record<string, string>} */ ({ light: 'daylight', paper: 'paper', sepia: 'sepia', meadow: 'meadow', night: 'night', forest: 'forest', dark: 'midnight', contrast: 'contrast' });
const SIZES = /** @type {Record<string, string>} */ ({ small: '93.75%', normal: '', large: '112.5%', larger: '125%' });

export function applyLooks() {
  const root = document.documentElement;
  const chosen = pref('appearance.theme');
  root.dataset.theme = THEMES[chosen] ?? (dark.matches ? 'midnight' : 'daylight');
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
  if (pref('appearance.iconLabels') === true) root.dataset.labels = 'on'; else delete root.dataset.labels;
}

/** Whether things should move less now (for a scroll the page makes itself). */
export const moveLess = () => document.documentElement.dataset.motion === 'less';

/** Follows the device's own settings as they change. */
export function startLooks() {
  for (const m of [dark, moreContrast, lessMotion]) m.addEventListener('change', applyLooks);
}
