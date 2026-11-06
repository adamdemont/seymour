// An item from no feed (0.4.19): a page you want to keep, saved with what its head says.

import { library } from './library.js';
import { randomKey } from '../db/keys.js';
import { cleanForLibrary, wordCount } from './clean.js';
import { cleanLink } from '../security/trackers.js';
import { fetchFeed } from './checker.js';
import { pageInfo } from './page-info.js';
import { oembedAddress, oembedFor } from './oembed.js';
import { serviceUsable } from './services.js';

/**
 * Reads a page's head for the form (Fill from the page). A bare video or audio link asks
 * its site's oEmbed first, when that's on in Connections (0.4.20).
 */
export async function fillFromPage(/** @type {string} */ url) {
  if (oembedAddress(url) && (await serviceUsable('oembed'))) {
    const o = await oembedFor(url).catch(() => null);
    if (o) return { feed: false, title: o.title, description: null, author: o.author, image: o.image, site: o.site };
  }
  const r = await fetchFeed({ url, fresh: true });
  if (r.ok && r.feed) return { feed: true, title: r.feed.title, description: r.feed.description, author: null, image: r.feed.image, site: null };
  if (!r.ok && r.code === 'feed.not-a-feed' && r.html) return { feed: false, ...pageInfo(r.html, r.finalUrl ?? url) };
  return null;
}

/**
 * @param {{ url?: string | null, title: string, summary?: string | null, author?: string | null, image?: string | null, categoryKey?: string | null, saveForLater?: boolean }} args
 * @returns {Promise<string>} the item's key
 */
export async function addItemByHand({ url = null, title, summary = null, author = null, image = null, categoryKey = null, saveForLater = false }) {
  const name = title.trim();
  if (!name) throw new Error('an item needs a title');
  const link = url ? cleanLink(url) : { url: null, removed: 0 };
  const text = cleanForLibrary(summary, link.url);
  const key = randomKey();
  const now = Date.now();
  await library.change([{
    o: 'put', t: 'Items', k: key,
    v: {
      FeedID: null, ContentType: null, Name: name.slice(0, 500), AuthorName: author, PublishedAt: now, WordCount: wordCount(text.text) || null,
      TrackersRemoved: link.removed + text.trackers, CategoryID: categoryKey, FiledBy: categoryKey ? 'You' : null, SavedAt: saveForLater ? now : null, CreatedAt: now,
      'ItemBodies.ExternalID': link.url ?? key, 'ItemBodies.ItemURL': link.url, 'ItemBodies.Summary': text.html, 'ItemBodies.ImageURL': image,
    },
  }]);
  await library.logEvent('item.added-by-hand', { item: name }, {});
  return key;
}
