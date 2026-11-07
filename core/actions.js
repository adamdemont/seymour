// What the person does to items and feeds (0.7, 0.1): each action is one change through
// the library, and the ones that can be undone return what undoes them. Screens call
// these; the notice with Undo is made here too, so every screen behaves the same.

import { library } from './library.js';
import { notify } from './notices.js';
import { t } from './catalog.js';
import { sweepSoon } from './offline.js';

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

/* ------------------------------------------------------------------ the Trash (0.1.1, 0.1.2) */

/** @typedef {'Items' | 'Feeds' | 'Categories' | 'Tags' | 'Titles'} TrashTable */

/** Puts rows back where they were. A feed's items come back with it (their flag is a trigger's); a category's children come back with it. */
export async function restore(/** @type {TrashTable} */ table, /** @type {string[]} */ keys, /** @type {{ key: string, trashedWith: string | null }[]} */ all = []) {
  const withThem = all.filter((r) => r.trashedWith && keys.includes(r.trashedWith)).map((r) => r.key);
  const ks = [...new Set([...keys, ...withThem])];
  const v = table === 'Tags' ? { TrashedAt: null } : { TrashedAt: null, TrashedWith: null };
  await library.change([{ o: 'set', t: table, ks, v }]);
  await library.logEvent('trash.restored', { count: ks.length }, {});
  notify(t('notice.restored', { n: ks.length }), { kind: 'ok' });
}

/** Deletes for good: a delete that every device honors, and that a feed's refresh never undoes. Asks first (the screen). */
export async function deleteForGood(/** @type {TrashTable} */ table, /** @type {string[]} */ keys) {
  if (!keys.length) return;
  await library.change([{ o: 'del', t: table, ks: keys }]);
  await library.logEvent('trash.deleted', { count: keys.length }, {});
  notify(t('notice.deletedForGood', { n: keys.length }));
  if (table === 'Items' || table === 'Feeds') sweepSoon(); // their offline copies' files go too
}

/** Empties the Trash: everything in it, deleted for good. */
export async function emptyTrash(/** @type {Record<TrashTable, string[]>} */ everything) {
  /** @type {import('./library.js').LocalChange[]} */ const changes = [];
  let count = 0;
  for (const [table, keys] of Object.entries(everything)) if (keys.length) { changes.push({ o: 'del', t: table, ks: keys }); count += keys.length; }
  if (!changes.length) return;
  await library.change(changes);
  await library.logEvent('trash.emptied', { count }, {});
  notify(t('notice.emptied', { n: count }));
  sweepSoon();
}
