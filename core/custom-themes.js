// Custom themes (0.8.6): your own colors over one of the eight built-in themes, kept in the
// CustomThemes table (so they sync and are in backups) and chosen like any theme, as
// "custom:<key>". A theme is held to the design system's floors by design/contrast.js, the
// same check the built-in themes pass: one that falls short can't be saved or imported.
//
// Applying one sets the built-in theme underneath (data-theme) and your colors over it
// through the style object, which the page's security policy allows.

import { signal, effect } from '@preact/signals';
import { library } from './library.js';
import { THEMES } from './themes.js';
import { over, isDark, shortfalls } from '../design/contrast.js';

/** The colors the editor offers, in its order. Everything else comes from the base theme. */
export const EDITABLE = /** @type {const} */ (['canvas', 'surface', 'surface-2', 'ink', 'ink-2', 'muted', 'rule', 'rule-strong', 'accent', 'on-accent', 'accent-text', 'danger', 'warn', 'ok']);
/** What's worked out from them, as design/build_tokens.py works it out for the built-in themes. */
export const DERIVED = /** @type {const} */ (['accent-soft', 'focus', 'hover', 'danger-soft', 'warn-soft', 'ok-soft', 'on-danger']);

/** @typedef {{ key: string, name: string, base: string, colors: Record<string, string> }} CustomTheme */

/** @type {import('@preact/signals').Signal<CustomTheme[]>} */
export const customThemes = signal([]);

export const CUSTOM = 'custom:';
export const isCustom = (/** @type {unknown} */ id) => typeof id === 'string' && id.startsWith(CUSTOM);
export const customOf = (/** @type {unknown} */ id) => (isCustom(id) ? customThemes.value.find((c) => CUSTOM + c.key === id) ?? null : null);

const HEX = /^#[0-9a-f]{6}$/i;

/** Reads the themes from the library, and again whenever they change in any tab. */
function load() {
  if (!library) return;
  const run = async () => {
    try {
      const rows = await library.query('themes.all');
      customThemes.value = rows.map((/** @type {any} */ r) => {
        /** @type {Record<string, string>} */ let colors = {};
        try { colors = JSON.parse(r.colors); } catch { /* unreadable colors fall back to the base theme's */ }
        return { key: r.key, name: r.name, base: THEMES.includes(r.base) ? r.base : 'midnight', colors };
      });
    } catch { /* not open yet; the next change re-runs this */ }
  };
  library.onChange((tables) => { if (tables.includes('CustomThemes')) run(); });
  effect(() => { if (library.state.value.open) run(); });
}
load();

/**
 * Every color the theme sets on the page: yours, then what's worked out from them where
 * yours differ from the base theme's (where they don't, the base theme's own stay).
 * This is what's saved, so the page paints exactly what the editor checked.
 * @param {Record<string, string>} colors yours, by token name
 * @param {(name: string) => string} baseValue the base theme's own color for a token
 * @returns {Record<string, string>}
 */
export function fullColors(colors, baseValue) {
  /** @type {Record<string, string>} */ const out = {};
  for (const k of EDITABLE) if (HEX.test(colors[k] ?? '')) out[k] = colors[k].toLowerCase();
  const v = (/** @type {string} */ k) => out[k] ?? baseValue(k);
  const changed = (/** @type {string[]} */ ks) => ks.some((k) => out[k] && out[k] !== baseValue(k));
  const surface = v('surface');
  const dark = isDark(surface);
  if (changed(['accent', 'surface'])) out['accent-soft'] = over(v('accent'), dark ? 0.24 : 0.12, surface);
  if (changed(['accent-text'])) out.focus = v('accent-text');
  if (changed(['ink', 'surface'])) out.hover = over(v('ink'), 0.06, surface);
  for (const k of ['danger', 'warn', 'ok']) if (changed([k, 'surface'])) out[`${k}-soft`] = over(v(k), dark ? 0.16 : 0.12, surface);
  if (changed(['danger', 'canvas', 'surface'])) out['on-danger'] = dark ? v('canvas') : '#ffffff';
  return out;
}

/** A saved theme's colors, as the page paints them. */
export function paintColors(/** @type {Record<string, string>} */ stored) {
  return Object.fromEntries(Object.entries(stored ?? {}).filter(([k, c]) => (EDITABLE.includes(/** @type {any} */ (k)) || DERIVED.includes(/** @type {any} */ (k))) && HEX.test(c)));
}

/**
 * The pairs that fall short, for your colors over a base theme's.
 * @param {Record<string, string>} colors
 * @param {string} base
 * @param {(name: string) => string} baseValue the base theme's own color for a token
 */
export function checkTheme(colors, base, baseValue) {
  const all = fullColors(colors, baseValue);
  const value = (/** @type {string} */ n) => all[n] ?? baseValue(n);
  return shortfalls(value, { highContrast: base === 'contrast', dark: isDark(value('surface')) });
}

/** A theme's file: what Export gives and Import takes. */
export function themeFile(/** @type {{ name: string, base: string, colors: Record<string, string> }} */ th) {
  return JSON.stringify({ seymour: 'theme', version: 1, name: th.name, base: th.base, colors: Object.fromEntries(EDITABLE.filter((k) => th.colors[k]).map((k) => [k, th.colors[k]])) }, null, 2);
}

/**
 * Reads a theme's file, or throws with what's wrong with it ('notTheme', 'badColor').
 * @returns {{ name: string, base: string, colors: Record<string, string> }}
 */
export function readThemeFile(/** @type {string} */ text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('notTheme'); }
  if (!data || data.seymour !== 'theme' || typeof data.name !== 'string' || !data.colors || typeof data.colors !== 'object') throw new Error('notTheme');
  /** @type {Record<string, string>} */ const colors = {};
  for (const [k, v] of Object.entries(data.colors)) {
    if (!EDITABLE.includes(/** @type {any} */ (k))) continue;
    if (typeof v !== 'string' || !HEX.test(v)) throw new Error('badColor');
    colors[k] = v.toLowerCase();
  }
  return { name: data.name.trim().slice(0, 60) || 'Theme', base: THEMES.includes(data.base) ? data.base : 'midnight', colors };
}

const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 12);

/** Saves a theme (a new one without a key) and resolves with its key. */
export async function saveTheme(/** @type {{ key?: string, name: string, base: string, colors: Record<string, string> }} */ th) {
  const key = th.key ?? newKey();
  const v = { Name: th.name, BaseTheme: th.base, Colors: JSON.stringify(th.colors) };
  await library.change(th.key ? [{ o: 'set', t: 'CustomThemes', k: key, v }] : [{ o: 'put', t: 'CustomThemes', k: key, v: { ...v, CreatedAt: Date.now() } }]);
  return key;
}

export const deleteTheme = (/** @type {string} */ key) => library.change([{ o: 'del', t: 'CustomThemes', k: key }]);
