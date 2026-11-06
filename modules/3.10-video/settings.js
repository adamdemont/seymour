// The YouTube section of Settings (3.10.6, 3.10.7, 3.10.8), with the defaults this slice
// decided (docs/modules/3.10-video.md). Resuming, marking finished videos read and playing
// the next one follow the core's Playback section, as episodes do.

/** @type {import('../../core/settings.js').SettingDef[]} */
export default [
  // On, as docs/security.md has always said: youtube-nocookie.com stores nothing until you play.
  { key: 'youtube_privacy', section: 'youtube', type: 'switch', fallback: true },
  // Accessibility's No autoplay anywhere and Captions always on (0.8.16, the core's) decide these while they're on.
  { key: 'youtube_start_immediately', section: 'youtube', type: 'switch', fallback: true, yields: { to: 'no_autoplay', when: true, value: false } },
  { key: 'youtube_player_size', section: 'youtube', type: 'choice', fallback: 'medium', options: ['small', 'medium', 'large'] },
  { key: 'youtube_captions', section: 'youtube', type: 'switch', fallback: false, yields: { to: 'captions_always', when: true, value: true } },
  { key: 'youtube_mute', section: 'youtube', type: 'switch', fallback: false },
  { key: 'youtube_mark_read_played', section: 'youtube', type: 'switch', fallback: true },
  // Shorts already in the library move when it changes (shorts.js).
  { key: 'youtube_shorts', section: 'youtube', type: 'choice', fallback: 'hide', options: ['hide', 'show', 'separate'], changed: (v) => import('./shorts.js').then((m) => m.moveShorts(/** @type {any} */ (v))) },
  { key: 'youtube_sponsorblock', section: 'youtube', type: 'switch', fallback: true },
  // SponsorBlock's other categories (3.10.11): Skip, Show (marked under the player, with a
  // button to skip it) or Ignore; with SponsorBlock off, all are ignored.
  ...[['selfpromo', 'show'], ['interaction', 'show'], ['intro', 'ignore'], ['outro', 'ignore'], ['preview', 'ignore'], ['filler', 'ignore']].map(([c, fallback]) => (
    { key: `youtube_sb_${c}`, section: 'youtube', type: /** @type {const} */ ('choice'), fallback, options: ['skip', 'show', 'ignore'], yields: { to: 'youtube_sponsorblock', when: false, value: 'ignore' } })),
  { key: 'youtube_dearrow', section: 'youtube', type: 'switch', fallback: true },
  // YouTube's Data API (lengths, whole histories, @handles), on or off in Connections (0.11.1).
  // SponsorBlock's and DeArrow's switches stay above; Connections shows them too.
  { key: 'youtube_data', section: 'connections', type: 'switch', fallback: true },
];
