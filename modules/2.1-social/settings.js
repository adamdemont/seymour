// The Social section of Settings (2.1.1), with the Requirements' defaults, and the
// switches for Bluesky and Mastodon (Connections, 0.11.1).

/** @type {import('../../core/settings.js').SettingDef[]} */
export default [
  // Compact: who and when on one line, smaller pictures; Comfortable: more room.
  { key: 'social_timeline', section: 'social', type: 'choice', fallback: 'compact', options: ['compact', 'comfortable'] },
  { key: 'social_boosts', section: 'social', type: 'choice', fallback: 'show', options: ['show', 'hide'] },
  { key: 'social_replies', section: 'social', type: 'choice', fallback: 'hide', options: ['hide', 'show'] },
  { key: 'social_images', section: 'social', type: 'choice', fallback: 'inline', options: ['inline', 'thumbnails', 'hidden'] },
  { key: 'social_scroll_read', section: 'social', type: 'switch', fallback: true },
  { key: 'social_cw_folded', section: 'social', type: 'switch', fallback: true },
  // Its outside services, on or off in Connections: on, as Software's are.
  { key: 'social_bluesky', section: 'connections', type: 'switch', fallback: true },
  { key: 'social_mastodon', section: 'connections', type: 'switch', fallback: true },
];
