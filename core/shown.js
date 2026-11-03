// What lists show, beyond the item's own row: the list on screen, so a player can step
// through it (the Video overlay's next and previous, 3.10.5), and the titles and pictures
// an item type shows in place of the feed's (DeArrow's, 3.10.8). Those are on screen only:
// the library keeps the feed's own, so turning the module off brings them straight back.

import { signal } from '@preact/signals';
import { itemType, loadPart } from './modules.js';

/** The list showing, in its order: its address and each row's key and type. */
export const shownList = signal(/** @type {{ href: string, rows: { key: string, type: string }[] }} */ ({ href: '', rows: [] }));

/** @typedef {{ name?: string | null, image?: string | null, original?: string | null }} ShownAs */

/** What a type shows in place of an item's own title and picture, by item key. */
export const shownAs = signal(/** @type {Map<string, ShownAs>} */ (new Map()));

/** Puts a type's titles and pictures on screen (null takes one away). */
export function showAs(/** @type {Iterable<[string, ShownAs | null]>} */ entries) {
  const next = new Map(shownAs.value);
  let changed = false;
  for (const [key, v] of entries) {
    if (v) { next.set(key, v); changed = true; } else if (next.delete(key)) changed = true;
  }
  if (changed) shownAs.value = next;
}

/** Takes every replacement off the screen. */
export function showOriginals() { if (shownAs.value.size) shownAs.value = new Map(); }

/** The title an item shows: its type's replacement, or its own. */
export const nameOf = (/** @type {{ key: string, name: string }} */ row) => shownAs.value.get(row.key)?.name || row.name;
/** The picture an item shows: its type's replacement, or its own. */
export const imageOf = (/** @type {{ key: string, imageUrl?: string | null }} */ row) => shownAs.value.get(row.key)?.image || row.imageUrl || null;

/**
 * The list on screen changed: it's remembered for the players, and each type that wants
 * to know which of its items are showing is told (its part loads the first time).
 * @param {string} href
 * @param {any[]} rows
 */
export function listShowing(href, rows) {
  shownList.value = { href, rows: rows.map((r) => ({ key: r.key, type: r.type })) };
  /** @type {Map<string, any[]>} */ const byType = new Map();
  for (const r of rows) {
    if (!itemType(r.type)?.lists) continue;
    const list = byType.get(r.type) ?? [];
    list.push(r);
    byType.set(r.type, list);
  }
  for (const [type, list] of byType) {
    loadPart(itemType(type)?.lists).then((part) => { try { part?.(list); } catch (e) { console.error('a type\'s list part', e); } });
  }
}
