// 5.5 Status pages: the Status feed type (docs/modules/5.5-status.md). A service's status
// page as a feed of its incidents, each one item, open or resolved, updated as its page
// adds to it, and put away a while after it's resolved. Its items are Alerts, the item
// type the Alerts module (4.6) adds, so it relies on it. The work after each check loads
// when first needed; this manifest, its settings, detection and words load with the app.

import { t } from '../../core/catalog.js';
import catalog from './catalog.js';
import settings from './settings.js';
import { detect } from './detect.js';

/** @type {import('../../core/modules.js').Module} */
export default {
  id: '5.5',
  name: 'Status pages',
  label: () => t('status.module.name'),
  about: () => t('status.module.about'),
  reliesOn: ['4.6'],
  services: [],
  premium: false,
  feedTypes: [{
    type: 'Status',
    itemType: 'Alert',
    priority: 68, // after Alerts, whose CAP elements are certain; before Video and the rest
    detect,
  }],
  itemTypes: [],
  settings,
  sections: ['status'],
  refine: () => import('./refine.js'),
  afterCheck: () => import('./sweep.js'),
  catalog,
};
