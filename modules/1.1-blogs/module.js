// 1.1 Blogs: the Blogs feed type and the Article item type (docs/modules/1.1-blogs.md).
// Every feed that no other module recognizes is a blog: articles with a title and text.

import { t } from '../../core/catalog.js';
import catalog from './catalog.js';

/** @type {import('../../core/modules.js').Module} */
export default {
  id: '1.1',
  name: 'Blogs',
  label: () => t('blogs.module.name'),
  about: () => t('blogs.module.about'),
  // The base type: every feed another module doesn't claim is a blog, so it's always on (0.13.1).
  base: true,
  reliesOn: [],
  services: [],
  premium: false,
  feedTypes: [{
    type: 'Blogs',
    itemType: 'Article',
    priority: 0, // the fallback: every other module runs first
    detect: () => t('blogs.reason.articles'),
  }],
  itemTypes: [{ type: 'Article', later: 'items.readLater' }],
  catalog,
};
