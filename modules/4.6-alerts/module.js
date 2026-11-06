// 4.6 Alerts: the Alerts feed type and the Alert item type (docs/modules/4.6-alerts.md).
// Agencies' weather and emergency alerts, read from the Common Alerting Protocol's elements
// in their feeds: each with its severity, area, start and expiry, faded once expired,
// updates sent as the alert they update, notices for severe ones, and expired ones put
// away. Status pages (5.5) share the Alert item type for their incidents. The reader part
// and the work after each check load when first needed; this manifest, its settings,
// detection, queries and words load with the app.

import { t } from '../../core/catalog.js';
import catalog from './catalog.js';
import settings from './settings.js';
import queries from './queries.js';
import { detect } from './detect.js';

/** @type {import('../../core/modules.js').Module} */
export default {
  id: '4.6',
  name: 'Alerts',
  label: () => t('alerts.module.name'),
  about: () => t('alerts.module.about'),
  reliesOn: [],
  services: [],
  premium: false,
  feedTypes: [{
    type: 'Alerts',
    itemType: 'Alert',
    priority: 70, // CAP's elements are certain: before Video, Podcasts and the rest
    detect,
  }],
  itemTypes: [{
    type: 'Alert',
    later: 'items.readLater',
    reader: () => import('./Reader.jsx'),
    timed: true,
    bandSetting: 'alerts_band',
    openFirstSetting: 'status_open_first',
  }],
  settings,
  sections: ['alerts'],
  refine: () => import('./refine.js'),
  afterCheck: () => import('./sweep.js'),
  queries,
  catalog,
};
