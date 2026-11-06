// What this module reads from a picture feed's items as they arrive (core/modules.js,
// refine): every picture each carries, in its feed's media and in its text, with alt text
// and captions, kept as its gallery (ItemBodies.Media); and the first as its thumbnail
// when the feed gives none (2.3.1). With Full-size images on Load with the list (or on
// Wi-Fi only, while data saving is off), the gallery's tile is the full picture rather
// than the feed's thumbnail. Runs for every feed's items, so anything not an Images
// feed's is left alone.

import { setting } from '../../core/settings.js';
import { dataSaving } from '../../core/offline.js';
import { picturesOf } from './pictures.js';

/**
 * @param {import('../../core/feed-parse.js').ParsedItem} item
 * @param {import('../../core/feed-parse.js').ParsedFeed} _feed
 * @param {import('../../core/modules.js').RefineAbout} about
 * @returns {Partial<import('../../core/feed-parse.js').ParsedItem> | null}
 */
export default function refine(item, _feed, about) {
  if (about?.itemType !== 'Image') return null;
  const media = picturesOf(item);
  if (!media.length) return null;
  const full = String(setting('images_full') ?? 'opened');
  const fullInList = full === 'list' || (full === 'wifi' && !dataSaving.value);
  return { media, image: fullInList ? media[0].url : (item.image ?? media[0].url) };
}
