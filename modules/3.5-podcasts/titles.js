// Podcasts in the Entertainment tab (3.5): Find a title asks Apple Podcasts' directory, as
// Add's search does, and each podcast found is followed as it's put on a list, its title
// the feed's (TitleSourcePlug.feeds). The podcasts you already follow are titles there too.

import apple from './apple.js';
import { t } from '../../core/catalog.js';

/** @typedef {import('../../core/modules.js').FoundTitle} FoundTitle */

/** Podcasts by name, each found by its feed's address. @returns {Promise<FoundTitle[]>} */
export async function search(/** @type {string} */ words) {
  const rows = await apple.search(words);
  return rows.map((r) => ({
    sourceId: r.feedUrl, kind: 'Podcast', name: r.name, creator: r.by, releaseDate: null, description: null, imageUrl: r.image, url: r.feedUrl,
    line: r.count != null ? t('podcasts.found.episodes', { n: r.count }) : null,
  }));
}

export default { search };
