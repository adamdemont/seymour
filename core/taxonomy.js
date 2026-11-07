// Categories, subcategories, topics and tags (0.5): what the Organize screen, the reader
// and the feed screen do to them, each as one change through the library, with Undo
// where it can be undone. Keys are derived from parent and name (db/keys.js), so two
// devices that make "Networking" under the same subcategory make one.

import { library } from './library.js';
import { keyFor, randomKey } from '../db/keys.js';
import { between } from './position.js';
import { notify } from './notices.js';
import { t } from './catalog.js';
import defaults from '../db/default-taxonomy.json';

/** @typedef {{ key: string, name: string, level: 'Category' | 'Subcategory' | 'Topic', color: string | null, position: string, parentKey: string | null, isDefault: number, items: number, unread: number }} CategoryRow */
/** @typedef {{ key: string, name: string, color: string | null, position: string, items: number, unread: number }} TagRow */

const LEVEL_BELOW = /** @type {Record<string, 'Subcategory' | 'Topic'>} */ ({ Category: 'Subcategory', Subcategory: 'Topic' });

/** The tree: each category with its children in order. */
export function tree(/** @type {CategoryRow[]} */ rows) {
  const byParent = new Map();
  for (const r of rows) {
    const list = byParent.get(r.parentKey ?? '') ?? [];
    list.push(r);
    byParent.set(r.parentKey ?? '', list);
  }
  const sort = (/** @type {CategoryRow[]} */ l) => l.sort((a, b) => (a.position < b.position ? -1 : a.position > b.position ? 1 : a.name.localeCompare(b.name)));
  /** @returns {Array<CategoryRow & { children: any[] }>} */
  const build = (/** @type {string} */ parent) => sort(byParent.get(parent) ?? []).map((r) => ({ ...r, children: build(r.key) }));
  return build('');
}

/** A category's color, or a lighter shade of its parent's when it has none (0.5.8). */
export function colorOf(/** @type {string | null} */ key, /** @type {CategoryRow[]} */ rows) {
  const byKey = new Map(rows.map((r) => [r.key, r]));
  let depth = 0;
  for (let r = key ? byKey.get(key) : null; r; r = r.parentKey ? byKey.get(r.parentKey) : null, depth++) {
    if (r.color) return depth === 0 ? r.color : lighten(r.color, depth === 1 ? 0.3 : 0.5);
  }
  return null;
}

/** Mixes a #rrggbb with white. */
export function lighten(/** @type {string} */ hex, /** @type {number} */ amount) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) return hex;
  const ch = (/** @type {string} */ h) => Math.round(parseInt(h, 16) + (255 - parseInt(h, 16)) * amount).toString(16).padStart(2, '0');
  return `#${ch(m[1])}${ch(m[2])}${ch(m[3])}`;
}

/** The last position among siblings, for adding at the end. */
function lastPosition(/** @type {CategoryRow[] | TagRow[]} */ rows, /** @type {string | null} */ parentKey) {
  const siblings = rows.filter((r) => (/** @type {any} */ (r).parentKey ?? null) === parentKey).map((r) => r.position).sort();
  return between(siblings.at(-1) ?? '', '');
}

/**
 * Adds a category, subcategory or topic under a parent (none for a category). Returns
 * its key; an existing one with that name under that parent is returned instead.
 * @param {{ name: string, parentKey?: string | null, color?: string | null }} args
 * @param {CategoryRow[]} rows the current categories
 */
export async function addCategory({ name, parentKey = null, color = null }, rows) {
  const clean = name.trim();
  if (!clean) throw new Error('a category needs a name');
  const parent = parentKey ? rows.find((r) => r.key === parentKey) : null;
  if (parentKey && !parent) throw new Error('the parent is gone');
  if (parent?.level === 'Topic') throw new Error('a topic has nothing under it');
  const existing = rows.find((r) => (r.parentKey ?? null) === parentKey && r.name.trim().toLowerCase() === clean.toLowerCase());
  if (existing) return existing.key;
  let key = await keyFor.category(parentKey, clean);
  if (rows.some((r) => r.key === key)) key = randomKey(); // a renamed row holds the derived key
  const level = parent ? LEVEL_BELOW[parent.level] : 'Category';
  await library.change([{ o: 'put', t: 'Categories', k: key, v: { ParentID: parentKey, CategoryLevel: level, Name: clean, Color: color, Position: lastPosition(rows, parentKey), IsDefault: 0, CreatedAt: Date.now() } }]);
  return key;
}

export const renameCategory = (/** @type {string} */ key, /** @type {string} */ name) => library.change([{ o: 'set', t: 'Categories', k: key, v: { Name: name.trim() } }]);
export const recolorCategory = (/** @type {string} */ key, /** @type {string | null} */ color) => library.change([{ o: 'set', t: 'Categories', k: key, v: { Color: color } }]);

/** Moves a row among its siblings: before `beforeKey`, or to the end. */
export async function moveCategory(/** @type {string} */ key, /** @type {string | null} */ beforeKey, /** @type {CategoryRow[]} */ rows) {
  const me = rows.find((r) => r.key === key);
  if (!me) return;
  const siblings = rows.filter((r) => (r.parentKey ?? null) === (me.parentKey ?? null) && r.key !== key).sort((a, b) => (a.position < b.position ? -1 : 1));
  const at = beforeKey ? siblings.findIndex((r) => r.key === beforeKey) : siblings.length;
  const position = between(siblings[at - 1]?.position ?? '', siblings[at]?.position ?? '');
  await library.change([{ o: 'set', t: 'Categories', k: key, v: { Position: position } }]);
}

/** Moves a category to the Trash with everything under it (0.5.6); its items keep their filing until it's emptied. Undo restores all of it. */
export async function trashCategory(/** @type {string} */ key, /** @type {CategoryRow[]} */ rows) {
  const me = rows.find((r) => r.key === key);
  if (!me) return;
  /** @type {string[]} */ const under = [];
  const walk = (/** @type {string} */ k) => { for (const r of rows) if (r.parentKey === k) { under.push(r.key); walk(r.key); } };
  walk(key);
  const now = Date.now();
  await library.change([
    { o: 'set', t: 'Categories', k: key, v: { TrashedAt: now, TrashedWith: null } },
    ...under.map((k) => ({ o: /** @type {const} */ ('set'), t: 'Categories', k, v: { TrashedAt: now, TrashedWith: key } })),
  ]);
  await library.logEvent('organize.deleted', { kind: t(`organize.level.${me.level}`), name: me.name, items: me.items || undefined }, {});
  notify(t('notice.categoryDeleted', { name: me.name, n: under.length }), {
    undo: () => library.change([key, ...under].map((k) => ({ o: /** @type {const} */ ('set'), t: 'Categories', k, v: { TrashedAt: null, TrashedWith: null } }))),
  });
}

/** Files an item (0.5.1): the lowest level picked, by you. */
export const fileItem = (/** @type {string} */ itemKey, /** @type {string | null} */ categoryKey) => library.change([{ o: 'set', t: 'Items', k: itemKey, v: { CategoryID: categoryKey, FiledBy: categoryKey ? 'You' : null } }]);

/** Files items in bulk, with Undo. @param {{ key: string, categoryKey: string | null }[]} before */
export async function fileItems(/** @type {string[]} */ keys, /** @type {string | null} */ categoryKey, /** @type {string} */ name, before = []) {
  await library.change([{ o: 'set', t: 'Items', ks: keys, v: { CategoryID: categoryKey, FiledBy: categoryKey ? 'You' : null } }]);
  await library.logEvent('organize.moved', { count: keys.length, to: name }, {});
  notify(t('notice.filed', { n: keys.length, name }), { undo: before.length ? () => library.change(before.map((b) => ({ o: /** @type {const} */ ('set'), t: 'Items', k: b.key, v: { CategoryID: b.categoryKey } }))) : undefined });
}

/** A feed's category for its new items (0.5.7); optionally its items too. */
export async function fileFeed(/** @type {string} */ feedKey, /** @type {string | null} */ categoryKey, { itemKeys = /** @type {string[]} */ ([]) } = {}) {
  /** @type {import('./library.js').LocalChange[]} */ const changes = [{ o: 'set', t: 'Feeds', k: feedKey, v: { CategoryID: categoryKey } }];
  if (itemKeys.length) changes.push({ o: 'set', t: 'Items', ks: itemKeys, v: { CategoryID: categoryKey, FiledBy: 'Feed' } });
  await library.change(changes);
}

/* ------------------------------------------------------------------ tags */

export async function addTag(/** @type {string} */ name, /** @type {TagRow[]} */ rows, color = /** @type {string | null} */ (null)) {
  const clean = name.trim();
  if (!clean) throw new Error('a tag needs a name');
  const existing = rows.find((r) => r.name.trim().toLowerCase() === clean.toLowerCase());
  if (existing) return existing.key;
  let key = await keyFor.tag(clean);
  if (rows.some((r) => r.key === key)) key = randomKey();
  await library.change([{ o: 'put', t: 'Tags', k: key, v: { Name: clean, Color: color, Position: lastPosition(rows, null), IsDefault: 0, CreatedAt: Date.now() } }]);
  return key;
}

export const renameTag = (/** @type {string} */ key, /** @type {string} */ name) => library.change([{ o: 'set', t: 'Tags', k: key, v: { Name: name.trim() } }]);
export const recolorTag = (/** @type {string} */ key, /** @type {string | null} */ color) => library.change([{ o: 'set', t: 'Tags', k: key, v: { Color: color } }]);

export async function moveTag(/** @type {string} */ key, /** @type {string | null} */ beforeKey, /** @type {TagRow[]} */ rows) {
  const others = rows.filter((r) => r.key !== key).sort((a, b) => (a.position < b.position ? -1 : 1));
  const at = beforeKey ? others.findIndex((r) => r.key === beforeKey) : others.length;
  await library.change([{ o: 'set', t: 'Tags', k: key, v: { Position: between(others[at - 1]?.position ?? '', others[at]?.position ?? '') } }]);
}

export async function trashTag(/** @type {string} */ key, /** @type {string} */ name) {
  await library.change([{ o: 'set', t: 'Tags', k: key, v: { TrashedAt: Date.now() } }]);
  await library.logEvent('organize.deleted', { kind: t('organize.level.Tag'), name }, {});
  notify(t('notice.tagDeleted', { name }), { undo: () => library.change([{ o: 'set', t: 'Tags', k: key, v: { TrashedAt: null } }]) });
}

/** Tags an item or takes a tag off it: a link row that is switched on and off. */
export function tagItem(/** @type {string} */ itemKey, /** @type {string} */ tagKey, on = true) {
  const key = `${itemKey} ${tagKey}`;
  return library.change(on
    ? [{ o: 'put', t: 'ItemTags', k: key, v: { CreatedAt: Date.now() } }, { o: 'set', t: 'ItemTags', k: key, v: { present: true } }]
    : [{ o: 'set', t: 'ItemTags', k: key, v: { present: false } }]);
}

/** Tags a title in the Entertainment tab (3.0.4) or takes a tag off it, as for an item. */
export function tagTitle(/** @type {string} */ titleKey, /** @type {string} */ tagKey, on = true) {
  const key = `${titleKey} ${tagKey}`;
  return library.change(on
    ? [{ o: 'put', t: 'TitleTags', k: key, v: { CreatedAt: Date.now() } }, { o: 'set', t: 'TitleTags', k: key, v: { present: true } }]
    : [{ o: 'set', t: 'TitleTags', k: key, v: { present: false } }]);
}

/** Files a title (3.0.4): the lowest level picked. */
export const fileTitle = (/** @type {string} */ titleKey, /** @type {string | null} */ categoryKey) => library.change([{ o: 'set', t: 'Titles', k: titleKey, v: { CategoryID: categoryKey } }]);

/* ------------------------------------------------------------------ the starter set */

/** The starter set as setup lists it (0.5.9): categories with their subcategories, and tags. */
export const starterSet = () => ({ categories: defaults.categories.map((c) => ({ name: c.name, color: c.color, subcategories: [...c.subcategories] })), tags: defaults.tags.map((g) => ({ name: g.name, color: g.color })) });

/**
 * Adds Seymour's starter categories and tags (0.5.9), skipping any already there.
 * `only` limits it to the names ticked: category names, "Category/Subcategory" pairs and tag names.
 */
export async function installDefaults(/** @type {CategoryRow[]} */ categories, /** @type {TagRow[]} */ tags, { categoriesOnly = false, only = /** @type {Set<string> | null} */ (null) } = {}) {
  /** @type {import('./library.js').LocalChange[]} */ const changes = [];
  const now = Date.now();
  const have = new Set(categories.map((c) => `${c.parentKey ?? ''}\n${c.name.toLowerCase()}`));
  let position = lastPosition(categories, null);
  for (const c of defaults.categories) {
    if (only && !only.has(c.name)) continue;
    if (have.has(`\n${c.name.toLowerCase()}`)) continue;
    const key = await keyFor.category(null, c.name);
    changes.push({ o: 'put', t: 'Categories', k: key, v: { ParentID: null, CategoryLevel: 'Category', Name: c.name, Color: c.color, Position: position, IsDefault: 1, CreatedAt: now } });
    position = between(position, '');
    let sub = between('', '');
    for (const name of c.subcategories) {
      if (only && !only.has(`${c.name}/${name}`)) continue;
      changes.push({ o: 'put', t: 'Categories', k: await keyFor.category(key, name), v: { ParentID: key, CategoryLevel: 'Subcategory', Name: name, Color: null, Position: sub, IsDefault: 1, CreatedAt: now } });
      sub = between(sub, '');
    }
  }
  if (!categoriesOnly) {
    const haveTags = new Set(tags.map((g) => g.name.toLowerCase()));
    let tp = lastPosition(tags, null);
    for (const g of defaults.tags) {
      if (only && !only.has(g.name)) continue;
      if (haveTags.has(g.name.toLowerCase())) continue;
      changes.push({ o: 'put', t: 'Tags', k: await keyFor.tag(g.name), v: { Name: g.name, Color: g.color, Position: tp, IsDefault: 1, CreatedAt: now } });
      tp = between(tp, '');
    }
  }
  if (changes.length) await library.change(changes);
  return changes.length;
}
