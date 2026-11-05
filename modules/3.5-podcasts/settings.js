// The Podcasts section of Settings (3.5.3, 3.5.4), with the Requirements' defaults. What
// every player shares (resume, speed, skips, lock-screen controls, the next episode) is
// in the core's Playback section (core/settings.js).

/** @type {import('../../core/settings.js').SettingDef[]} */
export default [
  // Off until the owner decides: it lowers the podcasts' download counts (docs/modules/3.5-podcasts.md).
  { key: 'podcasts_privacy', section: 'podcasts', type: 'switch', fallback: false },
  // Accessibility's No autoplay anywhere (0.8.16, the core's) turns this off while it's on.
  { key: 'podcasts_start_immediately', section: 'podcasts', type: 'switch', fallback: true, yields: { to: 'no_autoplay', when: true, value: false } },
  { key: 'podcasts_player_size', section: 'podcasts', type: 'choice', fallback: 'large', options: ['large', 'small'] },
  { key: 'podcasts_mark_read_played', section: 'podcasts', type: 'switch', fallback: true },
  // As published is what the Download dialog offers an episode first; other formats come with the audio converter (10.2.1).
  { key: 'podcasts_download_format', section: 'podcasts', type: 'choice', fallback: 'published', options: ['published'] },
  { key: 'podcasts_sleep_timer', section: 'podcasts', type: 'choice', fallback: 'off', options: ['off', '15', '30', '45', '60', 'end'] },
  { key: 'podcasts_chapters', section: 'podcasts', type: 'choice', fallback: 'show', options: ['show', 'hide'] },
  // Its outside services, on or off in Connections (0.11.1): both on, as the Requirements say.
  { key: 'podcasts_apple_search', section: 'connections', type: 'switch', fallback: true },
  { key: 'podcasts_index_search', section: 'connections', type: 'switch', fallback: true },
];
