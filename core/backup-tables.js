// Which tables a backup holds (0.2.5): the synced ones, in the order their links need,
// and what ticking one brings along. Pure, so the Settings screen and the tests share it.

import { SPEC, columnsOf } from '../sync/spec.js';

export const BACKUP_TABLES = Object.keys(SPEC);
/** Ticking Posts ticks what its rows link to (0.2.5). */
export const NEEDS = /** @type {Record<string, string[]>} */ ({ Posts: ['Feeds', 'Categories'], Feeds: ['Categories'], PostTags: ['Posts', 'Tags'], FeedTags: ['Feeds', 'Tags'], Titles: ['Categories'], TitleTags: ['Titles', 'Tags'], UpNext: ['Posts'] });

export function withNeeds(/** @type {string[]} */ tables) {
  const out = new Set(tables);
  let grew = true;
  while (grew) { grew = false; for (const t of [...out]) for (const n of NEEDS[t] ?? []) if (!out.has(n)) { out.add(n); grew = true; } }
  return BACKUP_TABLES.filter((t) => out.has(t));
}

/**
 * A backup file as the changes that read it into a library: every row a put, parents first,
 * in batches of 500. Pure, so either schema version's rules can be given.
 * @param {any} file
 * @param {Record<string, any>} [spec] the sync rules (version 1's unless given)
 * @param {string[]} [order] tables, parents first
 * @returns {{ rows: number, changes: any[] }[]}
 */
export function backupBatches(file, spec = SPEC, order = BACKUP_TABLES) {
  if (!file || file.seymour !== 'backup' || typeof file.tables !== 'object') throw new Error('not a Seymour backup');
  const out = [];
  for (const t of order.filter((x) => file.tables[x])) {
    const rows = /** @type {{ k: string, v: Record<string, unknown> }[]} */ (file.tables[t]);
    // Columns this version doesn't know (a backup from a newer one) are left out: the
    // library refuses a change that carries them (docs/sync.md, "Versions").
    const columns = columnsOf(t, spec);
    for (let i = 0; i < rows.length; i += 500) {
      const slice = rows.slice(i, i + 500).map((r) => ({ k: r.k, v: Object.fromEntries(Object.entries(r.v ?? {}).filter(([c]) => columns.has(c) && c !== 'present')) }));
      const changes = slice.flatMap((r) => (spec[t].toggle
        ? [{ o: /** @type {const} */ ('put'), t, k: r.k, v: r.v }, { o: /** @type {const} */ ('set'), t, k: r.k, v: { present: true } }]
        : [{ o: /** @type {const} */ ('put'), t, k: r.k, v: r.v }]));
      out.push({ rows: slice.length, changes });
    }
  }
  return out;
}
