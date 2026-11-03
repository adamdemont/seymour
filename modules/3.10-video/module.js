// 3.10 Video: the Video feed type and the Video item type (docs/modules/3.10-video.md).
// YouTube's videos play in its own player, framed in an overlay over Seymour (overlay.js)
// and controlled by messages; this module also finds channels from anything pasted in Add,
// fills in lengths, fetches a channel's whole history, and asks SponsorBlock and DeArrow.
// Everything with a screen or a request loads the first time it's needed; this manifest,
// its settings, detection, the address recognizer and its words load with the app.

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

/** @type {import('../../core/modules.js').Module} */
export default {
  id: '3.10',
  name: 'Video',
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
  finders: [{ id: 'youtube', recognize, find: () => import('./finder.js') }],
  platforms: [{ id: 'YouTube', recognize: platformIdOf, part: () => import('./platform.js') }],
  refine: () => import('./refine.js'),
  catalog,
};
