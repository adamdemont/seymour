// 3.0 Entertainment: the Entertainment tab (docs/modules/3.0-entertainment.md). Titles
// you follow by name rather than by feed, on five lists worded for each section, with
// your rating, notes, favorite, category and tags. The sections themselves come from
// other modules (Books, 3.1), through the core's registry (TitleSectionPlug); this one
// draws the tab and a title's page, which load the first time they open.

import { t } from '../../core/catalog.js';
import catalog from './catalog.js';
import settings from './settings.js';
import queries from './queries.js';

/** @type {import('../../core/modules.js').Module} */
export default {
  id: '3.0',
  name: 'Entertainment',
  label: () => t('entertainment.module.name'),
  about: () => t('entertainment.module.about'),
  reliesOn: [],
  services: [],
  premium: false,
  feedTypes: [],
  itemTypes: [],
  screens: {
    entertainment: () => import('./Entertainment.jsx'),
    title: () => import('./Title.jsx'),
  },
  settings,
  sections: ['entertainment'],
  queries,
  catalog,
};
