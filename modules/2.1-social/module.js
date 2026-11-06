// 2.1 Social: the Social feed type and the Post item type (docs/modules/2.1-social.md).
// Bluesky, Mastodon and Micro.blog accounts: their posts as a timeline, with reposts and
// boosts, replies, pictures and their descriptions, content warnings and whole threads,
// read from Bluesky's and Mastodon's own answers where they can be asked, and accounts
// found by their handle in Add. The timeline, the reader part, the platforms and the
// finder load the first time they're needed; this manifest, its settings, detection,
// refinement and words load with the app.

import { t } from '../../core/catalog.js';
import catalog from './catalog.js';
import settings from './settings.js';
import queries from './queries.js';
import { detect } from './detect.js';
import { handleIn, blueskyPlatformId, mastodonPlatformId } from './addresses.js';

const test = (/** @type {'bluesky' | 'mastodon'} */ which) => () => import('./connection-test.js').then((m) => ({ default: m.TESTS[which] }));

/** @type {import('../../core/modules.js').Module} */
export default {
  id: '2.1',
  name: 'Social',
  label: () => t('social.module.name'),
  about: () => t('social.module.about'),
  reliesOn: [],
  services: [],
  premium: false,
  feedTypes: [{
    type: 'Social',
    itemType: 'Post',
    priority: 40, // before Images: an account's pictures are still its posts
    detect,
  }],
  itemTypes: [{
    type: 'Post',
    later: 'items.readLater',
    reader: () => import('./Reader.jsx'),
    ownText: true,
    ownImage: true,
    ownLayout: { id: 'timeline', part: () => import('./Timeline.jsx') },
    layout: 'timeline',
    downloads: ['md', 'docx', 'pdf', 'txt'],
    downloadAs: () => import('./download.js'),
  }],
  finders: [{ id: 'social', recognize: (text) => handleIn(text) !== null, find: () => import('./finder.js') }],
  platforms: [
    { id: 'Bluesky', recognize: blueskyPlatformId, part: () => import('./bluesky.js') },
    { id: 'Mastodon', recognize: mastodonPlatformId, part: () => import('./mastodon.js') },
  ],
  connections: [
    { id: 'bluesky', name: () => t('social.connection.bluesky'), about: () => t('social.connection.bluesky.about'), paused: () => t('social.connection.paused'), setting: 'social_bluesky', test: test('bluesky') },
    { id: 'mastodon', name: () => t('social.connection.mastodon'), about: () => t('social.connection.mastodon.about'), paused: () => t('social.connection.paused'), setting: 'social_mastodon', test: test('mastodon') },
  ],
  settings,
  sections: ['social'],
  refine: () => import('./refine.js'),
  queries,
  catalog,
};
