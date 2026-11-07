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

const test = (/** @type {'apple' | 'podcastIndex'} */ which) => () => import('./connection-test.js').then((m) => ({ default: m.TESTS[which] }));

/** @type {import('../../core/modules.js').Module} */
export default {
  id: '3.5',
  name: 'Podcasts',
  label: () => t('podcasts.module.name'),
  about: () => t('podcasts.module.about'),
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
  // Statuses and ratings (3.5): the podcasts you follow, on lists in Entertainment, when it's on.
  titleSections: [{
    section: 'Podcasts',
    slug: 'podcasts',
    icon: 'type-podcasts',
    feedType: 'Podcasts',
    kind: 'Podcast',
    label: () => t('podcasts.section'),
    hint: () => t('podcasts.hint'),
    empty: () => t('podcasts.empty'),
    lists: {
      want: () => t('podcasts.list.want'),
      doing: () => t('podcasts.list.doing'),
      paused: () => t('podcasts.list.paused'),
      done: () => t('podcasts.list.done'),
      dropped: () => t('podcasts.list.dropped'),
    },
    sources: [{ id: 'Apple Podcasts', label: () => t('podcasts.search.apple'), service: 'applePodcasts', feeds: true, run: () => import('./titles.js') }],
  }],
  search: [
    { id: 'applePodcasts', label: () => t('podcasts.search.apple'), service: 'applePodcasts', run: () => import('./apple.js') },
    { id: 'podcastIndex', label: () => t('podcasts.search.podcastIndex'), service: 'podcastIndex', run: () => import('./podcast-index.js') },
  ],
  // Its outside services on the Connections screen (0.11.1, 0.11.2).
  connections: [
    { id: 'applePodcasts', name: () => t('podcasts.search.apple'), about: () => t('podcasts.connection.apple.about'), paused: () => t('podcasts.connection.paused'), setting: 'podcasts_apple_search', test: test('apple') },
    { id: 'podcastIndex', name: () => t('podcasts.search.podcastIndex'), about: () => t('podcasts.connection.index.about'), paused: () => t('podcasts.connection.paused'), setting: 'podcasts_index_search', keyed: true, ownKey: { secret: true, where: 'https://api.podcastindex.org/signup' }, test: test('podcastIndex') },
  ],
  refine: () => import('./refine.js'),
  queries,
  catalog,
};
