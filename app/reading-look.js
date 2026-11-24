// Reading settings (round 9, item 1): text size, line width, font and line spacing for
// what you read (an article, a post, an episode's or an event's notes). Per device, since a
// phone and a big screen want different sizes: Settings, Reading holds them, and the
// reader's Aa button changes them in place. Only the two fonts Seymour already ships, so
// nothing is fetched. The look is set as CSS variables on the page (app/frame.css,
// .fr-reader).

import { pref, setPref } from './prefs.js';

/** The five text sizes, smallest first; the middle one is the size the reader always had. */
export const SIZES = [15, 16.5, 18, 21, 25];
const WIDTHS = /** @type {Record<string, string>} */ ({ narrow: '620px', medium: '760px', wide: '960px' });
const LEADING = /** @type {Record<string, string>} */ ({ normal: '1.7', loose: '1.95' });
const FONTS = /** @type {Record<string, string>} */ ({ serif: 'var(--font-reading)', sans: 'var(--font-ui)' });

/** Sets the page's reading look from this device's settings; run in an effect, so a change shows at once. */
export function applyReading() {
  const s = document.documentElement.style;
  const size = SIZES[Number(pref('reading.size'))] ?? SIZES[2];
  s.setProperty('--read-size', `${size / 16}rem`);
  s.setProperty('--read-width', WIDTHS[pref('reading.width')] ?? WIDTHS.medium);
  s.setProperty('--read-leading', LEADING[pref('reading.spacing')] ?? LEADING.normal);
  s.setProperty('--read-font', FONTS[pref('reading.font')] ?? FONTS.serif);
  // Justified lines, with words broken where they need to be (round 16).
  s.setProperty('--read-align', pref('reading.justify') === true ? 'justify' : 'start');
  s.setProperty('--read-hyphens', pref('reading.justify') === true ? 'auto' : 'manual');
}

const READER_THEMES = /** @type {Record<string, string>} */ ({ paper: 'paper', sepia: 'sepia', dark: 'midnight' });
/** The reader's own colors (Settings, Reading, Reader colors; round 16), or none to keep Seymour's. */
export const readerTheme = () => READER_THEMES[pref('reading.theme')];

/** One size larger (+1) or smaller (-1), within the five. @param {number} by */
export function stepSize(by) {
  const now = Number(pref('reading.size'));
  const next = Math.min(SIZES.length - 1, Math.max(0, (Number.isFinite(now) ? now : 2) + by));
  if (next !== now) setPref('reading.size', next);
}
