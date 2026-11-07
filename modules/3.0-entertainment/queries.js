// The Entertainment module's named queries (core/queries.js), run by the library worker.

const ROW = `x.Key AS key, x.Name AS name, x.Creator AS creator, x.ReleaseDate AS released, x.ImageURL AS image, x.TitleKind AS kind,
  x.Status AS status, x.StatusAt AS statusAt, x.StartedAt AS startedAt, x.FinishedAt AS finishedAt, x.TimesFinished AS times,
  x.Rating AS rating, x.FavoritedAt AS favorite, x.CreatedAt AS createdAt, x.Source AS source, x.SourceID AS sourceId`;

/** @type {Record<string, any>} */
export default {
  // A section's titles (3.0.1), or one list's (3.0.3: a Titles.Status), newest change first,
  // each followed one with its next release from its feed (3.0.5) since the start of a day.
  'titles.section': {
    sql: `SELECT ${ROW}, c.Key AS categoryKey, x.FeedID IS NOT NULL AS following,
      (SELECT min(i.StartTime) FROM Items i WHERE x.FeedID IS NOT NULL AND i.FeedID = x.FeedID AND i.StartTime >= ? AND NOT i.InTrash) AS next
      FROM Titles x LEFT JOIN Categories c ON c.ID = x.CategoryID
      WHERE x.Section = ? AND x.TrashedAt IS NULL AND (? IS NULL OR x.Status = ?) ORDER BY coalesce(x.StatusAt, x.CreatedAt) DESC LIMIT 5000`,
    tables: ['Titles', 'Categories', 'Items'],
    shape: 'rows',
    bind: (/** @type {{ section: string, status?: string | null, from?: number }} */ { section, status = null, from = 0 }) => [from, section, status, status],
  },
  // A followed title's releases (3.0.5): the events in its feed, newest date first.
  'titles.releases': {
    sql: `SELECT i.Key AS key, i.Name AS name, i.StartTime AS start, i.IsAllDay AS allDay FROM Items i JOIN Feeds f ON f.ID = i.FeedID
      WHERE f.Key = ? AND i.StartTime IS NOT NULL AND NOT i.InTrash ORDER BY i.StartTime DESC LIMIT 20`,
    tables: ['Items', 'Feeds'],
    shape: 'rows',
    bind: (/** @type {{ feedKey: string }} */ { feedKey }) => [feedKey],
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
      x.Progress AS progress, x.Notes AS notes, x.TrashedAt AS trashedAt, c.Key AS categoryKey, f.Key AS feedKey, f.Status AS feedStatus
      FROM Titles x LEFT JOIN Categories c ON c.ID = x.CategoryID LEFT JOIN Feeds f ON f.ID = x.FeedID WHERE x.Key = ?`,
    tables: ['Titles', 'Categories', 'Feeds'],
    shape: 'row',
    bind: (/** @type {{ key: string }} */ { key }) => [key],
  },
  // The titles a section already has, by their id in each source, and a feed's by its
  // address: Find a title marks them (3.0.2).
  'titles.found': {
    sql: `SELECT x.Key AS key, x.Source AS source, x.SourceID AS sourceId, x.Status AS status, f.FeedURL AS feedUrl FROM Titles x LEFT JOIN Feeds f ON f.ID = x.FeedID
      WHERE x.Section = ? AND x.TrashedAt IS NULL AND x.Source IS NOT NULL`,
    tables: ['Titles', 'Feeds'],
    shape: 'rows',
    bind: (/** @type {{ section: string }} */ { section }) => [section],
  },
  // The feeds of a section's type you follow that have no title in it yet (3.5, 3.10).
  'titles.unmade': {
    sql: `SELECT f.Key AS key, f.Name AS name, f.Description AS description, f.ImageURL AS image, f.WebsiteURL AS site, f.CreatedAt AS createdAt FROM Feeds f
      WHERE f.FeedType = ? AND f.TrashedAt IS NULL AND f.Status <> 'Unsubscribed'
      AND NOT EXISTS (SELECT 1 FROM Titles x WHERE x.Source = 'Feed' AND x.SourceID = f.Key AND x.Section = ?)`,
    tables: ['Feeds', 'Titles'],
    shape: 'rows',
    bind: (/** @type {{ feedType: string, section: string }} */ { feedType, section }) => [feedType, section],
  },
  // Whether a title's key was deleted for good (db/keys.js): adding it again moves to the next key.
  'titles.deleted': {
    sql: `SELECT count(*) FROM SyncClock WHERE TableName = 'Titles' AND Key = ? AND Field = '~'`,
    tables: ['SyncClock'],
    shape: 'value',
    bind: (/** @type {{ key: string }} */ { key }) => [key],
  },
};
