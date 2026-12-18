// The one shopping list that Recipes, Groceries and Meals share (commons ShoppingLists and
// ShoppingListItems): made the first time something goes on it, keyed shopping:list.

/** @typedef {import('@db/v2/store.js').Change} Change */

export const LIST = 'shopping:list';

/** The list itself, put so it's there before its items (the same on every device). @param {number} now @returns {Change} */
export const listRow = (now) => ({ o: 'put', t: 'ShoppingLists', k: LIST, v: { Name: 'Shopping list', Status: 'Active', TrashedAt: null, CreatedAt: now } });

/**
 * Puts each name on the list once (the same name twice, in any case, is one item), under keys of
 * this moment so Undo can take them back. Returns the changes and those keys.
 * @param {string[]} names @param {number} now @param {string} [from] what they're for, part of each key
 * @returns {{ changes: Change[], keys: string[] }}
 */
export function toList(names, now, from = 'item') {
  /** @type {Set<string>} */ const seen = new Set();
  /** @type {Change[]} */ const changes = [listRow(now)];
  /** @type {string[]} */ const keys = [];
  for (const raw of names) {
    const name = raw.trim().replace(/\s+/g, ' ').slice(0, 200);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const k = `${from}@${now}#${keys.length + 1}`;
    keys.push(k);
    changes.push({ o: 'put', t: 'ShoppingListItems', k, v: { ShoppingListID: LIST, Name: name, IsChecked: 0, CreatedAt: now } });
  }
  return { changes, keys };
}

/** A recipe's ingredient lines, from its query's text. @param {string | null | undefined} text */
export const lines = (text) => (text ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
