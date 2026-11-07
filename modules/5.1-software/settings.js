// The Software section of Settings (5.1.1), with the Requirements' defaults, and the
// switches for the sites a release's whole history comes from (Connections, 0.11.1).

/** @type {import('../../core/settings.js').SettingDef[]} */
export default [
  // Off: a release marked as a test version (beta, release candidate, nightly) isn't added.
  { key: 'software_prereleases', section: 'software', type: 'switch', fallback: false },
  { key: 'software_show_version', section: 'software', type: 'switch', fallback: true },
  // Markdown keeps release notes' headings, lists and code as their authors wrote them.
  { key: 'software_download_format', section: 'software', type: 'choice', fallback: 'md', options: ['md', 'docx', 'pdf', 'html', 'txt'] },
  // Its outside services, on or off in Connections: all on, as the Requirements say.
  { key: 'software_github', section: 'connections', type: 'switch', fallback: true },
  { key: 'software_gitlab', section: 'connections', type: 'switch', fallback: true },
  { key: 'software_forgejo', section: 'connections', type: 'switch', fallback: true },
  { key: 'software_pypi', section: 'connections', type: 'switch', fallback: true },
  { key: 'software_npm', section: 'connections', type: 'switch', fallback: true },
  { key: 'software_ecosystems', section: 'connections', type: 'switch', fallback: true },
];
