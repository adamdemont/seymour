// Rules (0.5.11, 0.5.12, 0.5.13): conditions on what an item is, actions on what to do
// with it. A rule runs on items as they arrive (core/checker.js) and on existing items
// when you ask. Watch and mute lists are rules with one condition and one action.
//
//   conditions: [{ field, op, value }]   field: title, content, author, link, feed (its
//               name), type (the item type), length (words), version, eventDate (ms)
//               op: contains, notContains, is, isNot, startsWith, endsWith, matches
//               (a regular expression), gt, lt
//   actions:    { category: key, tag: key, favorite: true, later: true, read: true,
//                 mark: 'Watched' | 'Muted' }

/** @typedef {{ field: string, op: string, value: string }} Condition */
/** @typedef {{ category?: string | null, tag?: string | null, favorite?: boolean, later?: boolean, read?: boolean, mark?: 'Watched' | 'Muted' | null }} Actions */
/** @typedef {{ key: string, name: string, enabled: number, matchAll: number, conditions: Condition[], actions: Actions }} Rule */

export const FIELDS = ['title', 'content', 'author', 'link', 'feed', 'type', 'length', 'version', 'eventDate'];
export const TEXT_OPS = ['contains', 'notContains', 'is', 'isNot', 'startsWith', 'endsWith', 'matches'];
export const NUMBER_OPS = ['gt', 'lt', 'is'];
export const isNumberField = (/** @type {string} */ f) => f === 'length' || f === 'eventDate';

const fold = (/** @type {string} */ s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** The item as the matcher sees it: plain strings and numbers. */
export function subjectOf(/** @type {any} */ item) {
  const text = (/** @type {string | null | undefined} */ html) => (html ? String(html).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : '');
  return {
    title: item.name ?? item.Name ?? '',
    content: text(item.content ?? item.summary ?? item['ItemBodies.Content'] ?? item['ItemBodies.Summary']),
    author: item.author ?? item.AuthorName ?? '',
    link: item.url ?? item['ItemBodies.ItemURL'] ?? '',
    feed: item.feedName ?? '',
    type: item.type ?? item.itemType ?? '',
    length: Number(item.words ?? item.WordCount ?? 0),
    version: item.version ?? item['ItemBodies.Version'] ?? '',
    eventDate: Number(item.startTime ?? item.StartTime ?? 0),
  };
}

/** Does one condition hold for a subject? */
export function holds(/** @type {Condition} */ c, /** @type {ReturnType<typeof subjectOf>} */ s) {
  const raw = /** @type {any} */ (s)[c.field];
  if (isNumberField(c.field)) {
    const n = Number(raw);
    const v = c.field === 'eventDate' ? (Date.parse(c.value) || Number(c.value)) : Number(c.value);
    if (!Number.isFinite(v)) return false;
    return c.op === 'gt' ? n > v : c.op === 'lt' ? n < v : n === v;
  }
  const have = fold(String(raw ?? ''));
  const want = fold(c.value ?? '');
  switch (c.op) {
    case 'contains': return want !== '' && have.includes(want);
    case 'notContains': return want === '' || !have.includes(want);
    case 'is': return have === want;
    case 'isNot': return have !== want;
    case 'startsWith': return want !== '' && have.startsWith(want);
    case 'endsWith': return want !== '' && have.endsWith(want);
    case 'matches': try { return new RegExp(c.value, 'iu').test(String(raw ?? '')); } catch { return false; }
    default: return false;
  }
}

export function matches(/** @type {Rule} */ rule, /** @type {any} */ item) {
  if (!rule.conditions.length) return false;
  const s = subjectOf(item);
  return rule.matchAll ? rule.conditions.every((c) => holds(c, s)) : rule.conditions.some((c) => holds(c, s));
}

/**
 * The values a rule's actions set on an item, for a put (arrival) or a set (existing).
 * Filing never overrides what you filed yourself (FiledBy You).
 * @param {Actions} a
 * @param {{ filedBy?: string | null }} [item]
 */
export function actionValues(a, item = {}, now = Date.now()) {
  /** @type {Record<string, unknown>} */ const v = {};
  if (a.category !== undefined && a.category !== null && item.filedBy !== 'You') { v.CategoryID = a.category; v.FiledBy = 'Rule'; }
  if (a.favorite) v.FavoritedAt = now;
  if (a.later) v.SavedAt = now;
  if (a.read) v.ReadAt = now;
  if (a.mark) v.Mark = a.mark;
  return v;
}

/** The rules a set of rows gives, newest position first. @param {any[]} rows from rules.all */
export const parseRules = (rows) => rows.filter((r) => r.enabled).map((r) => /** @type {Rule} */ ({ key: r.key, name: r.name, enabled: r.enabled, matchAll: r.matchAll, conditions: safe(r.conditions, []), actions: safe(r.actions, {}) }));
const safe = (/** @type {string} */ s, /** @type {any} */ fallback) => { try { return JSON.parse(s) ?? fallback; } catch { return fallback; } };

/** A watch or mute list as a rule: any of the words in the title or text (0.5.13). */
export function wordListRule(/** @type {'Watched' | 'Muted'} */ mark, /** @type {string[]} */ words) {
  return { matchAll: 0, conditions: words.flatMap((w) => [{ field: 'title', op: 'contains', value: w }, { field: 'content', op: 'contains', value: w }]), actions: { mark } };
}
