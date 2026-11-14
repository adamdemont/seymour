// Appearance and Accessibility on the page (0.8.7, 0.8.9, 0.8.13 to 0.8.17): each setting
// becomes an attribute on <html> or a custom property, which app/styles/app.css and the
// design system's components.css read, so a setting changes the screen the moment it's
// moved. Fonts from Google are fetched and kept by core/fonts.js, loaded the first time
// one is chosen. The theme itself is core/settings.js's applyAppearance.

import { effect, signal } from '@preact/signals';
import { setting, device, followsDevice } from './settings.js';
import { lasting } from './notices.js';

/** The built-in stacks that stand in for a web font, and are fonts of their own. */
export const STACKS = {
  sans: 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif',
  serif: 'ui-serif, Georgia, Cambria, "Times New Roman", serif',
  mono: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
};
export const GOOGLE = 'google:';
/** The Google Fonts the font lists offer by name; any other family can be typed in. */
export const SUGGESTED = ['Atkinson Hyperlegible', 'EB Garamond', 'Fira Sans', 'IBM Plex Sans', 'IBM Plex Serif', 'Inter', 'Lexend', 'Literata', 'Lora', 'Merriweather', 'Noto Sans', 'Noto Serif', 'Open Sans', 'Roboto', 'Source Serif 4'];
/** A Google Font's family as Google names it: letters, digits and spaces. */
export const isFamily = (/** @type {string} */ s) => /^[A-Za-z0-9][A-Za-z0-9 ]{0,59}$/.test(s.trim());

/** @typedef {{ state: 'loading' | 'ready' | 'failed', bytes?: number, kept?: boolean, why?: string }} FontState */
/** Each Google Font asked for this session, by family: downloading, ready (and its size), or what went wrong. */
export const fontStates = signal(/** @type {Record<string, FontState>} */ ({}));

/** The fonts Seymour serves itself (R2), by setting value: app/styles/tokens.css loads them. */
export const SERVED = { atkinson: 'Atkinson Hyperlegible Next', literata: 'Literata' };

/** The font a setting names, as CSS: Seymour's own or a web font first, then the device's chosen to stand in. */
export function fontStack(/** @type {unknown} */ choice, /** @type {unknown} */ fallback) {
  const stand = STACKS[/** @type {keyof typeof STACKS} */ (String(fallback))] ?? STACKS.sans;
  const c = String(choice ?? 'atkinson');
  if (c in SERVED) return `"${SERVED[/** @type {keyof typeof SERVED} */ (c)]}", ${stand}`;
  if (c in STACKS) return STACKS[/** @type {keyof typeof STACKS} */ (c)];
  if (c.startsWith(GOOGLE) && isFamily(c.slice(GOOGLE.length))) return `"${c.slice(GOOGLE.length).trim()}", ${stand}`;
  return `"${SERVED.atkinson}", ${stand}`;
}

/** The Google Fonts the settings want right now (Atkinson Hyperlegible's switch sets both to Seymour's own, core/settings.js). */
export function wantedFamilies() {
  return [...new Set([setting('ui_font'), setting('reading_font')].map(String).filter((c) => c.startsWith(GOOGLE)).map((c) => c.slice(GOOGLE.length).trim()).filter(isFamily))];
}

/** Whether motion is reduced: on, or the device asks while Seymour follows it. */
export const reducedMotion = () => {
  const m = setting('reduce_motion');
  return m === 'on' || (m === 'device' && followsDevice() && device.motion.value);
};

const fonts = () => import('./fonts.js');

let started = false;
export function startAppearance(/** @type {Document} */ doc = document) {
  if (started) return;
  started = true;
  const root = doc.documentElement;
  /** @param {string} name @param {string | null | false | undefined} v */
  const attr = (name, v) => { if (v) root.setAttribute(name, v); else root.removeAttribute(name); };
  effect(() => {
    // The layout controls (0.8.9): the defaults are the design system's own sizes.
    attr('data-spacing', String(setting('spacing')));
    attr('data-lines', String(setting('line_spacing')));
    attr('data-rows', String(setting('row_style')));
    attr('data-corners', String(setting('corners')));
    attr('data-reading', String(setting('reading_width')));
    attr('data-titles', String(setting('title_weight')));
    attr('data-thumbs', String(setting('thumbnail_size')));
    attr('data-sidebar', String(setting('sidebar_width')));
    // Motion (0.8.13) and the vision options (0.8.15); components.css has the first three.
    attr('data-motion', reducedMotion() && 'reduce');
    attr('data-targets', setting('larger_targets') === true && 'large');
    attr('data-focus', setting('strong_focus') === true && 'strong');
    attr('data-links', setting('underline_links') === true && 'underline');
    attr('data-shapes', setting('shapes') === true && 'on');
    attr('data-transparency', setting('reduce_transparency') === true && 'reduce');
    attr('data-text-spacing', setting('wide_spacing') === true && 'wide');
    // Notices and Undo (0.8.17).
    lasting.value = /** @type {any} */ (String(setting('notice_time')));
  });
  // Fonts (0.8.7): the stacks at once; a Google Font's files load when they're here.
  effect(() => {
    root.style.setProperty('--font-ui', fontStack(setting('ui_font'), setting('ui_font_fallback')));
    root.style.setProperty('--font-reading', fontStack(setting('reading_font'), setting('reading_font_fallback')));
    const wanted = wantedFamilies();
    const keep = setting('keep_fonts') !== false;
    if (wanted.length || !keep) fonts().then((m) => m.use(wanted, { keep })).catch(() => {});
  });
}
