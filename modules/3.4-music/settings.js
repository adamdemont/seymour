// Music has no settings of its own yet: MusicBrainz's switch (Connections). A title's
// list and rating follow Settings → Entertainment.

/** @type {import('../../core/settings.js').SettingDef[]} */
export default [
  { key: 'music_musicbrainz', section: 'connections', type: 'switch', fallback: true },
];
