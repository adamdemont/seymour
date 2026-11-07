// Is this feed a book's? (3.1, 3.1.4; docs/modules/3.1-books.md) A LibriVox audiobook's
// feed, by its address or the page it links to: its chapters' audio makes them episodes
// (core/checker.js, contentTypeOf), so they play in the podcast player.

import { t } from '../../core/catalog.js';
import { librivoxFeedId } from './addresses.js';

/** @param {import('../../core/modules.js').DetectAbout} about */
export function detect({ url, feed }) {
  if (librivoxFeedId(url)) return t('books.reason.librivox');
  if (feed.link && /^https?:\/\/(www\.)?librivox\.org\/[^/]+\/?$/i.test(feed.link) && feed.items.some((it) => it.enclosure)) return t('books.reason.librivox');
  return null;
}
