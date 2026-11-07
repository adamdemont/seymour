// The Entertainment module's named queries (core/queries.js), run by the library worker.

const ROW = `x.Key AS key, x.Name AS name, x.Creator AS creator, x.ReleaseDate AS released, x.ImageURL AS image, x.TitleKind AS kind,
  x.Status AS status, x.StatusAt AS statusAt, x.StartedAt AS startedAt, x.FinishedAt AS finishedAt, x.TimesFinished AS times,
  x.Rating AS rating, x.FavoritedAt AS favorite, x.CreatedAt AS createdAt, x.Source AS source, x.SourceID AS sourceId`;

/** @type {Record<string, any>} */
export default {
  // A section's titles (3.0.1), or one list's (3.0.3: a Titles.Status), newest change first.
  'titles.section': {
    sql: `SELECT ${ROW}, c.Key AS categoryKey FROM Titles x LEFT JOIN Categories c ON c.ID = x.CategoryID
      WHERE x.Section = ? AND x.TrashedAt IS NULL AND (? IS NULL OR x.Status = ?) ORDER BY coalesce(x.StatusAt, x.CreatedAt) DESC LIMIT 5000`,
    tables: ['Titles', 'Categories'],
    shape: 'rows',
    bind: (/** @type {{ section: string, status?: string | null }} */ { section, status = null }) => [section, status, status],
  },
  // How many titles each section's lists hold, for the sidebar.
  'titles.counts': {
    sql: `SELECT Section AS section, coalesce(Status, '') AS status, count(*) AS n FROM Titles WHERE TrashedAt IS NULL GROUP BY Section, Status`,
    tables: ['Titles'],
    shape: 'rows',
    bind: () => [],
  },
  // One title, everything about it: its page (3.0.2 to 3.0.4).
  'titles.one': {
    sql: `SELECT ${ROW}, x.Section AS section, x.Description AS description, x.ExternalIDs AS externalIds, x.Details AS details, x.RefreshedAt AS refreshedAt,
      x.Progress AS progress, x.Notes AS notes, x.TrashedAt AS trashedAt, c.Key AS categoryKey, f.Key AS feedKey
      FROM Titles x LEFT JOIN Categories c ON c.ID = x.CategoryID LEFT JOIN Feeds f ON f.ID = x.FeedID WHERE x.Key = ?`,
    tables: ['Titles', 'Categories', 'Feeds'],
    shape: 'row',
    bind: (/** @type {{ key: string }} */ { key }) => [key],
  },
  // The titles a section already has, by their id in each source: Find a title marks them (3.0.2).
  'titles.found': {
    sql: `SELECT Key AS key, Source AS source, SourceID AS sourceId, Status AS status FROM Titles WHERE Section = ? AND TrashedAt IS NULL AND Source IS NOT NULL`,
    tables: ['Titles'],
    shape: 'rows',
    bind: (/** @type {{ section: string }} */ { section }) => [section],
  },
  // Whether a title's key was deleted for good (db/keys.js): adding it again moves to the next key.
  'titles.deleted': {
    sql: `SELECT count(*) FROM SyncClock WHERE TableName = 'Titles' AND Key = ? AND Field = '~'`,
    tables: ['SyncClock'],
    shape: 'value',
    bind: (/** @type {{ key: string }} */ { key }) => [key],
  },
};
