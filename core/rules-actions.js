// Saving rules and running them on what's already here (0.5.11): each one change through
// the library; Apply to existing shows Undo.

import { library } from './library.js';
import { randomKey } from '../db/keys.js';
import { between } from './position.js';
import { notify } from './notices.js';
import { t } from './catalog.js';
import { matches, actionValues } from './rules.js';

/** @param {{ key?: string | null, name: string, matchAll: boolean, conditions: import('./rules.js').Condition[], actions: import('./rules.js').Actions, enabled?: boolean }} rule @param {any[]} rows */
export async function saveRule(rule, rows) {
  const key = rule.key ?? randomKey();
  const logic = { MatchAll: rule.matchAll ? 1 : 0, Conditions: JSON.stringify(rule.conditions), Actions: JSON.stringify(rule.actions) };
  if (rule.key) {
    await library.change([{ o: 'set', t: 'Rules', k: key, v: { Name: rule.name.trim(), ...logic, IsEnabled: rule.enabled === false ? 0 : 1 } }]);
  } else {
    const last = rows.map((r) => r.position).sort().at(-1) ?? '';
    await library.change([{ o: 'put', t: 'Rules', k: key, v: { Name: rule.name.trim(), Position: between(last, ''), IsEnabled: 1, ...logic, CreatedAt: Date.now() } }]);
  }
  return key;
}

export const enableRule = (/** @type {string} */ key, on = true) => library.change([{ o: 'set', t: 'Rules', k: key, v: { IsEnabled: on ? 1 : 0 } }]);

export async function trashRule(/** @type {string} */ key, /** @type {string} */ name) {
  await library.change([{ o: 'set', t: 'Rules', k: key, v: { TrashedAt: Date.now() } }]);
  await library.logEvent('organize.deleted', { kind: t('organize.level.Rule'), name }, {});
  notify(t('notice.ruleDeleted', { name }), { undo: () => library.change([{ o: 'set', t: 'Rules', k: key, v: { TrashedAt: null } }]) });
}

const PAGE = 500;

/**
 * The items a rule matches among the newest here, up to limit. Read 500 at a time, so a
 * list or search asked for meanwhile isn't kept waiting behind one long read.
 * @returns {Promise<any[]>}
 */
export async function preview(/** @type {import('./rules.js').Rule} */ rule, limit = 2000) {
  /** @type {any[]} */ const hits = [];
  for (let page = 0; page * PAGE < limit; page += 1) {
    const items = await library.query('items.forRules', { limit: PAGE, page });
    for (const i of items.slice(0, limit - page * PAGE)) if (matches(rule, i)) hits.push(i);
    if (items.length < PAGE) break;
  }
  return hits;
}

/** Runs a rule on existing items, with Undo. */
export async function applyToExisting(/** @type {import('./rules.js').Rule} */ rule) {
  const hits = await preview(rule);
  if (!hits.length) { notify(t('rules.nothingMatched')); return 0; }
  const now = Date.now();
  /** @type {import('./library.js').LocalChange[]} */ const changes = [];
  /** @type {import('./library.js').LocalChange[]} */ const undo = [];
  for (const i of hits) {
    const v = actionValues(rule.actions, { filedBy: i.filedBy }, now);
    if (!Object.keys(v).length) continue;
    changes.push({ o: 'set', t: 'Items', k: i.key, v });
    /** @type {Record<string, unknown>} */ const back = {};
    if ('CategoryID' in v) { back.CategoryID = i.categoryKey ?? null; back.FiledBy = i.filedBy ?? null; }
    if ('FavoritedAt' in v) back.FavoritedAt = i.favorite ? now : null;
    if ('SavedAt' in v) back.SavedAt = i.saved ? now : null;
    if ('ReadAt' in v) back.ReadAt = i.read ? now : null;
    if ('Mark' in v) back.Mark = i.mark ?? null;
    undo.push({ o: 'set', t: 'Items', k: i.key, v: back });
    if (rule.actions.tag) { changes.push({ o: 'put', t: 'ItemTags', k: `${i.key} ${rule.actions.tag}`, v: { CreatedAt: now } }, { o: 'set', t: 'ItemTags', k: `${i.key} ${rule.actions.tag}`, v: { present: true } }); undo.push({ o: 'set', t: 'ItemTags', k: `${i.key} ${rule.actions.tag}`, v: { present: false } }); }
  }
  if (changes.length) await library.change(changes);
  await library.logEvent('rule.applied', { rule: rule.name, count: hits.length }, {});
  notify(t('notice.ruleApplied', { name: rule.name, n: hits.length }), { undo: () => library.change(undo) });
  return hits.length;
}
