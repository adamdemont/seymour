// The Alerts section of Settings (4.6.1), with the Requirements' defaults.

/** @type {import('../../core/settings.js').SettingDef[]} */
export default [
  { key: 'alerts_expired', section: 'alerts', type: 'choice', fallback: 'day', options: ['day', 'now', 'keep'] },
  { key: 'alerts_band', section: 'alerts', type: 'switch', fallback: true },
  { key: 'alerts_notice_severe', section: 'alerts', type: 'switch', fallback: true },
  { key: 'alerts_unread', section: 'alerts', type: 'choice', fallback: 'open', options: ['open', 'all'] },
  { key: 'alerts_group', section: 'alerts', type: 'switch', fallback: true },
];
