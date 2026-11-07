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

/** What every Items list row carries (modules' queries use it too). */
export const ITEM_ROW = `i.Key AS key, i.Name AS name, i.ItemType AS type, i.AuthorName AS author, i.PublishedAt AS publishedAt,
  i.IsUnread AS unread, i.IsRead AS read, i.IsFavorite AS favorite, i.IsSaved AS saved, i.PlaybackPosition AS position,
  i.DurationSeconds AS duration, i.WordCount AS words, i.TrackersRemoved AS trackers, i.Mark AS mark, i.FiledBy AS filedBy, i.VideoKind AS videoKind,
  f.Key AS feedKey, f.Name AS feedName, f.FeedType AS feedType, c.Key AS categoryKey, c.Name AS categoryName, c.Color AS categoryColor,
  b.ImageURL AS imageUrl, substr(coalesce(b.Summary, b.Content), 1, 600) AS snippet, i.StoryHash AS storyHash, b.ItemURL AS url,
  i.Severity AS severity, i.EndTime AS endTime`;
export const ITEM_JOINS = 'LEFT JOIN Feeds f ON f.ID = i.FeedID LEFT JOIN Categories c ON c.ID = i.CategoryID LEFT JOIN ItemBodies b ON b.ItemID = i.ID';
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

/** An offline copy that counts as kept: not the recent-reading cache's, not in the Trash. */
const OFFLINE_KEPT = "o.Reason <> 'Cache' AND o.TrashedAt IS NULL";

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
// The Dashboard reads ItemsDashboard alone, without the items themselves, so it names
// the stored columns: SQLite counts a generated column (InTrash, IsUnread) as using every
// column, which no index covers. These two say what NOT InTrash and IsUnread say.
const DASH_WHERE = `i.TrashedAt IS NULL AND i.FeedTrashed = 0 AND i.PublishedAt >= ? AND (? IS NULL OR i.CategoryID IN (SELECT ID FROM under))`;
const DASH_UNREAD = `sum(i.ReadAt IS NULL AND i.Mark IS NOT 'Muted')`;

const DAY_MS = 86_400_000;
/** @type {Map<string, [number, number][]>} */
const segmentsSeen = new Map();

/**
 * The device's offset from UTC over a range, as [from, offset ms] pairs, one more for
 * each change of clocks. Worked out where the query runs, since the library worker
 * shares the device's time zone: two weeks at a time, each change narrowed to the
 * second. Kept by zone and day, so the Dashboard's few ranges are worked out once a day.
 * @returns {[number, number][]}
 */
export function offsetSegments(/** @type {number} */ from, /** @type {number} */ to) {
  const key = `${Intl.DateTimeFormat().resolvedOptions().timeZone} ${Math.floor(from / DAY_MS)} ${Math.floor(to / DAY_MS)}`;
  const seen = segmentsSeen.get(key);
  if (seen) return seen;
  const off = (/** @type {number} */ t) => -new Date(t).getTimezoneOffset() * 60_000;
  /** @type {[number, number][]} */ const out = [[from, off(from)]];
  const STEP = 14 * DAY_MS;
  for (let t = from; t < to; t += STEP) {
    const end = Math.min(t + STEP, to);
    const a = off(t);
    if (a === off(end)) continue;
    let lo = t; let hi = end;
    while (hi - lo > 1000) { const mid = Math.floor((lo + hi) / 2); if (off(mid) === a) lo = mid; else hi = mid; }
    out.push([hi, off(hi)]);
  }
  if (segmentsSeen.size > 32) segmentsSeen.clear();
  segmentsSeen.set(key, out);
  return out;
}

/** The Dashboard's shared parts, worked out from its range and category. */
const dash = {
  // "All time" works out offsets from here; anything older takes this year's first offset.
  EARLIEST: Date.UTC(2000, 0, 1),
  /** All time without a category: the running totals hold the answer. */
  totals: (/** @type {any} */ p) => !p.from && !p.categoryKey,
  /**
   * An item's local time in ms, read as if it were UTC, with the offset in force when it
   * was published: plain arithmetic, so days, weekdays and hours come from division.
   * SQLite's date functions on every item took the 30-day heatmap from 7.5 ms to 39.
   */
  local: (/** @type {any} */ p) => {
    const segs = offsetSegments(Math.max(p.from || 0, dash.EARLIEST), Date.now() + DAY_MS);
    if (segs.length === 1) return `(i.PublishedAt + ${segs[0][1]})`;
    const newestFirst = segs.slice(1).reverse().map(([start, offset]) => `WHEN i.PublishedAt >= ${start} THEN ${offset}`).join(' ');
    return `(i.PublishedAt + CASE ${newestFirst} ELSE ${segs[0][1]} END)`;
  },
  bind: (/** @type {any} */ { from = 0, categoryKey = null }) => [categoryKey ?? '', from, categoryKey],
};
// Every widget but the authors reads this index straight through its range.
const DASH_FROM = 'Items i INDEXED BY ItemsDashboard';

/**
 * A chart over all time without a category that the running totals answer: items or
 * unread by category, feed or type; any measure by weekday or month; items by author. Null
 * for the rest (read or starred by category, feed, type or author).
 */
function chartTotals(/** @type {string} */ grouping, /** @type {string} */ measure) {
  const daily = { items: 'Items', unread: 'Unread', read: 'Read', favorites: 'Favorites' }[measure];
  if (daily && grouping === 'weekday') return `SELECT (Day + 4) % 7 AS label, sum(${daily}) AS value FROM TotalsDay WHERE Items > 0 GROUP BY label ORDER BY label`;
  if (daily && grouping === 'month' && measure !== 'items') {
    return `SELECT label, value FROM (SELECT strftime('%Y-%m', Day * 86400, 'unixepoch') AS label, sum(${daily}) AS value FROM TotalsDay WHERE Items > 0
      GROUP BY label ORDER BY label DESC LIMIT 24) ORDER BY label`;
  }
  if (grouping === 'author' && measure === 'items') return 'SELECT Author AS label, Items AS value FROM TotalsAuthor WHERE Items > 0 ORDER BY Items DESC LIMIT 24';
  const col = { items: 'Items', unread: 'Unread' }[measure];
  if (!col) return null;
  if (grouping === 'type') return `SELECT ItemType AS label, ${col} AS value FROM TotalsType WHERE ${col} > 0 ORDER BY value DESC LIMIT 24`;
  if (grouping === 'feed') return `SELECT f.Name AS label, t.${col} AS value FROM TotalsFeed t JOIN Feeds f ON f.ID = t.FeedID WHERE t.${col} > 0 ORDER BY value DESC LIMIT 24`;
  if (grouping === 'category') {
    return `SELECT coalesce(c.Name, '') AS label, sum(t.${col}) AS value FROM TotalsCategory t LEFT JOIN Categories c ON c.ID = t.CategoryID
      GROUP BY coalesce(c.ID, 0) HAVING value > 0 ORDER BY value DESC LIMIT 24`;
  }
  if (grouping === 'month' && col === 'Items') return 'SELECT Month AS label, Items AS value FROM (SELECT Month, Items FROM TotalsMonth WHERE Items > 0 ORDER BY Month DESC LIMIT 24) ORDER BY label';
  return null;
}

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
      UNION ALL SELECT 'trash', '', 0, count(*) FROM Items i WHERE i.TrashedAt IS NOT NULL
      UNION ALL SELECT 'offline', '', 0, count(DISTINCT o.ItemID) FROM OfflineItems o JOIN Items i ON i.ID = o.ItemID WHERE ${OFFLINE_KEPT} AND NOT i.InTrash`, // trash: through ItemsTrash, as InTrash has no index, so counting it read every item
    tables: ['Items', 'Feeds', 'Categories', 'Tags', 'TotalsFeed', 'TotalsType', 'TotalsCategory', 'TotalsTag', 'OfflineItems'],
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
  // Half-finished items of one type, newest first (0.7.28): the sidebar's Episodes entry
  // opens to show them. Through ItemsHalfFinished, which holds only part-played items.
  'items.halfFinished': {
    // ItemsType would walk every episode newest first looking for part-played ones.
    sql: `SELECT ${ITEM_ROW} FROM Items i INDEXED BY ItemsHalfFinished ${ITEM_JOINS} WHERE i.PlaybackPosition > 0 AND NOT i.InTrash AND +i.ItemType = ? ORDER BY i.PublishedAt DESC LIMIT ?`,
    tables: ['Items', 'ItemBodies', 'Feeds', 'Categories'],
    shape: 'rows',
    bind: ({ type = 'Episode', limit = 5 }) => [type, limit],
  },
  // What the player plays next when nothing else says (0.7, Play the next episode): the
  // same feed's next item of the same type, by date, through ItemsFeed.
  'player.next': {
    sql: `SELECT n.Key AS key FROM Items c JOIN Items n ON n.FeedID = c.FeedID AND n.PublishedAt > c.PublishedAt
      WHERE c.Key = ? AND c.FeedID IS NOT NULL AND NOT n.InTrash AND n.ItemType = c.ItemType ORDER BY n.PublishedAt ASC LIMIT 1`,
    tables: ['Items'],
    shape: 'value',
    bind: ({ key }) => [key],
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
  // A title's tags (3.0.4), for the tag picker.
  'title.tags': {
    sql: `SELECT g.Key AS key FROM TitleTags tt JOIN Titles x ON x.ID = tt.TitleID JOIN Tags g ON g.ID = tt.TagID WHERE x.Key = ? AND g.TrashedAt IS NULL`,
    tables: ['TitleTags', 'Titles', 'Tags'],
    shape: 'rows',
    bind: ({ key }) => [key],
  },
  // A feed's items by their ids in it, with what its feed may change (core/checker.js, updateChanges).
  'items.byExternalIds': {
    sql: `SELECT i.Key AS key, b.ExternalID AS externalId, i.Name AS name, b.Summary AS summary, b.Content AS content, i.EndTime AS endTime,
      i.Severity AS severity, b.AreaText AS area, b.ItemURL AS url, i.StartTime AS startTime, b.LocationText AS location, b.Recurrence AS recurrence
      FROM Items i JOIN ItemBodies b ON b.ItemID = i.ID WHERE i.FeedID = ? AND b.ExternalID IN (SELECT value FROM json_each(?))`,
    tables: ['Items', 'ItemBodies'],
    shape: 'rows',
    bind: ({ feedId, ids }) => [feedId, JSON.stringify(ids)],
  },
  // Which conversation each of these items is in (core/checker.js: a reply joins its parent's).
  'items.threads': {
    sql: 'SELECT Key AS key, ThreadExternalID AS thread FROM Items WHERE Key IN (SELECT value FROM json_each(?))',
    tables: ['Items'],
    shape: 'rows',
    bind: ({ keys }) => [JSON.stringify(keys)],
  },
  // One item with its body, for the reader.
  'items.one': {
    sql: `SELECT ${ITEM_ROW}, b.ExternalID AS externalId, b.Summary AS summary, b.Content AS content, b.FullContent AS fullContent,
      b.Media AS media, b.MediaURL AS mediaUrl, b.MediaType AS mediaType, b.MediaBytes AS mediaBytes, b.Notes AS notes,
      b.Details AS details, b.Version AS version, b.LocationText AS location, b.CommentsURL AS commentsUrl, f.WebsiteURL AS feedSite, f.FullText AS feedFullText,
      b.ChaptersURL AS chaptersUrl, b.TranscriptURL AS transcriptUrl, b.Transcript AS transcript, f.ImageURL AS feedImage, f.PlaybackOptions AS playbackOptions,
      i.StartTime AS startTime, i.IsAllDay AS allDay, b.EventTimeZone AS timeZone, b.Recurrence AS recurrence, i.ReadAt AS readAt,
      i.IsPrerelease AS prerelease, b.AreaText AS area, i.IsSensitive AS sensitive,
      b.RepostOf AS repostOf, b.ParentExternalID AS parent, i.ThreadExternalID AS thread, i.FeedID AS feedId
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
  // Just the feeds' names, for pickers (the command palette, filters, Split): it reads no
  // items, so it doesn't run again each time one is read, played or arrives, as the
  // Feeds screen's list must (the speed pass, November 5).
  'feeds.names': {
    sql: `SELECT f.Key AS key, f.Name AS name, c.Key AS categoryKey, f.TrashedAt AS trashedAt
      FROM Feeds f LEFT JOIN Categories c ON c.ID = f.CategoryID WHERE f.TrashedAt IS NULL ORDER BY f.Name COLLATE NOCASE`,
    tables: ['Feeds', 'Categories'],
    shape: 'rows',
    bind: () => [],
  },
  // Feeds needing attention, for the Dashboard's widget: failing ones only, and not run
  // again each time an item changes.
  'feeds.attention': {
    sql: `SELECT f.Key AS key, f.Name AS name, f.ErrorCount AS errors FROM Feeds f
      WHERE f.TrashedAt IS NULL AND f.Status = 'Active' AND f.ErrorCount > 0 ORDER BY f.Name COLLATE NOCASE`,
    tables: ['Feeds'],
    shape: 'rows',
    bind: () => [],
  },
  'feeds.one': {
    sql: `SELECT f.Key AS key, f.Name AS name, f.Description AS description, f.FeedType AS type, f.TypeSource AS typeSource, f.TypeReason AS typeReason,
      f.FeedURL AS url, f.FeedFormat AS format, f.WebsiteURL AS site, f.ImageURL AS imageUrl, f.Status AS status, f.IsFavorite AS favorite, f.Notes AS notes,
      f.FullText AS fullText, f.CheckEveryMinutes AS checkEvery, f.SendNotices AS sendNotices, f.PreviousFeedURLs AS previousUrls, f.LastFetchedAt AS lastFetchedAt, f.LastSuccessAt AS lastSuccessAt,
      f.ErrorCount AS errors, f.NextFetchAt AS nextFetchAt, f.KeepOffline AS keepOffline, f.CreatedAt AS createdAt, f.PlaybackOptions AS playbackOptions,
      f.ID AS id, f.TrashedAt AS trashedAt, f.ForgiveDeletesBefore AS forgive, f.Platform AS platform, f.PlatformID AS platformId,
      f.OlderItemsCursor AS olderCursor, f.OlderItemsFetchedAt AS olderFetchedAt,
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
      f.ErrorCount AS errors, f.CheckEveryMinutes AS checkEvery, f.ForgiveDeletesBefore AS forgive, f.LastFetchedAt AS lastFetchedAt, c.Key AS categoryKey,
      f.KeepOffline AS keepOffline, f.Platform AS platform, f.PlatformID AS platformId
      FROM Feeds f LEFT JOIN Categories c ON c.ID = f.CategoryID WHERE f.Status = 'Active' AND f.TrashedAt IS NULL AND (? OR f.NextFetchAt IS NULL OR f.NextFetchAt <= ?) ORDER BY coalesce(f.NextFetchAt, 0)`,
    tables: ['Feeds', 'Categories'],
    shape: 'rows',
    bind: ({ all = false, now = Date.now() }) => [all ? 1 : 0, now],
  },
  // Feeds whose older items stopped partway on this device (10.1.1): they carry on when it opens.
  'feeds.olderUnfinished': {
    sql: `SELECT Key AS key FROM Feeds WHERE OlderItemsCursor IS NOT NULL AND Status = 'Active' AND TrashedAt IS NULL AND Platform IS NOT NULL`,
    tables: ['Feeds'],
    shape: 'rows',
    bind: () => [],
  },
  // The ids a feed's items had in the feed, so a check processes only new ones (0.4.10).
  // Every Short in the library, and whether you've done anything with it, for moving them
  // when the Shorts setting changes (modules/3.10-video/shorts.js).
  // Read through YouTube's feeds (Feeds.Platform), which hold every Short, rather than every item.
  'items.shorts': {
    sql: `SELECT i.Key AS key, i.ContentType AS contentType,
      (i.FavoritedAt IS NOT NULL OR i.SavedAt IS NOT NULL OR i.PlaybackPosition IS NOT NULL OR b.Notes IS NOT NULL OR i.TypeOverride IS NOT NULL
        OR EXISTS (SELECT 1 FROM UpNext u WHERE u.ItemID = i.ID) OR EXISTS (SELECT 1 FROM ItemTags it WHERE it.ItemID = i.ID)) AS yours
      FROM Feeds f CROSS JOIN Items i INDEXED BY ItemsFeed ON i.FeedID = f.ID CROSS JOIN ItemBodies b ON b.ItemID = i.ID
      WHERE f.Platform = 'YouTube' AND i.VideoKind = 'Short' AND NOT i.InTrash`,
    tables: ['Feeds', 'Items', 'ItemBodies', 'UpNext', 'ItemTags'],
    shape: 'rows',
    bind: () => [],
  },
  // An item by its id in its feed, in any feed (a YouTube video linked from an article, 0.7.25).
  // With a platform, only its feeds' items are read (a YouTube video's), not every item's text row.
  'items.byExternalId': {
    sql: (/** @type {any} */ { platform = null } = {}) => (platform
      ? `SELECT i.Key AS key FROM Feeds f CROSS JOIN Items i INDEXED BY ItemsFeed ON i.FeedID = f.ID CROSS JOIN ItemBodies b ON b.ItemID = i.ID
          WHERE f.Platform = ? AND b.ExternalID = ? AND NOT i.InTrash ORDER BY i.CreatedAt LIMIT 1`
      : `SELECT i.Key AS key FROM ItemBodies b JOIN Items i ON i.ID = b.ItemID WHERE ? IS NULL AND b.ExternalID = ? AND NOT i.InTrash ORDER BY i.CreatedAt LIMIT 1`),
    tables: ['Items', 'ItemBodies', 'Feeds'],
    shape: 'value',
    bind: ({ externalId = '', platform = null }) => [platform, externalId],
  },
  // Which of these links are here already, by story hash (core/saved-import.js).
  'items.byStories': {
    sql: `SELECT DISTINCT StoryHash AS story FROM Items WHERE StoryHash IN (SELECT value FROM json_each(?))`,
    tables: ['Items'],
    shape: 'rows',
    bind: ({ stories = [] }) => [JSON.stringify(stories)],
  },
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
  // Items whose platform details are due to be fetched again (core/platform-refresh.js),
  // fetched longest ago first; one from before that was kept counts from when it was added.
  'platform.refreshDue': {
    sql: `SELECT i.Key AS key, b.ExternalID AS externalId, b.ItemURL AS url, i.VideoKind AS videoKind, b.Details AS details
      FROM Items i JOIN Feeds f ON f.ID = i.FeedID JOIN ItemBodies b ON b.ItemID = i.ID
      WHERE f.Platform = ? AND coalesce(json_extract(b.Details, '$.platformAt'), i.CreatedAt) < ?
      ORDER BY coalesce(json_extract(b.Details, '$.platformAt'), i.CreatedAt) LIMIT ?`,
    tables: ['Items', 'ItemBodies', 'Feeds'],
    shape: 'rows',
    bind: ({ platform = 'YouTube', before, limit = 5000 }) => [platform, before, limit],
  },
  'housekeeping.trashDue': {
    sql: `SELECT 'Items' AS t, Key AS key FROM Items WHERE TrashedAt IS NOT NULL AND TrashedAt < ?
      UNION ALL SELECT 'Feeds', Key FROM Feeds WHERE TrashedAt IS NOT NULL AND TrashedAt < ?
      UNION ALL SELECT 'Categories', Key FROM Categories WHERE TrashedAt IS NOT NULL AND TrashedAt < ?
      UNION ALL SELECT 'Tags', Key FROM Tags WHERE TrashedAt IS NOT NULL AND TrashedAt < ?
      UNION ALL SELECT 'Rules', Key FROM Rules WHERE TrashedAt IS NOT NULL AND TrashedAt < ?
      UNION ALL SELECT 'Titles', Key FROM Titles WHERE TrashedAt IS NOT NULL AND TrashedAt < ?`,
    tables: ['Items', 'Feeds', 'Categories', 'Tags', 'Rules', 'Titles'],
    shape: 'rows',
    bind: ({ before }) => [before, before, before, before, before, before],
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
  // Offline (0.3): what this device keeps, by item key. A copy in the Trash, or of an item
  // in the Trash, is the Trash's; Cache is the recent-reading cache (0.3.4), which isn't
  // what "kept offline" means to the badge, the Offline view or the Storage screen's list.
  'offline.states': {
    sql: `SELECT i.Key AS key, count(*) AS copies, sum(o.Status = 'Done') AS done, sum(o.Status = 'Failed') AS failed, sum(o.Bytes) AS bytes,
      max(o.Error) AS error FROM OfflineItems o JOIN Items i ON i.ID = o.ItemID WHERE ${OFFLINE_KEPT} AND NOT i.InTrash GROUP BY o.ItemID`,
    tables: ['OfflineItems', 'Items'],
    shape: 'rows',
    bind: () => [],
  },
  // An item's copies, the cache's and the Trash's included: the reader, the player, the downloads.
  'offline.forItem': {
    sql: `SELECT o.ID AS id, o.Kind AS kind, o.Format AS format, o.Reason AS reason, o.Status AS status, o.Path AS path, o.SourceURL AS sourceUrl,
      o.ContentType AS contentType, o.Bytes AS bytes, o.TotalBytes AS totalBytes, o.CheckModified AS checkModified, o.Error AS error,
      o.TrashedAt AS trashedAt, o.CreatedAt AS createdAt, o.CompletedAt AS completedAt
      FROM OfflineItems o WHERE o.ItemID = (SELECT ID FROM Items WHERE Key = ?) ORDER BY o.ID`,
    tables: ['OfflineItems', 'Items'],
    shape: 'rows',
    bind: ({ key }) => [key],
  },
  // What's still to save, oldest first, through OfflineItemsWaiting.
  'offline.waiting': {
    sql: `SELECT o.ID AS id, i.Key AS key, i.Name AS name, o.Kind AS kind, o.Format AS format, o.Reason AS reason, o.Status AS status, o.Path AS path,
      o.SourceURL AS sourceUrl, o.ContentType AS contentType, o.Bytes AS bytes, o.TotalBytes AS totalBytes, o.CheckModified AS checkModified, o.Error AS error
      FROM OfflineItems o JOIN Items i ON i.ID = o.ItemID WHERE o.Status <> 'Done' AND o.TrashedAt IS NULL AND NOT i.InTrash ORDER BY o.CreatedAt LIMIT 200`,
    tables: ['OfflineItems', 'Items'],
    shape: 'rows',
    bind: () => [],
  },
  // The Storage screen's list (0.3.7): every item kept offline, with its real size and what's kept.
  'offline.list': {
    sql: `SELECT i.Key AS key, i.Name AS name, i.ItemType AS type, i.IsRead AS read, i.PublishedAt AS publishedAt, f.Key AS feedKey, f.Name AS feedName,
      group_concat(o.Kind || coalesce(':' || o.Format, ''), ' ') AS kinds, sum(o.Bytes) AS bytes, min(o.CreatedAt) AS savedAt,
      sum(o.Status <> 'Done') AS waiting, sum(o.Status = 'Failed') AS failed, group_concat(o.ID) AS ids
      FROM OfflineItems o JOIN Items i ON i.ID = o.ItemID LEFT JOIN Feeds f ON f.ID = i.FeedID
      WHERE ${OFFLINE_KEPT} AND NOT i.InTrash GROUP BY o.ItemID ORDER BY bytes DESC, savedAt DESC`,
    tables: ['OfflineItems', 'Items', 'Feeds'],
    shape: 'rows',
    bind: () => [],
  },
  // The Storage screen's sums: the library's file, the offline files (a Text copy is the
  // library's own text, so it isn't a file), what's kept, the cache, and the Trash's share.
  'offline.summary': {
    sql: `SELECT (SELECT page_count * page_size FROM pragma_page_count(), pragma_page_size()) AS library,
      coalesce(sum(CASE WHEN o.Kind <> 'Text' THEN o.Bytes END), 0) AS files,
      count(DISTINCT CASE WHEN ${OFFLINE_KEPT} AND NOT i.InTrash THEN o.ItemID END) AS kept,
      coalesce(sum(CASE WHEN ${OFFLINE_KEPT} AND NOT i.InTrash THEN o.Bytes END), 0) AS keptBytes,
      count(CASE WHEN o.Reason = 'Cache' THEN 1 END) AS cached, coalesce(sum(CASE WHEN o.Reason = 'Cache' THEN o.Bytes END), 0) AS cachedBytes,
      count(DISTINCT CASE WHEN o.TrashedAt IS NOT NULL OR i.InTrash THEN o.ItemID END) AS trashed,
      coalesce(sum(CASE WHEN o.TrashedAt IS NOT NULL OR i.InTrash THEN o.Bytes END), 0) AS trashedBytes
      FROM OfflineItems o JOIN Items i ON i.ID = o.ItemID`,
    tables: ['OfflineItems', 'Items'],
    shape: 'row',
    bind: () => [],
  },
  // The Trash's Offline copies tab (0.1.1, 0.3.10): copies removed, by item, newest first.
  'offline.trash': {
    sql: `SELECT i.Key AS key, i.Name AS name, f.Name AS feedName, sum(o.Bytes) AS bytes, max(o.TrashedAt) AS trashedAt, group_concat(o.ID) AS ids
      FROM OfflineItems o JOIN Items i ON i.ID = o.ItemID LEFT JOIN Feeds f ON f.ID = i.FeedID WHERE o.TrashedAt IS NOT NULL GROUP BY o.ItemID ORDER BY trashedAt DESC`,
    tables: ['OfflineItems', 'Items', 'Feeds'],
    shape: 'rows',
    bind: () => [],
  },
  // Copies the Trash has held past its days, for housekeeping.
  'offline.trashDue': {
    sql: `SELECT ID AS id FROM OfflineItems INDEXED BY OfflineItemsTrash WHERE TrashedAt IS NOT NULL AND TrashedAt < ?`,
    tables: ['OfflineItems'],
    shape: 'rows',
    bind: ({ before }) => [before],
  },
  // Copies by number: what deleting them for good removes and frees.
  'offline.copies': {
    sql: `SELECT ID AS id, Kind AS kind, Path AS path, Bytes AS bytes FROM OfflineItems WHERE ID IN (SELECT value FROM json_each(?))`,
    tables: ['OfflineItems'],
    shape: 'rows',
    bind: ({ ids = [] }) => [JSON.stringify(ids)],
  },
  // Every copy with a file, for the sweep that matches files to copies.
  'offline.files': {
    sql: `SELECT o.ID AS id, o.Kind AS kind, o.Path AS path, o.Status AS status, o.Error AS error, o.Bytes AS bytes, o.TrashedAt AS trashedAt, i.Key AS key, i.Name AS name
      FROM OfflineItems o JOIN Items i ON i.ID = o.ItemID WHERE o.Path IS NOT NULL`,
    tables: ['OfflineItems', 'Items'],
    shape: 'rows',
    bind: () => [],
  },
  // The Offline quick view (0.3.5): items kept offline, newest first.
  'items.offline': {
    sql: paged(`SELECT i.ID AS id, i.PublishedAt AS k1 FROM OfflineItems o CROSS JOIN Items i ON i.ID = o.ItemID WHERE ${OFFLINE_KEPT} AND NOT i.InTrash
      GROUP BY i.ID ORDER BY i.PublishedAt DESC LIMIT ? OFFSET ?`, 'page.k1 DESC'),
    tables: ['OfflineItems', 'Items', 'ItemBodies', 'Feeds', 'Categories'],
    shape: 'rows',
    bind: ({ page = 0, limit = PAGE }) => [limit, page * limit],
  },
  // The Dashboard (0.9): every widget shares the time range and the category (0.9.2).
  // All time without a category reads the running totals; the rest group by local day,
  // weekday and hour with dash.local() (see below).
  'dashboard.summary': {
    sql: `SELECT (SELECT count(*) FROM Items WHERE CreatedAt >= ? AND TrashedAt IS NULL AND FeedTrashed = 0) AS newToday, (SELECT coalesce(sum(Unread), 0) FROM TotalsFeed) AS unread,
      (SELECT count(*) FROM Problems WHERE ResolvedAt IS NULL AND DismissedAt IS NULL) AS problems, (SELECT count(*) FROM Feeds WHERE TrashedAt IS NULL AND Status = 'Active' AND ErrorCount > 0) AS failing`,
    tables: ['Items', 'TotalsFeed', 'Problems', 'Feeds'],
    shape: 'row',
    bind: ({ since }) => [since],
  },
  'dashboard.activity': {
    sql: (p) => (dash.totals(p) ? 'SELECT date(Day * 86400, \'unixepoch\') AS day, Items AS published, Read AS read FROM TotalsDay WHERE Items > 0 ORDER BY Day' : `${DASH_WITH} SELECT date(d * 86400, 'unixepoch') AS day, published, read FROM (
      SELECT ${dash.local(p)} / ${DAY_MS} AS d, count(*) AS published, sum(i.ReadAt IS NOT NULL) AS read FROM ${DASH_FROM} WHERE ${DASH_WHERE} GROUP BY d) ORDER BY d`),
    tables: ['Items', 'Categories', 'TotalsDay'],
    shape: 'rows',
    bind: (p) => (dash.totals(p) ? [] : dash.bind(p)),
  },
  'dashboard.byCategory': {
    // By each item's own category, as the totals keep them; 0 holds items without one.
    sql: (p) => `${dash.totals(p) ? 'WITH' : `${DASH_WITH},`} g AS (${dash.totals(p)
      ? 'SELECT CategoryID AS gid, Items AS items, Unread AS unread FROM TotalsCategory WHERE Items > 0'
      : `SELECT coalesce(i.CategoryID, 0) AS gid, count(*) AS items, ${DASH_UNREAD} AS unread FROM ${DASH_FROM} WHERE ${DASH_WHERE} GROUP BY coalesce(i.CategoryID, 0)`})
      SELECT coalesce(c.Key, '') AS key, coalesce(c.Name, '') AS name, c.Color AS color, sum(g.items) AS items, sum(g.unread) AS unread
      FROM g LEFT JOIN Categories c ON c.ID = g.gid GROUP BY coalesce(c.ID, 0) ORDER BY items DESC LIMIT 12`,
    tables: ['Items', 'Categories', 'TotalsCategory'],
    shape: 'rows',
    bind: (p) => (dash.totals(p) ? [] : dash.bind(p)),
  },
  'dashboard.byFeed': {
    sql: (p) => `${dash.totals(p) ? 'WITH' : `${DASH_WITH},`} g AS (${dash.totals(p)
      ? 'SELECT FeedID AS gid, Items AS items, Unread AS unread FROM TotalsFeed WHERE Items > 0 AND FeedID > 0 ORDER BY Items DESC LIMIT 10'
      : `SELECT i.FeedID AS gid, count(*) AS items, ${DASH_UNREAD} AS unread FROM ${DASH_FROM} WHERE ${DASH_WHERE} AND i.FeedID IS NOT NULL GROUP BY i.FeedID ORDER BY items DESC LIMIT 10`})
      SELECT f.Key AS key, f.Name AS name, f.FeedType AS type, g.items, g.unread FROM g JOIN Feeds f ON f.ID = g.gid ORDER BY g.items DESC`,
    tables: ['Items', 'Feeds', 'Categories', 'TotalsFeed'],
    shape: 'rows',
    bind: (p) => (dash.totals(p) ? [] : dash.bind(p)),
  },
  'dashboard.byType': {
    sql: (p) => (dash.totals(p)
      ? 'SELECT ItemType AS type, Items AS items, Unread AS unread FROM TotalsType WHERE Items > 0 ORDER BY Items DESC'
      : `${DASH_WITH} SELECT i.ItemType AS type, count(*) AS items, ${DASH_UNREAD} AS unread FROM ${DASH_FROM} WHERE ${DASH_WHERE} GROUP BY i.ItemType ORDER BY items DESC`),
    tables: ['Items', 'Categories', 'TotalsType'],
    shape: 'rows',
    bind: (p) => (dash.totals(p) ? [] : dash.bind(p)),
  },
  'dashboard.heatmap': {
    // The hour of the week, Sunday midnight first (1 January 1970 was a Thursday).
    sql: (p) => (dash.totals(p) ? 'SELECT WeekHour / 24 AS weekday, WeekHour % 24 AS hour, Items AS items FROM TotalsHour WHERE Items > 0' : `${DASH_WITH} SELECT hw / 24 AS weekday, hw % 24 AS hour, count(*) AS items FROM (
      SELECT (${dash.local(p)} / 3600000 + 96) % 168 AS hw FROM ${DASH_FROM} WHERE ${DASH_WHERE}) GROUP BY hw`),
    tables: ['Items', 'Categories', 'TotalsHour'],
    shape: 'rows',
    bind: (p) => (dash.totals(p) ? [] : dash.bind(p)),
  },
  'dashboard.authors': {
    // Without a category, through ItemsAuthor: each author's items are together and the
    // date is in the index. With one, the category's items are few enough to read.
    sql: (p) => (dash.totals(p) ? "SELECT Author AS author, Items AS items FROM TotalsAuthor WHERE Author <> '' AND Items > 0 ORDER BY Items DESC LIMIT 10" : `${DASH_WITH} SELECT i.AuthorName AS author, count(*) AS items FROM Items i${p.categoryKey ? '' : ' INDEXED BY ItemsAuthor'}
      WHERE ${p.categoryKey ? DASH_WHERE : 'NOT i.InTrash AND i.PublishedAt >= ? AND (? IS NULL OR i.CategoryID IN (SELECT ID FROM under))'} AND i.AuthorName <> ''
      GROUP BY i.AuthorName COLLATE NOCASE ORDER BY items DESC LIMIT 10`),
    tables: ['Items', 'Categories', 'TotalsAuthor'],
    shape: 'rows',
    bind: (p) => (dash.totals(p) ? [] : dash.bind(p)),
  },
  'dashboard.progress': {
    sql: (p) => (dash.totals(p)
      ? 'SELECT coalesce(sum(Items), 0) AS items, CASE WHEN sum(Items) > 0 THEN sum(Read) END AS read, CASE WHEN sum(Items) > 0 THEN sum(Favorites) END AS favorites, CASE WHEN sum(Items) > 0 THEN sum(Saved) END AS saved FROM TotalsDay'
      : `${DASH_WITH} SELECT count(*) AS items, sum(i.ReadAt IS NOT NULL) AS read, sum(i.FavoritedAt IS NOT NULL) AS favorites, sum(i.SavedAt IS NOT NULL) AS saved FROM ${DASH_FROM} WHERE ${DASH_WHERE}`),
    tables: ['Items', 'Categories', 'TotalsDay'],
    shape: 'row',
    bind: (p) => (dash.totals(p) ? [] : dash.bind(p)),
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
  // Your own themes (0.8.6), by name: the colors you set over the built-in theme they started from.
  'themes.all': {
    sql: `SELECT Key AS key, Name AS name, BaseTheme AS base, Colors AS colors FROM CustomThemes ORDER BY Name COLLATE NOCASE`,
    tables: ['CustomThemes'],
    shape: 'rows',
    bind: () => [],
  },
  'dashboard.chart': {
    // measure: items | unread | read | favorites; grouping: category | feed | type | author | month | weekday.
    // Months come oldest first (the latest 24), weekdays Sunday first; the rest largest first,
    // leaving out what has none.
    sql: (p) => {
      const { grouping = 'category', measure = 'items' } = p;
      const value = { unread: DASH_UNREAD, read: 'sum(i.ReadAt IS NOT NULL)', favorites: 'sum(i.FavoritedAt IS NOT NULL)' }[/** @type {string} */ (measure)] ?? 'count(*)';
      if (dash.totals(p) && chartTotals(grouping, measure)) return /** @type {string} */ (chartTotals(grouping, measure));
      if (grouping === 'month' || grouping === 'weekday') {
        const label = grouping === 'month' ? `strftime('%Y-%m', d * 86400, 'unixepoch')` : '(d + 4) % 7';
        const days = `SELECT ${dash.local(p)} / ${DAY_MS} AS d, ${value} AS v FROM ${DASH_FROM} WHERE ${DASH_WHERE} GROUP BY d`;
        return grouping === 'month'
          ? `${DASH_WITH} SELECT label, value FROM (SELECT ${label} AS label, sum(v) AS value FROM (${days}) GROUP BY label ORDER BY label DESC LIMIT 24) ORDER BY label`
          : `${DASH_WITH} SELECT ${label} AS label, sum(v) AS value FROM (${days}) GROUP BY label ORDER BY label`;
      }
      if (grouping === 'author') {
        // As the authors widget: through ItemsAuthor when every category counts.
        return p.categoryKey
          ? `${DASH_WITH} SELECT coalesce(i.AuthorName, '') AS label, ${value} AS value FROM Items i WHERE ${DASH_WHERE} GROUP BY label HAVING value > 0 ORDER BY value DESC LIMIT 24`
          : `${DASH_WITH} SELECT coalesce(i.AuthorName, '') AS label, ${value} AS value FROM Items i INDEXED BY ItemsAuthor
            WHERE NOT i.InTrash AND i.PublishedAt >= ? AND (? IS NULL OR i.CategoryID IN (SELECT ID FROM under)) GROUP BY i.AuthorName COLLATE NOCASE HAVING value > 0 ORDER BY value DESC LIMIT 24`;
      }
      const [id, join] = {
        category: ['coalesce(i.CategoryID, 0)', `SELECT coalesce(c.Name, '') AS label, sum(g.value) AS value FROM g LEFT JOIN Categories c ON c.ID = g.gid GROUP BY coalesce(c.ID, 0) HAVING value > 0`],
        feed: ['coalesce(i.FeedID, 0)', `SELECT coalesce(f.Name, '') AS label, sum(g.value) AS value FROM g LEFT JOIN Feeds f ON f.ID = g.gid GROUP BY coalesce(f.ID, 0) HAVING value > 0`],
        type: ['i.ItemType', 'SELECT g.gid AS label, g.value FROM g WHERE g.value > 0'],
      }[/** @type {string} */ (grouping)] ?? ['i.ItemType', 'SELECT g.gid AS label, g.value FROM g WHERE g.value > 0'];
      return `${DASH_WITH}, g AS (SELECT ${id} AS gid, ${value} AS value FROM ${DASH_FROM} WHERE ${DASH_WHERE} GROUP BY ${id})
        ${join} ORDER BY value DESC LIMIT 24`;
    },
    tables: ['Items', 'Feeds', 'Categories', 'TotalsFeed', 'TotalsType', 'TotalsCategory', 'TotalsMonth', 'TotalsDay', 'TotalsAuthor'],
    shape: 'rows',
    bind: (p) => (dash.totals(p) && chartTotals(p.grouping ?? 'category', p.measure ?? 'items') ? [] : dash.bind(p)),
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
  // Titles from the Entertainment tab (3.0), with the section each was in.
  'trash.titles': {
    sql: `SELECT x.Key AS key, x.Name AS name, x.Section AS section, x.TrashedAt AS trashedAt, x.TrashedWith AS trashedWith FROM Titles x WHERE x.TrashedAt IS NOT NULL ORDER BY x.TrashedAt DESC`,
    tables: ['Titles'],
    shape: 'rows',
    bind: () => [],
  },
  'trash.counts': {
    sql: `SELECT (SELECT count(*) FROM Items WHERE TrashedAt IS NOT NULL) AS items, (SELECT count(*) FROM Feeds WHERE TrashedAt IS NOT NULL) AS feeds,
      (SELECT count(*) FROM Categories WHERE TrashedAt IS NOT NULL) AS categories, (SELECT count(*) FROM Tags WHERE TrashedAt IS NOT NULL) AS tags,
      (SELECT count(*) FROM Titles WHERE TrashedAt IS NOT NULL) AS titles, (SELECT count(DISTINCT ItemID) FROM OfflineItems WHERE TrashedAt IS NOT NULL) AS offline`,
    tables: ['Items', 'Feeds', 'Categories', 'Tags', 'Titles', 'OfflineItems'],
    shape: 'row',
    bind: () => [],
  },
  // Settings → Sync and data (docs/sync.md): where this device syncs, when it last did,
  // what stopped the last try, and how many changes wait to be sent.
  'sync.status': {
    sql: `SELECT (SELECT Value FROM SyncState WHERE Key = 'syncFolder') AS folder, (SELECT Value FROM SyncState WHERE Key = 'syncedAt') AS syncedAt,
      (SELECT Value FROM SyncState WHERE Key = 'syncError') AS error, (SELECT count(*) FROM SyncOutbox) AS outbox,
      (SELECT Value FROM SyncState WHERE Key = 'connectLocked') AS needsPassphrase`,
    tables: ['SyncState', 'SyncOutbox'],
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
    sql: `SELECT ${ITEM_ROW}, b.Summary AS summary, b.Content AS content, b.Version AS version, i.StartTime AS startTime ${ITEM_FROM} WHERE NOT i.InTrash ORDER BY i.PublishedAt DESC LIMIT ? OFFSET ?`,
    tables: ['Items', 'ItemBodies', 'Feeds', 'Categories'],
    shape: 'rows',
    // A page at a time (core/rules-actions.js), so the worker answers other questions between.
    bind: ({ limit = 500, page = 0 }) => [limit, page * limit],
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

/**
 * Adds a module's named queries, named under the module ('podcasts.upNext'), so the
 * library worker can run them and the page knows what they read (core/modules.js,
 * modules/queries.js). Adding the same query twice changes nothing; another query under a
 * name already taken is refused.
 * @param {Record<string, any>} more
 */
export function addQueries(more) {
  for (const [name, q] of Object.entries(more)) {
    if (QUERIES[name] && QUERIES[name] !== q) throw new Error(`a query named ${name} already exists`);
    QUERIES[name] = q;
  }
}

/** Which queries read a table that changed. */
export function queriesReading(/** @type {Iterable<string>} */ tables) {
  const changed = new Set(tables);
  return Object.keys(QUERIES).filter((name) => QUERIES[name].tables.some((t) => changed.has(t)));
}
