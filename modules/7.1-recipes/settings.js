// The Recipes section of Settings (7.1.1), with the Requirements' defaults.

/** @type {import('../../core/settings.js').SettingDef[]} */
export default [
  { key: 'recipes_units', section: 'recipes', type: 'choice', fallback: 'written', options: ['written', 'metric', 'us'] },
  { key: 'recipes_open_as', section: 'recipes', type: 'choice', fallback: 'card', options: ['card', 'page'] },
  { key: 'recipes_screen_on', section: 'recipes', type: 'switch', fallback: true },
  { key: 'recipes_keep_offline', section: 'recipes', type: 'switch', fallback: true },
];
