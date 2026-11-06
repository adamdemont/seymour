// 6.1 Papers: the Papers feed type and the Paper item type (docs/modules/6.1-papers.md).
// New papers from arXiv, bioRxiv, medRxiv and journals' feeds, each with its authors,
// abstract, DOI and PDF up front, and its citation as BibTeX or RIS. The reader part loads
// the first time a paper opens; this manifest, its settings, detection and words load
// with the app.

import { t } from '../../core/catalog.js';
import catalog from './catalog.js';
import settings from './settings.js';
import { detect } from './detect.js';

/** @type {import('../../core/modules.js').Module} */
export default {
  id: '6.1',
  name: 'Papers',
  label: () => t('papers.module.name'),
  about: () => t('papers.module.about'),
  reliesOn: [],
  services: [],
  premium: false,
  feedTypes: [{
    type: 'Papers',
    itemType: 'Paper',
    priority: 45, // after Video and Podcasts, before Software and Blogs
    detect,
  }],
  itemTypes: [{
    type: 'Paper',
    later: 'items.readLater',
    reader: () => import('./Reader.jsx'),
    layout: 'magazine', // the abstract, under each title (Abstract in the list)
    snippetSetting: 'papers_abstract',
  }],
  settings,
  sections: ['papers'],
  refine: () => import('./refine.js'),
  catalog,
};
