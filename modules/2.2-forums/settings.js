// The Forums section of Settings (2.2.1, 2.2.6, 2.2.7), with the Requirements' defaults,
// and the switches for the sites whole threads, history and search come from (Connections).

/** @type {import('../../core/settings.js').SettingDef[]} */
export default [
  { key: 'forums_grouped', section: 'forums', type: 'switch', fallback: true },
  { key: 'forums_fold', section: 'forums', type: 'choice', fallback: '4', options: ['1', '2', '3', '4', '5', '6', '8', '10', 'never'] },
  { key: 'forums_order', section: 'forums', type: 'choice', fallback: 'oldest', options: ['oldest', 'newest'] },
  { key: 'forums_fetch_whole', section: 'forums', type: 'switch', fallback: true },
  { key: 'forums_download_format', section: 'forums', type: 'choice', fallback: 'docx', options: ['docx', 'pdf', 'html', 'md', 'txt'] },
  { key: 'forums_hn', section: 'connections', type: 'switch', fallback: true },
  { key: 'forums_lobsters', section: 'connections', type: 'switch', fallback: true },
  { key: 'forums_lemmy', section: 'connections', type: 'switch', fallback: true },
  { key: 'forums_discourse', section: 'connections', type: 'switch', fallback: true },
  { key: 'forums_stackexchange', section: 'connections', type: 'switch', fallback: true },
];
