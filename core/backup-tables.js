// Which tables a backup holds (0.2.5): the synced ones, in the order their links need,
// and what ticking one brings along. Pure, so the Settings screen and the tests share it.

import { SPEC } from '../sync/spec.js';

export const BACKUP_TABLES = Object.keys(SPEC);
/** Ticking Items ticks what its rows link to (0.2.5). */
export const NEEDS = /** @type {Record<string, string[]>} */ ({ Items: ['Feeds', 'Categories'], Feeds: ['Categories'], ItemTags: ['Items', 'Tags'], FeedTags: ['Feeds', 'Tags'], Titles: ['Categories'], TitleTags: ['Titles', 'Tags'], UpNext: ['Items'] });

export function withNeeds(/** @type {string[]} */ tables) {
  const out = new Set(tables);
  let grew = true;
  while (grew) { grew = false; for (const t of [...out]) for (const n of NEEDS[t] ?? []) if (!out.has(n)) { out.add(n); grew = true; } }
  return BACKUP_TABLES.filter((t) => out.has(t));
}
