// What you do to a feed (0.4.15 to 0.4.18): each one change through the library, with
// Undo where it can be undone and a log entry where the timeline should show it.

import { library } from './library.js';
import { notify } from './notices.js';
import { t } from './catalog.js';
import { feedType } from './modules.js';
import { encode } from '../sync/hlc.js';

/** Name, favorite, notes, interval, notices and full text (0.4.15). @param {Record<string, unknown>} v */
export const setFeed = (/** @type {string} */ key, v) => library.change([{ o: 'set', t: 'Feeds', k: key, v }]);

/** Unsubscribe (0.4.16): checks stop; its items stay readable, or go to the Trash with it. */
export async function unsubscribe(/** @type {string} */ key, /** @type {string} */ name, { keepItems = true, itemKeys = /** @type {string[]} */ ([]) } = {}) {
  const now = Date.now();
  /** @type {import('./library.js').LocalChange[]} */ const changes = [{ o: 'set', t: 'Feeds', k: key, v: { Status: 'Unsubscribed' } }];
  if (!keepItems && itemKeys.length) changes.push({ o: 'set', t: 'Items', ks: itemKeys, v: { TrashedAt: now, TrashedWith: key } });
  await library.change(changes);
  await library.logEvent('feed.unsubscribed', { feed: name, deleted: keepItems ? undefined : itemKeys.length || undefined }, {});
  notify(t('notice.unsubscribed', { name }), {
    undo: () => library.change([{ o: 'set', t: 'Feeds', k: key, v: { Status: 'Active' } }, ...(keepItems || !itemKeys.length ? [] : [{ o: /** @type {const} */ ('set'), t: 'Items', ks: itemKeys, v: { TrashedAt: null, TrashedWith: null } }])]),
  });
}

/**
 * Resubscribe (0.4.17): carry on where it left off; also bring back items deleted
 * before now (a stamp the merge forgives); or start fresh as a new copy, the old one
 * going to the Trash (the Add screen does that by subscribing again).
 */
export async function resubscribe(/** @type {string} */ key, /** @type {string} */ name, { restoreDeleted = false } = {}) {
  /** @type {Record<string, unknown>} */ const v = { Status: 'Active' };
  if (restoreDeleted) v.ForgiveDeletesBefore = encode(Date.now(), 0, ''); // deletes stamped before now are forgiven (db/keys.js)
  await library.change([{ o: 'set', t: 'Feeds', k: key, v }]);
  await library.deviceWrite([{ table: 'Feeds', key, values: { NextFetchAt: null, HttpETag: null, HttpLastModified: null } }]);
  await library.logEvent('feed.resubscribed', { feed: name }, {});
  const r = await library.request('check', { keys: [key] }, { write: true });
  notify(t('notice.resubscribed', { name, n: r.newItems }), { kind: 'ok' });
}

/**
 * Change a feed's type (0.4.18): its new items take the type; existing ones all move,
 * only new ones do, or the chosen ones (given by key).
 * @param {{ key: string, name: string, from: string, to: string, move: 'all' | 'new' | 'chosen', itemKeys?: string[] }} args
 */
export async function changeFeedType({ key, name, from, to, move, itemKeys = [] }) {
  /** @type {import('./library.js').LocalChange[]} */ const changes = [{ o: 'set', t: 'Feeds', k: key, v: { FeedType: to, TypeSource: 'You', TypeReason: null } }];
  // The trigger moves items with no type of their own; "only new" pins the old type on the
  // existing ones, "chosen" pins it on the rest.
  const oldType = feedType(from)?.itemType ?? 'Article';
  if (move === 'new' && itemKeys.length) changes.push({ o: 'set', t: 'Items', ks: itemKeys, v: { TypeOverride: oldType } });
  if (move === 'chosen') { /* the caller passes the keys to leave alone as itemKeys */ if (itemKeys.length) changes.push({ o: 'set', t: 'Items', ks: itemKeys, v: { TypeOverride: oldType } }); }
  await library.change(changes);
  await library.logEvent('feed.type-changed', { feed: name, from: t(`feedType.${from}`), to: t(`feedType.${to}`), moved: move === 'all' ? itemKeys.length || undefined : undefined }, {});
  notify(t('notice.typeChanged', { name, to: t(`feedType.${to}`) }), { kind: 'ok' });
}

/** One item's own type, from the reader (0.4.18). */
export const setItemType = (/** @type {string} */ key, /** @type {string | null} */ type) => library.change([{ o: 'set', t: 'Items', k: key, v: { TypeOverride: type } }]);

/** A feed that moved: its new address, the old one remembered (0.4.13). */
export async function updateAddress(/** @type {string} */ key, /** @type {string} */ name, /** @type {string} */ oldUrl, /** @type {string} */ newUrl, /** @type {string[]} */ previous = []) {
  await library.change([{ o: 'set', t: 'Feeds', k: key, v: { FeedURL: newUrl, PreviousFeedURLs: JSON.stringify([...new Set([...previous, oldUrl])]) } }]);
  await library.deviceWrite([{ table: 'Feeds', key, values: { ErrorCount: 0, NextFetchAt: null, HttpETag: null, HttpLastModified: null } }]);
  await library.logEvent('feed.address-updated', { feed: name, address: newUrl }, {});
  await library.logClear('feed-ok', {});
  const r = await library.request('check', { keys: [key] }, { write: true });
  notify(t('notice.addressUpdated', { name, n: r.newItems }), { kind: 'ok' });
}
