// What the person does to items and feeds (0.7, 0.1): each action is one change through
// the library, and the ones that can be undone return what undoes them. Screens call
// these; the notice with Undo is made here too, so every screen behaves the same.

import { library } from './library.js';
import { notify } from './notices.js';
import { t } from './catalog.js';

/** @param {string[]} keys @param {Record<string, unknown>} v */
const setAll = (keys, v) => library.change([{ o: 'set', t: 'Items', ks: keys, v }]);

/** Marks items read or unread (0.7.7). Quiet: no notice for one item. */
export async function markRead(/** @type {string[]} */ keys, read = true, { quiet = true } = {}) {
  if (!keys.length) return;
  await setAll(keys, { ReadAt: read ? Date.now() : null });
  if (!quiet) notify(t(`notice.${read ? 'markedRead' : 'markedUnread'}`, { n: keys.length }), { undo: () => setAll(keys, { ReadAt: read ? null : Date.now() }) });
}

export const favorite = (/** @type {string} */ key, on = true) => setAll([key], { FavoritedAt: on ? Date.now() : null });
export const save = (/** @type {string} */ key, on = true) => setAll([key], { SavedAt: on ? Date.now() : null });

/** Moves items to the Trash with Undo (0.1.1, 0.1.3). */
export async function trashItems(/** @type {string[]} */ keys) {
  if (!keys.length) return;
  await setAll(keys, { TrashedAt: Date.now(), TrashedWith: null });
  await library.logEvent('items.deleted', { count: keys.length }, {});
  notify(t('notice.itemsDeleted', { n: keys.length }), { undo: async () => { await setAll(keys, { TrashedAt: null, TrashedWith: null }); await library.logEvent('trash.restored', { count: keys.length }, {}); } });
}

/** Moves a feed to the Trash with its items, with Undo (0.1.1). */
export async function trashFeed(/** @type {string} */ key, /** @type {string} */ name, items = 0) {
  await library.change([{ o: 'set', t: 'Feeds', k: key, v: { TrashedAt: Date.now(), TrashedWith: null } }]);
  await library.logEvent('feed.deleted', { feed: name, deleted: items || undefined }, {});
  notify(t('notice.feedDeleted', { feed: name, n: items }), { undo: () => library.change([{ o: 'set', t: 'Feeds', k: key, v: { TrashedAt: null, TrashedWith: null } }]) });
}

/** Check now (0.4.10), from any tab. */
export async function checkNow() {
  const r = await library.request('check', { all: true }, { write: true });
  notify(t('notice.checked', { n: r.checked, items: r.newItems }), { kind: r.failed ? 'warn' : 'plain' });
  return r;
}
