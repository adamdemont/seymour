// The Papers section of Settings (6.1.1), with the Requirements' defaults. Keep PDFs
// offline comes with saving a paper's PDF, after this slice.

/** @type {import('../../core/settings.js').SettingDef[]} */
export default [
  { key: 'papers_abstract', section: 'papers', type: 'choice', fallback: 'two', options: ['hidden', 'two', 'whole'] },
  { key: 'papers_pdf', section: 'papers', type: 'choice', fallback: 'viewer', options: ['viewer', 'site', 'download'] },
  { key: 'papers_citation', section: 'papers', type: 'choice', fallback: 'bibtex', options: ['bibtex', 'ris'] },
  { key: 'papers_author_names', section: 'papers', type: 'choice', fallback: 'published', options: ['published', 'lastFirst'] },
];
