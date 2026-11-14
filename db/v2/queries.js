// The new frame's named queries on schema version 2 (docs/r2-plan.md, step 3): the panel's
// three tabs, the status line, Needs attention, Following, the Trash and settings. Each is
// what core/queries.js's are: its SQL, the tables it reads (the page runs it again when one
// changes), bind(params) → the bound values, and shape: 'rows', 'row' or 'value'.
//
// Keys travel to the page, never this device's IDs. Sections travel in lower case, as the
// frame's addresses name them (/articles, /events...). Times the counts depend on (now, the
// end of today) come from the page, which knows the device's time zone; the library
// doesn't count in local time (data-model.md).

const DAY = 86_400_000;

/** The thirteen sections, in the panel's default order (screens.md, The navigation panel). */
export const SECTION_ORDER = ['home', 'search', 'saved', 'projects', 'tasks', 'journal', 'articles', 'events', 'forums', 'social', 'podcasts', 'videos', 'settings'];
/** The six that hold items, as version 2 names them. */
export const CONTENT = ['Articles', 'Events', 'Forums', 'Social', 'Podcasts', 'Videos'];

const OPEN_TASK = "TrashedAt IS NULL AND Status NOT IN ('Done', 'Dropped')";
/** A source that needs you (0.4.6): it can't be read, its service paused it, or it moved. */
export const NEEDS_YOU = "('Broken', 'Paused by its service', 'Moved')";

/** @type {Record<string, { sql: string | ((p: any) => string), tables: string[], bind: (p: any) => any[], shape: 'rows' | 'row' | 'value' }>} */
export const QUERIES = {
  // ------------------------------------------------------------------ the Sections tab
  // The gray count beside each section (screens.md): unread in five content sections; in
  // Events, what's on in the next seven days and not canceled; in Saved, open favorites; in
  // Tasks, open tasks due by the end of today; in Projects, active projects with an open
  // task due in the next seven days. Home, Search, Journal and Settings have none: a
  // journal isn't something to catch up on.
  'panel.sectionCounts': {
    sql: `SELECT lower(Section) AS section, Unread AS count FROM TotalsSection WHERE Section <> 'Events'
      UNION ALL SELECT 'events', count(*) FROM Items i JOIN EventDetails e ON e.ItemID = i.ID
        WHERE NOT i.InTrash AND e.Status <> 'Canceled' AND (
          (e.Recurrence IS NULL AND e.StartsAt >= ?1 AND e.StartsAt < ?1 + ${7 * DAY})
          OR EXISTS (SELECT 1 FROM EventDates d WHERE d.ItemID = i.ID AND d.StartsAt >= ?1 AND d.StartsAt < ?1 + ${7 * DAY}))
      UNION ALL SELECT 'saved', coalesce(sum(OpenFavorites), 0) FROM TotalsSection
      UNION ALL SELECT 'tasks', count(*) FROM Tasks WHERE ${OPEN_TASK} AND NOT IsSomeday AND DueAt < ?2
      UNION ALL SELECT 'projects', count(*) FROM Projects p WHERE p.TrashedAt IS NULL AND p.Status IN ('Active', 'On hold')
        AND EXISTS (SELECT 1 FROM Tasks t WHERE t.ProjectID = p.ID AND t.${OPEN_TASK.replaceAll(' AND ', ' AND t.')} AND t.DueAt < ?1 + ${7 * DAY})`,
    tables: ['TotalsSection', 'Items', 'EventDetails', 'EventDates', 'Tasks', 'Projects'],
    bind: (p) => [p.now, p.todayEnd],
    shape: 'rows',
  },
  // Inside each content section, the categories with items there (a subcategory's count
  // rolls up into its category), each with its unread count.
  'panel.sectionCategories': {
    sql: `SELECT lower(t.Section) AS section, top.Key AS key, top.Name AS name, top.Color AS color, top.Position AS position,
        sum(t.Items) AS items, sum(t.Unread) AS unread
      FROM TotalsCategory t JOIN Categories c ON c.ID = t.CategoryID
      JOIN Categories top ON top.ID = coalesce(c.ParentID, c.ID)
      WHERE c.TrashedAt IS NULL AND top.TrashedAt IS NULL AND t.Items > 0
      GROUP BY t.Section, top.ID`,
    tables: ['TotalsCategory', 'Categories'],
    bind: () => [],
    shape: 'rows',
  },

  // ------------------------------------------------------------------ the Taxonomy tab
  // Every category and subcategory, with its parent's key; the page builds the tree.
  'panel.categories': {
    sql: `SELECT c.Key AS key, p.Key AS parentKey, c.Name AS name, c.Color AS color, c.Position AS position
      FROM Categories c LEFT JOIN Categories p ON p.ID = c.ParentID AND p.TrashedAt IS NULL
      WHERE c.TrashedAt IS NULL`,
    tables: ['Categories'],
    bind: () => [],
    shape: 'rows',
  },
  // What's filed on each category, by section: the sections under a category or
  // subcategory, and its own count. Items with no category are the Unfiled entry (key null).
  'panel.categoryTotals': {
    sql: `SELECT c.Key AS key, lower(t.Section) AS section, t.Items AS items, t.Unread AS unread
      FROM TotalsCategory t LEFT JOIN Categories c ON c.ID = t.CategoryID
      WHERE t.Items > 0 AND (t.CategoryID = 0 OR c.TrashedAt IS NULL)`,
    tables: ['TotalsCategory', 'Categories'],
    bind: () => [],
    shape: 'rows',
  },
  'panel.tags': {
    sql: `SELECT g.Key AS key, g.Name AS name, g.Color AS color, g.Position AS position,
        coalesce(sum(t.Items), 0) AS items, coalesce(sum(t.Unread), 0) AS unread
      FROM Tags g LEFT JOIN TotalsTag t ON t.TagID = g.ID
      WHERE g.TrashedAt IS NULL GROUP BY g.ID`,
    tables: ['Tags', 'TotalsTag'],
    bind: () => [],
    shape: 'rows',
  },

  // ------------------------------------------------------------------ the Sources tab
  // Every source you follow, by section, with its health and unread count. Muted sources
  // are listed (they're yours) but count nothing.
  'panel.sources': {
    sql: `SELECT s.Key AS key, lower(s.Section) AS section, s.Name AS name, s.SourceKind AS kind, s.Status AS status, s.Health AS health,
        s.LastSuccessAt AS lastSuccessAt, c.Key AS categoryKey, CASE WHEN s.Status = 'Muted' THEN 0 ELSE coalesce(t.Unread, 0) END AS unread
      FROM Sources s LEFT JOIN TotalsSource t ON t.SourceID = s.ID LEFT JOIN Categories c ON c.ID = s.CategoryID
      WHERE s.TrashedAt IS NULL`,
    tables: ['Sources', 'TotalsSource', 'Categories'],
    bind: () => [],
    shape: 'rows',
  },
  // The People entry's count: same-person questions waiting for an answer (round 3).
  'panel.peopleQuestions': {
    sql: 'SELECT count(*) FROM (SELECT DISTINCT PersonID, Kind, Value, SourceID FROM PersonSuggestions)',
    tables: ['People', 'PersonIdentities', 'Items', 'EpisodePeople'],
    bind: () => [],
    shape: 'value',
  },

  // ------------------------------------------------------------------ the status line and Needs attention
  'frame.needsAttentionCount': {
    sql: `SELECT count(*) FROM Sources WHERE TrashedAt IS NULL AND Status = 'Following' AND Health IN ${NEEDS_YOU}`,
    tables: ['Sources'],
    bind: () => [],
    shape: 'value',
  },
  'frame.needsAttention': {
    sql: `SELECT s.Key AS key, lower(s.Section) AS section, s.Name AS name, s.Health AS health, s.ErrorCount AS errors,
        s.LastSuccessAt AS lastSuccessAt, s.Address AS address
      FROM Sources s WHERE s.TrashedAt IS NULL AND s.Status = 'Following' AND s.Health IN ${NEEDS_YOU}
      ORDER BY s.Name COLLATE NOCASE`,
    tables: ['Sources'],
    bind: () => [],
    shape: 'rows',
  },

  // ------------------------------------------------------------------ Following
  // Every source, for Following's table: what it is, where it's filed, how it's checked.
  'frame.following': {
    sql: `SELECT s.Key AS key, lower(s.Section) AS section, s.Name AS name, s.SourceKind AS kind, s.Platform AS platform,
        s.Address AS address, s.WebsiteURL AS website, s.Status AS status, s.Health AS health, s.FetchScope AS scope,
        s.CheckEveryMinutes AS checkEvery, s.LastSuccessAt AS lastSuccessAt, s.CreatedAt AS followedAt,
        c.Key AS categoryKey, c.Name AS categoryName, coalesce(t.Items, 0) AS items, coalesce(t.Unread, 0) AS unread
      FROM Sources s LEFT JOIN TotalsSource t ON t.SourceID = s.ID LEFT JOIN Categories c ON c.ID = s.CategoryID
      WHERE s.TrashedAt IS NULL ORDER BY s.Name COLLATE NOCASE`,
    tables: ['Sources', 'TotalsSource', 'Categories'],
    bind: () => [],
    shape: 'rows',
  },

  // ------------------------------------------------------------------ the Trash
  // What's in the Trash, newest first, from every table that has one. Rows deleted along
  // with another (a source's items, a category's subcategories) are counted under it.
  'frame.trash': {
    sql: `SELECT * FROM (
        SELECT 'Sources' AS kind, Key AS key, Name AS name, lower(Section) AS section, TrashedAt AS trashedAt,
          (SELECT count(*) FROM Items i WHERE i.SourceID = s.ID AND i.FavoritedAt IS NULL) AS alongside FROM Sources s WHERE TrashedAt IS NOT NULL AND TrashedWith IS NULL
        UNION ALL SELECT 'Items', Key, Title, lower(Section), TrashedAt, 0 FROM Items WHERE TrashedAt IS NOT NULL AND TrashedWith IS NULL
        UNION ALL SELECT 'Categories', Key, Name, NULL, TrashedAt, (SELECT count(*) FROM Categories x WHERE x.TrashedWith = c.Key) FROM Categories c WHERE TrashedAt IS NOT NULL AND TrashedWith IS NULL
        UNION ALL SELECT 'Tags', Key, Name, NULL, TrashedAt, 0 FROM Tags WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Projects', Key, Name, NULL, TrashedAt, (SELECT count(*) FROM Tasks x WHERE x.TrashedWith = p.Key) FROM Projects p WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Tasks', Key, Title, NULL, TrashedAt, 0 FROM Tasks WHERE TrashedAt IS NOT NULL AND TrashedWith IS NULL
        UNION ALL SELECT 'JournalEntries', Key, coalesce(Title, EntryDate), NULL, TrashedAt, 0 FROM JournalEntries WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Moments', Key, substr(coalesce(Note, Quote, ''), 1, 120), NULL, TrashedAt, 0 FROM Moments WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'People', Key, Name, NULL, TrashedAt, 0 FROM People WHERE TrashedAt IS NOT NULL
      ) ORDER BY trashedAt DESC LIMIT 500`,
    tables: ['Sources', 'Items', 'Categories', 'Tags', 'Projects', 'Tasks', 'JournalEntries', 'Moments', 'People'],
    bind: () => [],
    shape: 'rows',
  },

  // ------------------------------------------------------------------ settings
  // Every setting you changed: the library's, then this device's own (device 1).
  'settings.all': {
    sql: `SELECT SettingKey AS key, SettingValue AS value, 0 AS device FROM Settings
      UNION ALL SELECT SettingKey, SettingValue, 1 FROM DeviceSettings`,
    tables: ['Settings', 'DeviceSettings'],
    bind: () => [],
    shape: 'rows',
  },
};
