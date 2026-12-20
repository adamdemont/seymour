// Your own theme (Settings, Appearance → Make your own theme; December 20). A few colors you
// pick (background, panels, text, accent, and optionally secondary text, control edges and the
// three status colors) become every color token a built-in theme has. Each one is held to the
// same floors as the built-in themes (design/contrast.js; WCAG 2.2 AA, or 7:1 text with More
// contrast): a color that falls short keeps its hue and moves only as far in lightness as it
// must, and the change is listed so you can see why. Nothing leaves the device.

import { contrast, over, isDark, shortfalls, checkedPairs } from '../design/contrast.js';
import { GROUP_HEX, FONT_CHOICES, CORNERS } from './theme-data.js';

/** The values a pasted look may hold (anything else is dropped). */
const ALLOWED = /** @type {Record<string, string[]>} */ ({ font: FONT_CHOICES.ui, headings: [...FONT_CHOICES.headings, 'same'], reading: FONT_CHOICES.reading, corners: Object.keys(CORNERS), scale: ['compact', 'standard', 'large'] });

/** The colors you can set, in the order the maker shows them. The first four are asked for; the rest are worked out unless you set them. */
export const PICKED = ['canvas', 'surface', 'ink', 'accent'];
export const MORE = ['nav', 'muted', 'rule-strong', 'danger', 'warn', 'ok'];
/** The look a theme carries besides its colors (December 20): fonts, corners and heading scale. */
export const LOOK_KEYS = ['font', 'headings', 'reading', 'corners', 'scale'];
export const GROUP_KEYS = Object.keys(GROUP_HEX).flatMap((g) => [`group-${g}`, `group-${g}-text`, `group-${g}-soft`]);
export const TYPE_KEYS = ['type-blogs', 'type-social', 'type-forums', 'type-podcasts', 'type-video', 'type-calendars'];
/** Every token a theme sets (the brand colors are the same in every theme and stay as they are). */
export const TOKENS = ['canvas', 'nav', 'surface', 'surface-2', 'ink', 'ink-2', 'muted', 'faint', 'rule', 'rule-strong', 'hover', 'scrim', 'accent', 'on-accent', 'accent-text', 'accent-soft', 'focus',
  'danger', 'danger-soft', 'on-danger', 'warn', 'warn-soft', 'ok', 'ok-soft', ...TYPE_KEYS, ...GROUP_KEYS, 'shadow-float'];

// The status and section colors to start from, light and dark (Daylight's and Midnight's).
const START = {
  light: { danger: '#a52f22', warn: '#835600', ok: '#2f6b3c', 'type-blogs': '#87502c', 'type-social': '#d04592', 'type-forums': '#b96703', 'type-podcasts': '#178e34', 'type-video': '#d11515', 'type-calendars': '#9f14c2' },
  dark: { danger: '#f2837a', warn: '#e2b15e', ok: '#72c98c', 'type-blogs': '#a76e49', 'type-social': '#d04592', 'type-forums': '#e17f0e', 'type-podcasts': '#2f9e44', 'type-video': '#e8352d', 'type-calendars': '#bd3fe1' },
};

const HEX = /^#[0-9a-f]{6}$/i;
/** '#abc', 'abc' or '#aabbcc' as '#aabbcc' in lower case; anything else null. @param {any} v */
export function cleanHex(v) {
  let h = String(v ?? '').trim().toLowerCase();
  if (!h.startsWith('#')) h = '#' + h;
  if (/^#[0-9a-f]{3}$/.test(h)) h = '#' + [...h.slice(1)].map((c) => c + c).join('');
  return HEX.test(h) ? h : null;
}

// OKLCH, the same math as design/colorlib.py, so a tone moves the way the built-in themes' did.
const lin = (/** @type {number} */ c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const unlin = (/** @type {number} */ c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
/** @param {string} hex @returns {[number, number, number]} */
export function toOklch(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
  const [l, m, s] = [0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b].map(Math.cbrt);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
}
/** @param {number} L @param {number} C @param {number} H */
function rgbOf(L, C, H) {
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
/** OKLCH to hex, with less chroma until it fits sRGB. @param {number} L @param {number} C @param {number} H */
export function fromOklch(L, C, H) {
  let c = C;
  while (c > 0 && !rgbOf(L, c, H).every((x) => x >= -1e-4 && x <= 1 + 1e-4)) c -= 0.004;
  return '#' + rgbOf(L, Math.max(c, 0), H).map((x) => Math.round(unlin(Math.max(0, Math.min(1, x))) * 255).toString(16).padStart(2, '0')).join('');
}

/**
 * The color itself when it reaches the floor on every ground; else the same hue and chroma,
 * lighter on dark grounds (darker on light ones), only as far as it has to go.
 * @param {string} hex @param {string[]} grounds @param {number} floor @param {boolean} lighter
 */
export function nudge(hex, grounds, floor, lighter) {
  const ok = (/** @type {string} */ h) => grounds.every((g) => contrast(h, g) >= floor);
  if (ok(hex)) return hex;
  const [L, C, H] = toOklch(hex);
  for (let step = 1; step <= 200; step++) {
    const l = lighter ? L + step * 0.005 : L - step * 0.005;
    if (l < 0 || l > 1) break;
    const h = fromOklch(l, C, H);
    if (ok(h)) return h;
  }
  return lighter ? '#ffffff' : '#000000';
}

/**
 * @typedef {{ canvas: string, surface: string, ink: string, accent: string, nav?: string, muted?: string, 'rule-strong'?: string, danger?: string, warn?: string, ok?: string }} Picks
 * @typedef {{ key: string, from: string, to: string }} Moved a color you picked, moved to stay legible
 * @typedef {{ vars: Record<string, string>, dark: boolean, moved: Moved[], short: import('../design/contrast.js').Shortfall[], checks: number }} Made
 */

/**
 * Every token from your picks, each legible. high: the High contrast floors (7:1 text, 4.5:1 marks).
 * @param {Partial<Picks>} picks @param {{ high?: boolean }} [o] @returns {Made}
 */
export function makeTheme(picks, { high = false } = {}) {
  /** @type {Moved[]} */ const moved = [];
  const yourSurface = cleanHex(picks.surface) ?? '#111c31';
  const dark = isDark(yourSurface);
  const away = dark; // a color that falls short moves lighter on dark grounds, darker on light ones
  const text = high ? 7 : 4.5;
  const marks = high ? 4.5 : 3;
  // A ground leaves room for text on it: a quarter past the text floor against white (dark grounds) or black (light ones).
  const room = (/** @type {string} */ g) => contrast(dark ? '#ffffff' : '#000000', g) >= text * 1.25;
  const roomy = (/** @type {string} */ hex) => (room(hex) ? hex : nudge(hex, [dark ? '#ffffff' : '#000000'], text * 1.25, !dark));
  const surface = roomy(yourSurface);
  if (picks.surface && surface !== yourSurface) moved.push({ key: 'surface', from: yourSurface, to: surface });
  // The background sits near the panels (the same side of light and dark, within 1.4:1 of them), so one text color reads on both.
  const yourCanvas = cleanHex(picks.canvas) ?? surface;
  let canvas = roomy(yourCanvas);
  if (isDark(canvas) !== dark || contrast(canvas, surface) > 1.4) {
    for (let a = 0.05; a <= 1.0001; a += 0.05) {
      canvas = over(surface, Math.min(a, 1), yourCanvas);
      if (isDark(canvas) === dark && contrast(canvas, surface) <= 1.4 && room(canvas)) break;
    }
  }
  if (picks.canvas && canvas !== yourCanvas) moved.push({ key: 'canvas', from: yourCanvas, to: canvas });
  const surface2 = over(dark ? '#ffffff' : '#000000', dark ? 0.05 : 0.035, surface);
  // The side panel: yours, kept on the panels' side of light and dark with room for text; else the panels'.
  const yourNav = cleanHex(picks.nav);
  let nav = yourNav ? roomy(yourNav) : surface;
  if (isDark(nav) !== dark) nav = surface;
  if (yourNav && nav !== yourNav) moved.push({ key: 'nav', from: yourNav, to: nav });
  const grounds = [canvas, nav, surface, surface2];
  const hover = over(dark ? '#ffffff' : '#000000', 0.06, surface);
  /** Your color, or the one worked out, moved if it must be; a move of yours is listed. @param {string} key @param {string} fallback @param {string[]} on @param {number} floor */
  const take = (key, fallback, on, floor) => {
    const yours = cleanHex(/** @type {any} */ (picks)[key]);
    const start = yours ?? fallback;
    const got = nudge(start, on, floor, away);
    if (yours && got !== yours) moved.push({ key, from: yours, to: got });
    return got;
  };
  // The accent: a fill 3:1 on the grounds whose label (white or black) reads on it. Of the tones of
  // your hue that do both, the nearest to yours.
  const yourAccent = cleanHex(picks.accent) ?? (dark ? '#2c7e3b' : '#267937');
  const fits = (/** @type {string} */ h) => grounds.every((g) => contrast(h, g) >= 3) && Math.max(contrast('#ffffff', h), contrast('#000000', h)) >= text;
  let accent = yourAccent;
  if (!fits(accent)) {
    const [L, C, H] = toOklch(yourAccent);
    accent = '';
    for (let step = 1; step <= 200 && !accent; step++) {
      for (const l of [L + step * 0.005, L - step * 0.005]) {
        if (l < 0 || l > 1) continue;
        const h = fromOklch(l, C, H);
        if (fits(h)) { accent = h; break; }
      }
    }
    accent ||= dark ? '#ffffff' : '#000000';
  }
  const onAccent = contrast('#ffffff', accent) >= contrast('#000000', accent) ? '#ffffff' : '#000000';
  if (accent !== yourAccent && picks.accent) moved.push({ key: 'accent', from: yourAccent, to: accent });
  /** A soft fill of a color over the panels, faded further when it would leave no room for text on it. @param {string} c @param {number} alpha */
  const softOf = (c, alpha) => {
    for (let a = alpha; a > 0.015; a -= 0.02) { const f = over(c, a, surface); if (room(f)) return f; }
    return surface;
  };
  const accentSoft = softOf(accent, dark ? 0.24 : 0.12);
  const textGrounds = [...grounds, accentSoft, hover];
  const ink = take('ink', dark ? '#e6e9ef' : '#1a2029', textGrounds, text);
  const accentText = nudge(accent, textGrounds, text, away);
  const ink2 = nudge(over(ink, 0.85, surface), textGrounds, text, away);
  const muted = take('muted', over(ink, 0.66, surface), textGrounds, text);
  const ruleStrong = take('rule-strong', over(ink, 0.42, surface), grounds, 3);
  const start = START[dark ? 'dark' : 'light'];
  /** @type {Record<string, string>} */ const vars = {
    canvas, nav, surface, 'surface-2': surface2, ink, 'ink-2': ink2, muted, faint: over(ink, 0.38, surface),
    rule: over(ink, 0.13, surface), 'rule-strong': ruleStrong,
    hover: dark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.06)', scrim: dark ? 'rgba(0, 0, 0, 0.62)' : 'rgba(16, 20, 28, 0.45)',
    accent, 'on-accent': onAccent, 'accent-text': accentText, 'accent-soft': accentSoft, focus: accentText,
  };
  const soft = high ? 0.1 : dark ? 0.16 : 0.12;
  for (const k of ['danger', 'warn', 'ok']) {
    const yours = cleanHex(/** @type {any} */ (picks)[k]);
    const first = yours ?? /** @type {any} */ (start)[k];
    // Its soft fill is made from it, so moving it moves the fill: a few rounds settle both.
    let c = nudge(first, grounds, text, away);
    for (let i = 0; i < 6 && contrast(c, softOf(c, soft)) < text; i++) c = nudge(c, [...grounds, softOf(c, soft)], text + 0.05, away);
    if (yours && c !== yours) moved.push({ key: k, from: yours, to: c });
    vars[k] = c;
    vars[`${k}-soft`] = softOf(c, soft);
  }
  vars['on-danger'] = ['#ffffff', '#000000', canvas].sort((a, b) => contrast(b, vars.danger) - contrast(a, vars.danger))[0];
  for (const k of TYPE_KEYS) vars[k] = nudge(/** @type {any} */ (start)[k], [...grounds, accentSoft, hover], marks, away);
  // Each group's color, toned for your grounds like the built-in themes' (design/build_tokens.py).
  for (const [g, hex] of Object.entries(GROUP_HEX)) {
    let tint = softOf(hex, dark ? 0.2 : 0.14);
    for (let a = 0.12; a > 0.03 && contrast(ink, tint) < text; a -= 0.02) tint = softOf(hex, a);
    vars[`group-${g}`] = nudge(hex, [...grounds, accentSoft, tint], marks, away);
    vars[`group-${g}-text`] = nudge(hex, [...grounds, accentSoft, tint], text, away);
    vars[`group-${g}-soft`] = tint;
  }
  vars['shadow-float'] = dark ? '0 20px 44px -12px rgba(0, 0, 0, 0.7), 0 2px 8px rgba(0, 0, 0, 0.45)' : '0 18px 40px -14px rgba(30, 40, 55, 0.3), 0 2px 6px rgba(30, 40, 55, 0.08)';
  const short = shortfalls((n) => vars[n], { highContrast: high, dark });
  return { vars, dark, moved, short, checks: checkedPairs() };
}


/** A theme as words you can copy and paste into another device or send someone: no account, no server. */
export function themeCode(/** @type {Partial<Picks>} */ picks) {
  const parts = [...PICKED, ...MORE].map((k) => [k, cleanHex(/** @type {any} */ (picks)[k])]).filter(([, v]) => v);
  const look = /** @type {any} */ (picks).look ?? {};
  for (const k of LOOK_KEYS) if (typeof look[k] === 'string' && /^[a-z]+$/.test(look[k])) parts.push([k, look[k]]);
  return 'seymour-theme ' + parts.map(([k, v]) => `${k}=${v}`).join(' ');
}

/** The picks in a pasted theme code, or null when it isn't one (only the known colors, as hex). @param {string} code */
export function readThemeCode(code) {
  const s = String(code ?? '').trim();
  if (!s.startsWith('seymour-theme')) return null;
  /** @type {Record<string, string>} */ const out = {};
  for (const m of s.matchAll(/([a-z-]+)=(#?[0-9a-fA-F]{3,6})\b/g)) {
    const hex = cleanHex(m[2]);
    if (hex && [...PICKED, ...MORE].includes(m[1])) out[m[1]] = hex;
  }
  if (!PICKED.every((k) => out[k])) return null;
  /** @type {Record<string, string>} */ const look = {};
  for (const m of s.matchAll(/\b([a-z]+)=([a-z]+)\b/g)) if (LOOK_KEYS.includes(m[1]) && ALLOWED[m[1]]?.includes(m[2])) look[m[1]] = m[2];
  return /** @type {Picks} */ (Object.keys(look).length ? { ...out, look } : out);
}
