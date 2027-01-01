// Colors, type and spacing. Each theme is a short list of colors; grouping colors have a set for light, dark and high contrast.
import { app, setting } from './base.js';

export const THEMES = {
  daylight: { name: 'Daylight', about: 'Clean white, Seymour green', set: 'light', bg: '#fbfaf8', surface: '#ffffff', sunk: '#f1efeb', ink: '#1c1a19', muted: '#4f4945', rule: '#ddd8d1', accent: '#1f7a54', onAccent: '#ffffff' },
  paper: { name: 'Paper', about: 'Warm cream, easy on the eyes', set: 'light', bg: '#f6eedc', surface: '#fdf8ec', sunk: '#ece1c8', ink: '#2a2118', muted: '#54483a', rule: '#d8caab', accent: '#1b6a49', onAccent: '#ffffff' },
  sky: { name: 'Clear sky', about: 'Cool and quiet blue', set: 'light', bg: '#f2f6fa', surface: '#ffffff', sunk: '#e4ecf4', ink: '#14202b', muted: '#3f4e5c', rule: '#cddae6', accent: '#0b5c94', onAccent: '#ffffff' },
  greenhouse: { name: 'Greenhouse', about: 'Leafy light, Seymour green', set: 'light', bg: '#f3f7ef', surface: '#fdfffb', sunk: '#e4ecdc', ink: '#18230f', muted: '#424f3b', rule: '#cfdbc4', accent: '#1b6a49', onAccent: '#ffffff' },
  night: { name: 'Night', about: 'Soft charcoal, Seymour green', set: 'dark', bg: '#17191d', surface: '#20242a', sunk: '#121417', ink: '#eceae6', muted: '#b8bec6', rule: '#363c45', accent: '#4db687', onAccent: '#08170f' },
  pitcher: { name: 'Evening', about: 'Deep green, like the logo', set: 'dark', bg: '#0b2a20', surface: '#0f3d2e', sunk: '#082018', ink: '#eef6ef', muted: '#b3cbbd', rule: '#2a5c49', accent: '#4db687', onAccent: '#08170f' },
  dimension: { name: 'Fifth dimension', about: 'Black and white, as if for television', set: 'dark', bg: '#101010', surface: '#1b1b1b', sunk: '#090909', ink: '#f4f4f4', muted: '#b4b4b4', rule: '#3a3a3a', accent: '#ffffff', onAccent: '#101010' },
  contrast: { name: 'High contrast, light', about: 'Black on white, strong lines', set: 'hcLight', bg: '#ffffff', surface: '#ffffff', sunk: '#f2f2f2', ink: '#000000', muted: '#333333', rule: '#595959', accent: '#0f3d2e', onAccent: '#ffffff' },
  contrastDark: { name: 'High contrast, dark', about: 'White on black, strong lines', set: 'hcDark', bg: '#000000', surface: '#0a0a0a', sunk: '#000000', ink: '#ffffff', muted: '#dcdcdc', rule: '#a6a6a6', accent: '#ffd166', onAccent: '#000000' },
};
app.restyle = () => applyTheme();
const FONTS = { clear: "'Atkinson Hyperlegible Next', system-ui, sans-serif", system: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', serif: 'Fraunces, Georgia, serif' };
export const themeNow = () => { if (app.ui.night && app.ui.night === setting('theme', 'auto') && !/dark/i.test(THEMES[app.ui.night]?.set ?? '')) return 'pitcher'; const k = app.store ? setting('theme', 'auto') : (() => { try { return localStorage.getItem('seymour-theme') ?? 'auto'; } catch { return 'auto'; } })(); if (THEMES[k]) return k; const host = document.documentElement.dataset.theme; return (host ? host === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches) ? 'night' : 'daylight'; };
/** The size picked here, on top of the text size set in the browser: 16 is whatever the browser calls normal. */
const textSize = (n) => { const r = document.documentElement; r.style.fontSize = `${n / 0.16}%`; r.dataset.big = Number.parseFloat(getComputedStyle(r).fontSize) >= 24 ? '1' : '0'; };
export function applyTheme() {
  const k = themeNow(); const t = THEMES[k]; const r = document.documentElement; const st = r.style; const dark = /dark/i.test(t.set); st.colorScheme = dark ? 'dark' : 'light'; r.dataset.set = t.set;
  for (const n of ['bg', 'surface', 'sunk', 'ink', 'muted', 'rule', 'accent']) st.setProperty(`--${n}`, t[n]); st.setProperty('--on-accent', t.onAccent);
  for (const [n, [r1, g, b]] of Object.entries(dark ? { good: ['#8fd6a0', '#16331f', ''], bad: ['#ff9c96', '#43191a', ''], wait: ['#f3c66b', '#3a2c0c', ''] } : { good: ['#1d6235', '#dff1e4', ''], bad: ['#a11d22', '#fbe3e2', ''], wait: ['#75500a', '#fbeecd', ''] })) { st.setProperty(`--${n}`, r1); st.setProperty(`--${n}-bg`, g); }
  for (const [g, c] of Object.entries(app.plan?.groups ?? {})) st.setProperty(`--g-${g.toLowerCase()}`, c[t.set]);
  if (!app.store) { textSize(16); return; } try { localStorage.setItem('seymour-theme', setting('theme', 'auto')); } catch { /* only a convenience */ }
  st.setProperty('--font', FONTS[setting('font', 'clear')]); textSize(Math.max(Number(setting('text-size', '16')) || 16, setting('simple') === '1' ? 17 : 0)); r.dataset.density = setting('density', 'normal'); r.dataset.motion = setting('motion', 'on'); r.dataset.simple = setting('simple', '0');
  st.setProperty('--ls', `${(Number(setting('letter-spacing', '0')) || 0) / 100}em`); st.setProperty('--lh', String((Number(setting('line-spacing', '150')) || 150) / 100)); lineGuide(setting('line-guide', 'off') === 'on');
}
/** A quiet band that follows the pointer, the finger or the focus, so a line of reading keeps its place. It takes no presses and says nothing to a screen reader. */
let band = null; const follow = (e) => { if (!band) return; const y = e.clientY ?? (() => { const b = e.target?.getBoundingClientRect?.(); return b && b.height < 120 ? b.top + b.height / 2 : null; })(); if (y === null || y === undefined) return; band.style.transform = `translateY(${Math.round(y)}px)`; band.hidden = false; };
export function lineGuide(on) {
  if (on === !!band) return; for (const n of ['pointermove', 'pointerdown', 'focusin']) document[on ? 'addEventListener' : 'removeEventListener'](n, follow, { passive: true });
  if (!on) { band.remove(); band = null; return; } band = document.createElement('div'); band.className = 'lguide'; band.setAttribute('aria-hidden', 'true'); band.hidden = true; document.body.append(band);
}
