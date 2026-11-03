// 3.5 Podcasts: the Podcasts feed type and the Episode item type (docs/modules/3.5-podcasts.md).
// Episodes play in the core's shared player (core/player.js); this module answers how:
// its options, privacy-enhanced addresses, Up Next, the sleep timer and chapters. Its
// parts load the first time they're needed; this manifest, its settings, detection and
// words load with the app.

import { t } from '../../core/catalog.js';
import catalog from './catalog.js';
import settings from './settings.js';
import queries from './queries.js';
import { detect } from './detect.js';

/** @type {import('../../core/modules.js').Module} */
export default {
  id: '3.5',
  name: 'Podcasts',
  reliesOn: [], // statuses and ratings rely on 3.0 Entertainment, and come with it
  services: ['applePodcasts', 'podcastIndex'],
  premium: false,
  feedTypes: [{
    type: 'Podcasts',
    itemType: 'Episode',
    priority: 50, // before Blogs, the fallback
    detect,
    feedSettings: () => import('./FeedPlayback.jsx'),
  }],
  itemTypes: [{
    type: 'Episode',
    later: 'items.listenLater',
    reader: () => import('./Reader.jsx'),
    player: () => import('./player.js'),
  }],
  settings,
  sections: ['podcasts'],
  search: [
    { id: 'applePodcasts', label: () => t('podcasts.search.apple'), run: () => import('./apple.js') },
    { id: 'podcastIndex', label: () => t('podcasts.search.podcastIndex'), service: 'podcastIndex', run: () => import('./podcast-index.js') },
  ],
  refine: () => import('./refine.js'),
  queries,
  catalog,
};
