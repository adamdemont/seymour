// Named queries (docs/architecture.md, "Data comes from named queries"): a screen asks for
// a query by name with its values, never with SQL of its own. The library worker holds
// the SQL, prepared once; the page re-runs a query it shows whenever one of the tables it
// reads changes. Modules add their own under their number (core/modules.js).
//
// Each query: sql, the tables it reads (for re-running), bind(params) → the bound values,
// and shape: 'rows' (objects), 'row' (one object or null) or 'value'.
// Keys travel to the page, never this device's IDs, so a page can name a row to another
// device's library too (docs/data-model.md, Keys).

const PAGE = 200;

/** What every Items list row carries. */
const ITEM_ROW = `i.Key AS key, i.Name AS name, i.ItemType AS type, i.AuthorName AS author, i.PublishedAt AS publishedAt,
  i.IsUnread AS unread, i.IsRead AS read, i.IsFavorite AS favorite, i.IsSaved AS saved, i.PlaybackPosition AS position,
  i.DurationSeconds AS duration, i.WordCount AS words, i.TrackersRemoved AS trackers, i.Mark AS mark, i.FiledBy AS filedBy,
  f.Key AS feedKey, f.Name AS feedName, f.FeedType AS feedType, c.Key AS categoryKey, c.Name AS categoryName, c.Color AS categoryColor,
  b.ImageURL AS imageUrl, substr(coalesce(b.Summary, b.Content), 1, 600) AS snippet, i.StoryHash AS storyHash, b.ItemURL AS url`;
const ITEM_JOINS = 'LEFT JOIN Feeds f ON f.ID = i.FeedID LEFT JOIN Categories c ON c.ID = i.CategoryID LEFT JOIN ItemBodies b ON b.ItemID = i.ID';
const ITEM_FROM = `FROM Items i ${ITEM_JOINS}`;

// A list that has to sort (a tag, a category branch, search, the filter panel) sorts the
// items' IDs and sort keys first and fetches the row's columns for the page it keeps.
// Building every candidate's full row before sorting made a filtered list at 100,000
// items take 130 ms here; this way it takes a few (npm run measure:queries).
//   inner: SELECT i.ID AS id, <keys as k1, k2> ... ORDER BY ... LIMIT ? OFFSET ?
//   order: the same order over page.k1, page.k2
const paged = (/** @type {string} */ inner, /** @type {string} */ order, with_ = '') =>
  `${with_ ? `${with_}, ` : 'WITH '}page AS (${inner}) SELECT ${ITEM_ROW} FROM page JOIN Items i ON i.ID = page.id ${ITEM_JOINS} ORDER BY ${order}`;

// A category and everything under it (0.5.8), for the lists, the filter panel and the
// Dashboard: the IDs of the category, its subcategories and their topics.
const UNDER = `WITH RECURSIVE under(ID) AS (SELECT ID FROM Categories WHERE Key = ? UNION ALL SELECT c2.ID FROM Categories c2 JOIN under u ON c2.ParentID = u.ID)`;

/**
 * The seven sort orders (0.7.10), each served by an index (db/schema.sql).
 * @type {Record<string, { by: string, keys: string, order: string, from?: string }>}
 */
export const SORTS = {
  newest: { by: 'i.PublishedAt DESC', keys: 'i.PublishedAt AS k1', order: 'page.k1 DESC' },
  oldest: { by: 'i.PublishedAt ASC', keys: 'i.PublishedAt AS k1', order: 'page.k1 ASC' },
  title: { by: 'i.Name COLLATE NOCASE ASC, i.PublishedAt DESC', keys: 'i.Name AS k1, i.PublishedAt AS k2', order: 'page.k1 COLLATE NOCASE ASC, page.k2 DESC' },
  author: { by: 'i.AuthorName COLLATE NOCASE ASC, i.PublishedAt DESC', keys: 'i.AuthorName AS k1, i.PublishedAt AS k2', order: 'page.k1 COLLATE NOCASE ASC, page.k2 DESC' },
  longest: { by: 'i.WordCount DESC, i.PublishedAt DESC', keys: 'i.WordCount AS k1, i.PublishedAt AS k2', order: 'page.k1 DESC, page.k2 DESC' },
  shortest: { by: 'i.WordCount ASC, i.PublishedAt DESC', keys: 'i.WordCount AS k1, i.PublishedAt AS k2', order: 'page.k1 ASC, page.k2 DESC' },
  // By feed name: the feeds in name order, each feed's items newest first, so the scan
  // never sorts (FeedsName, then ItemsFeed).
  feed: { by: 'fs.Name COLLATE NOCASE ASC, i.PublishedAt DESC', keys: 'fs.Name AS k1, i.PublishedAt AS k2', order: 'page.k1 COLLATE NOCASE ASC, page.k2 DESC', from: 'Feeds fs CROSS JOIN Items i ON i.FeedID = fs.ID' }, // CROSS JOIN keeps feeds as the outer loop whatever the statistics say
};

/**
 * The filter panel's query (0.5.14): only the filters that are set, so each can use its
 * index, in the order and with the binds the SQL needs.
 * @param {Record<string, any>} p
 */
function filtered(p) {
  const sort = SORTS[p.sort] ?? SORTS.newest;
  /** @type {string[]} */ const where = ['NOT i.InTrash'];
  /** @type {unknown[]} */ const bind = [];
  let with_ = '';
  if (p.categoryKey) { with_ = UNDER; bind.push(p.categoryKey); where.push('i.CategoryID IN (SELECT ID FROM under)'); }
  if (p.feedKey) { where.push('i.FeedID = (SELECT ID FROM Feeds WHERE Key = ?)'); bind.push(p.feedKey); }
  if (p.tagKey) { where.push('i.ID IN (SELECT ItemID FROM ItemTags WHERE TagID = (SELECT ID FROM Tags WHERE Key = ?))'); bind.push(p.tagKey); }
  if (p.type) { where.push('i.ItemType = ?'); bind.push(p.type); }
  if (p.unread) where.push('i.IsUnread');
  if (p.favorites) where.push('i.FavoritedAt IS NOT NULL');
  if (p.saved) where.push('i.SavedAt IS NOT NULL');
  if (p.notes) where.push('i.ID IN (SELECT ItemID FROM ItemBodies WHERE Notes IS NOT NULL)');
  if (p.from != null) { where.push('i.PublishedAt >= ?'); bind.push(p.from); }
  if (p.until != null) { where.push('i.PublishedAt < ?'); bind.push(p.until); }
  if (p.author) { where.push("i.AuthorName LIKE ? ESCAPE '\\'"); bind.push(`%${String(p.author).replace(/[\\%_]/g, (c) => `\\${c}`)}%`); }
  const limit = p.limit ?? PAGE;
  bind.push(limit, (p.page ?? 0) * limit);
  const inner = `SELECT i.ID AS id, ${sort.keys} FROM ${sort.from ?? 'Items i'} WHERE ${where.join(' AND ')} ORDER BY ${sort.by} LIMIT ? OFFSET ?`;
  return { sql: paged(inner, sort.order, with_), bind };
}

/** The quick views (0.7.5) as WHERE clauses over Items, each backed by an index. */
export const VIEWS = {
  unread: 'i.IsUnread',
  all: 'NOT i.InTrash',
  today: "NOT i.InTrash AND i.PublishedAt >= (CAST(unixepoch('now', 'start of day', 'localtime', 'utc') AS INTEGER) * 1000)",
  favorites: 'i.FavoritedAt IS NOT NULL AND NOT i.InTrash',
  saved: 'i.SavedAt IS NOT NULL AND NOT i.InTrash',
  halfFinished: 'i.PlaybackPosition > 0 AND NOT i.InTrash',
  uncategorized: 'i.CategoryID IS NULL AND NOT i.InTrash',
};

// The Dashboard's shared range and category: items published since `from`, in the
// category and everything under it when one is given.
const DASH_WITH = `WITH RECURSIVE under(ID) AS (SELECT ID FROM Categories WHERE Key = ? UNION ALL SELECT c2.ID FROM Categories c2 JOIN under u ON c2.ParentID = u.ID)`;
const DASH_WHERE = `NOT i.InTrash AND i.PublishedAt >= ? AND (? IS NULL OR i.CategoryID IN (SELECT ID FROM under))`;

/** @type {Record<string, { sql: string | ((p: any) => string), tables: string[], shape: 'rows' | 'row' | 'value', bind: (p: any) => any[] }>} */
export const QUERIES = {
  // The sidebar's counts: unread and items for each quick view, feed, category, type and tag.
  'totals.sidebar': {
    sql: `SELECT 'unread' AS kind, '' AS key, coalesce(sum(Unread), 0) AS unread, coalesce(sum(Items), 0) AS items FROM TotalsFeed
      UNION ALL SELECT 'type', ItemType, Unread, Items FROM TotalsType
      UNION ALL SELECT 'feed', f.Key, t.Unread, t.Items FROM TotalsFeed t JOIN Feeds f ON f.ID = t.FeedID
      UNION ALL SELECT 'category', c.Key, t.Unread, t.Items FROM TotalsCategory t JOIN Categories c ON c.ID = t.CategoryID
      UNION ALL SELECT 'tag', g.Key, t.Unread, t.Items FROM TotalsTag t JOIN Tags g ON g.ID = t.TagID
      UNION ALL SELECT 'favorites', '', 0, count(*) FROM Items i WHERE i.FavoritedAt IS NOT NULL AND NOT i.InTrash
      UNION ALL SELECT 'saved', '', 0, count(*) FROM Items i WHERE i.SavedAt IS NOT NULL AND NOT i.InTrash
      UNION ALL SELECT 'halfFinished', '', 0, count(*) FROM Items i WHERE i.PlaybackPosition > 0 AND NOT i.InTrash
      UNION ALL SELECT 'trash', '', 0, count(*) FROM Items i WHERE i.TrashedAt IS NOT NULL`, // through ItemsTrash: InTrash has no index, so counting it read every item
    tables: ['Items', 'Feeds', 'Categories', 'Tags', 'TotalsFeed', 'TotalsType', 'TotalsCategory', 'TotalsTag'],
    shape: 'rows',
    bind: () => [],
  },
  // A page of a quick view, newest first.
  'items.view': {
    // The view's own statement, so its index delivers the rows in order and the scan stops
    // at the page's end (one statement for all seven made every list build and sort its
    // rows: 21 ms instead of 5 here at 100,000 items).
    sql: ({ view = 'unread' }) => `SELECT ${ITEM_ROW} ${ITEM_FROM} WHERE ${VIEWS[/** @type {keyof typeof VIEWS} */ (view)] ?? VIEWS.unread} ORDER BY i.PublishedAt DESC LIMIT ? OFFSET ?`,
    tables: ['Items', 'ItemBodies', 'Feeds', 'Categories'],
    shape: 'rows',
    bind: ({ page = 0, limit = PAGE }) => [limit, page * limit],
  },
  // A feed's items, newest first; unreadOnly narrows it.
  'items.feed': {
    sql: `SELECT ${ITEM_ROW} ${ITEM_FROM} WHERE i.FeedID = (SELECT ID FROM Feeds WHERE Key = ?) AND NOT i.InTrash AND (? = 0 OR i.IsUnread) ORDER BY i.PublishedAt DESC LIMIT ? OFFSET ?`,
    tables: ['Items', 'ItemBodies', 'Feeds', 'Categories'],
    shape: 'rows',
    bind: ({ feedKey, unreadOnly = false, page = 0, limit = PAGE }) => [feedKey, unreadOnly ? 1 : 0, limit, page * limit],
  },
  // A category's items, with everything filed under it (0.5.8): a subcategory's page
  // shows its topics' items too.
  'items.category': {
    sql: paged(`SELECT i.ID AS id, i.PublishedAt AS k1 FROM Items i WHERE i.CategoryID IN (SELECT ID FROM under) AND NOT i.InTrash AND (? = 0 OR i.IsUnread) ORDER BY i.PublishedAt DESC LIMIT ? OFFSET ?`, 'page.k1 DESC', UNDER),
    tables: ['Items', 'ItemBodies', 'Feeds', 'Categories'],
    shape: 'rows',
    bind: ({ categoryKey, unreadOnly = false, page = 0, limit = PAGE }) => [categoryKey, unreadOnly ? 1 : 0, limit, page * limit],
  },
  // A type's items (the sidebar's Types).
  'items.type': {
    sql: `SELECT ${ITEM_ROW} ${ITEM_FROM} WHERE i.ItemType = ? AND NOT i.InTrash AND (? = 0 OR i.IsUnread) ORDER BY i.PublishedAt DESC LIMIT ? OFFSET ?`,
    tables: ['Items', 'ItemBodies', 'Feeds', 'Categories'],
    shape: 'rows',
    bind: ({ type, unreadOnly = false, page = 0, limit = PAGE }) => [type, unreadOnly ? 1 : 0, limit, page * limit],
  },
  // A tag's items.
  'items.tag': {
    sql: paged(`SELECT i.ID AS id, i.PublishedAt AS k1 FROM ItemTags it JOIN Items i ON i.ID = it.ItemID WHERE it.TagID = (SELECT ID FROM Tags WHERE Key = ?) AND NOT i.InTrash AND (? = 0 OR i.IsUnread) ORDER BY i.PublishedAt DESC LIMIT ? OFFSET ?`, 'page.k1 DESC'),
    tables: ['Items', 'ItemBodies', 'Feeds', 'Categories', 'ItemTags', 'Tags'],
    shape: 'rows',
    bind: ({ tagKey, unreadOnly = false, page = 0, limit = PAGE }) => [tagKey, unreadOnly ? 1 : 0, limit, page * limit],
  },
  // The tags on one item, by key.
  'item.tags': {
    sql: `SELECT g.Key AS key FROM ItemTags it JOIN Items i ON i.ID = it.ItemID JOIN Tags g ON g.ID = it.TagID WHERE i.Key = ? AND g.TrashedAt IS NULL`,
    tables: ['ItemTags', 'Items', 'Tags'],
    shape: 'rows',
    bind: ({ key }) => [key],
  },
  // One item with its body, for the reader.
  'items.one': {
    sql: `SELECT ${ITEM_ROW}, b.ExternalID AS externalId, b.Summary AS summary, b.Content AS content, b.FullContent AS fullContent,
      b.Media AS media, b.MediaURL AS mediaUrl, b.MediaType AS mediaType, b.MediaBytes AS mediaBytes, b.Notes AS notes,
      b.Details AS details, b.Version AS version, b.LocationText AS location, b.CommentsURL AS commentsUrl, f.WebsiteURL AS feedSite, f.FullText AS feedFullText
      ${ITEM_FROM} WHERE i.Key = ?`,
    tables: ['Items', 'ItemBodies', 'Feeds', 'Categories'],
    shape: 'row',
    bind: ({ key }) => [key],
  },
  // Every feed with its counts and health, for the Feeds screen and the sidebar.
  'feeds.list': {
    sql: `SELECT f.Key AS key, f.Name AS name, f.FeedType AS type, f.TypeSource AS typeSource, f.TypeReason AS typeReason, f.FeedURL AS url,
      f.WebsiteURL AS site, f.ImageURL AS imageUrl, f.Status AS status, f.IsFavorite AS favorite, f.LastFetchedAt AS lastFetchedAt,
      f.LastSuccessAt AS lastSuccessAt, f.ErrorCount AS errors, f.NextFetchAt AS nextFetchAt, f.TrashedAt AS trashedAt,
      c.Key AS categoryKey, c.Name AS categoryName, coalesce(t.Items, 0) AS items, coalesce(t.Unread, 0) AS unread,
      (SELECT max(PublishedAt) FROM Items i WHERE i.FeedID = f.ID AND NOT i.InTrash) AS newestAt
      FROM Feeds f LEFT JOIN Categories c ON c.ID = f.CategoryID LEFT JOIN TotalsFeed t ON t.FeedID = f.ID
      WHERE f.TrashedAt IS NULL ORDER BY f.Name COLLATE NOCASE`,
    tables: ['Feeds', 'Categories', 'TotalsFeed', 'Items'],
    shape: 'rows',
    bind: () => [],
  },
  'feeds.one': {
    sql: `SELECT f.Key AS key, f.Name AS name, f.Description AS description, f.FeedType AS type, f.TypeSource AS typeSource, f.TypeReason AS typeReason,
      f.FeedURL AS url, f.FeedFormat AS format, f.WebsiteURL AS site, f.ImageURL AS imageUrl, f.Status AS status, f.IsFavorite AS favorite, f.Notes AS notes,
      f.FullText AS fullText, f.CheckEveryMinutes AS checkEvery, f.SendNotices AS sendNotices, f.PreviousFeedURLs AS previousUrls, f.LastFetchedAt AS lastFetchedAt, f.LastSuccessAt AS lastSuccessAt,
      f.ErrorCount AS errors, f.NextFetchAt AS nextFetchAt, f.KeepOffline AS keepOffline, f.CreatedAt AS createdAt,
      c.Key AS categoryKey, c.Name AS categoryName, coalesce(t.Items, 0) AS items, coalesce(t.Unread, 0) AS unread, coalesce(t.TrackersRemoved, 0) AS trackers
      FROM Feeds f LEFT JOIN Categories c ON c.ID = f.CategoryID LEFT JOIN TotalsFeed t ON t.FeedID = f.ID WHERE f.Key = ?`,
    tables: ['Feeds', 'Categories', 'TotalsFeed'],
    shape: 'row',
    bind: ({ key }) => [key],
  },
  // Is this address already followed? By the feed's address, as given or previously.
  'feeds.byUrl': {
    sql: `SELECT Key AS key, Name AS name, Status AS status, TrashedAt AS trashedAt FROM Feeds WHERE FeedURL = ? OR (PreviousFeedURLs IS NOT NULL AND EXISTS (SELECT 1 FROM json_each(PreviousFeedURLs) WHERE value = ?))`,
    tables: ['Feeds'],
    shape: 'row',
    bind: ({ url }) => [url, url],
  },
  // The categories as a tree the page assembles, in your order.
  'categories.all': {
    sql: `SELECT c.Key AS key, c.Name AS name, c.CategoryLevel AS level, c.Color AS color, c.Position AS position, p.Key AS parentKey, c.IsDefault AS isDefault,
      coalesce(t.Items, 0) AS items, coalesce(t.Unread, 0) AS unread
      FROM Categories c LEFT JOIN Categories p ON p.ID = c.ParentID LEFT JOIN TotalsCategory t ON t.CategoryID = c.ID
      WHERE c.TrashedAt IS NULL ORDER BY c.Position, c.Name COLLATE NOCASE`,
    tables: ['Categories', 'TotalsCategory'],
    shape: 'rows',
    bind: () => [],
  },
  'tags.all': {
    sql: `SELECT g.Key AS key, g.Name AS name, g.Color AS color, g.Position AS position, coalesce(t.Items, 0) AS items, coalesce(t.Unread, 0) AS unread
      FROM Tags g LEFT JOIN TotalsTag t ON t.TagID = g.ID WHERE g.TrashedAt IS NULL ORDER BY g.Position, g.Name COLLATE NOCASE`,
    tables: ['Tags', 'TotalsTag'],
    shape: 'rows',
    bind: () => [],
  },
  // Every setting you've changed, library-wide and this device's.
  'settings.all': {
    sql: `SELECT SettingKey AS key, SettingValue AS value, 0 AS device FROM Settings UNION ALL SELECT SettingKey, SettingValue, 1 FROM DeviceSettings`,
    tables: ['Settings', 'DeviceSettings'],
    shape: 'rows',
    bind: () => [],
  },
  // The problems that need attention, newest first (docs/logs.md).
  // The feeds a check should fetch (0.4.10): active, not in the Trash, due now or never
  // fetched; all of them for Check now. The checker runs them in this order.
  'feeds.due': {
    sql: `SELECT f.ID AS id, f.Key AS key, f.Name AS name, f.FeedURL AS url, f.FeedType AS type, f.HttpETag AS etag, f.HttpLastModified AS modified,
      f.ErrorCount AS errors, f.CheckEveryMinutes AS checkEvery, f.ForgiveDeletesBefore AS forgive, f.LastFetchedAt AS lastFetchedAt, c.Key AS categoryKey
      FROM Feeds f LEFT JOIN Categories c ON c.ID = f.CategoryID WHERE f.Status = 'Active' AND f.TrashedAt IS NULL AND (? OR f.NextFetchAt IS NULL OR f.NextFetchAt <= ?) ORDER BY coalesce(f.NextFetchAt, 0)`,
    tables: ['Feeds', 'Categories'],
    shape: 'rows',
    bind: ({ all = false, now = Date.now() }) => [all ? 1 : 0, now],
  },
  // The ids a feed's items had in the feed, so a check processes only new ones (0.4.10).
  'items.externalIds': {
    sql: `SELECT b.ExternalID AS externalId FROM Items i JOIN ItemBodies b ON b.ItemID = i.ID WHERE i.FeedID = ?`,
    tables: ['Items', 'ItemBodies'],
    shape: 'rows',
    bind: ({ feedId }) => [feedId],
  },
  // The filter panel (0.5.14): every filter optional, combined with AND; a sort order
  // (0.7.10) that the indexes serve. Filters name feeds, categories and tags by key.
  'items.filtered': {
    sql: (p) => filtered(p).sql,
    tables: ['Items', 'ItemBodies', 'Feeds', 'Categories', 'ItemTags', 'Tags'],
    shape: 'rows',
    bind: (p) => filtered(p).bind,
  },
  // Housekeeping (0.1, storage): what a cleanup would delete, by key.
  'housekeeping.oldItems': {
    sql: `SELECT Key AS key FROM Items WHERE NOT InTrash AND PublishedAt < ? AND FavoritedAt IS NULL AND SavedAt IS NULL AND ID NOT IN (SELECT ItemID FROM OfflineItems) LIMIT 5000`,
    tables: ['Items', 'OfflineItems'],
    shape: 'rows',
    bind: ({ before }) => [before],
  },
  'housekeeping.trashDue': {
    sql: `SELECT 'Items' AS t, Key AS key FROM Items WHERE TrashedAt IS NOT NULL AND TrashedAt < ?
      UNION ALL SELECT 'Feeds', Key FROM Feeds WHERE TrashedAt IS NOT NULL AND TrashedAt < ?
      UNION ALL SELECT 'Categories', Key FROM Categories WHERE TrashedAt IS NOT NULL AND TrashedAt < ?
      UNION ALL SELECT 'Tags', Key FROM Tags WHERE TrashedAt IS NOT NULL AND TrashedAt < ?
      UNION ALL SELECT 'Rules', Key FROM Rules WHERE TrashedAt IS NOT NULL AND TrashedAt < ?`,
    tables: ['Items', 'Feeds', 'Categories', 'Tags', 'Rules'],
    shape: 'rows',
    bind: ({ before }) => [before, before, before, before, before],
  },
  // The Storage screen (0.3.7): what the library holds, by count.
  'storage.counts': {
    sql: `SELECT (SELECT count(*) FROM Items) AS items, (SELECT count(*) FROM ItemBodies WHERE FullContent IS NOT NULL) AS fullArticles,
      (SELECT count(*) FROM Items WHERE TrashedAt IS NOT NULL) AS trashed, (SELECT count(*) FROM Logs) AS logs, (SELECT count(*) FROM Requests) AS requests,
      (SELECT count(*) FROM SyncOutbox) AS outbox, (SELECT page_count * page_size FROM pragma_page_count(), pragma_page_size()) AS bytes`,
    tables: ['Items', 'ItemBodies', 'Logs', 'Requests', 'SyncOutbox'],
    shape: 'row',
    bind: () => [],
  },
  // The Dashboard (0.9): every widget shares the time range and the category (0.9.2).
  'dashboard.summary': {
    sql: `SELECT (SELECT count(*) FROM Items WHERE NOT InTrash AND CreatedAt >= ?) AS newToday, (SELECT coalesce(sum(Unread), 0) FROM TotalsFeed) AS unread,
      (SELECT count(*) FROM Problems WHERE ResolvedAt IS NULL AND DismissedAt IS NULL) AS problems, (SELECT count(*) FROM Feeds WHERE TrashedAt IS NULL AND Status = 'Active' AND ErrorCount > 0) AS failing`,
    tables: ['Items', 'TotalsFeed', 'Problems', 'Feeds'],
    shape: 'row',
    bind: ({ since }) => [since],
  },
  'dashboard.activity': {
    sql: `${DASH_WITH} SELECT date(i.PublishedAt / 1000, 'unixepoch', 'localtime') AS day, count(*) AS published, sum(i.ReadAt IS NOT NULL) AS read
      FROM Items i WHERE ${DASH_WHERE} GROUP BY day ORDER BY day`,
    tables: ['Items', 'Categories'],
    shape: 'rows',
    bind: ({ from = 0, categoryKey = null }) => [categoryKey ?? '', from, categoryKey],
  },
  'dashboard.byCategory': {
    sql: `${DASH_WITH} SELECT coalesce(c.Key, '') AS key, coalesce(c.Name, '') AS name, c.Color AS color, count(*) AS items, sum(i.IsUnread) AS unread
      FROM Items i LEFT JOIN Categories c ON c.ID = i.CategoryID WHERE ${DASH_WHERE} GROUP BY c.ID ORDER BY items DESC LIMIT 12`,
    tables: ['Items', 'Categories'],
    shape: 'rows',
    bind: ({ from = 0, categoryKey = null }) => [categoryKey ?? '', from, categoryKey],
  },
  'dashboard.byFeed': {
    sql: `${DASH_WITH} SELECT f.Key AS key, f.Name AS name, f.FeedType AS type, count(*) AS items, sum(i.IsUnread) AS unread
      FROM Items i JOIN Feeds f ON f.ID = i.FeedID WHERE ${DASH_WHERE} GROUP BY f.ID ORDER BY items DESC LIMIT 10`,
    tables: ['Items', 'Feeds', 'Categories'],
    shape: 'rows',
    bind: ({ from = 0, categoryKey = null }) => [categoryKey ?? '', from, categoryKey],
  },
  'dashboard.byType': {
    sql: `${DASH_WITH} SELECT i.ItemType AS type, count(*) AS items, sum(i.IsUnread) AS unread FROM Items i WHERE ${DASH_WHERE} GROUP BY i.ItemType ORDER BY items DESC`,
    tables: ['Items', 'Categories'],
    shape: 'rows',
    bind: ({ from = 0, categoryKey = null }) => [categoryKey ?? '', from, categoryKey],
  },
  'dashboard.heatmap': {
    sql: `${DASH_WITH} SELECT CAST(strftime('%w', i.PublishedAt / 1000, 'unixepoch', 'localtime') AS INTEGER) AS weekday, CAST(strftime('%H', i.PublishedAt / 1000, 'unixepoch', 'localtime') AS INTEGER) AS hour, count(*) AS items
      FROM Items i WHERE ${DASH_WHERE} GROUP BY weekday, hour`,
    tables: ['Items', 'Categories'],
    shape: 'rows',
    bind: ({ from = 0, categoryKey = null }) => [categoryKey ?? '', from, categoryKey],
  },
  'dashboard.authors': {
    sql: `${DASH_WITH} SELECT i.AuthorName AS author, count(*) AS items FROM Items i WHERE ${DASH_WHERE} AND i.AuthorName IS NOT NULL AND i.AuthorName <> '' GROUP BY i.AuthorName ORDER BY items DESC LIMIT 10`,
    tables: ['Items', 'Categories'],
    shape: 'rows',
    bind: ({ from = 0, categoryKey = null }) => [categoryKey ?? '', from, categoryKey],
  },
  'dashboard.progress': {
    sql: `${DASH_WITH} SELECT count(*) AS items, sum(i.ReadAt IS NOT NULL) AS read, sum(i.FavoritedAt IS NOT NULL) AS favorites, sum(i.SavedAt IS NOT NULL) AS saved FROM Items i WHERE ${DASH_WHERE}`,
    tables: ['Items', 'Categories'],
    shape: 'row',
    bind: ({ from = 0, categoryKey = null }) => [categoryKey ?? '', from, categoryKey],
  },
  'dashboard.favorites': {
    sql: `SELECT ${ITEM_ROW} ${ITEM_FROM} WHERE i.FavoritedAt IS NOT NULL AND NOT i.InTrash ORDER BY i.FavoritedAt DESC LIMIT 8`,
    tables: ['Items', 'ItemBodies', 'Feeds', 'Categories'],
    shape: 'rows',
    bind: () => [],
  },
  // Your own charts (0.9.4): a measure by a grouping, drawn as the definition says.
  'dashboard.charts': {
    sql: `SELECT Key AS key, Name AS name, Definition AS definition, Position AS position, IsVisible AS visible FROM DashboardWidgets WHERE WidgetType = 'chart' ORDER BY Position, Name COLLATE NOCASE`,
    tables: ['DashboardWidgets'],
    shape: 'rows',
    bind: () => [],
  },
  'dashboard.chart': {
    // measure: items | unread | read | favorites; grouping: category | feed | type | author | month | weekday
    sql: `${DASH_WITH} SELECT
        CASE ? WHEN 'category' THEN coalesce(c.Name, '') WHEN 'feed' THEN coalesce(f.Name, '') WHEN 'type' THEN i.ItemType WHEN 'author' THEN coalesce(i.AuthorName, '')
          WHEN 'month' THEN strftime('%Y-%m', i.PublishedAt / 1000, 'unixepoch', 'localtime') ELSE strftime('%w', i.PublishedAt / 1000, 'unixepoch', 'localtime') END AS label,
        CASE ? WHEN 'unread' THEN sum(i.IsUnread) WHEN 'read' THEN sum(i.ReadAt IS NOT NULL) WHEN 'favorites' THEN sum(i.FavoritedAt IS NOT NULL) ELSE count(*) END AS value
      FROM Items i LEFT JOIN Feeds f ON f.ID = i.FeedID LEFT JOIN Categories c ON c.ID = i.CategoryID WHERE ${DASH_WHERE} GROUP BY label ORDER BY CASE WHEN ? IN ('month', 'weekday') THEN label END, value DESC LIMIT 24`,
    tables: ['Items', 'Feeds', 'Categories'],
    shape: 'rows',
    bind: ({ grouping = 'category', measure = 'items', from = 0, categoryKey = null }) => [categoryKey ?? '', grouping, measure, from, categoryKey, grouping],
  },
  // Saved searches (0.5.15): the filters, by key, in your order.
  'searches.all': {
    sql: `SELECT Key AS key, Name AS name, Filters AS filters, Position AS position FROM SavedSearches ORDER BY Position, Name COLLATE NOCASE`,
    tables: ['SavedSearches'],
    shape: 'rows',
    bind: () => [],
  },
  // Full-text search (0.6.1): the query is already in FTS5's syntax (core/search.js).
  'items.search': {
    // Newest first, like every other list (docs/data-model.md, "Search"): ranking by best
    // match scores every match before the first row comes back (1.1 s for a common word
    // here at 100,000 items, against 61 ms for newest first).
    // The items are walked newest first and each checked against the matches, so the walk
    // stops at the page's end: sorting every match instead took a word in nearly every
    // item from 62 ms to 101 ms here, and was slower for every search but the rarest.
    sql: paged(`SELECT i.ID AS id, i.PublishedAt AS k1 FROM Items i INDEXED BY ItemsPublished WHERE NOT i.InTrash AND +i.ID IN (SELECT rowid FROM ItemSearch WHERE ItemSearch MATCH ?) ORDER BY i.PublishedAt DESC LIMIT ? OFFSET ?`, 'page.k1 DESC'),
    tables: ['Items', 'ItemBodies', 'Feeds', 'Categories'],
    shape: 'rows',
    bind: ({ match, page = 0, limit = PAGE }) => [match, limit, page * limit],
  },
  // The Trash (0.1.1): what's in it, by kind, newest first.
  'trash.items': {
    sql: `SELECT ${ITEM_ROW}, i.TrashedAt AS trashedAt, i.TrashedWith AS trashedWith, i.FeedTrashed AS feedTrashed ${ITEM_FROM} WHERE i.TrashedAt IS NOT NULL ORDER BY i.TrashedAt DESC LIMIT ? OFFSET ?`,
    tables: ['Items', 'ItemBodies', 'Feeds', 'Categories'],
    shape: 'rows',
    bind: ({ page = 0, limit = PAGE }) => [limit, page * limit],
  },
  'trash.feeds': {
    sql: `SELECT f.Key AS key, f.Name AS name, f.FeedType AS type, f.TrashedAt AS trashedAt, f.TrashedWith AS trashedWith, coalesce(t.Items, 0) AS items FROM Feeds f LEFT JOIN TotalsFeed t ON t.FeedID = f.ID WHERE f.TrashedAt IS NOT NULL ORDER BY f.TrashedAt DESC`,
    tables: ['Feeds', 'TotalsFeed'],
    shape: 'rows',
    bind: () => [],
  },
  'trash.categories': {
    sql: `SELECT c.Key AS key, c.Name AS name, c.CategoryLevel AS level, c.TrashedAt AS trashedAt, c.TrashedWith AS trashedWith, coalesce(t.Items, 0) AS items FROM Categories c LEFT JOIN TotalsCategory t ON t.CategoryID = c.ID WHERE c.TrashedAt IS NOT NULL ORDER BY c.TrashedAt DESC`,
    tables: ['Categories', 'TotalsCategory'],
    shape: 'rows',
    bind: () => [],
  },
  'trash.tags': {
    sql: `SELECT g.Key AS key, g.Name AS name, g.TrashedAt AS trashedAt, coalesce(t.Items, 0) AS items FROM Tags g LEFT JOIN TotalsTag t ON t.TagID = g.ID WHERE g.TrashedAt IS NOT NULL ORDER BY g.TrashedAt DESC`,
    tables: ['Tags', 'TotalsTag'],
    shape: 'rows',
    bind: () => [],
  },
  'trash.counts': {
    sql: `SELECT (SELECT count(*) FROM Items WHERE TrashedAt IS NOT NULL) AS items, (SELECT count(*) FROM Feeds WHERE TrashedAt IS NOT NULL) AS feeds,
      (SELECT count(*) FROM Categories WHERE TrashedAt IS NOT NULL) AS categories, (SELECT count(*) FROM Tags WHERE TrashedAt IS NOT NULL) AS tags`,
    tables: ['Items', 'Feeds', 'Categories', 'Tags'],
    shape: 'row',
    bind: () => [],
  },
  // Items deleted for good, by key with the delete's stamp: a fetched item with one of
  // these keys stays deleted unless its feed forgives deletes before the stamp (db/keys.js).
  'sync.deletedItems': {
    sql: `SELECT Key AS key, Stamp AS stamp FROM SyncClock WHERE TableName = 'Items' AND Field = ?`,
    tables: ['SyncClock'],
    shape: 'rows',
    bind: ({ field = '~' }) => [field],
  },
  // Rules, in order (0.5.11).
  'rules.all': {
    sql: `SELECT Key AS key, Name AS name, Position AS position, IsEnabled AS enabled, MatchAll AS matchAll, Conditions AS conditions, Actions AS actions FROM Rules WHERE TrashedAt IS NULL ORDER BY Position, Name COLLATE NOCASE`,
    tables: ['Rules'],
    shape: 'rows',
    bind: () => [],
  },
  // Recent items with their text, for a rule's preview and Apply to existing (0.5.11).
  'items.forRules': {
    sql: `SELECT ${ITEM_ROW}, b.Summary AS summary, b.Content AS content, b.Version AS version, i.StartTime AS startTime ${ITEM_FROM} WHERE NOT i.InTrash ORDER BY i.PublishedAt DESC LIMIT ?`,
    tables: ['Items', 'ItemBodies', 'Feeds', 'Categories'],
    shape: 'rows',
    bind: ({ limit = 2000 }) => [limit],
  },
  // The timeline, newest first (docs/logs.md).
  'logs.recent': {
    sql: `SELECT l.ID AS id, l.Timestamp AS at, l.LastAt AS lastAt, l.Count AS count, l.LogLevel AS level, l.Source AS area, l.Code AS code, l.Params AS params,
      l.Detail AS detail, l.DurationMs AS ms, l.FeedID AS feedId, f.Key AS feedKey, l.ProblemID AS problemId
      FROM Logs l LEFT JOIN Feeds f ON f.ID = l.FeedID WHERE (? OR l.LogLevel <> 'Debug') AND (? IS NULL OR l.LogLevel = ?) AND (? IS NULL OR l.Source = ?) ORDER BY l.Timestamp DESC LIMIT ?`,
    tables: ['Logs', 'Feeds'],
    shape: 'rows',
    bind: ({ debug = false, level = null, area = null, limit = 200 }) => [debug ? 1 : 0, level, level, area, area, limit],
  },
  'problems.open': {
    sql: `SELECT p.ID AS id, p.Code AS code, p.Subject AS subject, p.Source AS area, p.LogLevel AS level, p.FeedID AS feedId, f.Key AS feedKey, f.Name AS feedName,
      p.ItemID AS itemId, p.Params AS params, p.Detail AS detail, p.Count AS count, p.FirstSeenAt AS firstAt, p.LastSeenAt AS lastAt
      FROM Problems p LEFT JOIN Feeds f ON f.ID = p.FeedID WHERE p.ResolvedAt IS NULL AND p.DismissedAt IS NULL ORDER BY p.LastSeenAt DESC`,
    tables: ['Problems', 'Feeds'],
    shape: 'rows',
    bind: () => [],
  },
};

/** Which queries read a table that changed. */
export function queriesReading(/** @type {Iterable<string>} */ tables) {
  const changed = new Set(tables);
  return Object.keys(QUERIES).filter((name) => QUERIES[name].tables.some((t) => changed.has(t)));
}
