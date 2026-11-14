// The running totals of schema version 2 counted again from the items: what the triggers
// in schema.sql keep up to date one change at a time, worked out in one pass. The library
// worker recounts them after loading a snapshot and after a bulk change made with
// TotalsPaused; the tests check the triggers against the same counts. Items in the Trash
// aren't counted.

/** One query per totals table, in its own column order. */
export const RECOUNT = {
  TotalsSection: `SELECT Section, count(*) AS Items, sum(IsUnread) AS Unread, sum(IsFavorite) AS Favorites, sum(IsOpenFavorite) AS OpenFavorites
    FROM Items WHERE NOT InTrash GROUP BY 1`,
  TotalsSource: 'SELECT coalesce(SourceID, 0) AS SourceID, count(*) AS Items, sum(IsUnread) AS Unread FROM Items WHERE NOT InTrash GROUP BY 1',
  TotalsCategory: `SELECT coalesce(CategoryShown, 0) AS CategoryID, Section, count(*) AS Items, sum(IsUnread) AS Unread, sum(IsFavorite) AS Favorites
    FROM Items WHERE NOT InTrash GROUP BY 1, 2`,
  TotalsTag: `SELECT t.TagID, i.Section, count(*) AS Items, sum(i.IsUnread) AS Unread, sum(i.IsFavorite) AS Favorites
    FROM ItemTags t JOIN Items i ON i.ID = t.ItemID WHERE NOT i.InTrash GROUP BY 1, 2`,
};

/** What each totals table holds when nothing is counted in a row (rows at zero count as absent). */
export const NONZERO = {
  TotalsSection: 'Items <> 0 OR Unread <> 0 OR Favorites <> 0 OR OpenFavorites <> 0',
  TotalsSource: 'Items <> 0 OR Unread <> 0',
  TotalsCategory: 'Items <> 0 OR Unread <> 0 OR Favorites <> 0',
  TotalsTag: 'Items <> 0 OR Unread <> 0 OR Favorites <> 0',
};

/**
 * Counts every running total again, replacing what was there. Run inside the caller's
 * transaction.
 * @param {any} db an open sqlite3 oo1 database
 */
export function rebuildTotals(db) {
  for (const [table, query] of Object.entries(RECOUNT)) db.exec(`DELETE FROM ${table}; INSERT INTO ${table} ${query};`);
}

/**
 * Every running total that differs from a full recount: empty when the triggers kept up.
 * @param {any} db
 * @returns {any[]}
 */
export function totalsMismatches(db) {
  const out = [];
  for (const [table, query] of Object.entries(RECOUNT)) {
    const stored = `SELECT * FROM ${table} WHERE ${NONZERO[/** @type {keyof typeof NONZERO} */ (table)]}`;
    for (const row of db.selectObjects(`SELECT 'stored' AS side, * FROM (${stored} EXCEPT ${query})
      UNION ALL SELECT 'counted', * FROM (${query} EXCEPT ${stored})`)) out.push({ table, ...row });
  }
  return out;
}
