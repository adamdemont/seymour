// Books has no settings of its own yet: the switches for Open Library and LibriVox
// (Connections). A book's list, rating and notes follow Settings → Entertainment.

/** @type {import('../../core/settings.js').SettingDef[]} */
export default [
  { key: 'books_openlibrary', section: 'connections', type: 'switch', fallback: true },
  { key: 'books_librivox', section: 'connections', type: 'switch', fallback: true },
];
