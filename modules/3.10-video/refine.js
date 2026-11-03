// What this module reads from a YouTube feed's items as they arrive (core/modules.js,
// refine): Shorts from their /shorts/ links, handled as the Shorts setting says, and each
// description as HTML. Runs for every feed's items, so anything not YouTube's is left alone.

import { setting } from '../../core/settings.js';
import { refineYouTube } from './items.js';

/** @param {import('../../core/feed-parse.js').ParsedItem} item @param {import('../../core/feed-parse.js').ParsedFeed} feed */
export default (item, feed) => refineYouTube(item, feed, /** @type {import('./items.js').Shorts} */ (String(setting('youtube_shorts') ?? 'hide')));
