// The theme switcher's switch (December 20): open or not. Kept apart from the sheet itself
// (app/ThemeSwitcher.jsx), which loads the first time it opens, so the first download stays small.

import { signal } from '@preact/signals';

export const themeOpen = signal(false);

/** The theme options in the order the switcher and Settings show them, by kind. */
export const THEME_SETS = /** @type {const} */ ([
  ['light', ['light', 'paper', 'sepia', 'meadow', 'sky']],
  ['dark', ['dark', 'night', 'forest', 'graphite', 'dusk']],
  ['contrast', ['contrast', 'contrastDark']],
]);
