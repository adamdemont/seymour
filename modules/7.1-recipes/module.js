// 7.1 Recipes: the Recipes feed type and the Recipe item type (docs/modules/7.1-recipes.md).
// A food blog's posts as recipe cards, read from each recipe page's own markup the first
// time it opens: times, servings that scale the ingredients, units as you like them, and
// a cook mode that keeps the screen on. The reader part loads the first time a recipe
// opens; this manifest, its settings, detection and words load with the app.

import { t } from '../../core/catalog.js';
import catalog from './catalog.js';
import settings from './settings.js';
import { detect } from './detect.js';

/** @type {import('../../core/modules.js').Module} */
export default {
  id: '7.1',
  name: 'Recipes',
  label: () => t('recipes.module.name'),
  about: () => t('recipes.module.about'),
  reliesOn: [],
  services: [],
  premium: false,
  feedTypes: [{
    type: 'Recipes',
    itemType: 'Recipe',
    priority: 30, // after Software, before Blogs: a food blog is a blog until its recipes show
    detect,
  }],
  itemTypes: [{
    type: 'Recipe',
    later: 'items.readLater',
    reader: () => import('./Reader.jsx'),
    layout: 'cards', // a recipe is chosen by its picture
  }],
  settings,
  sections: ['recipes'],
  catalog,
};
