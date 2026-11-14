// Reading the journal (added November 14): the timeline by day and "On this day" from
// past years. Writing goes through db/v2/store.js (addJournalEntry, writeAbout...).

/**
 * Entries newest day first, each with what it links to, from `before` (a day, exclusive)
 * back, a page at a time.
 * @param {any} db
 * @param {{ before?: string | null, limit?: number }} [o]
 */
export function journalTimeline(db, { before = null, limit = 30 } = {}) {
  const entries = db.selectObjects(`SELECT ID AS id, Key AS key, Title AS title, Body AS body, EntryDate AS date, Status AS status FROM JournalEntries
    WHERE TrashedAt IS NULL AND (?1 IS NULL OR EntryDate < ?1) ORDER BY EntryDate DESC, CreatedAt DESC LIMIT ?2`, [before, limit]);
  return entries.map((/** @type {any} */ e) => ({ ...e, links: linksOf(db, e.id) }));
}

/** What an entry links to, with each target's name where it's on this device. */
export function linksOf(/** @type {any} */ db, /** @type {number} */ entryId) {
  return db.selectObjects(`SELECT l.TargetTable AS kind, l.TargetKey AS key,
      CASE l.TargetTable
        WHEN 'Items' THEN (SELECT Title FROM Items WHERE Key = l.TargetKey)
        WHEN 'People' THEN (SELECT Name FROM People WHERE Key = l.TargetKey)
        WHEN 'Tasks' THEN (SELECT Title FROM Tasks WHERE Key = l.TargetKey)
        WHEN 'Projects' THEN (SELECT Name FROM Projects WHERE Key = l.TargetKey)
        WHEN 'Sources' THEN (SELECT Name FROM Sources WHERE Key = l.TargetKey) END AS name
    FROM JournalLinks l WHERE l.EntryID = ? AND l.LinkedAt IS NOT NULL ORDER BY l.CreatedAt`, [entryId]);
}

/**
 * "On this day": entries from the same month and day in earlier years, newest year first.
 * @param {any} db
 * @param {string} today YYYY-MM-DD in your time zone
 */
export function onThisDay(db, today) {
  return db.selectObjects(`SELECT ID AS id, Title AS title, EntryDate AS date, substr(Body, 1, 200) AS excerpt,
      CAST(substr(?1, 1, 4) AS INTEGER) - CAST(substr(EntryDate, 1, 4) AS INTEGER) AS yearsAgo
    FROM JournalEntries WHERE TrashedAt IS NULL AND substr(EntryDate, 6) = substr(?1, 6) AND EntryDate < ?1 ORDER BY EntryDate DESC`, [today]);
}
