// 3.10 Video: the Video feed type and the Video item type (docs/modules/3.10-video.md).
// YouTube's videos play in its own player, framed in an overlay over Seymour (overlay.js)
// and controlled by messages; this module also finds channels from anything pasted in Add,
// fills in lengths, fetches a channel's whole history, and asks SponsorBlock and DeArrow.
// Everything with a screen or a request loads the first time it's needed; this manifest,
// its settings, detection, the address recognizer and its words load with the app.

import { t } from '../../core/catalog.js';
import catalog from './catalog.js';
import settings from './settings.js';
import { detect } from './detect.js';
import { recognize, platformIdOf } from './ids.js';

/** How a video looks and plays, the same for a Short listed apart. */
const video = {
  later: 'items.watchLater',
  reader: () => import('./Reader.jsx'),
  thumbnails: true,
  layout: 'cards', // 0.7.2: cards for videos
  ownImage: true,
  external: (/** @type {any} */ row) => row?.url ?? null,
  lists: () => import('./lists.js'),
};

const test = (/** @type {'youtube' | 'sponsorBlock' | 'deArrow'} */ which) => () => import('./connection-test.js').then((m) => ({ default: m.TESTS[which] }));

/** @type {import('../../core/modules.js').Module} */
export default {
  id: '3.10',
  name: 'Video',
  label: () => t('video.module.name'),
  about: () => t('video.module.about'),
  reliesOn: [],
  services: ['youtube', 'sponsorBlock', 'deArrow'],
  premium: false,
  feedTypes: [{
    type: 'Video',
    itemType: 'Video',
    priority: 60, // before Podcasts and Blogs
    detect,
  }],
  itemTypes: [{ type: 'Video', ...video }, { type: 'Short', ...video }],
  settings,
  sections: ['youtube'],
  // YouTube's Developer Policies (III.A) ask for its Terms of Service and Google's Privacy
  // Policy to be linked where its features are used.
  links: { youtube: [{ label: () => t('video.links.terms'), href: 'https://www.youtube.com/t/terms' }, { label: () => t('video.links.privacy'), href: 'http://www.google.com/policies/privacy' }] },
  finders: [{ id: 'youtube', recognize, find: () => import('./finder.js') }],
  // The channels you follow, on lists in Entertainment with your rating (3.10), when it's on.
  // They're followed in Add: there's nowhere to find one by name without YouTube's key.
  titleSections: [{
    section: 'Video',
    slug: 'video',
    icon: 'type-video',
    feedType: 'Video',
    kind: 'Channel',
    label: () => t('video.section'),
    empty: () => t('video.empty'),
    lists: {
      want: () => t('video.list.want'),
      doing: () => t('video.list.doing'),
      paused: () => t('video.list.paused'),
      done: () => t('video.list.done'),
      dropped: () => t('video.list.dropped'),
    },
    sources: [],
  }],
  platforms: [{ id: 'YouTube', recognize: platformIdOf, part: () => import('./platform.js') }],
  // Its outside services on the Connections screen (0.11.1, 0.11.2). Signing in to YouTube
  // to bring your subscriptions (3.10.9) waits for Google's verification.
  connections: [
    { id: 'youtube', name: () => t('video.connection.youtube'), about: () => t('video.connection.youtube.about'), paused: () => t('video.problem.paused'), setting: 'youtube_data', keyed: true, ownKey: { where: 'https://console.cloud.google.com/apis/library/youtube.googleapis.com' }, test: test('youtube') },
    { id: 'sponsorBlock', name: () => t('video.connection.sponsorBlock'), about: () => t('video.connection.sponsorBlock.about'), paused: () => t('video.connection.sponsorBlock.paused'), setting: 'youtube_sponsorblock', test: test('sponsorBlock') },
    { id: 'deArrow', name: () => t('video.connection.deArrow'), about: () => t('video.connection.deArrow.about'), paused: () => t('video.connection.deArrow.paused'), setting: 'youtube_dearrow', test: test('deArrow') },
    { id: 'youtubeAccount', name: () => t('video.connection.account'), about: () => t('video.connection.account.about'), soon: () => t('video.connection.account.soon') },
  ],
  // YouTube links and embedded videos in an article play in the overlay (0.7.25).
  linkPlayers: [{ attribute: 'data-seymour-video', open: () => import('./open-link.js') }],
  refine: () => import('./refine.js'),
  catalog,
};
