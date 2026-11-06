// The Alerts module's named queries (core/queries.js), for its work after each check
// (sweep.js), also used by Status pages (5.5) by name, for its incidents.

export default {
  // Alerts and incidents of a feed type that ended at or before a time: to mark read, or put in the Trash.
  'alerts.ended': {
    sql: `SELECT i.Key AS key, i.ReadAt AS readAt, i.EndTime AS endTime, i.FavoritedAt AS favoritedAt, i.SavedAt AS savedAt
      FROM Items i JOIN Feeds f ON f.ID = i.FeedID
      WHERE f.FeedType = ? AND i.ItemType = 'Alert' AND NOT i.InTrash AND i.EndTime IS NOT NULL AND i.EndTime <= ?`,
    tables: ['Items', 'Feeds'],
    shape: 'rows',
    bind: (/** @type {{ feedType: string, before: number }} */ { feedType, before }) => [feedType, before],
  },
  // Severe and extreme ones that arrived since a time, unread and not ended: for their notices.
  'alerts.arrived': {
    sql: `SELECT i.Key AS key, i.Name AS name, i.Severity AS severity, b.AreaText AS area, i.CreatedAt AS createdAt
      FROM Items i JOIN Feeds f ON f.ID = i.FeedID LEFT JOIN ItemBodies b ON b.ItemID = i.ID
      WHERE f.FeedType = ? AND i.ItemType = 'Alert' AND NOT i.InTrash AND i.CreatedAt > ? AND i.ReadAt IS NULL
        AND (i.EndTime IS NULL OR i.EndTime > ?) AND i.Severity IN ('Extreme', 'Severe')
      ORDER BY i.CreatedAt`,
    tables: ['Items', 'Feeds', 'ItemBodies'],
    shape: 'rows',
    bind: (/** @type {{ feedType: string, since: number, now: number }} */ { feedType, since, now }) => [feedType, since, now],
  },
  // Any that arrived since a time, unread and not ended, whatever their severity: a status page's new incidents.
  'alerts.arrivedAny': {
    sql: `SELECT i.Key AS key, i.Name AS name, b.AreaText AS area, i.CreatedAt AS createdAt
      FROM Items i JOIN Feeds f ON f.ID = i.FeedID LEFT JOIN ItemBodies b ON b.ItemID = i.ID
      WHERE f.FeedType = ? AND i.ItemType = 'Alert' AND NOT i.InTrash AND i.CreatedAt > ? AND i.ReadAt IS NULL
        AND (i.EndTime IS NULL OR i.EndTime > ?)
      ORDER BY i.CreatedAt`,
    tables: ['Items', 'Feeds', 'ItemBodies'],
    shape: 'rows',
    bind: (/** @type {{ feedType: string, since: number, now: number }} */ { feedType, since, now }) => [feedType, since, now],
  },
};
