// The Entertainment section of Settings (3.0): how a section's titles show, and in what
// order, until you pick otherwise on the tab itself.

/** @type {import('../../core/settings.js').SettingDef[]} */
export default [
  // Covers: a shelf of covers and posters; Table: a row each, with its columns.
  { key: 'entertainment_layout', section: 'entertainment', type: 'choice', fallback: 'covers', options: ['covers', 'table'] },
  { key: 'entertainment_sort', section: 'entertainment', type: 'choice', fallback: 'changed', options: ['changed', 'added', 'name', 'creator', 'rating', 'released'] },
  // Titles you've dropped stay on their own list; with this on they show under All too.
  { key: 'entertainment_dropped_in_all', section: 'entertainment', type: 'switch', fallback: false },
];
