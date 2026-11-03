// Whether an item should get its whole article without being asked (1.1.2): kept apart
// from the extractor so the reader can decide without loading Readability.

import { setting } from './settings.js';

/** Whether an item should get its whole article on its own (1.1.2): the feed's choice, else the Reading setting; only when it's short. */
export function wantsFullText(/** @type {{ feedFullText?: string | null, words?: number | null, fullContent?: string | null, url?: string | null }} */ item) {
  if (!item.url || item.fullContent) return false;
  const feed = item.feedFullText ?? 'Follow setting';
  const on = feed === 'Always' || (feed === 'Follow setting' && setting('full_text') === true);
  if (!on) return false;
  return (item.words ?? 0) < (Number(setting('full_text_min_words')) || 300);
}
