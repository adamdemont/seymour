// 2.3 Images: the Images feed type and the Image item type (docs/modules/2.3-images.md).
// Pixelfed, Flickr, photo blogs, webcomics and art: their items as a gallery grid, and
// each item's pictures in the reader with a full-screen viewer, captions and image
// descriptions. The reader part loads the first time a picture opens; this manifest, its
// settings, detection and words load with the app.

import { t } from '../../core/catalog.js';
import catalog from './catalog.js';
import settings from './settings.js';
import { detect } from './detect.js';

/** @type {import('../../core/modules.js').Module} */
export default {
  id: '2.3',
  name: 'Images',
  label: () => t('images.module.name'),
  about: () => t('images.module.about'),
  reliesOn: [],
  services: [],
  premium: false,
  feedTypes: [{
    type: 'Images',
    itemType: 'Image',
    priority: 35, // after Software, before Recipes and Blogs: a picture with few words
    detect,
  }],
  itemTypes: [{
    type: 'Image',
    later: 'items.readLater',
    reader: () => import('./Reader.jsx'),
    ownImage: true,
    thumbnails: true,
    gallery: true,
    layoutSetting: 'images_layout',
    gallerySizeSetting: 'images_tile',
  }],
  settings,
  sections: ['images'],
  refine: () => import('./refine.js'),
  catalog,
};
