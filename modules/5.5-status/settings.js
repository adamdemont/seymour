// The Status section of Settings (5.5.1), with the Requirements' defaults.

/** @type {import('../../core/settings.js').SettingDef[]} */
export default [
  { key: 'status_open_first', section: 'status', type: 'switch', fallback: true },
  { key: 'status_resolved', section: 'status', type: 'choice', fallback: 'week', options: ['now', 'day', 'week', 'keep'] },
  { key: 'status_updates', section: 'status', type: 'choice', fallback: 'grouped', options: ['grouped', 'each'] },
  { key: 'status_notice', section: 'status', type: 'switch', fallback: false },
  { key: 'status_maintenance', section: 'status', type: 'choice', fallback: 'show', options: ['show', 'hide'] },
];
