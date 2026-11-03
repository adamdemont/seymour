// The running totals counted again from the items (docs/data-model.md, "Running totals"):
// what the triggers keep up to date one change at a time, worked out in one pass. The
// library worker recounts them after loading a snapshot, which leaves them out
// (docs/sync.md, "New devices"); the tests check the triggers against the same counts.
// Items in the Trash aren't counted.

/** One query per totals table, its rows named id, items, unread... */
export const RECOUNT = {
  TotalsFeed: `SELECT coalesce(FeedID, 0) AS id, count(*) AS items, sum(IsUnread) AS unread, sum(TrackersRemoved) AS trackers
    FROM Items WHERE NOT InTrash GROUP BY 1`,
  TotalsCategory: 'SELECT coalesce(CategoryID, 0) AS id, count(*) AS items, sum(IsUnread) AS unread FROM Items WHERE NOT InTrash GROUP BY 1',
  TotalsType: 'SELECT ItemType AS id, count(*) AS items, sum(IsUnread) AS unread FROM Items WHERE NOT InTrash GROUP BY 1',
  TotalsTag: `SELECT t.TagID AS id, count(*) AS items, sum(i.IsUnread) AS unread
    FROM ItemTags t JOIN Items i ON i.ID = t.ItemID WHERE NOT i.InTrash GROUP BY 1`,
  TotalsMonth: `SELECT strftime('%Y-%m', PublishedAt / 1000, 'unixepoch', 'localtime') AS id, count(*) AS items
    FROM Items WHERE NOT InTrash GROUP BY 1`,
  TotalsDay: `SELECT CAST(strftime('%s', PublishedAt / 1000, 'unixepoch', 'localtime') AS INTEGER) / 86400 AS id, count(*) AS items, sum(IsUnread) AS unread,
    sum(ReadAt IS NOT NULL) AS read, sum(FavoritedAt IS NOT NULL) AS favorites, sum(SavedAt IS NOT NULL) AS saved FROM Items WHERE NOT InTrash GROUP BY 1`,
  TotalsHour: `SELECT (CAST(strftime('%s', PublishedAt / 1000, 'unixepoch', 'localtime') AS INTEGER) / 3600 + 96) % 168 AS id, count(*) AS items FROM Items WHERE NOT InTrash GROUP BY 1`,
  TotalsAuthor: `SELECT coalesce(AuthorName, '') COLLATE NOCASE AS id, count(*) AS items FROM Items WHERE NOT InTrash GROUP BY 1`,
};

/**
 * Counts every running total again from the items, replacing what was there: about 0.6 s
 * at 100,000 items. Run inside the caller's transaction.
 * @param {any} db an open sqlite3 oo1 database
 */
export function rebuildTotals(db) {
  db.exec(`
    DELETE FROM TotalsFeed; DELETE FROM TotalsCategory; DELETE FROM TotalsType; DELETE FROM TotalsTag; DELETE FROM TotalsMonth;
    DELETE FROM TotalsDay; DELETE FROM TotalsHour; DELETE FROM TotalsAuthor;
    INSERT INTO TotalsFeed (FeedID, Items, Unread, TrackersRemoved) ${RECOUNT.TotalsFeed};
    INSERT INTO TotalsCategory (CategoryID, Items, Unread) ${RECOUNT.TotalsCategory};
    INSERT INTO TotalsType (ItemType, Items, Unread) ${RECOUNT.TotalsType};
    INSERT INTO TotalsTag (TagID, Items, Unread) ${RECOUNT.TotalsTag};
    INSERT INTO TotalsMonth (Month, Items) ${RECOUNT.TotalsMonth};
    INSERT INTO TotalsDay (Day, Items, Unread, Read, Favorites, Saved) ${RECOUNT.TotalsDay};
    INSERT INTO TotalsHour (WeekHour, Items) ${RECOUNT.TotalsHour};
    INSERT INTO TotalsAuthor (Author, Items) ${RECOUNT.TotalsAuthor};`);
}
