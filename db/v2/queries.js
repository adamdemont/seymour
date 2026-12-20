// The new frame's named queries on schema version 2 (docs/r2-plan.md, step 3): the panel's
// three tabs, the status line, Needs attention, Following, the Trash and settings. Each is
// what the first build's were: its SQL, the tables it reads (the page runs it again when one
// changes), bind(params) → the bound values, and shape: 'rows', 'row' or 'value'.
//
// Keys travel to the page, never this device's IDs. Sections travel in lower case, as the
// frame's addresses name them (/articles, /events...). Times the counts depend on (now, the
// end of today) come from the page, which knows the device's time zone; the library
// doesn't count in local time (data-model.md).

import { SPEC_QUERIES } from './spec-queries.js';
import { LINK_QUERIES } from './link-queries.js';
const DAY = 86_400_000;

/** The thirteen sections, in the panel's default order (screens.md, The navigation panel). */
export const SECTION_ORDER = ['home', 'search', 'saved', 'projects', 'tasks', 'journal', 'articles', 'events', 'forums', 'social', 'podcasts', 'videos', 'settings'];
/** The six that hold items, as version 2 names them. */
export const CONTENT = ['Articles', 'Events', 'Forums', 'Social', 'Podcasts', 'Videos'];

/** The résumé versions a career entry is on (its row is x), as a JSON list of their keys. @param {string} col ResumeItems' column for the entry */
const RES = (col) => `(SELECT json_group_array(r.Key) FROM ResumeItems ri JOIN Resumes r ON r.ID = ri.ResumeID WHERE ri.${col} = x.ID AND ri.TrashedAt IS NULL AND r.TrashedAt IS NULL) AS Resumes`;
const OPEN_TASK = "TrashedAt IS NULL AND Status NOT IN ('Done', 'Dropped')";
/** A source that needs you (0.4.6): it can't be read, its service paused it, or it moved. */
export const NEEDS_YOU = "('Broken', 'Paused by its service', 'Moved')";

/** What the Articles table sorts by, by column. */
export const ARTICLE_SORT = /** @type {Record<string, string>} */ ({
  published: 'i.PublishedAt',
  title: 'i.Name COLLATE NOCASE',
  source: 's.Name COLLATE NOCASE',
  time: 'coalesce(a.WordCount, 0)',
  author: 'coalesce(i.AuthorKey, \'\')',
  category: 'coalesce(c.Name, \'\') COLLATE NOCASE',
  tags: 'i.ID',
  favorite: 'coalesce(i.FavoritedAt, 0)',
  done: 'coalesce(i.DoneAt, 0)',
  state: 'coalesce(i.ReadAt, 0)',
  fetched: 'i.CreatedAt',
  updated: 'coalesce(i.ChangedAt, 0)',
  words: 'coalesce(a.WordCount, 0)',
  images: 'a.HasImages',
  comments: 'coalesce(a.CommentCount, 0)',
  kind: 'i.Kind',
});

/** What the Podcasts table sorts by. */
export const PODCAST_SORT = /** @type {Record<string, string>} */ ({
  published: 'i.PublishedAt',
  title: 'i.Name COLLATE NOCASE',
  show: 's.Name COLLATE NOCASE',
  length: 'coalesce(e.DurationSeconds, 0)',
});

/** What the Videos table sorts by. */
export const VIDEO_SORT = /** @type {Record<string, string>} */ ({
  published: 'i.PublishedAt',
  title: 'i.Name COLLATE NOCASE',
  channel: 's.Name COLLATE NOCASE',
  length: 'coalesce(v.DurationSeconds, 0)',
});

/** What the Events table sorts by: each date an event happens on is a row. */
export const EVENT_SORT = /** @type {Record<string, string>} */ ({
  when: 'd.StartsAt',
  title: 'i.Name COLLATE NOCASE',
  where: "coalesce(e.Place, '') COLLATE NOCASE",
  source: "coalesce(s.Name, '') COLLATE NOCASE",
  cost: "coalesce(e.Cost, '') COLLATE NOCASE",
  status: 'e.Status',
  duration: 'coalesce(d.EndsAt - d.StartsAt, 0)',
});

export const SOCIAL_SORT = /** @type {Record<string, string>} */ ({
  when: 'i.PublishedAt',
  account: "coalesce(s.Name, d.Account) COLLATE NOCASE",
  network: 'd.Network',
  likes: 'coalesce(d.Likes, 0)',
  boosts: 'coalesce(d.Boosts, 0)',
  replies: 'coalesce(d.Replies, 0)',
});
/** What each Kind filter keeps, as SQL on PostDetails' row and the item's Kind. */
const SOCIAL_KIND = /** @type {Record<string, string>} */ ({
  posts: "i.Kind NOT IN ('Boost', 'Reply')",
  noboosts: "i.Kind <> 'Boost'",
  noreplies: "i.Kind <> 'Reply'",
  media: "i.Kind IN ('Photo', 'Video')",
  links: "i.Kind = 'Link'",
  polls: "i.Kind = 'Poll'",
});

export const FORUM_SORT = /** @type {Record<string, string>} */ ({
  activity: 'coalesce(t.LastActivityAt, i.PublishedAt)',
  new: 'max(t.Replies - t.RepliesRead, 0)',
  newest: 'i.PublishedAt',
  replies: 't.Replies',
  title: 'i.Name COLLATE NOCASE',
  forum: "coalesce(t.Forum, s.Name, '') COLLATE NOCASE",
  by: "coalesce(i.AuthorKey, '')",
});

/** The Favorites filter's place: 0 off, 1 open favorites (the default), 2 with the Done ones too (Show done, R9). @param {any} p */
const favoritesBind = (p) => (p.favorites ? (p.done ? 2 : 1) : 0);

/** About how many words a minute; the read time bands are 5 and 15 minutes (modules/articles.md, 6.1.2). */
const WPM = 230;
const BANDS = /** @type {Record<string, [number | null, number | null]>} */ ({ short: [null, 5 * WPM], mid: [5 * WPM, 15 * WPM], long: [15 * WPM, null] });

/**
 * A list counts what it shows up to here, then says "1,000+" (Quality step 2): counting
 * every row of a 16,000-article list took most of its time, on every change.
 */
export const LIST_CAP = 1000;

/**
 * The articles a list shows, before the excerpt and the rest are added: every filter, the
 * Older than rule, and the same story from two sources folded to one row (Also in, 6.4) —
 * the earliest copy, unless it's read and a later one isn't.
 * @param {any} p
 */
function articlesShown(p) {
  const dir = p.asc ? 'ASC' : 'DESC';
  return `SELECT i.ID AS id, i.Key AS key, i.Name AS title, i.AuthorName AS author, i.PostURL AS url, i.Kind AS kind, i.AddedBy AS addedBy,
      i.PublishedAt AS publishedAt, i.ChangedAt AS changedAt, i.CreatedAt AS fetchedAt, i.ReadAt AS readAt, i.Progress AS progress,
      i.FavoritedAt AS favoritedAt, i.DoneAt AS doneAt, i.StoryHash AS storyHash, s.Key AS sourceKey, s.Name AS sourceName, c.Name AS categoryName,
      json_extract(s.Rules, '$.skip') AS sourceSkip,
      a.WordCount AS words, a.HasImages AS images, a.CommentCount AS comments, a.IsPaywalled AS paywalled,
      (SELECT count(*) FROM (SELECT 1 ${articlesWhere()} LIMIT ${LIST_CAP + 1})) AS shown
    ${articlesWhere()}
    ORDER BY ${ARTICLE_SORT[p.sort] ?? ARTICLE_SORT.published} ${dir}, i.ID ${dir} LIMIT ?5`;
}

/** The articles a list shows (?1 to ?13, as articleBind gives them), without their order. */
function articlesWhere() {
  return `FROM Posts i LEFT JOIN Feeds s ON s.ID = i.FeedID LEFT JOIN ArticleDetails a ON a.PostID = i.ID
      LEFT JOIN Categories c ON c.ID = i.CategoryShown
    WHERE i.Section = 'Articles' AND NOT i.InTrash AND (?1 = 0 OR i.IsUnread OR i.Key IN (SELECT value FROM json_each(?6)))
      AND (?2 = 0 OR i.IsOpenFavorite OR (?2 = 2 AND i.IsFavorite)) AND (?3 IS NULL OR s.Key = ?3)
      AND (?4 IS NULL OR i.ID IN (SELECT rowid FROM ItemSearch WHERE ItemSearch MATCH ?4))
      AND (?7 IS NULL OR i.AuthorKey = ?7)
      AND (?8 IS NULL OR (?8 = 'You' AND i.AddedBy = 'You') OR (?8 = 'Paywalled' AND (i.Kind = 'Paywalled' OR a.IsPaywalled)) OR (?8 NOT IN ('You', 'Paywalled') AND i.Kind = ?8))
      AND (?9 IS NULL OR a.WordCount >= ?9) AND (?10 IS NULL OR a.WordCount < ?10) AND (?9 IS NULL AND ?10 IS NULL OR a.WordCount IS NOT NULL)
      AND (?11 = 0 OR a.HasImages) AND (?12 = 0 OR (i.ReadAt IS NOT NULL AND i.ChangedAt > i.ReadAt))
      AND (?13 IS NULL OR i.PublishedAt >= ?13 OR i.FavoritedAt IS NOT NULL)
      AND NOT EXISTS (SELECT 1 FROM Posts o WHERE i.StoryHash IS NOT NULL AND o.StoryHash = i.StoryHash AND o.ID < i.ID
        AND o.Section = 'Articles' AND NOT o.InTrash AND (i.ReadAt IS NOT NULL OR o.ReadAt IS NULL))`;
}

/** The values articlesShown's numbered places take. keep: articles opened from the list, kept in it under Unread only so it doesn't jump. @param {any} p */
function articleBind(p) {
  const [min, max] = BANDS[p.time] ?? [null, null];
  return [p.unread === false ? 0 : 1, favoritesBind(p), p.source ?? null, p.fts || null, p.limit ?? 200, JSON.stringify(p.keep ?? []),
    p.author ? String(p.author).trim().toLowerCase() : null, p.kind || null, min, max, p.images ? 1 : 0, p.updated ? 1 : 0, p.olderThan ?? null];
}

/** The Tasks smart lists (R8 step 1; the prototype's): ?1 the start of today, ?2 the start of tomorrow, ?3 now. */
const OPEN_T = "t.Status NOT IN ('Done', 'Dropped')";
const STARTED = '(t.StartAt IS NULL OR t.StartAt <= ?3)';
export const TASK_LISTS = /** @type {Record<string, string>} */ ({
  open: OPEN_T,
  today: `${OPEN_T} AND NOT t.IsSomeday AND t.DueAt < ?2 AND ${STARTED}`,
  overdue: `${OPEN_T} AND NOT t.IsSomeday AND t.DueAt < ?1`,
  upcoming: `${OPEN_T} AND NOT t.IsSomeday AND t.DueAt >= ?1 AND t.DueAt < ?1 + ${7 * DAY}`,
  anytime: `${OPEN_T} AND t.DueAt IS NULL AND NOT t.IsSomeday AND ${STARTED}`,
  someday: `${OPEN_T} AND t.IsSomeday`,
  waiting: "t.Status = 'Waiting'",
  doing: "t.Status = 'Doing'",
  fromposts: `${OPEN_T} AND t.FromItemID IS NOT NULL`,
  // From modules (the prototype's Tasks > Modules): made from a post, a highlight, a source's rule or a module's row (RecordLinks From).
  modules: `${OPEN_T} AND (t.FromItemID IS NOT NULL OR t.FromHighlightID IS NOT NULL OR t.FromSourceID IS NOT NULL
    OR EXISTS (SELECT 1 FROM RecordLinks l WHERE l.FromEntityType = 'Tasks' AND l.FromEntityKey = t.Key AND l.RelationType = 'From' AND l.TrashedAt IS NULL))`,
  favorites: `${OPEN_T} AND t.IsFavorite = 1`,
  // Bills (5.3.4): open tasks with an amount.
  bills: `${OPEN_T} AND EXISTS (SELECT 1 FROM TaskAmounts ta WHERE ta.TaskID = t.ID AND ta.Amount IS NOT NULL)`,
  // Habits (5.3.6): open tasks that are habits.
  habits: `${OPEN_T} AND EXISTS (SELECT 1 FROM TaskHabits h WHERE h.TaskID = t.ID AND h.PerWeek IS NOT NULL)`,
  done: "t.Status IN ('Done', 'Dropped')",
  // The Board: everything but dropped, with what was done this past week.
  board: `t.Status <> 'Dropped' AND (t.Status <> 'Done' OR t.CompletedAt >= ?1 - ${7 * DAY})`,
  // The Calendar: open tasks with a due date.
  dated: `${OPEN_T} AND t.DueAt IS NOT NULL`,
});
/** What each Tasks column sorts by. */
const TASK_SORT = /** @type {Record<string, string>} */ ({
  due: `t.IsSomeday, coalesce(t.DueAt, ${9e15})`, priority: 't.Priority', title: 't.Title COLLATE NOCASE', project: "coalesce(p.Name, '~') COLLATE NOCASE",
  estimate: 'coalesce(t.EstimateMinutes, 0)', status: "CASE t.Status WHEN 'Doing' THEN 0 WHEN 'Open' THEN 1 WHEN 'Waiting' THEN 2 WHEN 'Done' THEN 3 ELSE 4 END",
  created: 't.CreatedAt', completed: 'coalesce(t.CompletedAt, 0)', start: 'coalesce(t.StartAt, 0)',
});
/**
 * Midnight UTC of the day a moment falls on here: how an all-day event's date is kept
 * (core/recurrence.js), so a range's ends can be compared with one by its day.
 * @param {number | null | undefined} ms
 */
const allDayOf = (ms) => { if (ms == null) return null; const d = new Date(ms); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };

const TASK_ROW = `t.Key AS key, t.Title AS title, t.Status AS status, t.WaitingOn AS waitingOn, t.DueAt AS dueAt, t.DueHasTime AS dueHasTime, t.StartAt AS startAt, t.SnoozedFrom AS snoozedFrom,
    t.IsSomeday AS someday, t.Priority AS priority, t.EstimateMinutes AS estimate, t.RepeatRule AS repeat, t.CreatedAt AS createdAt, t.CompletedAt AS completedAt,
    p.Key AS projectKey, p.Name AS project, p.Color AS projectColor, t.ProjectSection AS section,
    (SELECT count(*) FROM Tasks s WHERE s.ParentTaskID = t.ID AND s.TrashedAt IS NULL) AS subs,
    (SELECT count(*) FROM Tasks s WHERE s.ParentTaskID = t.ID AND s.TrashedAt IS NULL AND s.Status = 'Done') AS subsDone,
    t.IsFavorite AS favorite,
    (SELECT ta.Amount FROM TaskAmounts ta WHERE ta.TaskID = t.ID) AS amount, (SELECT ta.Currency FROM TaskAmounts ta WHERE ta.TaskID = t.ID AND ta.Amount IS NOT NULL) AS currency,
    EXISTS (SELECT 1 FROM TaskAmounts ta WHERE ta.TaskID = t.ID) AS hasAmount,
    (SELECT h.PerWeek FROM TaskHabits h WHERE h.TaskID = t.ID) AS perWeek, EXISTS (SELECT 1 FROM TaskHabits h WHERE h.TaskID = t.ID) AS hasHabit,
    EXISTS (SELECT 1 FROM TaskDependencies b JOIN Tasks x ON x.ID = b.BlockedByTaskID WHERE b.TaskID = t.ID AND x.TrashedAt IS NULL AND x.Status NOT IN ('Done', 'Dropped')) AS blocked,
    i.Key AS fromKey, i.Name AS fromTitle, lower(i.Section) AS fromSection,
    (SELECT group_concat(g.Name, ', ') FROM TaskTags tt JOIN Tags g ON g.ID = tt.TagID WHERE tt.TaskID = t.ID AND g.TrashedAt IS NULL) AS tags`;
const TASK_TABLES = ['Tasks', 'Projects', 'Posts', 'TaskTags', 'Tags', 'TaskDependencies', 'TaskAmounts', 'TaskHabits', 'RecordLinks'];

/** A Home widget's filter (1.2.4), as ?1: a category (with its subcategories), a tag or a source; empty = all. */
const WIDGET_FILTER = `(?1 IS NULL
  OR (?1 LIKE 'cat:%' AND i.CategoryShown IN (SELECT c.ID FROM Categories c JOIN CategoryTree ct ON ct.ID = c.ID
    WHERE c.Key = substr(?1, 5) OR ct.ShownParentID = (SELECT ID FROM Categories WHERE Key = substr(?1, 5))))
  OR (?1 LIKE 'tag:%' AND i.ID IN (SELECT it.PostID FROM PostTags it JOIN Tags g ON g.ID = it.TagID WHERE g.Key = substr(?1, 5)))
  OR (?1 LIKE 'src:%' AND i.FeedID = (SELECT ID FROM Feeds WHERE Key = substr(?1, 5))))`;

/** The private categories (0.19; Settings, Privacy), as IDs: the ones named, and their subcategories. Read from
 * the synced setting itself, so every query that leaves them out follows it when it changes. */
const PRIVATE_KEYS = `(SELECT value FROM json_each(coalesce((SELECT SettingValue FROM Settings WHERE SettingKey = 'privacy.privateCategories'), '[]')))`;
const PRIVATE_IDS = `(SELECT pc.ID FROM Categories pc WHERE pc.Key IN ${PRIVATE_KEYS}
    UNION SELECT ct.ID FROM CategoryTree ct JOIN Categories pc ON pc.ID = ct.ShownParentID WHERE pc.Key IN ${PRIVATE_KEYS})`;
/** An episode or video in Up next is out of the pile; other sections' items never are. Over i, the section ?1. */
const NOT_QUEUED = "(?1 NOT IN ('Podcasts', 'Videos') OR NOT EXISTS (SELECT 1 FROM UpNext u WHERE u.PostID = i.ID))";
/** An item that isn't in a private category. @param {string} a the item's alias */
const NOT_PRIVATE = (a) => `(${a}.CategoryShown IS NULL OR ${a}.CategoryShown NOT IN ${PRIVATE_IDS})`;

/** A favorite as Saved's lists show it (R9): its section, source, tags and Why I saved it. */
const SAVED_COLS = `(i.CategoryShown IN ${PRIVATE_IDS}) AS private, i.Key AS key, i.Name AS title, lower(i.Section) AS section, i.PostURL AS url, i.FavoritedAt AS favoritedAt, i.DoneAt AS doneAt, i.ReadAt AS readAt,
    s.Name AS sourceName,
    (SELECT group_concat(g.Name, ', ') FROM PostTags it JOIN Tags g ON g.ID = it.TagID WHERE it.PostID = i.ID AND g.TrashedAt IS NULL) AS tags,
    (SELECT m.Note FROM Highlights m WHERE m.PostID = i.ID AND m.Kind = 'Why I saved it' AND m.TrashedAt IS NULL ORDER BY m.CreatedAt DESC LIMIT 1) AS why`;
const SAVED_ROW = `SELECT ${SAVED_COLS} FROM Posts i LEFT JOIN Feeds s ON s.ID = i.FeedID`;
const SAVED_TABLES = ['Posts', 'Feeds', 'PostTags', 'Tags', 'Highlights', 'Settings', 'Categories'];

// A clash, with what its row is called and where it is (R16, conflicts.open). A stamp ends
// with the device that made it, whose name the sync folder's device list gives.
// This device's own isn't in that list: it's here (keptHere, otherHere); a device whose
// name isn't known yet gives null, and the page says "another device".
const DEVICE_NAME = (/** @type {string} */ stamp) => `(SELECT nullif(d.value ->> 'name', '') FROM SyncState st, json_each(st.Value) d
      WHERE st.Key = 'syncDevices' AND json_valid(st.Value) AND d.value ->> 'id' = substr(${stamp}, 15))`;
const DEVICE_HERE = (/** @type {string} */ stamp) => `(substr(${stamp}, 15) = (SELECT Value FROM SyncState WHERE Key = 'deviceId'))`;
const CONFLICT_ROW = `SELECT * FROM (SELECT f.Key AS key, f.TableName AS tableName, f.RowKey AS rowKey, f.GroupName AS groupName,
      f.KeptValues AS keptValues, f.OtherValues AS otherValues, f.FoundAt AS foundAt,
      f.KeptStamp AS keptStamp, f.OtherStamp AS otherStamp, ${DEVICE_NAME('f.KeptStamp')} AS keptDevice, ${DEVICE_NAME('f.OtherStamp')} AS otherDevice,
      ${DEVICE_HERE('f.KeptStamp')} AS keptHere, ${DEVICE_HERE('f.OtherStamp')} AS otherHere,
      CASE f.TableName
        WHEN 'Tasks' THEN (SELECT Title FROM Tasks WHERE Key = f.RowKey AND TrashedAt IS NULL)
        WHEN 'Projects' THEN (SELECT Name FROM Projects WHERE Key = f.RowKey AND TrashedAt IS NULL)
        WHEN 'JournalEntries' THEN (SELECT coalesce(nullif(Title, ''), EntryDate) FROM JournalEntries WHERE Key = f.RowKey AND TrashedAt IS NULL)
        WHEN 'Categories' THEN (SELECT Name FROM Categories WHERE Key = f.RowKey AND TrashedAt IS NULL)
        WHEN 'Tags' THEN (SELECT Name FROM Tags WHERE Key = f.RowKey AND TrashedAt IS NULL)
        WHEN 'Feeds' THEN (SELECT Name FROM Feeds WHERE Key = f.RowKey AND TrashedAt IS NULL)
        WHEN 'Posts' THEN (SELECT Name FROM Posts WHERE Key = f.RowKey AND NOT InTrash)
        WHEN 'People' THEN (SELECT Name FROM People WHERE Key = f.RowKey AND TrashedAt IS NULL)
        WHEN 'Highlights' THEN (SELECT substr(coalesce(nullif(Note, ''), Quote, ''), 1, 80) FROM Highlights WHERE Key = f.RowKey AND TrashedAt IS NULL)
        WHEN 'SavedViews' THEN (SELECT Name FROM SavedViews WHERE Key = f.RowKey AND TrashedAt IS NULL)
      END AS name,
      CASE f.TableName WHEN 'Feeds' THEN (SELECT lower(Section) FROM Feeds WHERE Key = f.RowKey)
        WHEN 'Posts' THEN (SELECT lower(Section) FROM Posts WHERE Key = f.RowKey) END AS section,
      CASE f.TableName WHEN 'JournalEntries' THEN (SELECT EntryDate FROM JournalEntries WHERE Key = f.RowKey) END AS entryDate
    FROM Conflicts f`;

// ------------------------------------------------------------------ the Journal (R12)
// What an entry links to, as JSON: the table, the key, its name and section where it's on
// this device (a link to something not here yet waits, nameless).
const JOURNAL_LINK = `json_object('table', l.TargetTable, 'key', l.TargetKey,
    'name', CASE l.TargetTable
      WHEN 'Posts' THEN (SELECT Name FROM Posts WHERE Key = l.TargetKey)
      WHEN 'People' THEN (SELECT Name FROM People WHERE Key = l.TargetKey AND TrashedAt IS NULL)
      WHEN 'Tasks' THEN (SELECT Title FROM Tasks WHERE Key = l.TargetKey AND TrashedAt IS NULL)
      WHEN 'Projects' THEN (SELECT Name FROM Projects WHERE Key = l.TargetKey AND TrashedAt IS NULL)
      WHEN 'Feeds' THEN (SELECT Name FROM Feeds WHERE Key = l.TargetKey) END,
    'section', CASE l.TargetTable
      WHEN 'Posts' THEN (SELECT lower(Section) FROM Posts WHERE Key = l.TargetKey)
      WHEN 'Feeds' THEN (SELECT lower(Section) FROM Feeds WHERE Key = l.TargetKey) END)`;
// An entry as the timeline, On this day and the table show it.
const JOURNAL_ROW = `(j.CategoryID IN ${PRIVATE_IDS}) AS private, j.Key AS key, j.Title AS title, j.EntryDate AS date, j.Status AS status, substr(j.Body, 1, 600) AS excerpt, length(j.Body) AS length,
    CASE WHEN trim(j.Body) = '' THEN 0 ELSE length(trim(j.Body)) - length(replace(replace(replace(trim(j.Body), char(10), ' '), char(9), ' '), ' ', '')) + 1 END AS words,
    c.Key AS categoryKey, c.Name AS category,
    (SELECT group_concat(g.Name, ', ') FROM JournalTags jt JOIN Tags g ON g.ID = jt.TagID WHERE jt.EntryID = j.ID AND g.TrashedAt IS NULL) AS tags,
    (SELECT json_group_array(${JOURNAL_LINK}) FROM JournalLinks l WHERE l.EntryID = j.ID AND l.LinkedAt IS NOT NULL) AS links`;
const JOURNAL_TABLES = ['JournalEntries', 'JournalLinks', 'JournalTags', 'Tags', 'Categories', 'Posts', 'People', 'Tasks', 'Projects', 'Feeds', 'Settings'];

/** @type {Record<string, { sql: string | ((p: any) => string), tables: string[], bind: (p: any) => any[], shape: 'rows' | 'row' | 'value' }>} */


export const QUERIES = {
  // ------------------------------------------------------------------ the Sections tab
  // The gray count beside each section (screens.md): unread in five content sections; in
  // Events, what's on in the next seven days and not canceled; in Saved, open favorites; in
  // Tasks, open tasks due by the end of today; in Projects, active projects with an open
  // task due in the next seven days. Home, Search, Journal and Settings have none: a
  // journal isn't something to catch up on.
  'panel.sectionCounts': {
    sql: `SELECT lower(Section) AS section, Unread - CASE WHEN Section = 'Videos' THEN (SELECT count(*) FROM Posts WHERE Section = 'Videos' AND Kind = 'Short' AND IsUnread) ELSE 0 END AS count
        FROM TotalsSection WHERE Section NOT IN ('Events', 'Forums', 'Social')
      -- Social: unread posts, or only posts (no boosts or replies; Settings, Sections, Social).
      UNION ALL SELECT 'social', count(*) FROM Posts i WHERE i.Section = 'Social' AND i.IsUnread
        AND (coalesce((SELECT json_extract(SettingValue, '$') FROM Settings WHERE SettingKey = 'social.badge'), 'unread') <> 'posts' OR i.Kind NOT IN ('Boost', 'Reply'))
        HAVING count(*) > 0
      -- Forums: unread threads, or only the ones you follow (Settings, Sections, Forums).
      UNION ALL SELECT 'forums', count(*) FROM Posts i JOIN ThreadDetails t ON t.PostID = i.ID
        WHERE i.Section = 'Forums' AND i.IsUnread AND (t.FollowedAt IS NOT NULL
          OR coalesce((SELECT json_extract(SettingValue, '$') FROM Settings WHERE SettingKey = 'forums.badge'), 'unread') <> 'followed')
        HAVING count(*) > 0
      -- Events: the next seven days, from the events with a date in them (not every item).
      UNION ALL SELECT 'events', count(*) FROM Posts i JOIN EventDetails e ON e.PostID = i.ID
        WHERE i.ID IN (SELECT PostID FROM EventDetails WHERE Recurrence IS NULL AND StartsAt >= ?1 AND StartsAt < ?1 + ${7 * DAY}
            UNION SELECT PostID FROM EventDates WHERE StartsAt >= ?1 AND StartsAt < ?1 + ${7 * DAY})
          AND NOT i.InTrash AND e.Status <> 'Canceled'
      -- Saved: favorites not Done, or all of them (Settings, Sections, Saved).
      UNION ALL SELECT 'saved', coalesce(sum(CASE coalesce((SELECT json_extract(SettingValue, '$') FROM Settings WHERE SettingKey = 'saved.badge'), 'notdone')
        WHEN 'all' THEN Favorites ELSE OpenFavorites END), 0) FROM TotalsSection
      -- Tasks: due today or overdue, only overdue, or no count (Settings, Sections, Tasks).
      UNION ALL SELECT 'tasks', count(*) FROM Tasks WHERE ${OPEN_TASK} AND NOT IsSomeday AND ParentTaskID IS NULL
        AND DueAt < CASE coalesce((SELECT json_extract(SettingValue, '$') FROM Settings WHERE SettingKey = 'tasks.badge'), 'today')
          WHEN 'overdue' THEN ?2 - ${DAY} WHEN 'none' THEN -1 ELSE ?2 END
      UNION ALL SELECT 'projects', count(*) FROM Projects p WHERE p.TrashedAt IS NULL AND p.Status IN ('Active', 'On hold')
        AND EXISTS (SELECT 1 FROM Tasks t WHERE t.ProjectID = p.ID AND t.${OPEN_TASK.replaceAll(' AND ', ' AND t.')} AND t.DueAt < ?1 + ${7 * DAY})`,
    tables: ['TotalsSection', 'Posts', 'EventDetails', 'EventDates', 'Tasks', 'Projects', 'ThreadDetails', 'Settings'],
    bind: (p) => [p.now, p.todayEnd],
    shape: 'rows',
  },
  // Inside each content section, the categories with items there (a subcategory's count
  // rolls up into its category), each with its unread count.
  'panel.sectionCategories': {
    sql: `SELECT lower(t.Section) AS section, top.Key AS key, top.Name AS name, top.Color AS color, top.Position AS position,
        sum(t.Posts) AS items, sum(t.Unread) AS unread
      FROM TotalsCategory t JOIN Categories c ON c.ID = t.CategoryID JOIN CategoryTree ct ON ct.ID = c.ID
      JOIN Categories top ON top.ID = coalesce(ct.ShownParentID, c.ID)
      WHERE c.TrashedAt IS NULL AND top.TrashedAt IS NULL AND t.Posts > 0
      GROUP BY t.Section, top.ID`,
    tables: ['TotalsCategory', 'Categories'],
    bind: () => [],
    shape: 'rows',
  },

  // ------------------------------------------------------------------ the Taxonomy tab
  // Every category and subcategory, with the key of the parent it shows under (CategoryTree);
  // the page builds the tree.
  'panel.categories': {
    sql: `SELECT c.Key AS key, p.Key AS parentKey, c.Name AS name, c.Color AS color, c.Position AS position
      FROM Categories c JOIN CategoryTree ct ON ct.ID = c.ID LEFT JOIN Categories p ON p.ID = ct.ShownParentID AND p.TrashedAt IS NULL
      WHERE c.TrashedAt IS NULL`,
    tables: ['Categories'],
    bind: () => [],
    shape: 'rows',
  },
  // What's filed on each category, by section: the sections under a category or
  // subcategory, and its own count. Posts with no category are the Unfiled entry (key null).
  'panel.categoryTotals': {
    sql: `SELECT c.Key AS key, lower(t.Section) AS section, t.Posts AS items, t.Unread AS unread
      FROM TotalsCategory t LEFT JOIN Categories c ON c.ID = t.CategoryID
      WHERE t.Posts > 0 AND (t.CategoryID = 0 OR c.TrashedAt IS NULL)`,
    tables: ['TotalsCategory', 'Categories'],
    bind: () => [],
    shape: 'rows',
  },
  'panel.tags': {
    sql: `SELECT g.Key AS key, g.Name AS name, g.Color AS color, g.Position AS position,
        coalesce(sum(t.Posts), 0) AS items, coalesce(sum(t.Unread), 0) AS unread
      FROM Tags g LEFT JOIN TotalsTag t ON t.TagID = g.ID
      WHERE g.TrashedAt IS NULL GROUP BY g.ID`,
    tables: ['Tags', 'TotalsTag'],
    bind: () => [],
    shape: 'rows',
  },

  // ------------------------------------------------------------------ the Feeds tab
  // Every source you follow, by section, with its health and unread count. Muted sources
  // are listed (they're yours) but count nothing.
  'panel.sources': {
    sql: `SELECT s.Key AS key, lower(s.Section) AS section, s.Name AS name, s.SourceKind AS kind, s.Status AS status, s.Health AS health,
        s.LastSuccessAt AS lastSuccessAt, c.Key AS categoryKey, CASE WHEN s.Status = 'Muted' THEN 0 ELSE coalesce(t.Unread, 0) END AS unread
      FROM Feeds s LEFT JOIN TotalsSource t ON t.FeedID = s.ID LEFT JOIN Categories c ON c.ID = s.CategoryID
      WHERE s.TrashedAt IS NULL`,
    tables: ['Feeds', 'TotalsSource', 'Categories'],
    bind: () => [],
    shape: 'rows',
  },
  // The People entry's count: same-person questions waiting for an answer (round 3).
  'panel.peopleQuestions': {
    sql: 'SELECT count(*) FROM (SELECT DISTINCT PersonID, Kind, Value, FeedID FROM PersonSuggestions)',
    tables: ['People', 'PersonIdentities', 'Posts', 'EpisodePeople'],
    bind: () => [],
    shape: 'value',
  },

  // ------------------------------------------------------------------ the status line and Needs attention
  'frame.needsAttention': {
    sql: `SELECT s.Key AS key, lower(s.Section) AS section, s.Name AS name, s.Health AS health, s.ErrorCount AS errors,
        s.LastSuccessAt AS lastSuccessAt, s.FeedURL AS address
      FROM Feeds s WHERE s.TrashedAt IS NULL AND s.Status = 'Following' AND s.Health IN ${NEEDS_YOU}
      ORDER BY s.Name COLLATE NOCASE`,
    tables: ['Feeds'],
    bind: () => [],
    shape: 'rows',
  },

  // ------------------------------------------------------------------ Following
  // Every source, for Following's table: what it is, where it's filed, how it's checked.
  // Busy sources you rarely open (round 13; Following): in the last two weeks, 30 or more
  // arrived and you opened, began or kept fewer than one in twenty. Only where opening
  // leaves a mark (Articles, Podcasts, Videos), only sources followed a week or more, and
  // not those already counted read on arrival.
  'following.busy': {
    sql: `SELECT s.Key AS key, s.Name AS name, lower(s.Section) AS section, s.Rules AS rules, count(*) AS got,
        sum(coalesce(i.Progress, 0) > 0 OR i.FavoritedAt IS NOT NULL) AS opened
      FROM Feeds s JOIN Posts i ON i.FeedID = s.ID AND i.CreatedAt >= ?1
      WHERE s.TrashedAt IS NULL AND s.Status = 'Following' AND s.Section IN ('Articles', 'Podcasts', 'Videos') AND s.CreatedAt <= ?2
        AND coalesce(json_extract(s.Rules, '$.readOnArrival'), 0) = 0
      GROUP BY s.ID HAVING count(*) >= 30 AND opened * 20 < count(*)
      ORDER BY count(*) DESC LIMIT 8`,
    tables: ['Feeds', 'Posts'],
    bind: (p) => [p.since, p.followedBefore],
    shape: 'rows',
  },
  'frame.following': {
    sql: `SELECT s.Key AS key, lower(s.Section) AS section, s.Name AS name, s.SourceKind AS kind, s.Platform AS platform,
        s.FeedURL AS address, s.WebsiteURL AS website, s.Status AS status, s.Health AS health, s.FetchScope AS scope,
        s.CheckEveryMinutes AS checkEvery, s.LastFetchedAt AS lastFetchedAt, s.LastSuccessAt AS lastSuccessAt, s.CreatedAt AS followedAt,
        c.Key AS categoryKey, c.Name AS categoryName, coalesce(t.Posts, 0) AS items, coalesce(t.Unread, 0) AS unread,
        (SELECT max(i.PublishedAt) FROM Posts i WHERE i.FeedID = s.ID) AS lastItemAt,
        (SELECT count(*) FROM Posts i WHERE i.FeedID = s.ID AND i.PublishedAt >= ?1 - ${8 * 7 * DAY}) AS lastEightWeeks,
        EXISTS (SELECT 1 FROM Posts i WHERE i.FeedID = s.ID AND (i.ReadAt IS NOT NULL OR i.Progress IS NOT NULL)) AS opened
      FROM Feeds s LEFT JOIN TotalsSource t ON t.FeedID = s.ID LEFT JOIN Categories c ON c.ID = s.CategoryID
      WHERE s.TrashedAt IS NULL ORDER BY s.Name COLLATE NOCASE`,
    tables: ['Feeds', 'TotalsSource', 'Categories', 'Posts'],
    bind: (p) => [p.now ?? Date.now()],
    shape: 'rows',
  },

  // ------------------------------------------------------------------ the Trash
  // What's in the Trash, newest first, from every table that has one. Rows deleted along
  // with another (a source's items, a category's subcategories) are counted under it.
  'frame.trash': {
    sql: `SELECT * FROM (
        SELECT 'Feeds' AS kind, Key AS key, Name AS name, lower(Section) AS section, TrashedAt AS trashedAt,
          (SELECT count(*) FROM Posts i WHERE i.FeedID = s.ID AND i.FavoritedAt IS NULL) AS alongside FROM Feeds s WHERE TrashedAt IS NOT NULL AND TrashedWith IS NULL
        UNION ALL SELECT 'Posts', Key, Name, lower(Section), TrashedAt, 0 FROM Posts WHERE TrashedAt IS NOT NULL AND TrashedWith IS NULL
        UNION ALL SELECT 'Categories', Key, Name, NULL, TrashedAt, (SELECT count(*) FROM Categories x WHERE x.TrashedWith = c.Key) FROM Categories c WHERE TrashedAt IS NOT NULL AND TrashedWith IS NULL
        UNION ALL SELECT 'Tags', Key, Name, NULL, TrashedAt, 0 FROM Tags WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Projects', Key, Name, NULL, TrashedAt, (SELECT count(*) FROM Tasks x WHERE x.TrashedWith = p.Key) FROM Projects p WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Tasks', Key, Title, NULL, TrashedAt, 0 FROM Tasks WHERE TrashedAt IS NOT NULL AND TrashedWith IS NULL
        UNION ALL SELECT 'JournalEntries', Key, coalesce(Title, EntryDate), NULL, TrashedAt, 0 FROM JournalEntries WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Highlights', Key, substr(coalesce(Note, Quote, ''), 1, 120), NULL, TrashedAt, 0 FROM Highlights WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'People', Key, Name, NULL, TrashedAt, 0 FROM People WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Goals', Key, Name, NULL, TrashedAt, 0 FROM Goals WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'PersonDocuments', Key, coalesce(Name, DocumentType), NULL, TrashedAt, 0 FROM PersonDocuments WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Lists', Key, Name, NULL, TrashedAt, (SELECT count(*) FROM ListItems x WHERE x.ListID = l.ID) FROM Lists l WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'PersonOrganizations', p.Key, coalesce(p.JobTitle, o.Name), NULL, p.TrashedAt, 0 FROM PersonOrganizations p JOIN Organizations o ON o.ID = p.OrganizationID WHERE p.TrashedAt IS NOT NULL
        UNION ALL SELECT 'PersonSkills', p.Key, s.Name, NULL, p.TrashedAt, 0 FROM PersonSkills p JOIN Skills s ON s.ID = p.SkillID WHERE p.TrashedAt IS NOT NULL
        UNION ALL SELECT 'Achievements', Key, Name, NULL, TrashedAt, 0 FROM Achievements WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'PersonCertifications', p.Key, c.Name, NULL, p.TrashedAt, 0 FROM PersonCertifications p JOIN Certifications c ON c.ID = p.CertificationID WHERE p.TrashedAt IS NOT NULL
        UNION ALL SELECT 'PersonCourses', p.Key, c.Name, NULL, p.TrashedAt, 0 FROM PersonCourses p JOIN Courses c ON c.ID = p.CourseID WHERE p.TrashedAt IS NOT NULL
        UNION ALL SELECT 'PersonEducation', p.Key, p.Credential || ', ' || o.Name, NULL, p.TrashedAt, 0 FROM PersonEducation p JOIN Organizations o ON o.ID = p.OrganizationID WHERE p.TrashedAt IS NOT NULL
        UNION ALL SELECT 'Vehicles', v.Key, coalesce(v.Nickname, trim(coalesce(v.ModelYear, '') || ' ' || coalesce(md.Name, ''))), NULL, v.TrashedAt, 0 FROM Vehicles v LEFT JOIN VehicleModels md ON md.ID = v.VehicleModelID WHERE v.TrashedAt IS NOT NULL
        UNION ALL SELECT 'ServiceRecords', Key, ServiceType || ', ' || ServiceDate, NULL, TrashedAt, 0 FROM ServiceRecords WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'FuelLogs', Key, strftime('%Y-%m-%d', FilledAt / 1000, 'unixepoch'), NULL, TrashedAt, 0 FROM FuelLogs WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Homes', Key, Name, NULL, TrashedAt, 0 FROM Homes WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Appliances', Key, ApplianceType, NULL, TrashedAt, 0 FROM Appliances WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Belongings', Key, Name, NULL, TrashedAt, 0 FROM Belongings WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Pets', Key, Name, NULL, TrashedAt, 0 FROM Pets WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'SoftwareInstallations', Key, (SELECT p.Name || ' ' || v.VersionNumber FROM SoftwareVersions v JOIN SoftwareProducts p ON p.ID = v.SoftwareProductID WHERE v.ID = SoftwareInstallations.SoftwareVersionID), NULL, TrashedAt, 0 FROM SoftwareInstallations WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'SoftwareVersions', Key, (SELECT p.Name FROM SoftwareProducts p WHERE p.ID = SoftwareVersions.SoftwareProductID) || ' ' || VersionNumber, NULL, TrashedAt, 0 FROM SoftwareVersions WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'SoftwareLicenses', Key, (SELECT p.Name FROM SoftwareProducts p WHERE p.ID = SoftwareLicenses.SoftwareProductID), NULL, TrashedAt, 0 FROM SoftwareLicenses WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'SoftwareProducts', Key, Name, NULL, TrashedAt, 0 FROM SoftwareProducts WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Bookmarks', Key, Name, NULL, TrashedAt, 0 FROM Bookmarks WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Sightings', Key, PlaceName, NULL, TrashedAt, 0 FROM Sightings WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Species', Key, CommonName, NULL, TrashedAt, 0 FROM Species WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'LocalEvents', Key, Name, NULL, TrashedAt, 0 FROM LocalEvents WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'HistoryNotes', Key, Title, NULL, TrashedAt, 0 FROM HistoryNotes WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'HistoricPlaces', Key, Name, NULL, TrashedAt, 0 FROM HistoricPlaces WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'CommunityGroups', Key, Name, NULL, TrashedAt, 0 FROM CommunityGroups WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'LocalServices', Key, Name, NULL, TrashedAt, 0 FROM LocalServices WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Permits', Key, Name, NULL, TrashedAt, 0 FROM Permits WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'LocalRules', Key, Name, NULL, TrashedAt, 0 FROM LocalRules WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Specials', Key, Name, NULL, TrashedAt, 0 FROM Specials WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Shows', Key, Name, NULL, TrashedAt, 0 FROM Shows WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'RadioStations', Key, Name, NULL, TrashedAt, 0 FROM RadioStations WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Creators', Key, Name, NULL, TrashedAt, 0 FROM Creators WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Venues', Key, Name, NULL, TrashedAt, 0 FROM Venues WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Datasets', Key, Name, NULL, TrashedAt, 0 FROM Datasets WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'LibraryLoans', Key, Title, NULL, TrashedAt, 0 FROM LibraryLoans WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'LibraryCards', Key, Name, NULL, TrashedAt, 0 FROM LibraryCards WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Attractions', Key, Name, NULL, TrashedAt, 0 FROM Attractions WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Candidates', Key, Name, NULL, TrashedAt, 0 FROM Candidates WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Elections', Key, Name, NULL, TrashedAt, 0 FROM Elections WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'CourtCases', Key, Name, NULL, TrashedAt, 0 FROM CourtCases WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Rights', Key, Name, NULL, TrashedAt, 0 FROM Rights WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Laws', Key, Name, NULL, TrashedAt, 0 FROM Laws WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'GovernmentBodies', Key, BodyType, NULL, TrashedAt, 0 FROM GovernmentBodies WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'CopingTools', Key, Name, NULL, TrashedAt, 0 FROM CopingTools WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'GroomingVisits', Key, VisitType, NULL, TrashedAt, 0 FROM GroomingVisits WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'CareProducts', Key, Name, NULL, TrashedAt, 0 FROM CareProducts WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'CareRoutines', Key, Name, NULL, TrashedAt, 0 FROM CareRoutines WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'DentalTreatments', Key, Procedure, NULL, TrashedAt, 0 FROM DentalTreatments WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'NutritionTargets', Key, Nutrient, NULL, TrashedAt, 0 FROM NutritionTargets WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'LoanDetails', Key, LoanType, NULL, TrashedAt, 0 FROM LoanDetails WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'PayStubs', Key, PayDate, NULL, TrashedAt, 0 FROM PayStubs WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'IncomeSources', Key, Name, NULL, TrashedAt, 0 FROM IncomeSources WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'FreeWins', Key, Prize, NULL, TrashedAt, 0 FROM FreeWins WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'FreeOpportunities', Key, Name, NULL, TrashedAt, 0 FROM FreeOpportunities WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'CreditDisputes', Key, Item, NULL, TrashedAt, 0 FROM CreditDisputes WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'CreditFreezes', Key, Bureau, NULL, TrashedAt, 0 FROM CreditFreezes WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'CreditReports', Key, Bureau, NULL, TrashedAt, 0 FROM CreditReports WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'CreditScores', Key, Score, NULL, TrashedAt, 0 FROM CreditScores WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Vaccinations', v.Key, v.VaccineName || coalesce(', ' || p.Name, ''), NULL, v.TrashedAt, 0 FROM Vaccinations v LEFT JOIN Pets p ON p.ID = v.PetID WHERE v.TrashedAt IS NOT NULL
        UNION ALL SELECT 'Appointments', a.Key, a.AppointmentType || coalesce(', ' || p.Name, ''), NULL, a.TrashedAt, 0 FROM Appointments a LEFT JOIN Pets p ON p.ID = a.PetID WHERE a.TrashedAt IS NOT NULL
        UNION ALL SELECT 'Collections', Key, Name, NULL, TrashedAt, 0 FROM Collections WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'CollectibleItems', Key, Name, NULL, TrashedAt, 0 FROM CollectibleItems WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Gardens', Key, Name, NULL, TrashedAt, 0 FROM Gardens WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'PlantSpecies', Key, CommonName, NULL, TrashedAt, 0 FROM PlantSpecies WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Plantings', p.Key, coalesce(p.Nickname, s.CommonName), NULL, p.TrashedAt, 0 FROM Plantings p JOIN PlantSpecies s ON s.ID = p.PlantSpeciesID WHERE p.TrashedAt IS NOT NULL
        UNION ALL SELECT 'PlantCareSchedules', c.Key, c.CareType || ', ' || coalesce(p.Nickname, s.CommonName), NULL, c.TrashedAt, 0 FROM PlantCareSchedules c JOIN Plantings p ON p.ID = c.PlantingID JOIN PlantSpecies s ON s.ID = p.PlantSpeciesID WHERE c.TrashedAt IS NOT NULL
        UNION ALL SELECT 'PlantCareLogs', l.Key, l.CareType || ', ' || coalesce(p.Nickname, s.CommonName), NULL, l.TrashedAt, 0 FROM PlantCareLogs l JOIN Plantings p ON p.ID = l.PlantingID JOIN PlantSpecies s ON s.ID = p.PlantSpeciesID WHERE l.TrashedAt IS NOT NULL
        UNION ALL SELECT 'PersonMedications', pm.Key, m.Name, NULL, pm.TrashedAt, 0 FROM PersonMedications pm JOIN Medications m ON m.ID = pm.MedicationID WHERE pm.TrashedAt IS NOT NULL
        UNION ALL SELECT 'MedicalConditions', Key, Name, NULL, TrashedAt, 0 FROM MedicalConditions WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'HealthMeasurements', Key, coalesce(Name, MeasurementType) || ', ' || Value || ' ' || Unit, NULL, TrashedAt, 0 FROM HealthMeasurements WHERE TrashedAt IS NOT NULL AND NOT Key GLOB '*:dia'
        UNION ALL SELECT 'Workouts', Key, coalesce(Name, WorkoutType), NULL, TrashedAt, 0 FROM Workouts WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'SleepLog', Key, date(SleepEnd / 1000, 'unixepoch'), NULL, TrashedAt, 0 FROM SleepLog WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Recipes', Key, Name, NULL, TrashedAt, 0 FROM Recipes WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'PlannedMeals', p.Key, coalesce(p.Name, r.Name, p.MealType) || ', ' || p.MealDate, NULL, p.TrashedAt, 0 FROM PlannedMeals p LEFT JOIN Recipes r ON r.ID = p.RecipeID WHERE p.TrashedAt IS NOT NULL
        UNION ALL SELECT 'PantryItems', Key, Name, NULL, TrashedAt, 0 FROM PantryItems WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'ShoppingListItems', Key, Name, NULL, TrashedAt, 0 FROM ShoppingListItems WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'FoodLog', Key, Name, NULL, TrashedAt, 0 FROM FoodLog WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Accounts', Key, Name, NULL, TrashedAt, 0 FROM Accounts WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'BudgetLines', Key, Name, NULL, TrashedAt, 0 FROM BudgetLines WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Transactions', Key, coalesce(PayeeName, printf('%.2f', Amount)) || ', ' || TransactionDate, NULL, TrashedAt, 0 FROM Transactions WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'TaxReturns', Key, TaxYear || ' ' || Jurisdiction, NULL, TrashedAt, 0 FROM TaxReturns WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'TaxDocuments', Key, DocumentType || ', ' || TaxYear, NULL, TrashedAt, 0 FROM TaxDocuments WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'HardwareItems', i.Key, coalesce(i.Name, m.Name), NULL, i.TrashedAt, 0 FROM HardwareItems i JOIN HardwareModels m ON m.ID = i.HardwareModelID WHERE i.TrashedAt IS NOT NULL
        UNION ALL SELECT 'OnlineAccounts', a.Key, o.Name, NULL, a.TrashedAt, 0 FROM OnlineAccounts a JOIN Organizations o ON o.ID = a.OrganizationID WHERE a.TrashedAt IS NOT NULL
        UNION ALL SELECT 'Websites', Key, Name, NULL, TrashedAt, 0 FROM Websites WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Domains', Key, Name, NULL, TrashedAt, 0 FROM Domains WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Occasions', Key, Name, NULL, TrashedAt, 0 FROM Occasions WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'GiftIdeas', Key, Name, NULL, TrashedAt, 0 FROM GiftIdeas WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Gifts', Key, Description, NULL, TrashedAt, 0 FROM Gifts WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Notes', Key, coalesce(Name, substr(Content, 1, 80)), NULL, TrashedAt, 0 FROM Notes WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'MaintenanceSchedules', Key, Name, NULL, TrashedAt, 0 FROM MaintenanceSchedules WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'MaintenanceLogs', Key, Description || ', ' || DoneDate, NULL, TrashedAt, 0 FROM MaintenanceLogs WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'RecurringTransactions', Key, PayeeName, NULL, TrashedAt, 0 FROM RecurringTransactions WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'PersonWorks', w.Key, k.Name, NULL, w.TrashedAt, 0 FROM PersonWorks w JOIN Works k ON k.ID = w.WorkID WHERE w.TrashedAt IS NOT NULL
        UNION ALL SELECT 'Interests', Key, Name, NULL, TrashedAt, 0 FROM Interests WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Trips', Key, Name, NULL, TrashedAt, 0 FROM Trips WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'ItineraryItems', Key, Name, NULL, TrashedAt, 0 FROM ItineraryItems WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'Reservations', Key, Name, NULL, TrashedAt, 0 FROM Reservations WHERE TrashedAt IS NOT NULL AND ReservationType <> 'Flight'
        UNION ALL SELECT 'PackingItems', Key, Name, NULL, TrashedAt, 0 FROM PackingItems WHERE TrashedAt IS NOT NULL
        UNION ALL SELECT 'FlightSegments', f.Key, trim(coalesce(f.FlightNumber || ' ', '') || d.Code || ' to ' || a.Code), NULL, f.TrashedAt, 0
          FROM FlightSegments f JOIN Airports d ON d.ID = f.DepartureAirportID JOIN Airports a ON a.ID = f.ArrivalAirportID WHERE f.TrashedAt IS NOT NULL
        UNION ALL SELECT 'Contacts', c.Key, p.Name, NULL, c.TrashedAt, 0 FROM Contacts c JOIN People p ON p.ID = c.PersonID WHERE c.TrashedAt IS NOT NULL
        UNION ALL SELECT 'Interactions', i.Key, p.Name || ', ' || i.InteractionDate, NULL, i.TrashedAt, 0 FROM Interactions i JOIN People p ON p.ID = i.ContactPersonID WHERE i.TrashedAt IS NOT NULL
      ) ORDER BY trashedAt DESC LIMIT 500`,
    tables: ['Feeds', 'Posts', 'Categories', 'Tags', 'Projects', 'Tasks', 'JournalEntries', 'Highlights', 'People', 'Goals', 'PersonDocuments', 'Lists', 'ListItems',
      'PersonOrganizations', 'Organizations', 'PersonSkills', 'Skills', 'Achievements', 'PersonCertifications', 'Certifications', 'PersonEducation', 'PersonCourses', 'Courses', 'Contacts', 'Interactions', 'RecurringTransactions', 'Vehicles', 'VehicleModels', 'ServiceRecords', 'FuelLogs', 'Homes', 'Appliances', 'Belongings', 'MaintenanceSchedules', 'MaintenanceLogs', 'PersonWorks', 'Works', 'Interests', 'Pets', 'Vaccinations', 'Appointments', 'Collections', 'CollectibleItems', 'Gardens', 'PlantSpecies', 'Plantings', 'PlantCareSchedules', 'PlantCareLogs', 'PersonMedications', 'Medications', 'MedicalConditions', 'HealthMeasurements', 'Workouts', 'SleepLog', 'Recipes', 'PlannedMeals', 'PantryItems', 'ShoppingListItems', 'FoodLog', 'Accounts', 'BudgetLines', 'Transactions', 'TaxReturns', 'TaxDocuments', 'HardwareItems', 'HardwareModels', 'OnlineAccounts', 'Websites', 'Domains', 'Occasions', 'GiftIdeas', 'Gifts', 'Notes', 'Trips', 'ItineraryItems', 'Reservations', 'PackingItems', 'FlightSegments', 'Airports'],
    bind: () => [],
    shape: 'rows',
  },

  // What went to the Trash along with a row (TrashedWith), so restoring brings it back too
  // (db/v2/trash.js restore, worked out here and sent as changes).
  'frame.trashedWith': {
    sql: `SELECT 'Posts' AS t, Key AS key FROM Posts WHERE TrashedWith = ?1
      UNION ALL SELECT 'Categories', Key FROM Categories WHERE TrashedWith = ?1
      UNION ALL SELECT 'Feeds', Key FROM Feeds WHERE TrashedWith = ?1
      UNION ALL SELECT 'Tasks', Key FROM Tasks WHERE TrashedWith = ?1`,
    tables: ['Posts', 'Categories', 'Feeds', 'Tasks'],
    bind: (p) => [p.key],
    shape: 'rows',
  },
  // A source deleted for good takes its items with it, except favorites (0.9.2).
  'frame.sourceItemsDue': {
    sql: 'SELECT Key AS key FROM Posts WHERE FavoritedAt IS NULL AND FeedID = (SELECT ID FROM Feeds WHERE Key = ?)',
    tables: ['Posts', 'Feeds'],
    bind: (p) => [p.key],
    shape: 'rows',
  },
  // What emptying the Trash deletes for good (db/v2/trash.js emptyTrash): everything put
  // there before ?1, and a trashed source's items except favorites; children first, so
  // the deletes go in an order every device can apply.
  'frame.trashDue': {
    sql: `SELECT t, key FROM (
        SELECT 1 AS o, 'JournalEntries' AS t, Key AS key FROM JournalEntries WHERE TrashedAt < ?1
        UNION ALL SELECT 2, 'Highlights', Key FROM Highlights WHERE TrashedAt < ?1
        UNION ALL SELECT 3, 'Tasks', Key FROM Tasks WHERE TrashedAt < ?1
        UNION ALL SELECT 4, 'Posts', Key FROM Posts WHERE TrashedAt < ?1
          OR (FavoritedAt IS NULL AND FeedID IN (SELECT ID FROM Feeds WHERE TrashedAt < ?1))
        UNION ALL SELECT 5, 'SavedViews', Key FROM SavedViews WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'MutedWords', Key FROM MutedWords WHERE TrashedAt < ?1
        UNION ALL SELECT 7, 'Projects', Key FROM Projects WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Goals', Key FROM Goals WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'PersonDocuments', Key FROM PersonDocuments WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Lists', Key FROM Lists WHERE TrashedAt < ?1
        UNION ALL SELECT 7, 'Achievements', Key FROM Achievements WHERE TrashedAt < ?1
        UNION ALL SELECT 7, 'PersonSkills', Key FROM PersonSkills WHERE TrashedAt < ?1
        UNION ALL SELECT 7, 'PersonCertifications', Key FROM PersonCertifications WHERE TrashedAt < ?1
        UNION ALL SELECT 7, 'PersonCourses', Key FROM PersonCourses WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'PersonOrganizations', Key FROM PersonOrganizations WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'PersonEducation', Key FROM PersonEducation WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'Interactions', Key FROM Interactions WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'RecurringTransactions', Key FROM RecurringTransactions WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'ServiceRecords', Key FROM ServiceRecords WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'FuelLogs', Key FROM FuelLogs WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'OdometerReadings', Key FROM OdometerReadings WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'VehicleRegistrations', Key FROM VehicleRegistrations WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'ServiceReminders', Key FROM ServiceReminders WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Vehicles', Key FROM Vehicles WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'SoftwareInstallations', Key FROM SoftwareInstallations WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'SoftwareVersions', Key FROM SoftwareVersions WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'SoftwareLicenses', Key FROM SoftwareLicenses WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'SoftwareProducts', Key FROM SoftwareProducts WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Bookmarks', Key FROM Bookmarks WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Sightings', Key FROM Sightings WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Species', Key FROM Species WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'LocalEvents', Key FROM LocalEvents WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'HistoryNotes', Key FROM HistoryNotes WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'HistoricPlaces', Key FROM HistoricPlaces WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'CommunityGroups', Key FROM CommunityGroups WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'LocalServices', Key FROM LocalServices WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Permits', Key FROM Permits WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'LocalRules', Key FROM LocalRules WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Specials', Key FROM Specials WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Shows', Key FROM Shows WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'RadioStations', Key FROM RadioStations WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Creators', Key FROM Creators WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Venues', Key FROM Venues WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Datasets', Key FROM Datasets WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'LibraryLoans', Key FROM LibraryLoans WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'LibraryCards', Key FROM LibraryCards WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Attractions', Key FROM Attractions WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Candidates', Key FROM Candidates WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Elections', Key FROM Elections WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'CourtCases', Key FROM CourtCases WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Rights', Key FROM Rights WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Laws', Key FROM Laws WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'GovernmentBodies', Key FROM GovernmentBodies WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'CopingTools', Key FROM CopingTools WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'GroomingVisits', Key FROM GroomingVisits WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'CareProducts', Key FROM CareProducts WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'CareRoutines', Key FROM CareRoutines WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'DentalTreatments', Key FROM DentalTreatments WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'NutritionTargets', Key FROM NutritionTargets WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'LoanDetails', Key FROM LoanDetails WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'PayStubs', Key FROM PayStubs WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'IncomeSources', Key FROM IncomeSources WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'FreeWins', Key FROM FreeWins WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'FreeOpportunities', Key FROM FreeOpportunities WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'CreditDisputes', Key FROM CreditDisputes WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'CreditFreezes', Key FROM CreditFreezes WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'CreditReports', Key FROM CreditReports WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'CreditScores', Key FROM CreditScores WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'MaintenanceLogs', Key FROM MaintenanceLogs WHERE TrashedAt < ?1
        UNION ALL SELECT 7, 'MaintenanceSchedules', Key FROM MaintenanceSchedules WHERE TrashedAt < ?1
        UNION ALL SELECT 7, 'Appliances', Key FROM Appliances WHERE TrashedAt < ?1
        UNION ALL SELECT 7, 'Belongings', Key FROM Belongings WHERE TrashedAt < ?1
        UNION ALL SELECT 5, 'Vaccinations', Key FROM Vaccinations WHERE TrashedAt < ?1
        UNION ALL SELECT 5, 'Appointments', Key FROM Appointments WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Pets', Key FROM Pets WHERE TrashedAt < ?1
        UNION ALL SELECT 5, 'CollectibleItems', Key FROM CollectibleItems WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Collections', Key FROM Collections WHERE TrashedAt < ?1
        UNION ALL SELECT 4, 'PlantCareLogs', Key FROM PlantCareLogs WHERE TrashedAt < ?1
        UNION ALL SELECT 4, 'PlantCareSchedules', Key FROM PlantCareSchedules WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'Plantings', Key FROM Plantings WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'PlantSpecies', Key FROM PlantSpecies WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Gardens', Key FROM Gardens WHERE TrashedAt < ?1
        UNION ALL SELECT 4, 'MedicationDoses', Key FROM MedicationDoses WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'PersonMedications', Key FROM PersonMedications WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'MedicalConditions', Key FROM MedicalConditions WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'HealthMeasurements', Key FROM HealthMeasurements WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Workouts', Key FROM Workouts WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'SleepLog', Key FROM SleepLog WHERE TrashedAt < ?1
        UNION ALL SELECT 4, 'RecipeIngredients', Key FROM RecipeIngredients WHERE TrashedAt < ?1
        UNION ALL SELECT 4, 'PlannedMeals', Key FROM PlannedMeals WHERE TrashedAt < ?1
        UNION ALL SELECT 4, 'FoodLog', Key FROM FoodLog WHERE TrashedAt < ?1
        UNION ALL SELECT 4, 'Transactions', Key FROM Transactions WHERE TrashedAt < ?1
        UNION ALL SELECT 4, 'TaxDocuments', Key FROM TaxDocuments WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'TaxReturns', Key FROM TaxReturns WHERE TrashedAt < ?1
        UNION ALL SELECT 4, 'HardwareItems', Key FROM HardwareItems WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'OnlineAccounts', Key FROM OnlineAccounts WHERE TrashedAt < ?1
        UNION ALL SELECT 4, 'Websites', Key FROM Websites WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'Domains', Key FROM Domains WHERE TrashedAt < ?1
        UNION ALL SELECT 4, 'Gifts', Key FROM Gifts WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'GiftIdeas', Key FROM GiftIdeas WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'Occasions', Key FROM Occasions WHERE TrashedAt < ?1
        UNION ALL SELECT 4, 'Notes', Key FROM Notes WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'BudgetLines', Key FROM BudgetLines WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Accounts', Key FROM Accounts WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'Recipes', Key FROM Recipes WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'PantryItems', Key FROM PantryItems WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'ShoppingListItems', Key FROM ShoppingListItems WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Homes', Key FROM Homes WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'PersonWorks', Key FROM PersonWorks WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'Interests', Key FROM Interests WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'ItineraryItems', Key FROM ItineraryItems WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'PackingItems', Key FROM PackingItems WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'FlightSegments', Key FROM FlightSegments WHERE TrashedAt < ?1
        UNION ALL SELECT 7, 'Reservations', Key FROM Reservations WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Trips', Key FROM Trips WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'WorkReleases', Key FROM WorkReleases WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'WorkAvailability', Key FROM WorkAvailability WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'WorkCredits', Key FROM WorkCredits WHERE TrashedAt < ?1
        UNION ALL SELECT 6, 'BookEditions', Key FROM BookEditions WHERE TrashedAt < ?1
        UNION ALL SELECT 8, 'Contacts', Key FROM Contacts WHERE TrashedAt < ?1
        UNION ALL SELECT 9, 'People', Key FROM People WHERE TrashedAt < ?1
        UNION ALL SELECT 10, 'Feeds', Key FROM Feeds WHERE TrashedAt < ?1
        UNION ALL SELECT 11, 'Tags', Key FROM Tags WHERE TrashedAt < ?1
        UNION ALL SELECT 12, 'Categories', Key FROM Categories WHERE TrashedAt < ?1
      ) ORDER BY o`,
    tables: ['JournalEntries', 'Highlights', 'Tasks', 'Posts', 'SavedViews', 'MutedWords', 'Projects', 'Goals', 'PersonDocuments', 'Lists', 'Achievements', 'PersonSkills', 'PersonCertifications', 'PersonCourses', 'PersonOrganizations', 'PersonEducation', 'Interactions', 'Contacts', 'RecurringTransactions', 'ServiceRecords', 'FuelLogs', 'OdometerReadings', 'VehicleRegistrations', 'ServiceReminders', 'Vehicles', 'MaintenanceLogs', 'MaintenanceSchedules', 'Appliances', 'Belongings', 'Homes', 'PersonWorks', 'WorkReleases', 'WorkAvailability', 'WorkCredits', 'BookEditions', 'Interests', 'Vaccinations', 'Appointments', 'Pets', 'CollectibleItems', 'Collections', 'PlantCareLogs', 'PlantCareSchedules', 'Plantings', 'PlantSpecies', 'Gardens', 'MedicationDoses', 'PersonMedications', 'MedicalConditions', 'HealthMeasurements', 'Workouts', 'SleepLog', 'RecipeIngredients', 'PlannedMeals', 'FoodLog', 'Recipes', 'PantryItems', 'ShoppingListItems', 'People', 'Feeds', 'Tags', 'Categories', 'Transactions', 'TaxDocuments', 'TaxReturns', 'BudgetLines', 'Accounts', 'HardwareItems', 'OnlineAccounts', 'Websites', 'Domains', 'Gifts', 'GiftIdeas', 'Occasions', 'Notes', 'ItineraryItems', 'PackingItems', 'FlightSegments', 'Reservations', 'Trips'],
    bind: (p) => [p.before],
    shape: 'rows',
  },

  // ------------------------------------------------------------------ checking and adding
  // The sources due a check on this device (app/checker.js): followed, read from a
  // feed or a calendar, and never checked or due by now. API and web-page sources are read
  // by their sections' own fetchers.
  'checker.due': {
    sql: `SELECT Key AS key, lower(Section) AS section, SourceKind AS kind, Name AS name, FeedURL AS address, Platform AS platform, PlatformID AS platformId,
        HttpETag AS etag, HttpLastModified AS modified, ErrorCount AS errors, Health AS health, CheckEveryMinutes AS checkEvery,
        json_extract(Rules, '$.readOnArrival') AS readOnArrival, json_extract(Rules, '$.taskEach') AS taskEach, json_extract(Rules, '$.queue') AS queue, json_extract(Options, '$.boards') AS boards,
        json_extract(Options, '$.watchPage') AS watchPage
      FROM Feeds WHERE TrashedAt IS NULL AND Status = 'Following' AND coalesce(NextFetchAt, 0) <= ?
        -- A social account only its network reads (Nostr, a Bluesky feed or list: app/social-reader.js) is checked too,
        -- and a page you watch for changes (6.10; app/page-watch.js).
        AND (FeedFormat NOT IN ('API', 'Web page') OR (FeedFormat = 'API' AND Section = 'Social')
          OR (FeedFormat = 'Web page' AND json_extract(Options, '$.watchPage') = 1))
      ORDER BY coalesce(NextFetchAt, 0)`,
    tables: ['Feeds'],
    bind: (p) => [p.now],
    shape: 'rows',
  },
  // What a source already brought, by the id its feed gives each entry.
  // The most items kept from each source (12.15): past its newest ?2, the read ones with nothing of
  // yours on them (a favorite, Up next, a moment, a tag, a task, a journal link), for the Trash.
  'checker.overCap': {
    sql: `WITH src AS (SELECT ID FROM Feeds WHERE Key = ?1),
      cut AS (SELECT i.PublishedAt AS at FROM Posts i, src WHERE i.FeedID = src.ID AND NOT i.InTrash ORDER BY i.PublishedAt DESC LIMIT 1 OFFSET ?2 - 1)
      SELECT i.Key AS key FROM Posts i, src, cut
      WHERE i.FeedID = src.ID AND NOT i.InTrash AND i.PublishedAt < cut.at AND i.ReadAt IS NOT NULL AND i.FavoritedAt IS NULL
        AND NOT EXISTS (SELECT 1 FROM UpNext u WHERE u.PostID = i.ID)
        AND NOT EXISTS (SELECT 1 FROM Highlights m WHERE m.PostID = i.ID AND m.TrashedAt IS NULL)
        AND NOT EXISTS (SELECT 1 FROM PostTags g WHERE g.PostID = i.ID)
        AND NOT EXISTS (SELECT 1 FROM Tasks t WHERE t.FromItemID = i.ID)
        AND NOT EXISTS (SELECT 1 FROM JournalLinks j WHERE j.TargetTable = 'Posts' AND j.TargetKey = i.Key AND j.LinkedAt IS NOT NULL)
      ORDER BY i.PublishedAt LIMIT 2000`,
    tables: ['Posts', 'Feeds', 'UpNext', 'Highlights', 'PostTags', 'Tasks', 'JournalLinks'],
    bind: (p) => [p.key ?? null, Math.max(1, Math.floor(Number(p.keep)) || 1)],
    shape: 'rows',
  },
  'checker.known': {
    sql: 'SELECT b.ExternalID AS id FROM Posts i JOIN PostBodies b ON b.PostID = i.ID WHERE i.FeedID = (SELECT ID FROM Feeds WHERE Key = ?)',
    tables: ['Posts', 'PostBodies'],
    bind: (p) => [p.key],
    shape: 'rows',
  },
  // YouTube's videos in the day's groups (by row number), to fetch their details again
  // within 30 days (core/platform-refresh.js). Once a day, in the background.
  'checker.refreshDue': {
    sql: `SELECT i.Key AS key, v.VideoID AS id, i.Name AS title, b.Summary AS summary, b.ImageURL AS image, v.DurationSeconds AS duration
      FROM VideoDetails v JOIN Posts i ON i.ID = v.PostID LEFT JOIN PostBodies b ON b.PostID = i.ID
      WHERE v.Platform = 'YouTube' AND v.PostID % 30 IN (SELECT value FROM json_each(?))`,
    tables: ['VideoDetails', 'Posts', 'PostBodies'],
    bind: (p) => [JSON.stringify(p.groups ?? [])],
    shape: 'rows',
  },
  // The posts this device kept of a source's threads, by thread: what a feed of posts already brought (8.3.3).
  'checker.threadPostIds': {
    sql: `SELECT b.ExternalID AS thread, p.ForumPostID AS id FROM ThreadPosts p JOIN Posts i ON i.ID = p.PostID JOIN PostBodies b ON b.PostID = i.ID
      WHERE i.FeedID = (SELECT ID FROM Feeds WHERE Key = ?)`,
    tables: ['ThreadPosts', 'Posts', 'PostBodies'],
    bind: (p) => [p.key],
    shape: 'rows',
  },
  // A source's items still in another section after it moved (its feed no longer lists
  // them): which are yours (a favorite, a note, a highlight, a tag, a task), and stay.
  'source.left': {
    sql: `SELECT i.Key AS key, (i.FavoritedAt IS NOT NULL OR EXISTS (SELECT 1 FROM Highlights m WHERE m.PostID = i.ID)
        OR EXISTS (SELECT 1 FROM PostTags it WHERE it.PostID = i.ID) OR EXISTS (SELECT 1 FROM Tasks t WHERE t.FromItemID = i.ID AND t.TrashedAt IS NULL)) AS yours
      FROM Posts i WHERE i.FeedID = (SELECT ID FROM Feeds WHERE Key = ?1) AND i.Section <> ?2 AND NOT i.InTrash`,
    tables: ['Posts', 'Highlights', 'PostTags', 'Tasks', 'Feeds'],
    bind: (p) => [p.key, p.section],
    shape: 'rows',
  },
  // A calendar's events as last stored, to see what changed when it's read again (7.2.4).
  'checker.knownEvents': {
    sql: `SELECT b.ExternalID AS id, e.StartsAt AS startsAt, e.EndsAt AS endsAt, e.Status AS status, e.PreviousStartsAt AS previousStartsAt,
        e.Recurrence AS recurrence, e.Place AS place, e.OnlineURL AS onlineUrl, i.Name AS title, i.ChangedAt AS changedAt
      FROM Posts i JOIN PostBodies b ON b.PostID = i.ID JOIN EventDetails e ON e.PostID = i.ID
      WHERE i.FeedID = (SELECT ID FROM Feeds WHERE Key = ?)`,
    tables: ['Posts', 'PostBodies', 'EventDetails'],
    bind: (p) => [p.key],
    shape: 'rows',
  },
  // Add: a source you already follow at this address.
  'frame.sourceByAddress': {
    sql: 'SELECT Key AS key, lower(Section) AS section FROM Feeds WHERE FeedURL = ? AND TrashedAt IS NULL',
    tables: ['Feeds'],
    bind: (p) => [p.address],
    shape: 'row',
  },

  // Posts deleted for good, among these keys: a source that still lists one doesn't bring
  // it back (deletes are final; the merge refuses it anyway, this saves sending it).
  'checker.deleted': {
    sql: "SELECT Key AS key FROM SyncClock WHERE TableName = 'Posts' AND Field = '~' AND Key IN (SELECT value FROM json_each(?))",
    tables: ['SyncClock'],
    bind: (p) => [JSON.stringify(p.keys ?? [])],
    shape: 'rows',
  },

  // Articles you added by hand, among these page addresses: a blog you then follow doesn't
  // bring the same article in a second time.
  'checker.addedUrls': {
    sql: "SELECT URLKey AS url FROM Posts WHERE AddedBy = 'You' AND URLKey IN (SELECT value FROM json_each(?))",
    tables: ['Posts'],
    bind: (p) => [JSON.stringify(p.urls ?? [])],
    shape: 'rows',
  },

  // ------------------------------------------------------------------ imports (R15)
  // Recent imports: the last 30 days' on this device, newest first, with how many rows each made.
  'imports.recent': {
    sql: `SELECT ID AS id, App AS app, What AS what, FileName AS file, MadeAt AS at, UndoneAt AS undoneAt FROM Imports
      WHERE MadeAt >= ? ORDER BY MadeAt DESC LIMIT 50`,
    tables: ['Imports'],
    bind: (p) => [(p.now ?? Date.now()) - 30 * DAY],
    shape: 'rows',
  },
  // Which of these keys are here already, for an import's preview (what it skips).
  'imports.existing': {
    sql: "SELECT value AS key FROM json_each(?2) WHERE EXISTS (SELECT 1 FROM Feeds WHERE ?1 = 'Feeds' AND Key = value) OR EXISTS (SELECT 1 FROM Posts WHERE ?1 = 'Posts' AND Key = value)",
    tables: ['Feeds', 'Posts'],
    bind: (p) => [p.table, JSON.stringify(p.keys ?? [])],
    shape: 'rows',
  },

  // ------------------------------------------------------------------ sync
  // Sync's open problems, for Needs attention: what stopped it, newest first.
  // ---------------------------------------------------------------- changed on two devices (R16)
  // The clashes two devices noticed and nobody has settled, from the last 30 days, for
  // Needs attention and the status line (docs/r16-plan.md): both versions with the device
  // that made each (its name from the sync folder's device list), and what the thing is
  // called and where it is now. A clash about something since deleted isn't shown.
  'conflicts.open': {
    sql: `${CONFLICT_ROW} WHERE f.ResolvedAt IS NULL AND f.FoundAt > ?1 AND (?2 IS NULL OR (f.TableName = ?2 AND f.RowKey = ?3))) WHERE name IS NOT NULL ORDER BY foundAt DESC, key`,
    tables: ['Conflicts', 'SyncState', 'Tasks', 'Projects', 'JournalEntries', 'Categories', 'Tags', 'Feeds', 'Posts', 'People', 'Highlights', 'SavedViews'],
    bind: (p) => [Number(p.now ?? Date.now()) - 30 * 86_400_000, p.table ?? null, p.key ?? null],
    shape: 'rows',
  },
  'attention.sync': {
    sql: `SELECT ID AS id, Code AS code, Params AS params, LogLevel AS level, LastSeenAt AS at FROM Problems
      WHERE ResolvedAt IS NULL AND DismissedAt IS NULL AND Source = 'Sync' ORDER BY LastSeenAt DESC`,
    tables: ['Problems'],
    bind: () => [],
    shape: 'rows',
  },
  // When this device last made a backup (Settings → Import and export → Backup).
  'backup.status': {
    sql: `SELECT (SELECT Value FROM SyncState WHERE Key = 'lastBackup') AS lastBackup, (SELECT min(CreatedAt) FROM Feeds) AS since,
      (SELECT Value FROM SyncState WHERE Key = 'syncFolder') AS folder`,
    tables: ['SyncState', 'Feeds'],
    bind: () => [],
    shape: 'row',
  },
  // Where this library syncs, when it last did, what stopped it, and what's waiting to go.
  'sync.status': {
    sql: `SELECT (SELECT Value FROM SyncState WHERE Key = 'syncFolder') AS folder, (SELECT Value FROM SyncState WHERE Key = 'syncedAt') AS syncedAt,
      (SELECT Value FROM SyncState WHERE Key = 'syncError') AS error,
      (SELECT count(*) FROM SyncOutbox WHERE Coalesce IS NULL OR Coalesce NOT LIKE 'held:%') AS outbox,
      -- What syncs, as switches: changes kept here while a kind is off, made here and come in.
      (SELECT count(*) FROM SyncOutbox WHERE Coalesce LIKE 'held:%') + (SELECT count(*) FROM SyncHeldIn) AS held,
      (SELECT Value FROM SyncState WHERE Key = 'heldKinds') AS heldKinds,
      (SELECT Value FROM SyncState WHERE Key = 'connectLocked') AS needsPassphrase, (SELECT Value FROM SyncState WHERE Key = 'syncDevices') AS devices,
      (SELECT Value FROM SyncState WHERE Key = 'removedBy') AS removedBy, (SELECT Value FROM SyncState WHERE Key = 'searchFrom') AS searchFrom`,
    tables: ['SyncState', 'SyncOutbox', 'SyncHeldIn'],
    bind: () => [],
    shape: 'row',
  },

  // ------------------------------------------------------------------ Podcasts and the player (R4)
  // The Podcasts table (modules/podcasts.md, Table): unplayed by default, newest first; in
  // progress, one show, words in the index; Progress is seconds into the episode.
  'podcasts.list': {
    sql: (p) => {
      const dir = p.asc ? 'ASC' : 'DESC';
      // What the list shows, without its order: counted (up to LIST_CAP), then listed.
      const where = `FROM Posts i JOIN EpisodeDetails e ON e.PostID = i.ID LEFT JOIN Feeds s ON s.ID = i.FeedID LEFT JOIN PostBodies b ON b.PostID = i.ID
        WHERE i.Section = 'Podcasts' AND NOT i.InTrash AND (?1 = 0 OR i.IsUnread OR i.Key IN (SELECT value FROM json_each(?6)))
          AND (?2 = 0 OR (i.Progress > 0 AND i.ReadAt IS NULL)) AND (?3 IS NULL OR s.Key = ?3)
          AND (?4 IS NULL OR i.ID IN (SELECT rowid FROM ItemSearch WHERE ItemSearch MATCH ?4)) AND (?7 = 0 OR i.IsOpenFavorite OR (?7 = 2 AND i.IsFavorite))`;
      return `SELECT (i.CategoryShown IN ${PRIVATE_IDS}) AS private, i.Key AS key, i.CreatedAt AS arrivedAt, i.Name AS title, i.AuthorName AS author, i.Kind AS kind, i.PublishedAt AS publishedAt, i.ReadAt AS readAt,
          i.Progress AS progress, i.FavoritedAt AS favoritedAt, i.DoneAt AS doneAt, s.Key AS sourceKey, s.Name AS sourceName,
          coalesce(b.ImageURL, s.ImageURL) AS imageUrl, e.DurationSeconds AS duration, e.Season AS season, e.Number AS number,
          e.ChaptersURL IS NOT NULL AS hasChapters, e.TranscriptURL IS NOT NULL AS hasTranscript, e.IsExplicit AS explicit,
          EXISTS (SELECT 1 FROM UpNext u WHERE u.PostID = i.ID) AS queued, (SELECT count(*) FROM (SELECT 1 ${where} LIMIT ${LIST_CAP + 1})) AS shown
        ${where}
        ORDER BY ${PODCAST_SORT[p.sort] ?? PODCAST_SORT.published} ${dir}, i.ID ${dir} LIMIT ?5`;
    },
    tables: ['Posts', 'EpisodeDetails', 'Feeds', 'PostBodies', 'UpNext', 'Settings', 'Categories'],
    bind: (p) => [p.unplayed === false ? 0 : 1, p.inProgress ? 1 : 0, p.source ?? null, p.fts || null, p.limit ?? 200, JSON.stringify(p.keep ?? []), favoritesBind(p)],
    shape: 'rows',
  },
  'podcasts.totals': {
    sql: `SELECT coalesce(sum(Posts), 0) AS items, coalesce(sum(Unread), 0) AS unread,
        (SELECT count(*) FROM Posts i WHERE i.Section = 'Podcasts' AND i.Progress > 0 AND i.ReadAt IS NULL AND NOT i.InTrash) AS inProgress
      FROM TotalsSection WHERE Section = 'Podcasts'`,
    tables: ['TotalsSection', 'Posts'],
    bind: () => [],
    shape: 'row',
  },
  'podcasts.shows': {
    sql: "SELECT Key AS key, Name AS name FROM Feeds WHERE Section = 'Podcasts' AND TrashedAt IS NULL ORDER BY Name COLLATE NOCASE",
    tables: ['Feeds'],
    bind: () => [],
    shape: 'rows',
  },
  // The Videos table (modules/videos.md, Table): unwatched by default, newest first, Shorts
  // left out unless asked for; Progress is seconds into the video.
  // ------------------------------------------------------------------ Events (R5)
  // Every event's start, zone and repeat rules, for working out its dates (app/event-dates.js).
  'events.forDates': {
    sql: `SELECT i.Key AS key, e.StartsAt AS startsAt, e.EndsAt AS endsAt, e.IsAllDay AS allDay, e.TimeZone AS zone, e.Recurrence AS recurrence
      FROM Posts i JOIN EventDetails e ON e.PostID = i.ID
      WHERE i.Section = 'Events' AND NOT i.InTrash AND (?1 IS NULL OR i.Key IN (SELECT value FROM json_each(?1)))`,
    tables: ['Posts', 'EventDetails'],
    bind: (p) => [p.keys ? JSON.stringify(p.keys) : null],
    shape: 'rows',
  },
  // Each date an event happens on in a range (lo: still on or ending after it; hi: starting
  // before it), with what the table and the agenda show. An all-day event's date is kept as
  // midnight UTC of its day (core/recurrence.js), so it's in the range by its day here (?11,
  // ?12: lo's and hi's days, written the same way): tomorrow's holiday is still to come at 10 PM
  // in New York, after its midnight UTC has passed (found November 25, the eve of Thanksgiving).
  'events.list': {
    sql: (p) => {
      const dir = p.asc === false ? 'DESC' : 'ASC';
      return `SELECT (i.CategoryShown IN ${PRIVATE_IDS}) AS private, i.Key AS key, i.CreatedAt AS arrivedAt, i.Name AS title, d.StartsAt AS startsAt, d.EndsAt AS endsAt, e.StartsAt AS firstStartsAt, e.IsAllDay AS allDay,
          e.TimeZone AS zone, e.Place AS place, e.Address AS address, e.Latitude AS lat, e.Longitude AS lon, e.OnlineURL AS onlineUrl, e.Cost AS cost, e.Organizer AS organizer,
          e.Status AS status, e.PreviousStartsAt AS previousStartsAt, e.Recurrence IS NOT NULL AS repeats, e.Going AS going, e.Ticket AS ticket,
          e.Reminders AS reminders, e.AddedToCalendarAt AS addedToCalendarAt, i.FavoritedAt AS favoritedAt, i.DoneAt AS doneAt, i.ReadAt AS readAt,
          s.Key AS sourceKey, s.Name AS sourceName, c.Name AS category,
          (SELECT group_concat(g.Name, ', ') FROM PostTags it JOIN Tags g ON g.ID = it.TagID WHERE it.PostID = i.ID AND g.TrashedAt IS NULL) AS tags,
          (SELECT group_concat(coalesce(s2.Name, 'you'), ', ') FROM PostBodies b2 JOIN Posts i2 ON i2.ID = b2.PostID LEFT JOIN Feeds s2 ON s2.ID = i2.FeedID
            WHERE b2.ExternalID = b.ExternalID AND i2.ID > i.ID AND i2.Section = 'Events' AND NOT i2.InTrash) AS alsoIn,
          count(*) OVER () AS shown
        FROM EventDates d JOIN Posts i ON i.ID = d.PostID JOIN EventDetails e ON e.PostID = i.ID JOIN PostBodies b ON b.PostID = i.ID
          LEFT JOIN Feeds s ON s.ID = i.FeedID LEFT JOIN Categories c ON c.ID = i.CategoryShown
        WHERE i.Section = 'Events' AND NOT i.InTrash
          -- The same event from two calendars shows once, from the first, "also in" the others (7.3.5).
          AND NOT EXISTS (SELECT 1 FROM PostBodies b2 JOIN Posts i2 ON i2.ID = b2.PostID WHERE b2.ExternalID = b.ExternalID AND i2.ID < i.ID AND i2.Section = 'Events' AND NOT i2.InTrash)
          AND (?1 IS NULL OR CASE WHEN e.IsAllDay THEN coalesce(d.EndsAt, d.StartsAt + 86400000) > ?11 ELSE coalesce(d.EndsAt, d.StartsAt) >= ?1 END)
          AND (?2 IS NULL OR CASE WHEN e.IsAllDay THEN d.StartsAt < ?12 ELSE d.StartsAt < ?2 END)
          AND (?3 IS NULL OR i.ID IN (SELECT rowid FROM ItemSearch WHERE ItemSearch MATCH ?3))
          AND (?4 = 0 OR i.IsOpenFavorite OR (?4 = 2 AND i.IsFavorite)) AND (?5 = 0 OR e.Going IN ('Going', 'Maybe')) AND (?6 = 0 OR e.IsFree)
          AND (?7 = 0 OR e.OnlineURL IS NOT NULL OR lower(coalesce(e.Place, '')) IN ('online', 'virtual', 'zoom'))
          AND (?8 IS NULL OR e.Status = ?8) AND (?9 IS NULL OR s.Key = ?9)
        ORDER BY ${EVENT_SORT[p.sort] ?? EVENT_SORT.when} ${dir}, d.StartsAt ${dir}, i.ID LIMIT ?10`;
    },
    tables: ['EventDates', 'Posts', 'EventDetails', 'PostBodies', 'Feeds', 'Categories', 'PostTags', 'Tags', 'Settings'],
    bind: (p) => [p.lo ?? null, p.hi ?? null, p.fts || null, favoritesBind(p), p.going ? 1 : 0, p.free ? 1 : 0, p.online ? 1 : 0, p.status || null, p.source || null, p.limit ?? 300, allDayOf(p.lo), allDayOf(p.hi)],
    shape: 'rows',
  },
  // The heading's counts: events still to come, and how many of them you're going to.
  'events.totals': {
    sql: `SELECT (SELECT count(*) FROM Posts WHERE Section = 'Events' AND NOT InTrash) AS items,
        count(DISTINCT CASE WHEN e.Going = 'Going' THEN i.ID END) AS going
      FROM EventDates d JOIN Posts i ON i.ID = d.PostID JOIN EventDetails e ON e.PostID = i.ID
      WHERE i.Section = 'Events' AND NOT i.InTrash AND CASE WHEN e.IsAllDay THEN coalesce(d.EndsAt, d.StartsAt + 86400000) > ?2 ELSE coalesce(d.EndsAt, d.StartsAt) >= ?1 END`,
    tables: ['EventDates', 'Posts', 'EventDetails'],
    bind: (p) => [p.now ?? 0, allDayOf(p.now ?? 0)],
    shape: 'row',
  },
  // One event, with what its page shows.
  'events.item': {
    sql: `SELECT i.Key AS key, i.Name AS title, i.PostURL AS url, i.FavoritedAt AS favoritedAt, i.DoneAt AS doneAt, i.ReadAt AS readAt, i.ChangedAt AS changedAt, i.InTrash AS inTrash,
        i.AddedBy AS addedBy, i.CreatedAt AS createdAt, i.PublishedAt AS publishedAt, b.ExternalID AS externalId, b.Summary AS summary, b.Content AS content, b.ImageURL AS imageUrl,
        e.StartsAt AS firstStartsAt, e.EndsAt AS firstEndsAt, e.IsAllDay AS allDay, e.TimeZone AS zone, e.Place AS place, e.Address AS address,
        e.Latitude AS lat, e.Longitude AS lon, e.OnlineURL AS onlineUrl, e.Cost AS cost, e.Organizer AS organizer, e.Status AS status,
        e.PreviousStartsAt AS previousStartsAt, e.Recurrence AS recurrence, e.Going AS going, e.GoingNote AS goingNote, e.Ticket AS ticket,
        e.Reminders AS reminders, e.AddedToCalendarAt AS addedToCalendarAt, s.Key AS sourceKey, s.Name AS sourceName, s.Options AS sourceOptions, c.Name AS category
      FROM Posts i JOIN EventDetails e ON e.PostID = i.ID LEFT JOIN PostBodies b ON b.PostID = i.ID
        LEFT JOIN Feeds s ON s.ID = i.FeedID LEFT JOIN Categories c ON c.ID = i.CategoryShown
      WHERE i.Key = ?1 AND i.Section = 'Events'`,
    tables: ['Posts', 'EventDetails', 'PostBodies', 'Feeds', 'Categories'],
    bind: (p) => [p.key ?? ''],
    shape: 'row',
  },
  // An event's dates from a moment on (a repeating event's next ones).
  'events.dates': {
    sql: `SELECT d.StartsAt AS startsAt, d.EndsAt AS endsAt FROM EventDates d JOIN Posts i ON i.ID = d.PostID
      WHERE i.Key = ?1 AND coalesce(d.EndsAt, d.StartsAt) >= ?2 ORDER BY d.StartsAt LIMIT ?3`,
    tables: ['EventDates', 'Posts'],
    bind: (p) => [p.key ?? '', p.from ?? 0, p.limit ?? 8],
    shape: 'rows',
  },
  // Other events you're going to that overlap a date.
  'events.overlapping': {
    sql: `SELECT DISTINCT i.Key AS key, i.Name AS title, d.StartsAt AS startsAt FROM EventDates d JOIN Posts i ON i.ID = d.PostID JOIN EventDetails e ON e.PostID = i.ID
      WHERE i.Key <> ?1 AND NOT i.InTrash AND e.Going = 'Going' AND e.Status <> 'Canceled' AND NOT e.IsAllDay
        AND d.StartsAt < ?3 AND coalesce(d.EndsAt, d.StartsAt + 3600000) > ?2 ORDER BY d.StartsAt LIMIT 5`,
    tables: ['EventDates', 'Posts', 'EventDetails'],
    bind: (p) => [p.key ?? '', p.start ?? 0, p.end ?? 0],
    shape: 'rows',
  },
  // Events you're going to that their calendar moved, canceled or took online since you
  // last looked (Needs attention; 7.2.4).
  'events.changed': {
    sql: `SELECT i.Key AS key, i.Name AS title, e.Status AS status, e.StartsAt AS startsAt, e.PreviousStartsAt AS previousStartsAt, e.IsAllDay AS allDay, i.ChangedAt AS changedAt
      FROM Posts i JOIN EventDetails e ON e.PostID = i.ID
      WHERE i.Section = 'Events' AND NOT i.InTrash AND e.Going IN ('Going', 'Maybe') AND e.Status IN ('Canceled', 'Rescheduled', 'Moved online')
        AND i.ChangedAt IS NOT NULL AND (i.ReadAt IS NULL OR i.ReadAt < i.ChangedAt)
        AND EXISTS (SELECT 1 FROM EventDates d WHERE d.PostID = i.ID AND coalesce(d.EndsAt, d.StartsAt) >= ?1)
      ORDER BY e.StartsAt`,
    tables: ['Posts', 'EventDetails', 'EventDates'],
    bind: (p) => [p.now ?? 0],
    shape: 'rows',
  },
  // Dates with reminders set, coming up or just started (app/event-reminders.js).
  // Notifications for what you pick (round 9, item 6; app/notify.js): what arrived since this
  // device last told you, from the sources you asked to hear about, oldest first.
  'notify.new': {
    sql: `SELECT i.Key AS key, i.Name AS title, lower(i.Section) AS section, s.Key AS sourceKey, s.Name AS sourceName, i.CreatedAt AS arrivedAt, NOT ${NOT_PRIVATE('i')} AS private
      FROM Posts i JOIN Feeds s ON s.ID = i.FeedID
      WHERE i.CreatedAt > ?1 AND NOT i.InTrash AND i.ReadAt IS NULL AND s.TrashedAt IS NULL
        -- A source's own choice, else its section's (Settings, Sections: Podcasts tells you about new episodes,
        -- Videos about streams and premieres).
        AND coalesce(json_extract(s.Rules, '$.notify'), CASE s.Section WHEN 'Podcasts' THEN ?2 WHEN 'Videos' THEN (?3 AND i.Kind IN ('Live', 'Premiere')) ELSE 0 END) = 1
      ORDER BY i.CreatedAt LIMIT 50`,
    tables: ['Posts', 'Feeds', 'Settings', 'Categories'],
    bind: (p) => [p.since ?? 0, p.podcasts ? 1 : 0, p.videos ? 1 : 0],
    shape: 'rows',
  },
  // Notifications: the sources you asked to hear about (Settings, Notifications).
  'notify.sources': {
    sql: `SELECT s.Key AS key, s.Name AS name, lower(s.Section) AS section FROM Feeds s
      WHERE s.TrashedAt IS NULL AND coalesce(json_extract(s.Rules, '$.notify'), CASE s.Section WHEN 'Podcasts' THEN ?1 WHEN 'Videos' THEN ?2 ELSE 0 END) = 1
      ORDER BY s.Name COLLATE NOCASE`,
    tables: ['Feeds'],
    bind: (p) => [p?.podcasts ? 1 : 0, p?.videos ? 1 : 0],
    shape: 'rows',
  },
  'events.reminders': {
    sql: `SELECT i.Key AS key, i.Name AS title, d.StartsAt AS startsAt, e.Reminders AS reminders
      FROM EventDates d JOIN Posts i ON i.ID = d.PostID JOIN EventDetails e ON e.PostID = i.ID
      WHERE e.Reminders IS NOT NULL AND NOT i.InTrash AND e.Status <> 'Canceled' AND d.StartsAt BETWEEN ?1 AND ?2`,
    tables: ['EventDates', 'Posts', 'EventDetails'],
    bind: (p) => [p.from ?? 0, p.to ?? 0],
    shape: 'rows',
  },
  // Dates you went to before a moment: a repeating event's from its dates, a one-off's its own (On this day; 7.2.7).
  'events.went': {
    sql: `SELECT i.Key AS key, i.Name AS title, d.StartsAt AS startsAt, d.EndsAt AS endsAt, e.IsAllDay AS allDay, e.GoingNote AS goingNote
        FROM EventDates d JOIN Posts i ON i.ID = d.PostID JOIN EventDetails e ON e.PostID = i.ID
        WHERE e.Going = 'Going' AND NOT i.InTrash AND d.StartsAt < ?1
      UNION
      SELECT i.Key, i.Name, e.StartsAt, e.EndsAt, e.IsAllDay, e.GoingNote FROM Posts i JOIN EventDetails e ON e.PostID = i.ID
        WHERE e.Going = 'Going' AND NOT i.InTrash AND e.StartsAt < ?1 AND e.Recurrence IS NULL
      ORDER BY startsAt DESC LIMIT 500`,
    tables: ['EventDates', 'Posts', 'EventDetails'],
    bind: (p) => [p.before ?? 0],
    shape: 'rows',
  },
  // A calendar's page: how many dates are coming, how far ahead it publishes, its usual zone.
  'events.calendarFacts': {
    sql: `SELECT count(*) AS coming, max(d.StartsAt) AS furthest,
        (SELECT e2.TimeZone FROM Posts i2 JOIN EventDetails e2 ON e2.PostID = i2.ID WHERE i2.FeedID = s.ID AND e2.TimeZone IS NOT NULL
          GROUP BY e2.TimeZone ORDER BY count(*) DESC LIMIT 1) AS zone
      FROM Feeds s LEFT JOIN Posts i ON i.FeedID = s.ID AND NOT i.InTrash LEFT JOIN EventDates d ON d.PostID = i.ID AND coalesce(d.EndsAt, d.StartsAt) >= ?2
      WHERE s.Key = ?1 AND d.StartsAt IS NOT NULL`,
    tables: ['Feeds', 'Posts', 'EventDates', 'EventDetails'],
    bind: (p) => [p.key ?? '', p.now ?? 0],
    shape: 'row',
  },
  // Occasions (7.3.4): premieres and streams coming up in Videos, favorites old enough to
  // have an anniversary, and the occasions already made from them.
  'occasions.premieres': {
    sql: `SELECT i.Key AS key, i.Name AS title, v.StartsAt AS startsAt, i.PostURL AS url FROM Posts i JOIN VideoDetails v ON v.PostID = i.ID
      WHERE i.Section = 'Videos' AND NOT i.InTrash AND i.Kind IN ('Premiere', 'Live', 'Upcoming') AND v.StartsAt BETWEEN ?1 AND ?1 + ${14 * DAY}`,
    tables: ['Posts', 'VideoDetails'],
    bind: (p) => [p.now ?? 0],
    shape: 'rows',
  },
  'occasions.favorites': {
    sql: `SELECT i.Key AS key, i.Name AS title, i.FavoritedAt AS favoritedAt, i.DoneAt AS doneAt FROM Posts i
      WHERE i.IsFavorite AND NOT i.InTrash AND i.Section <> 'Events' AND i.FavoritedAt < ?1 - ${300 * DAY}`,
    tables: ['Posts'],
    bind: (p) => [p.now ?? 0],
    shape: 'rows',
  },
  'occasions.made': {
    sql: `SELECT i.Key AS key, o.Key AS originKey, o.Section AS originSection, o.Kind AS originKind, e.Going AS going, i.FavoritedAt AS favoritedAt, i.DoneAt AS doneAt,
        e.Reminders AS reminders, e.StartsAt AS startsAt, b.ExternalID AS externalId
      FROM Posts i JOIN EventDetails e ON e.PostID = i.ID LEFT JOIN Posts o ON o.ID = i.OriginItemID LEFT JOIN PostBodies b ON b.PostID = i.ID
      WHERE i.Section = 'Events' AND i.AddedBy = 'Occasion' AND NOT i.InTrash`,
    tables: ['Posts', 'EventDetails', 'PostBodies'],
    bind: () => [],
    shape: 'rows',
  },
  'events.calendars': {
    sql: "SELECT Key AS key, Name AS name FROM Feeds WHERE Section = 'Events' AND TrashedAt IS NULL ORDER BY Name COLLATE NOCASE",
    tables: ['Feeds'],
    bind: () => [],
    shape: 'rows',
  },
  // ------------------------------------------------------------------ Social
  // One row a post (modules/social.md, 9.2): unread and newest first; an account's boosts
  // or replies left out when its switches say so (its options).
  'social.list': {
    sql: (p) => {
      const dir = p.asc ? 'ASC' : 'DESC';
      // What the list shows, without its order: counted (up to LIST_CAP), then listed.
      const where = `FROM Posts i JOIN PostDetails d ON d.PostID = i.ID LEFT JOIN PostBodies b ON b.PostID = i.ID LEFT JOIN Feeds s ON s.ID = i.FeedID
          LEFT JOIN Categories c ON c.ID = i.CategoryShown
        WHERE i.Section = 'Social' AND NOT i.InTrash AND (?1 = 0 OR i.IsUnread OR i.Key IN (SELECT value FROM json_each(?6)))
          AND (?2 = 0 OR i.IsOpenFavorite OR (?2 = 2 AND i.IsFavorite)) AND (?3 IS NULL OR s.Key = ?3)
          AND (?4 IS NULL OR i.ID IN (SELECT rowid FROM ItemSearch WHERE ItemSearch MATCH ?4))
          AND (?7 IS NULL OR d.Network = ?7) AND ${SOCIAL_KIND[p.kind] ?? '1'}
          AND (?8 IS NULL OR (?8 = 'only' AND d.ContentWarning IS NOT NULL) OR (?8 = 'none' AND d.ContentWarning IS NULL))
          AND (?9 IS NULL OR b.Language = ?9 OR b.Language LIKE ?9 || '-%')
          AND (?10 IS NULL OR EXISTS (SELECT 1 FROM json_each(d.Hashtags) h WHERE h.value = ?10))
          AND (?11 = 0 OR d.MentionsYou)
          -- Settings' languages to show: a post with none is shown.
          AND (?14 IS NULL OR b.Language IS NULL OR lower(substr(b.Language, 1, 2)) IN (SELECT value FROM json_each(?14)))
          -- An account's switches: its boosts, its replies (Settings' defaults when it has none).
          AND (i.Kind <> 'Boost' OR coalesce(json_extract(s.Options, '$.boosts'), ?12) = 1)
          AND (i.Kind <> 'Reply' OR coalesce(json_extract(s.Options, '$.replies'), ?13) = 1)
          -- The same post on two networks you follow shows once, from the first, "also on" the other.
          AND NOT EXISTS (SELECT 1 FROM Posts o JOIN PostDetails od ON od.PostID = o.ID WHERE o.Section = 'Social' AND NOT o.InTrash AND o.ID < i.ID
            AND i.StoryHash IS NOT NULL AND o.StoryHash = i.StoryHash AND od.Network <> d.Network)`;
      return `SELECT (i.CategoryShown IN ${PRIVATE_IDS}) AS private, i.ID AS id, i.Key AS key, i.CreatedAt AS arrivedAt, i.Name AS title, i.AuthorName AS author, i.PostURL AS url, i.Kind AS kind, i.PublishedAt AS publishedAt, i.ChangedAt AS changedAt,
          i.ReadAt AS readAt, i.FavoritedAt AS favoritedAt, i.DoneAt AS doneAt, i.IsSensitive AS sensitive, b.Content AS content, b.Summary AS summary, b.Media AS media, b.Language AS language,
          s.Key AS sourceKey, s.Name AS sourceName, s.Platform AS platform, json_extract(s.Options, '$.cap') AS cap,
          d.Network AS network, d.Account AS account, d.BoostedBy AS boostedBy, d.Conversation AS conversation, d.Boosts AS boosts, d.Likes AS likes, d.Replies AS replies,
          d.ContentWarning AS cw, d.HasAltText AS hasAlt, d.Hashtags AS hashtags, d.MentionsYou AS mentionsYou, c.Name AS category,
          (SELECT group_concat(g.Name, ', ') FROM PostTags it JOIN Tags g ON g.ID = it.TagID WHERE it.PostID = i.ID AND g.TrashedAt IS NULL) AS tags,
          (SELECT group_concat(coalesce(os.Name, 'you'), ', ') FROM Posts o JOIN PostDetails od ON od.PostID = o.ID LEFT JOIN Feeds os ON os.ID = o.FeedID
            WHERE o.Section = 'Social' AND NOT o.InTrash AND o.ID > i.ID AND o.StoryHash = i.StoryHash AND i.StoryHash IS NOT NULL AND od.Network <> d.Network) AS alsoOn,
          (SELECT count(*) FROM (SELECT 1 ${where} LIMIT ${LIST_CAP + 1})) AS shown
        ${where}
        ORDER BY ${SOCIAL_SORT[p.sort] ?? SOCIAL_SORT.when} ${dir}, i.ID ${dir} LIMIT ?5`;
    },
    tables: ['Posts', 'PostDetails', 'PostBodies', 'Feeds', 'Categories', 'PostTags', 'Tags', 'Settings'],
    bind: (p) => [p.unread === false ? 0 : 1, favoritesBind(p), p.source || null, p.fts || null, p.limit ?? 200, JSON.stringify(p.keep ?? []),
      p.network || null, p.cw || null, p.lang || null, p.hashtag ? String(p.hashtag).replace(/^#/, '').toLowerCase() : null, p.mentions ? 1 : 0,
      p.boosts === false ? 0 : 1, p.replies === false ? 0 : 1, Array.isArray(p.langs) && p.langs.length ? JSON.stringify(p.langs) : null],
    shape: 'rows',
  },
  // The heading's counts.
  'social.totals': {
    // From the running totals, not by counting every post (Quality step 2).
    sql: `SELECT coalesce(sum(t.Posts), 0) AS items, coalesce(sum(t.Unread), 0) AS unread,
        (SELECT count(*) FROM TotalsSource x JOIN Feeds s ON s.ID = x.FeedID WHERE s.Section = 'Social' AND x.Posts > 0) AS accounts,
        (SELECT count(DISTINCT s.Platform) FROM TotalsSource x JOIN Feeds s ON s.ID = x.FeedID WHERE s.Section = 'Social' AND x.Posts > 0) AS networks
      FROM TotalsSection t WHERE t.Section = 'Social'`,
    tables: ['TotalsSection', 'TotalsSource', 'Feeds'],
    bind: () => [],
    shape: 'row',
  },
  // The accounts, hashtags, feeds and lists you follow, with their networks and unread posts.
  'social.accounts': {
    sql: `SELECT s.Key AS key, s.Name AS name, s.Platform AS platform, s.SourceKind AS kind, s.PlatformID AS handle,
        CASE WHEN s.Status = 'Muted' THEN 0 ELSE coalesce(x.Unread, 0) END AS unread
      FROM Feeds s LEFT JOIN TotalsSource x ON x.FeedID = s.ID
      WHERE s.Section = 'Social' AND s.TrashedAt IS NULL ORDER BY s.Name COLLATE NOCASE`,
    tables: ['Feeds', 'TotalsSource'],
    bind: () => [],
    shape: 'rows',
  },
  // The networks, languages and most used hashtags among your posts, for the filters.
  'social.facets': {
    sql: `SELECT 'network' AS facet, d.Network AS value, count(*) AS n FROM Posts i JOIN PostDetails d ON d.PostID = i.ID WHERE i.Section = 'Social' AND NOT i.InTrash GROUP BY d.Network
      UNION ALL SELECT 'language', b.Language, count(*) FROM Posts i JOIN PostBodies b ON b.PostID = i.ID WHERE i.Section = 'Social' AND NOT i.InTrash AND b.Language IS NOT NULL GROUP BY b.Language
      UNION ALL SELECT * FROM (SELECT 'hashtag', h.value, count(*) AS n FROM Posts i JOIN PostDetails d ON d.PostID = i.ID, json_each(d.Hashtags) h
        WHERE i.Section = 'Social' AND NOT i.InTrash GROUP BY h.value ORDER BY n DESC LIMIT 40)`,
    tables: ['Posts', 'PostDetails', 'PostBodies'],
    bind: () => [],
    shape: 'rows',
  },
  // Unread posts, for Mark all read: in one account or all.
  'social.unreadKeys': {
    sql: `SELECT i.Key AS key FROM Posts i LEFT JOIN Feeds s ON s.ID = i.FeedID WHERE i.Section = 'Social' AND i.IsUnread AND (?1 IS NULL OR s.Key = ?1)`,
    tables: ['Posts', 'Feeds'],
    bind: (p) => [p.source || null],
    shape: 'rows',
  },

  // ------------------------------------------------------------------ Forums
  // One row a thread, never a reply (modules/forums.md): unread first by last activity,
  // followed threads above the rest when sorted by activity or new replies (8.1, 8.2.1).
  'forums.list': {
    sql: (p) => {
      const dir = p.asc ? 'ASC' : 'DESC';
      const followedFirst = !p.sort || p.sort === 'activity' || p.sort === 'new' ? '(t.FollowedAt IS NOT NULL) DESC, ' : '';
      // Replies on each of the last seven days, oldest first, from the posts this device read (the Activity column).
      const days = Array.from({ length: 7 }, (_, n) => `count(CASE WHEN p.PostedAt >= ?12 - ${(7 - n) * DAY} AND p.PostedAt < ?12 - ${(6 - n) * DAY} THEN 1 END)`).join(', ');
      return `SELECT (i.CategoryShown IN ${PRIVATE_IDS}) AS private, i.ID AS id, i.Key AS key, i.CreatedAt AS arrivedAt, i.Name AS title, i.AuthorName AS author, i.PostURL AS url, i.PublishedAt AS publishedAt, i.ReadAt AS readAt,
          i.FavoritedAt AS favoritedAt, i.DoneAt AS doneAt, i.MutedAt AS mutedAt, s.Key AS sourceKey, s.Name AS sourceName, s.Platform AS platform,
          (SELECT json_array(${days}) FROM ThreadPosts p WHERE p.PostID = i.ID AND NOT p.IsOriginal AND p.PostedAt >= ?12 - ${7 * DAY}) AS activity,
          (SELECT group_concat(coalesce(os.Name, 'you'), ', ') FROM Posts o JOIN PostBodies ob ON ob.PostID = o.ID LEFT JOIN Feeds os ON os.ID = o.FeedID
            WHERE o.Section = 'Forums' AND NOT o.InTrash AND o.ID > i.ID
              AND (ob.ExternalID = b.ExternalID OR (o.URLKey = i.URLKey AND coalesce(os.Platform, '') = coalesce(s.Platform, '')))) AS alsoIn,
          coalesce(t.Forum, s.Name) AS forum, t.Board AS board, t.Replies AS replies, t.RepliesRead AS repliesRead,
          CASE WHEN i.MutedAt IS NULL THEN max(t.Replies - t.RepliesRead, 0) ELSE 0 END AS newReplies,
          coalesce(t.LastActivityAt, i.PublishedAt) AS lastActivityAt, t.IsSolved AS solved, t.FollowedAt AS followedAt, t.YoureIn AS youreIn,
          c.Name AS category,
          (SELECT group_concat(g.Name, ', ') FROM PostTags it JOIN Tags g ON g.ID = it.TagID WHERE it.PostID = i.ID AND g.TrashedAt IS NULL) AS tags,
          count(*) OVER () AS shown
        FROM Posts i JOIN ThreadDetails t ON t.PostID = i.ID JOIN PostBodies b ON b.PostID = i.ID LEFT JOIN Feeds s ON s.ID = i.FeedID
          LEFT JOIN Categories c ON c.ID = i.CategoryShown
        WHERE i.Section = 'Forums' AND NOT i.InTrash AND (?1 = 0 OR i.IsUnread OR i.Key IN (SELECT value FROM json_each(?6)))
          -- A thread cross-posted, or in two feeds you follow, shows once, from the first, "also in" the others (8.3.4).
          AND NOT EXISTS (SELECT 1 FROM Posts o JOIN PostBodies ob ON ob.PostID = o.ID LEFT JOIN Feeds os ON os.ID = o.FeedID
            WHERE o.Section = 'Forums' AND NOT o.InTrash AND o.ID < i.ID
              AND (ob.ExternalID = b.ExternalID OR (o.URLKey = i.URLKey AND coalesce(os.Platform, '') = coalesce(s.Platform, ''))))
          AND (?2 = 0 OR i.IsOpenFavorite OR (?2 = 2 AND i.IsFavorite)) AND (?3 IS NULL OR s.Key = ?3)
          AND (?4 IS NULL OR i.ID IN (SELECT rowid FROM ItemSearch WHERE ItemSearch MATCH ?4))
          AND (?7 = 0 OR t.FollowedAt IS NOT NULL) AND (?8 = 0 OR t.YoureIn) AND (?9 IS NULL OR t.IsSolved = ?9)
          AND (?10 IS NULL OR t.Board = ?10)
          -- Quiet threads (no activity for the days chosen) leave the list, unless followed or asked for by name (8.1.2).
          AND (?11 IS NULL OR t.FollowedAt IS NOT NULL OR coalesce(t.LastActivityAt, i.PublishedAt) >= ?11 OR i.Key IN (SELECT value FROM json_each(?6)))
        ORDER BY ${followedFirst}${FORUM_SORT[p.sort] ?? FORUM_SORT.activity} ${dir}, i.ID ${dir} LIMIT ?5`;
    },
    tables: ['Posts', 'ThreadDetails', 'PostBodies', 'Feeds', 'Categories', 'PostTags', 'Tags', 'ThreadPosts', 'Settings'],
    bind: (p) => [p.unread === false ? 0 : 1, favoritesBind(p), p.source || null, p.fts || null, p.limit ?? 200, JSON.stringify(p.keep ?? []),
      p.following ? 1 : 0, p.mine ? 1 : 0, p.solved === 'solved' ? 1 : p.solved === 'open' ? 0 : null, p.board || null, p.quietBefore ?? null, p.now ?? Date.now()],
    shape: 'rows',
  },
  // The heading's counts: threads, those with new replies, followed, and the ones you're in.
  'forums.totals': {
    sql: `SELECT count(*) AS items, coalesce(sum(i.IsUnread), 0) AS unread, count(t.FollowedAt) AS following, coalesce(sum(t.YoureIn), 0) AS mine
      FROM Posts i JOIN ThreadDetails t ON t.PostID = i.ID WHERE i.Section = 'Forums' AND NOT i.InTrash`,
    tables: ['Posts', 'ThreadDetails'],
    bind: () => [],
    shape: 'row',
  },
  // The forums you follow, with their unread threads, for the Forum filter and By forum.
  'forums.forums': {
    sql: `SELECT s.Key AS key, s.Name AS name, s.Platform AS platform, s.SourceKind AS kind,
        CASE WHEN s.Status = 'Muted' THEN 0 ELSE coalesce(x.Unread, 0) END AS unread
      FROM Feeds s LEFT JOIN TotalsSource x ON x.FeedID = s.ID
      WHERE s.Section = 'Forums' AND s.TrashedAt IS NULL ORDER BY s.Name COLLATE NOCASE`,
    tables: ['Feeds', 'TotalsSource'],
    bind: () => [],
    shape: 'rows',
  },
  // A forum's boards (or every forum's), for the Board filter.
  'forums.boards': {
    sql: `SELECT DISTINCT t.Board AS board FROM Posts i JOIN ThreadDetails t ON t.PostID = i.ID LEFT JOIN Feeds s ON s.ID = i.FeedID
      WHERE i.Section = 'Forums' AND NOT i.InTrash AND t.Board IS NOT NULL AND (?1 IS NULL OR s.Key = ?1) ORDER BY t.Board COLLATE NOCASE`,
    tables: ['Posts', 'ThreadDetails', 'Feeds'],
    bind: (p) => [p.source || null],
    shape: 'rows',
  },
  // Threads with new replies, for Mark all read: each with how many replies it has.
  'forums.unreadKeys': {
    sql: `SELECT i.Key AS key, t.Replies AS replies FROM Posts i JOIN ThreadDetails t ON t.PostID = i.ID LEFT JOIN Feeds s ON s.ID = i.FeedID
      WHERE i.Section = 'Forums' AND i.IsUnread AND (?1 IS NULL OR s.Key = ?1)`,
    tables: ['Posts', 'ThreadDetails', 'Feeds'],
    bind: (p) => [p.source || null],
    shape: 'rows',
  },
  // One thread, with what its page shows.
  'forums.item': {
    sql: `SELECT i.Key AS key, i.Name AS title, i.AuthorName AS author, i.PostURL AS url, i.PublishedAt AS publishedAt, i.ReadAt AS readAt,
        i.FavoritedAt AS favoritedAt, i.DoneAt AS doneAt, i.MutedAt AS mutedAt, i.InTrash AS inTrash, b.Summary AS summary, b.Content AS content, b.CommentsURL AS commentsUrl,
        s.Key AS sourceKey, s.Name AS sourceName, s.Platform AS platform, coalesce(t.Forum, s.Name) AS forum, t.Board AS board,
        t.Replies AS replies, t.RepliesRead AS repliesRead, t.LastReadPostID AS lastReadPostId, t.LastActivityAt AS lastActivityAt,
        t.IsSolved AS solved, t.AnswerPostID AS answerPostId, t.FollowedAt AS followedAt, t.YoureIn AS youreIn
      FROM Posts i JOIN ThreadDetails t ON t.PostID = i.ID LEFT JOIN PostBodies b ON b.PostID = i.ID LEFT JOIN Feeds s ON s.ID = i.FeedID
      WHERE i.Key = ? AND i.Section = 'Forums'`,
    tables: ['Posts', 'ThreadDetails', 'PostBodies', 'Feeds'],
    bind: (p) => [p.key],
    shape: 'row',
  },
  // The threads you follow, to keep them current (8.3): not muted, busiest first.
  'forums.tracked': {
    sql: `SELECT i.Key AS key, i.PostURL AS url, b.CommentsURL AS commentsUrl, s.Platform AS platform, t.Replies AS replies, t.RepliesRead AS repliesRead,
        i.ReadAt AS readAt, t.IsSolved AS solved, coalesce(t.LastActivityAt, i.PublishedAt) AS lastActivityAt
      FROM Posts i JOIN ThreadDetails t ON t.PostID = i.ID LEFT JOIN PostBodies b ON b.PostID = i.ID LEFT JOIN Feeds s ON s.ID = i.FeedID
      WHERE i.Section = 'Forums' AND NOT i.InTrash AND t.FollowedAt IS NOT NULL AND i.MutedAt IS NULL
      ORDER BY coalesce(t.LastActivityAt, i.PublishedAt) DESC LIMIT 200`,
    tables: ['Posts', 'ThreadDetails', 'PostBodies', 'Feeds'],
    bind: () => [],
    shape: 'rows',
  },
  // A thread already here, by its address (Search this forum follows it rather than adding it twice).
  'forums.byUrl': {
    sql: "SELECT Key AS key FROM Posts WHERE Section = 'Forums' AND URLKey = ? AND NOT InTrash LIMIT 1",
    tables: ['Posts'],
    bind: (p) => [p.urlKey ?? null],
    shape: 'row',
  },
  // A thread as its source sent it, by schema name: what a put of it carries (store.threadCounted).
  'forums.stored': {
    sql: `SELECT i.Key AS Key, s.Key AS FeedID, i.Section AS Section, i.Kind AS Kind, i.Name AS Name, i.AuthorName AS AuthorName, i.PostURL AS PostURL, i.URLKey AS URLKey,
        i.PublishedAt AS PublishedAt, i.ChangedAt AS ChangedAt, i.StoryHash AS StoryHash, i.IsSensitive AS IsSensitive, i.TrackersRemoved AS TrackersRemoved,
        i.AddedBy AS AddedBy, o.Key AS OriginItemID, i.CreatedAt AS CreatedAt,
        b.ExternalID AS "PostBodies.ExternalID", b.Summary AS "PostBodies.Summary", b.Content AS "PostBodies.Content", b.ImageURL AS "PostBodies.ImageURL",
        b.Media AS "PostBodies.Media", b.Links AS "PostBodies.Links", b.Language AS "PostBodies.Language", b.CommentsURL AS "PostBodies.CommentsURL",
        t.Forum AS "ThreadDetails.Forum", t.Board AS "ThreadDetails.Board", t.Replies AS "ThreadDetails.Replies", t.LastActivityAt AS "ThreadDetails.LastActivityAt",
        t.IsSolved AS "ThreadDetails.IsSolved", t.AnswerPostID AS "ThreadDetails.AnswerPostID"
      FROM Posts i JOIN ThreadDetails t ON t.PostID = i.ID LEFT JOIN PostBodies b ON b.PostID = i.ID LEFT JOIN Feeds s ON s.ID = i.FeedID
        LEFT JOIN Posts o ON o.ID = i.OriginItemID
      WHERE i.Key = ? AND i.Section = 'Forums'`,
    tables: ['Posts', 'ThreadDetails', 'PostBodies', 'Feeds'],
    bind: (p) => [p.key],
    shape: 'row',
  },
  // Its posts as this device read them from the forum, in order.
  'forums.posts': {
    sql: `SELECT p.ForumPostID AS id, p.ParentPostID AS parent, p.Author AS author, p.PostedAt AS at, p.Body AS html, p.Likes AS likes,
        p.IsOriginal AS original, p.Position AS position
      FROM ThreadPosts p WHERE p.PostID = (SELECT ID FROM Posts WHERE Key = ?) ORDER BY p.Position`,
    tables: ['ThreadPosts', 'Posts'],
    bind: (p) => [p.key],
    shape: 'rows',
  },
  // A source's threads as last stored, to see what grew when it's read again (8.3).
  // Tasks (R8 step 1): the top-level tasks of a smart list, a project, a tag, a priority or a status, searched.
  'tasks.list': {
    sql: (p) => {
      // Due, title, project and start read earliest or A to Z first; the rest highest or newest first.
      const dir = (p.asc ?? ['due', 'title', 'project', 'start', undefined].includes(p.sort)) ? 'ASC' : 'DESC';
      return `SELECT ${TASK_ROW}, count(*) OVER () AS shown
        FROM Tasks t LEFT JOIN Projects p ON p.ID = t.ProjectID LEFT JOIN Posts i ON i.ID = t.FromItemID
        WHERE t.TrashedAt IS NULL AND t.ParentTaskID IS NULL AND ${TASK_LISTS[p.list] ?? TASK_LISTS.open}
          AND (?4 IS NULL OR p.Key = ?4)
          AND (?5 IS NULL OR EXISTS (SELECT 1 FROM TaskTags tt JOIN Tags g ON g.ID = tt.TagID WHERE tt.TaskID = t.ID AND g.Key = ?5))
          AND (?6 IS NULL OR t.Priority = ?6)
          AND (?7 IS NULL OR t.ID IN (SELECT rowid FROM TaskSearch WHERE TaskSearch MATCH ?7))
        ORDER BY ${TASK_SORT[p.sort] ?? TASK_SORT.due} ${dir}, t.Priority DESC, t.CreatedAt LIMIT ?8`;
    },
    tables: [...TASK_TABLES, 'TaskSearch'],
    bind: (p) => [p.today ?? 0, p.tomorrow ?? 0, p.now ?? Date.now(), p.project || null, p.tag || null, p.priority == null || p.priority === '' ? null : Number(p.priority),
      p.fts || null, p.limit ?? 300],
    shape: 'rows',
  },
  // How many tasks each smart list holds, for its chip and the screen's line.
  // Weather's Plans tab (December 16): open tasks due from ?1 to before ?2, by their due time.
  'weather.tasks': {
    sql: () => `SELECT t.Key AS key, t.Title AS title, t.DueAt AS dueAt FROM Tasks t
      WHERE t.TrashedAt IS NULL AND t.ParentTaskID IS NULL AND ${OPEN_T} AND NOT t.IsSomeday AND t.DueAt >= ?1 AND t.DueAt < ?2
      ORDER BY t.DueAt LIMIT 300`,
    tables: ['Tasks'],
    bind: (p) => [p.from ?? 0, p.until ?? 0],
    shape: 'rows',
  },
  'tasks.counts': {
    sql: () => `SELECT ${Object.entries(TASK_LISTS).filter(([k]) => k !== 'board' && k !== 'dated').map(([k, w]) => `coalesce(sum(CASE WHEN ${w} THEN 1 ELSE 0 END), 0) AS ${k}`).join(', ')}
      FROM Tasks t WHERE t.TrashedAt IS NULL AND t.ParentTaskID IS NULL`,
    tables: ['Tasks', 'TaskAmounts', 'TaskHabits', 'RecordLinks'],
    bind: (p) => [p.today ?? 0, p.tomorrow ?? 0, p.now ?? Date.now()],
    shape: 'row',
  },
  // Tasks > Modules: each open task made from something, with where it came from and the page to go back to
  // (a row's link keeps its module page in Note: app/AddTask.jsx addTaskFromRecord).
  'tasks.fromModules': {
    sql: `SELECT t.Key AS key, t.Title AS title, t.DueAt AS dueAt, t.DueHasTime AS dueHasTime, t.Status AS status, t.RepeatRule AS repeat,
        l.Note AS linkPath, lower(i.Section) AS itemSection, i.Key AS itemKey, h.ID IS NOT NULL AS fromHighlight, f.Key AS feedKey,
        coalesce(i.Name, f.Name) AS fromName
      FROM Tasks t LEFT JOIN Posts i ON i.ID = t.FromItemID LEFT JOIN Highlights h ON h.ID = t.FromHighlightID LEFT JOIN Feeds f ON f.ID = t.FromSourceID
        LEFT JOIN (SELECT FromEntityKey AS TaskKey, max(Note) AS Note FROM RecordLinks
          WHERE FromEntityType = 'Tasks' AND RelationType = 'From' AND TrashedAt IS NULL GROUP BY FromEntityKey) l ON l.TaskKey = t.Key
      WHERE t.TrashedAt IS NULL AND t.ParentTaskID IS NULL AND ${TASK_LISTS.modules}
      ORDER BY t.DueAt IS NULL, t.DueAt, t.CreatedAt LIMIT 500`,
    tables: ['Tasks', 'Posts', 'Highlights', 'Feeds', 'RecordLinks'],
    bind: () => [],
    shape: 'rows',
  },
  // Bills due (1.1.17; 5.3.4): open tasks with an amount, due before ?1, and the ones that
  // repeat (for what they come to a month), soonest first.
  'tasks.amounts': {
    sql: `SELECT t.Key AS key, t.Title AS title, t.DueAt AS dueAt, t.DueHasTime AS dueHasTime, t.IsSomeday AS someday, t.RepeatRule AS repeat, ta.Amount AS amount, ta.Currency AS currency
      FROM Tasks t JOIN TaskAmounts ta ON ta.TaskID = t.ID AND ta.Amount IS NOT NULL AND ta.Currency IS NOT NULL
      WHERE t.TrashedAt IS NULL AND t.Status NOT IN ('Done', 'Dropped') AND ((t.DueAt IS NOT NULL AND t.DueAt < ?1) OR t.RepeatRule IS NOT NULL)
      ORDER BY t.DueAt IS NULL, t.DueAt, t.Title COLLATE NOCASE`,
    tables: ['Tasks', 'TaskAmounts'],
    bind: (p) => [p.until ?? 0],
    shape: 'rows',
  },
  // Habits (5.3.6): each with its days marked from ?1 to ?2, as {day: kind}, on a break last.
  'habits.list': {
    sql: `SELECT t.Key AS key, t.Title AS title, h.PerWeek AS perWeek, h.PausedAt AS pausedAt, max(h.CreatedAt, coalesce(h.ResumedAt, 0)) AS since,
        (SELECT json_group_object(d.Day, d.Kind) FROM HabitDays d WHERE d.TaskID = t.ID AND d.Kind IS NOT NULL AND d.Day BETWEEN ?1 AND ?2) AS marks
      FROM Tasks t JOIN TaskHabits h ON h.TaskID = t.ID AND h.PerWeek IS NOT NULL
      WHERE t.TrashedAt IS NULL AND t.Status NOT IN ('Done', 'Dropped')
      ORDER BY h.PausedAt IS NOT NULL, t.Title COLLATE NOCASE`,
    tables: ['Tasks', 'TaskHabits', 'HabitDays'],
    bind: (p) => [p.from ?? '', p.to ?? ''],
    shape: 'rows',
  },
  // A task's habit, and whether its row is made.
  'habits.of': {
    sql: `SELECT h.PerWeek AS perWeek, h.PausedAt AS pausedAt, 1 AS saved FROM TaskHabits h JOIN Tasks t ON t.ID = h.TaskID WHERE t.Key = ?`,
    tables: ['Tasks', 'TaskHabits'],
    bind: (p) => [p.key ?? ''],
    shape: 'row',
  },
  // One habit's day, and whether it's been marked (its row made).
  'habits.mark': {
    sql: `SELECT Kind AS kind, 1 AS saved FROM HabitDays WHERE Key = ?`,
    tables: ['HabitDays'],
    bind: (p) => [`${p.key ?? ''} ${p.day ?? ''}`],
    shape: 'row',
  },
  // The Bills list's totals (5.3.4): the open ones that repeat, and the ones done since ?1.
  'tasks.billTotals': {
    sql: `SELECT t.RepeatRule AS repeat, t.Status AS status, t.CompletedAt AS completedAt, ta.Amount AS amount, ta.Currency AS currency
      FROM Tasks t JOIN TaskAmounts ta ON ta.TaskID = t.ID AND ta.Amount IS NOT NULL AND ta.Currency IS NOT NULL
      WHERE t.TrashedAt IS NULL AND ((t.Status NOT IN ('Done', 'Dropped') AND t.RepeatRule IS NOT NULL) OR (t.Status = 'Done' AND t.CompletedAt >= ?1))`,
    tables: ['Tasks', 'TaskAmounts'],
    bind: (p) => [p.since ?? 0],
    shape: 'rows',
  },
  // One task, for its page.
  'tasks.item': {
    sql: `SELECT ${TASK_ROW}, t.Notes AS notes, t.Reminders AS reminders, t.WebLinks AS webLinks, t.TrashedAt AS trashedAt,
        par.Key AS parentKey, par.Title AS parentTitle, m.Key AS momentKey, m.Quote AS momentQuote, m.AtSeconds AS momentAt, src.Key AS sourceKey, src.Name AS sourceName
      FROM Tasks t LEFT JOIN Projects p ON p.ID = t.ProjectID LEFT JOIN Posts i ON i.ID = t.FromItemID LEFT JOIN Tasks par ON par.ID = t.ParentTaskID
        LEFT JOIN Highlights m ON m.ID = t.FromHighlightID LEFT JOIN Feeds src ON src.ID = t.FromSourceID
      WHERE t.Key = ?`,
    tables: [...TASK_TABLES, 'Highlights', 'Feeds'],
    bind: (p) => [p.key ?? ''],
    shape: 'row',
  },
  // A task's checklist: its subtasks, in their order.
  'tasks.subtasks': {
    sql: `SELECT t.Key AS key, t.Title AS title, t.Status AS status, t.Position AS position FROM Tasks t
      WHERE t.ParentTaskID = (SELECT ID FROM Tasks WHERE Key = ?) AND t.TrashedAt IS NULL ORDER BY t.Position = '', t.Position, t.CreatedAt`,
    tables: ['Tasks'],
    bind: (p) => [p.key ?? ''],
    shape: 'rows',
  },
  // What a task waits on (Blocked by, 5.1.2), and what waits on it.
  'tasks.blockers': {
    sql: `SELECT 'by' AS way, x.Key AS key, x.Title AS title, x.Status AS status FROM TaskDependencies b JOIN Tasks x ON x.ID = b.BlockedByTaskID
        WHERE b.TaskID = (SELECT ID FROM Tasks WHERE Key = ?1) AND x.TrashedAt IS NULL
      UNION ALL SELECT 'of', x.Key, x.Title, x.Status FROM TaskDependencies b JOIN Tasks x ON x.ID = b.TaskID
        WHERE b.BlockedByTaskID = (SELECT ID FROM Tasks WHERE Key = ?1) AND x.TrashedAt IS NULL`,
    tables: ['TaskDependencies', 'Tasks'],
    bind: (p) => [p.key ?? ''],
    shape: 'rows',
  },
  // A task's history, newest first.
  'tasks.events': {
    sql: `SELECT e.Kind AS kind, e.At AS at, e.Detail AS detail FROM TaskEvents e WHERE e.TaskID = (SELECT ID FROM Tasks WHERE Key = ?) ORDER BY e.At DESC, e.ID DESC LIMIT 100`,
    tables: ['TaskEvents', 'Tasks'],
    bind: (p) => [p.key ?? ''],
    shape: 'rows',
  },
  // A task's tags.
  // ------------------------------------------------------------------ Saved (R9 step 2)
  // The front door to your favorites (modules/saved.md 3.1): ?1 = the Done ones too.
  'saved.summary': {
    sql: `SELECT coalesce(sum(Favorites), 0) AS favorites, coalesce(sum(OpenFavorites), 0) AS open,
        (SELECT count(*) FROM (SELECT DISTINCT Section FROM Posts WHERE IsFavorite AND NOT InTrash)) AS sections
      FROM TotalsSection`,
    tables: ['TotalsSection', 'Posts'],
    bind: () => [],
    shape: 'row',
  },
  'saved.sections': {
    sql: `SELECT lower(i.Section) AS section, count(*) AS n, sum(i.ReadAt IS NULL) AS unread,
        (SELECT j.Name FROM Posts j WHERE j.Section = i.Section AND j.IsFavorite AND NOT j.InTrash AND (?1 OR j.DoneAt IS NULL) ORDER BY j.FavoritedAt DESC LIMIT 1) AS newest
      FROM Posts i WHERE i.IsFavorite AND NOT i.InTrash AND (?1 OR i.DoneAt IS NULL) GROUP BY i.Section`,
    tables: ['Posts'],
    bind: (p) => [p.done ? 1 : 0],
    shape: 'rows',
  },
  'saved.tasks': {
    sql: `SELECT count(*) AS n, (SELECT t2.Title FROM Tasks t2 WHERE t2.IsFavorite = 1 AND t2.TrashedAt IS NULL AND t2.Status NOT IN ('Done', 'Dropped')
        ORDER BY t2.FavoritedAt DESC LIMIT 1) AS newest
      FROM Tasks t WHERE t.IsFavorite = 1 AND t.TrashedAt IS NULL AND t.Status NOT IN ('Done', 'Dropped')`,
    tables: ['Tasks'],
    bind: () => [],
    shape: 'row',
  },
  // A favorite as Saved's lists show it: Recent favorites, Dusty, a tag's or a category's.
  'saved.recent': {
    sql: `${SAVED_ROW} WHERE i.IsFavorite AND NOT i.InTrash AND (?1 OR i.DoneAt IS NULL) ORDER BY i.FavoritedAt DESC, i.ID DESC LIMIT ?2`,
    tables: SAVED_TABLES,
    bind: (p) => [p.done ? 1 : 0, p.limit ?? 10],
    shape: 'rows',
  },
  // Untouched for 90 days (3.1.2): not favorited, read or played since ?1.
  'saved.dusty': {
    sql: `${SAVED_ROW} WHERE i.IsOpenFavorite AND NOT i.InTrash AND max(i.FavoritedAt, coalesce(i.ReadAt, 0), coalesce(i.ProgressAt, 0)) < ?1
      ORDER BY i.FavoritedAt LIMIT 50`,
    tables: SAVED_TABLES,
    bind: (p) => [p.before ?? 0],
    shape: 'rows',
  },
  'saved.tags': {
    sql: `SELECT g.Key AS key, g.Name AS name, g.Color AS color, g.NoteDate AS date, count(*) AS n, group_concat(DISTINCT lower(i.Section)) AS sections
      FROM PostTags it JOIN Tags g ON g.ID = it.TagID JOIN Posts i ON i.ID = it.PostID
      WHERE g.TrashedAt IS NULL AND i.IsFavorite AND NOT i.InTrash AND (?1 OR i.DoneAt IS NULL)
      GROUP BY g.ID ORDER BY g.Position, g.Name COLLATE NOCASE`,
    tables: ['PostTags', 'Tags', 'Posts'],
    bind: (p) => [p.done ? 1 : 0],
    shape: 'rows',
  },
  'saved.categories': {
    sql: `SELECT top.Key AS key, top.Name AS name, top.Color AS color, count(*) AS n, group_concat(DISTINCT lower(i.Section)) AS sections
      FROM Posts i JOIN CategoryTree ct ON ct.ID = i.CategoryShown JOIN Categories top ON top.ID = coalesce(ct.ShownParentID, ct.ID)
      WHERE i.IsFavorite AND NOT i.InTrash AND (?1 OR i.DoneAt IS NULL) AND top.TrashedAt IS NULL
      GROUP BY top.ID ORDER BY top.Position, top.Name COLLATE NOCASE`,
    tables: ['Posts', 'Categories'],
    bind: (p) => [p.done ? 1 : 0],
    shape: 'rows',
  },
  // Every favorite, or a section's, for Export (3.6).
  'saved.all': {
    sql: `${SAVED_ROW} WHERE i.IsFavorite AND NOT i.InTrash AND (?1 IS NULL OR lower(i.Section) = ?1) ORDER BY i.FavoritedAt DESC, i.ID DESC`,
    tables: SAVED_TABLES,
    bind: (p) => [p.section || null],
    shape: 'rows',
  },
  // Posts already here at these addresses (an import keeps them rather than adding them twice).
  'saved.byUrl': {
    sql: `SELECT i.Key AS key, i.URLKey AS urlKey, i.FavoritedAt AS favoritedAt, lower(i.Section) AS section FROM Posts i
      WHERE i.URLKey IN (SELECT value FROM json_each(?1)) AND NOT i.InTrash`,
    tables: ['Posts'],
    bind: (p) => [JSON.stringify(p.urlKeys ?? [])],
    shape: 'rows',
  },
  // A tag's page (3.4.2): the tag, its favorites (with your order for Mixed), its open tasks.
  'saved.tag': {
    sql: `SELECT Key AS key, Name AS name, Color AS color, Note AS note, NoteDate AS date, ClearAfterDoneDays AS clearAfterDays FROM Tags WHERE Key = ? AND TrashedAt IS NULL`,
    tables: ['Tags'],
    bind: (p) => [p.key ?? ''],
    shape: 'row',
  },
  'saved.tagItems': {
    sql: `SELECT ${SAVED_COLS}, o.Position AS position, o.TagID IS NOT NULL AS placed
      FROM Posts i LEFT JOIN Feeds s ON s.ID = i.FeedID JOIN PostTags it0 ON it0.PostID = i.ID JOIN Tags tg ON tg.ID = it0.TagID
        LEFT JOIN TagItemOrder o ON o.TagID = tg.ID AND o.PostID = i.ID
      WHERE tg.Key = ?1 AND i.IsFavorite AND NOT i.InTrash AND (?2 OR i.DoneAt IS NULL)
      ORDER BY o.TagID IS NULL, o.Position, i.FavoritedAt DESC, i.ID DESC`,
    tables: [...SAVED_TABLES, 'TagItemOrder'],
    bind: (p) => [p.key ?? '', p.done ? 1 : 0],
    shape: 'rows',
  },
  'saved.tagTasks': {
    sql: `SELECT t.Key AS key, t.Title AS title, t.DueAt AS dueAt, t.DueHasTime AS dueHasTime FROM TaskTags tt JOIN Tags g ON g.ID = tt.TagID JOIN Tasks t ON t.ID = tt.TaskID
      WHERE g.Key = ? AND t.TrashedAt IS NULL AND t.Status NOT IN ('Done', 'Dropped') ORDER BY t.DueAt IS NULL, t.DueAt, t.Title COLLATE NOCASE`,
    tables: ['TaskTags', 'Tags', 'Tasks'],
    bind: (p) => [p.key ?? ''],
    shape: 'rows',
  },
  // A category's favorites: filed under it or under one of its subcategories.
  'saved.category': {
    sql: 'SELECT Key AS key, Name AS name, Color AS color FROM Categories WHERE Key = ? AND TrashedAt IS NULL',
    tables: ['Categories'],
    bind: (p) => [p.key ?? ''],
    shape: 'row',
  },
  'saved.categoryItems': {
    sql: `${SAVED_ROW} JOIN CategoryTree ct ON ct.ID = i.CategoryShown JOIN Categories c ON c.ID = ct.ID
      WHERE (c.Key = ?1 OR ct.ShownParentID = (SELECT ID FROM Categories WHERE Key = ?1)) AND i.IsFavorite AND NOT i.InTrash AND (?2 OR i.DoneAt IS NULL)
      ORDER BY i.FavoritedAt DESC, i.ID DESC`,
    tables: [...SAVED_TABLES, 'Categories'],
    bind: (p) => [p.key ?? '', p.done ? 1 : 0],
    shape: 'rows',
  },
  // ---------------------------------------------------------------- a category, a tag, Unfiled
  // What the Taxonomy tab opens (screens.md, The navigation panel; review, November 20):
  // everything filed there, from every section, newest first, with each section's count. A
  // category takes in its subcategories. Each section's newest come from its own index and
  // are merged, so Unfiled (most of a library) never sorts every item.
  'taxonomy.category': {
    sql: 'SELECT Key AS key, Name AS name, Color AS color FROM Categories WHERE Key = ? AND TrashedAt IS NULL',
    tables: ['Categories'],
    bind: (p) => [p.key ?? ''],
    shape: 'row',
  },
  'taxonomy.tag': {
    sql: 'SELECT Key AS key, Name AS name, Color AS color FROM Tags WHERE Key = ? AND TrashedAt IS NULL',
    tables: ['Tags'],
    bind: (p) => [p.key ?? ''],
    shape: 'row',
  },
  'taxonomy.sections': {
    sql: `SELECT lower(t.Section) AS section, sum(t.Posts) AS items, sum(t.Unread) AS unread FROM (
        SELECT Section, Posts, Unread FROM TotalsCategory WHERE ?1 = 'category' AND CategoryID IN (SELECT ct.ID FROM CategoryTree ct
          WHERE ct.Key = ?2 OR ct.ShownParentID = (SELECT ID FROM Categories WHERE Key = ?2))
        UNION ALL SELECT Section, Posts, Unread FROM TotalsTag WHERE ?1 = 'tag' AND TagID = (SELECT ID FROM Tags WHERE Key = ?2)
        UNION ALL SELECT Section, Posts, Unread FROM TotalsCategory WHERE ?1 = 'unfiled' AND CategoryID = 0
      ) t GROUP BY t.Section HAVING sum(t.Posts) > 0`,
    tables: ['TotalsCategory', 'TotalsTag', 'Categories', 'Tags'],
    bind: (p) => [p.kind ?? 'category', p.key ?? ''],
    shape: 'rows',
  },
  'taxonomy.items': {
    // Built for the kind asked, so each section's part runs from its index: a CASE over the
    // three kinds kept SQLite from using any (6 times slower at 100,000 items).
    sql: (p) => {
      // A category's items are read category by category (CROSS JOIN keeps that order), so
      // each comes from ItemsCategory rather than a whole section read newest first.
      const from = p.kind === 'category'
        ? `(SELECT ct.ID FROM CategoryTree ct WHERE ct.Key = ?1 OR ct.ShownParentID = (SELECT ID FROM Categories WHERE Key = ?1)) place
          CROSS JOIN Posts i ON i.CategoryShown = place.ID`
        : 'Posts i';
      const where = p.kind === 'tag' ? 'AND i.ID IN (SELECT it.PostID FROM PostTags it WHERE it.TagID = (SELECT ID FROM Tags WHERE Key = ?1))'
        : p.kind === 'unfiled' ? 'AND i.CategoryShown IS NULL AND ?1 IS NOT NULL' : ''; // ?1, the empty key, keeps the binding the same
      const sections = CONTENT.filter((sec) => !p.section || sec.toLowerCase() === p.section);
      const part = (/** @type {string} */ sec) => `SELECT * FROM (SELECT i.ID AS id, i.Key AS key, i.Name AS title, lower(i.Section) AS section,
          i.PublishedAt AS at, s.Name AS sourceName, i.IsUnread AS unread, i.IsFavorite AS favorite
        FROM ${from} LEFT JOIN Feeds s ON s.ID = i.FeedID
        WHERE i.Section = '${sec}' ${where} AND NOT i.InTrash ORDER BY i.PublishedAt DESC, i.ID DESC LIMIT ?2)`;
      return `SELECT * FROM (${(sections.length ? sections : CONTENT.slice(0, 1)).map(part).join(' UNION ALL ')}) ORDER BY at DESC, id DESC LIMIT ?2`;
    },
    tables: ['Posts', 'Feeds', 'PostTags', 'Tags', 'Categories'],
    bind: (p) => [p.key ?? '', Math.min(Number(p.limit) || 50, LIST_CAP)],
    shape: 'rows',
  },
  // A tag's clear-after-Done rule (3.4.2): its favorites Done that long ago lose the tag.
  'saved.tagsToClear': {
    sql: `SELECT i.Key AS itemKey, g.Key AS tagKey FROM PostTags it JOIN Tags g ON g.ID = it.TagID JOIN Posts i ON i.ID = it.PostID
      WHERE g.ClearAfterDoneDays > 0 AND g.TrashedAt IS NULL AND i.DoneAt IS NOT NULL AND i.DoneAt < ?1 - g.ClearAfterDoneDays * ${DAY}`,
    tables: ['PostTags', 'Tags', 'Posts'],
    bind: (p) => [p.now ?? 0],
    shape: 'rows',
  },
  // ------------------------------------------------------------------ kept offline (R9 step 5)
  // Favorites that should have a copy on this device and don't yet: an article's whole text,
  // an episode's audio. ?1 Done before this has let its copy go; ?2 a try since this waits.
  'offline.wanted': {
    sql: `SELECT i.Key AS key, lower(i.Section) AS section, i.PostURL AS url, e.AudioURL AS audioUrl, e.AudioType AS audioType,
        b.FullContent IS NOT NULL AS whole, length(coalesce(b.FullContent, b.Content, '')) AS textBytes
      FROM Posts i LEFT JOIN PostBodies b ON b.PostID = i.ID LEFT JOIN EpisodeDetails e ON e.PostID = i.ID
      WHERE i.IsFavorite AND NOT i.InTrash AND (i.DoneAt IS NULL OR i.DoneAt >= ?1)
        -- An article favorited in the last 30 days (?5): an import of years of bookmarks isn't fetched all at once.
        AND ((i.Section = 'Articles' AND ?3 AND i.FavoritedAt >= ?5) OR (i.Section = 'Podcasts' AND e.AudioURL IS NOT NULL AND ?4))
        AND NOT EXISTS (SELECT 1 FROM OfflineCopies o WHERE o.PostID = i.ID AND o.Kind = CASE i.Section WHEN 'Podcasts' THEN 'Audio' ELSE 'Text' END
          AND (o.Status = 'Done' OR o.UpdatedAt > ?2))
        -- Only the newest ?6 favorites of a section, when Settings, Storage says so (12.10).
        AND (?6 = 0 OR (SELECT count(*) FROM Posts j WHERE j.Section = i.Section AND j.IsFavorite AND NOT j.InTrash AND (j.DoneAt IS NULL OR j.DoneAt >= ?1) AND j.FavoritedAt > i.FavoritedAt) < ?6)
      ORDER BY i.FavoritedAt DESC LIMIT 5`,
    tables: ['Posts', 'PostBodies', 'EpisodeDetails', 'OfflineCopies'],
    bind: (p) => [p.doneBefore ?? 0, p.retryAfter ?? 0, p.articles ? 1 : 0, p.episodes ? 1 : 0, p.since ?? 0, Math.max(0, Math.floor(Number(p.keep) || 0))],
    shape: 'rows',
  },
  // Favorites whose pictures this device should keep (Quality step 1): an article once its
  // text is kept, a post you favorited (both in the last 30 days, ?4), five at a time; one
  // that failed is tried again after an hour (?2).
  'offline.picturesWanted': {
    sql: `SELECT i.Key AS key, b.ImageURL AS imageUrl, coalesce(b.FullContent, b.Content) AS html, b.Media AS media
      FROM Posts i JOIN PostBodies b ON b.PostID = i.ID
      WHERE i.IsFavorite AND NOT i.InTrash AND (i.DoneAt IS NULL OR i.DoneAt >= ?1) AND i.FavoritedAt >= ?4
        AND ((i.Section = 'Articles' AND ?3 AND EXISTS (SELECT 1 FROM OfflineCopies t WHERE t.PostID = i.ID AND t.Kind = 'Text' AND t.Status = 'Done'))
          OR i.Section = 'Social')
        AND NOT EXISTS (SELECT 1 FROM OfflineCopies o WHERE o.PostID = i.ID AND o.Kind = 'Images' AND (o.Status = 'Done' OR o.UpdatedAt > ?2))
        AND (?5 = 0 OR (SELECT count(*) FROM Posts j WHERE j.Section = i.Section AND j.IsFavorite AND NOT j.InTrash AND (j.DoneAt IS NULL OR j.DoneAt >= ?1) AND j.FavoritedAt > i.FavoritedAt) < ?5)
      ORDER BY i.FavoritedAt DESC LIMIT 5`,
    tables: ['Posts', 'PostBodies', 'OfflineCopies'],
    bind: (p) => [p.doneBefore ?? 0, p.retryAfter ?? 0, p.articles ? 1 : 0, p.since ?? 0, Math.max(0, Math.floor(Number(p.keep) || 0))],
    shape: 'rows',
  },
  // Every favorite's kept pictures, to keep again when how they're kept changes.
  'offline.allPictures': {
    sql: `SELECT ID AS id, Path AS path FROM OfflineCopies WHERE Kind = 'Images'`,
    tables: ['OfflineCopies'],
    bind: () => [],
    shape: 'rows',
  },
  // Copies kept for a favorite that's no longer one, or Done before ?1 (Settings, Storage:
  // 30 days unless it says otherwise; 0 is never), or whose section's setting is off (?2
  // articles, ?3 episodes), or past the newest ?4 favorites of its section (0 is no limit).
  'offline.toFree': {
    sql: `SELECT o.ID AS id, o.Kind AS kind, o.Path AS path FROM OfflineCopies o JOIN Posts i ON i.ID = o.PostID
      WHERE o.Reason = 'Favorite' AND (NOT i.IsFavorite OR i.InTrash OR i.DoneAt < ?1 OR (o.Kind = 'Text' AND NOT ?2) OR (o.Kind = 'Audio' AND NOT ?3)
        OR (o.Kind = 'Images' AND i.Section = 'Articles' AND NOT ?2)
        OR NOT (?4 = 0 OR (SELECT count(*) FROM Posts j WHERE j.Section = i.Section AND j.IsFavorite AND NOT j.InTrash AND (j.DoneAt IS NULL OR j.DoneAt >= ?1) AND j.FavoritedAt > i.FavoritedAt) < ?4))`,
    tables: ['OfflineCopies', 'Posts'],
    bind: (p) => [p.doneBefore ?? 0, p.articles ? 1 : 0, p.episodes ? 1 : 0, Math.max(0, Math.floor(Number(p.keep) || 0))],
    shape: 'rows',
  },
  // What favorites keep on this device, per section, for Saved's Kept offline.
  // Settings, Storage (Quality step 2): the library file's parts, by what they hold.
  'storage.parts': {
    sql: `SELECT CASE WHEN name = 'PostBodies' THEN 'text' WHEN name LIKE 'ItemSearch%' OR name LIKE '%Search%' THEN 'search'
          WHEN name = 'WorkCache' THEN 'titles' WHEN name LIKE 'Sync%' OR name IN ('Logs', 'Problems') THEN 'sync' ELSE 'lists' END AS part,
        sum(pgsize) AS bytes
      FROM dbstat WHERE aggregate = 1 GROUP BY part ORDER BY bytes DESC`,
    tables: [],
    bind: () => [],
    shape: 'rows',
  },
  // Each section's items, for Settings, Storage.
  'storage.sections': {
    sql: `SELECT lower(Section) AS section, sum(Posts) AS items FROM TotalsSection GROUP BY Section ORDER BY Section`,
    tables: ['TotalsSection'],
    bind: () => [],
    shape: 'rows',
  },
  // Podcasts, Downloads (December 16): episodes whose audio this device keeps or is getting,
  // newest first. A favorite's audio is kept when Settings says so (app/offline.js).
  'podcasts.downloads': {
    sql: `SELECT i.Key AS key, i.Name AS title, s.Name AS show, o.Status AS status, o.Bytes AS bytes, o.TotalBytes AS total, o.CompletedAt AS at, o.Error AS error
      FROM OfflineCopies o JOIN Posts i ON i.ID = o.PostID LEFT JOIN Feeds s ON s.ID = i.FeedID
      WHERE o.Kind = 'Audio' AND NOT i.InTrash ORDER BY coalesce(o.CompletedAt, o.UpdatedAt) DESC LIMIT 500`,
    tables: ['OfflineCopies', 'Posts', 'Feeds'],
    bind: () => [],
    shape: 'rows',
  },
  'offline.summary': {
    sql: `SELECT lower(i.Section) AS section, count(DISTINCT o.PostID) AS n, coalesce(sum(o.Bytes), 0) AS bytes FROM OfflineCopies o JOIN Posts i ON i.ID = o.PostID
      WHERE o.Reason = 'Favorite' AND o.Status = 'Done' GROUP BY i.Section`,
    tables: ['OfflineCopies', 'Posts'],
    bind: () => [],
    shape: 'rows',
  },
  // What favorites keep on this device, by kind (Settings, Storage; 12.10).
  'offline.byKind': {
    sql: `SELECT Kind AS kind, count(*) AS n, coalesce(sum(Bytes), 0) AS bytes FROM OfflineCopies WHERE Status = 'Done' GROUP BY Kind`,
    tables: ['OfflineCopies'],
    bind: () => [],
    shape: 'rows',
  },
  // Fetched words this device can let go (Settings, Storage; 12.10): transcripts, and whole
  // articles you've read, except a favorite's or one with a highlight or note, which keep theirs.
  'storage.fetched': {
    sql: `SELECT
        count(b.Transcript) AS transcripts, coalesce(sum(length(CAST(b.Transcript AS BLOB))), 0) AS transcriptBytes,
        count(CASE WHEN NOT i.IsUnread THEN b.FullContent END) AS articles,
        coalesce(sum(CASE WHEN NOT i.IsUnread THEN length(CAST(b.FullContent AS BLOB)) END), 0) AS articleBytes
      FROM PostBodies b JOIN Posts i ON i.ID = b.PostID
      WHERE (b.Transcript IS NOT NULL OR b.FullContent IS NOT NULL) AND NOT i.IsFavorite
        AND NOT EXISTS (SELECT 1 FROM Highlights m WHERE m.PostID = i.ID AND m.TrashedAt IS NULL)`,
    tables: ['PostBodies', 'Posts', 'Highlights'],
    bind: () => [],
    shape: 'row',
  },
  'offline.textBytes': {
    sql: `SELECT length(coalesce(b.FullContent, b.Content, '')) FROM PostBodies b WHERE b.PostID = (SELECT ID FROM Posts WHERE Key = ?)`,
    tables: ['PostBodies', 'Posts'],
    bind: (p) => [p.key ?? ''],
    shape: 'value',
  },
  'offline.audio': {
    sql: `SELECT o.Path AS path, o.ContentType AS type FROM OfflineCopies o WHERE o.PostID = (SELECT ID FROM Posts WHERE Key = ?) AND o.Kind = 'Audio' AND o.Status = 'Done'`,
    tables: ['OfflineCopies', 'Posts'],
    bind: (p) => [p.key ?? ''],
    shape: 'row',
  },
  // ------------------------------------------------------------------ Home (R10 step 3)
  // The Today line (1.2): when your sources were last read, and what's new since you last looked.
  // Starter sets (round 10): a library with nothing in it at all, so Home shows Welcome.
  'home.empty': {
    sql: `SELECT NOT EXISTS (SELECT 1 FROM Feeds WHERE TrashedAt IS NULL) AND NOT EXISTS (SELECT 1 FROM Posts WHERE InTrash = 0)
      AND NOT EXISTS (SELECT 1 FROM Tasks WHERE TrashedAt IS NULL) AND NOT EXISTS (SELECT 1 FROM Projects WHERE TrashedAt IS NULL)
      AND NOT EXISTS (SELECT 1 FROM JournalEntries WHERE TrashedAt IS NULL)`,
    tables: ['Feeds', 'Posts', 'Tasks', 'Projects', 'JournalEntries'],
    bind: () => [],
    shape: 'value',
  },
  'home.updated': {
    sql: `SELECT max(LastSuccessAt) FROM Feeds WHERE TrashedAt IS NULL AND Status = 'Following'`,
    tables: ['Feeds'],
    bind: () => [],
    shape: 'value',
  },
  'home.new': {
    sql: `SELECT Key AS key, lower(Section) AS section FROM Posts WHERE IsUnread AND Section <> 'Events' AND CreatedAt >= ?1 AND PublishedAt >= ?2 - ${14 * DAY}`,
    tables: ['Posts'],
    bind: (p) => [p.since ?? 0, p.now ?? Date.now()], // recent ones only: a back catalog isn't news (changed.posts)
    shape: 'rows',
  },
  // Continue (1.1.2, 0.8.4): whatever you're partway through, with the time left. Episodes and
  // videos by their seconds; articles of 300 words or more by how far you've read (tenths of a
  // percent), their time from their words at ?1 a minute. An article counts as read when it's
  // opened by default, so the ones read since ?2 that you stopped partway (3% to 95%) are
  // asked for too, by when they were read; past 95% it's finished.
  'home.continue': {
    sql: `SELECT key, section, title, sourceName, imageUrl, duration, progress, sourceOptions FROM (
      SELECT * FROM (SELECT i.Key AS key, lower(i.Section) AS section, i.Name AS title, s.Name AS sourceName, coalesce(b.ImageURL, s.ImageURL) AS imageUrl,
          CASE WHEN i.Section = 'Articles' THEN a.WordCount * 60 / ?1 ELSE coalesce(e.DurationSeconds, v.DurationSeconds) END AS duration,
          CASE WHEN i.Section = 'Articles' THEN a.WordCount * 60 / ?1 * i.Progress / 1000 ELSE i.Progress END AS progress, coalesce(i.ProgressAt, 0) AS at, s.Options AS sourceOptions
        FROM Posts i INDEXED BY ItemsInProgress LEFT JOIN Feeds s ON s.ID = i.FeedID LEFT JOIN PostBodies b ON b.PostID = i.ID
          LEFT JOIN EpisodeDetails e ON e.PostID = i.ID LEFT JOIN VideoDetails v ON v.PostID = i.ID LEFT JOIN ArticleDetails a ON a.PostID = i.ID
        WHERE i.Progress IS NOT NULL AND i.ReadAt IS NULL AND NOT i.InTrash AND i.Progress > 0 AND ${NOT_PRIVATE('i')}
          AND (i.Section IN ('Podcasts', 'Videos') OR (i.Section = 'Articles' AND i.Progress < 950 AND a.WordCount >= 300))
        ORDER BY at DESC LIMIT 8)
      UNION ALL SELECT * FROM (SELECT i.Key, 'articles', i.Name, s.Name, coalesce(b.ImageURL, s.ImageURL),
          a.WordCount * 60 / ?1, a.WordCount * 60 / ?1 * i.Progress / 1000, i.ProgressAt, s.Options
        FROM Posts i INDEXED BY ItemsReadWhen JOIN ArticleDetails a ON a.PostID = i.ID LEFT JOIN Feeds s ON s.ID = i.FeedID LEFT JOIN PostBodies b ON b.PostID = i.ID
        WHERE i.ReadAt >= ?2 AND i.Section = 'Articles' AND i.Progress BETWEEN 30 AND 949 AND i.ProgressAt >= ?2 AND a.WordCount >= 300 AND NOT i.InTrash AND ${NOT_PRIVATE('i')}
        ORDER BY i.ProgressAt DESC LIMIT 8))
      ORDER BY at DESC LIMIT 8`,
    tables: ['Posts', 'Feeds', 'PostBodies', 'EpisodeDetails', 'VideoDetails', 'ArticleDetails', 'Settings', 'Categories'],
    bind: (p) => [p.wpm ?? 230, p.since ?? 0],
    shape: 'rows',
  },
  // Newest (1.1.7): the latest from everything you follow but Events; ?1 a category, tag or
  // source to keep to (a widget's filter: cat:key, tag:key, src:key).
  // Today's picks (round 10): the newest unread from each source you follow, the sources
  // you open, finish and keep the most first. Each source's share over the last 60 days:
  // (2 × kept or begun + read + 1) / (arrived + 4), so a source you've barely seen starts in
  // the middle, one you open often rises, and one you skip sinks. One per source, so a
  // source that posts all day doesn't fill it. Worked out here, from this library alone;
  // only the sources with something new are counted, each from its own index (ItemsSource),
  // so it stays quick in a library of 100,000 (November 23).
  'home.picks': {
    sql: `WITH fresh AS (
        SELECT i.Key, i.Section, i.Name, i.PublishedAt, i.FeedID, row_number() OVER (PARTITION BY i.FeedID ORDER BY i.PublishedAt DESC) AS n
        FROM Posts i WHERE i.IsUnread AND i.Section IN ('Articles', 'Forums', 'Social', 'Podcasts', 'Videos') AND i.PublishedAt >= ?2 AND i.FeedID IS NOT NULL AND ${NOT_PRIVATE('i')}),
      firsts AS (SELECT * FROM fresh WHERE n = 1),
      stats AS (
        SELECT x.FeedID, count(*) AS got, sum(x.ReadAt IS NOT NULL) AS read, sum(coalesce(x.Progress, 0) > 0 OR x.FavoritedAt IS NOT NULL) AS kept
        FROM Posts x WHERE x.FeedID IN (SELECT FeedID FROM firsts) AND x.PublishedAt >= ?1 GROUP BY x.FeedID)
      SELECT f.Key AS key, lower(f.Section) AS section, f.Name AS title, f.PublishedAt AS publishedAt, s.Name AS sourceName,
        coalesce(r.got, 0) AS got, coalesce(r.read, 0) AS read, coalesce(r.kept, 0) AS kept,
        (2.0 * coalesce(r.kept, 0) + coalesce(r.read, 0) + 1) / (coalesce(r.got, 0) + 4) AS score
      FROM firsts f JOIN Feeds s ON s.ID = f.FeedID AND s.TrashedAt IS NULL AND s.Status <> 'Muted'
      LEFT JOIN stats r ON r.FeedID = f.FeedID
      ORDER BY score DESC, f.PublishedAt DESC LIMIT ?3`,
    tables: ['Posts', 'Feeds', 'Settings', 'Categories'],
    bind: (p) => [p.since, p.fresh, p.limit ?? 6],
    shape: 'rows',
  },
  // The panel's menus (round 18; app/PanelMenu.jsx): what a section, category, tag or source is now, for its menu.
  'panel.thing': {
    sql: `SELECT ?1 AS kind, ?2 AS key,
        CASE ?1 WHEN 'category' THEN (SELECT Name FROM Categories WHERE Key = ?2) WHEN 'tag' THEN (SELECT Name FROM Tags WHERE Key = ?2)
          WHEN 'source' THEN (SELECT Name FROM Feeds WHERE Key = ?2) END AS name,
        CASE WHEN ?1 = 'category' THEN (SELECT p.Key FROM Categories c JOIN Categories p ON p.ID = c.ParentID WHERE c.Key = ?2) END AS parentKey,
        CASE WHEN ?1 = 'category' THEN (SELECT json_group_array(s.Key) FROM Categories s WHERE s.ParentID = (SELECT ID FROM Categories WHERE Key = ?2) AND s.TrashedAt IS NULL) END AS subKeys,
        CASE WHEN ?1 = 'source' THEN (SELECT lower(Section) FROM Feeds WHERE Key = ?2) END AS sourceSection,
        CASE WHEN ?1 = 'source' THEN (SELECT WebsiteURL FROM Feeds WHERE Key = ?2) END AS website`,
    tables: ['Categories', 'Tags', 'Feeds'],
    bind: (p) => [p.kind ?? 'section', p.key ?? ''],
    shape: 'row',
  },
  // Everything unread in a section, a category (with its subcategories) or from a source, for Mark all as read.
  'panel.unreadKeys': {
    sql: `SELECT i.Key AS key FROM Posts i WHERE i.IsUnread AND NOT i.InTrash AND (
        (?1 = 'section' AND i.Section = ?2)
        OR (?1 = 'category' AND i.CategoryShown IN (SELECT c.ID FROM Categories c JOIN CategoryTree ct ON ct.ID = c.ID
          WHERE c.Key = ?2 OR ct.ShownParentID = (SELECT ID FROM Categories WHERE Key = ?2)))
        OR (?1 = 'tag' AND i.ID IN (SELECT it.PostID FROM PostTags it JOIN Tags g ON g.ID = it.TagID WHERE g.Key = ?2))
        OR (?1 = 'source' AND i.FeedID = (SELECT ID FROM Feeds WHERE Key = ?2)))`,
    tables: ['Posts', 'Categories', 'PostTags', 'Tags', 'Feeds'],
    bind: (p) => [p.kind ?? 'section', p.key ?? ''],
    shape: 'rows',
  },
  // Settings, Advanced (round 17; app/Diagnostics.jsx): the developer log, newest first, all of it or only what went wrong.
  'logs.recent': {
    sql: `SELECT ID AS id, Timestamp AS at, LastAt AS lastAt, Count AS n, LogLevel AS level, Source AS area, Code AS code, Params AS params, Detail AS detail
      FROM Logs WHERE (?1 = 0 OR LogLevel IN ('Warning', 'Error')) ORDER BY ID DESC LIMIT ?2`,
    tables: ['Logs'],
    bind: (p) => [p.problems ? 1 : 0, p.limit ?? 100],
    shape: 'rows',
  },
  // How big the library is, and what's wrong now, for Diagnostics.
  'diag.library': {
    sql: `SELECT (SELECT count(*) FROM Posts WHERE NOT InTrash) AS items, (SELECT count(*) FROM Feeds WHERE TrashedAt IS NULL) AS sources,
        (SELECT count(*) FROM Tasks WHERE TrashedAt IS NULL) AS tasks, (SELECT count(*) FROM JournalEntries) AS journal,
        (SELECT count(*) FROM Problems WHERE ResolvedAt IS NULL) AS problems, (SELECT count(*) FROM Logs) AS logs`,
    tables: ['Posts', 'Feeds', 'Tasks', 'JournalEntries', 'Problems', 'Logs'],
    bind: () => [],
    shape: 'row',
  },
  // A row's menu (round 15; app/rows.js, app/RowMenu.jsx): what it is and where it stands now.
  'row.item': {
    sql: `SELECT i.Key AS key, lower(i.Section) AS section, i.Name AS title, i.PostURL AS url, i.ReadAt AS readAt, i.FavoritedAt AS favoritedAt,
        a.WordCount AS words, coalesce(e.DurationSeconds, v.DurationSeconds) AS seconds
      FROM Posts i LEFT JOIN ArticleDetails a ON a.PostID = i.ID LEFT JOIN EpisodeDetails e ON e.PostID = i.ID LEFT JOIN VideoDetails v ON v.PostID = i.ID
      WHERE i.Key = ?1`,
    tables: ['Posts', 'ArticleDetails', 'EpisodeDetails', 'VideoDetails'],
    bind: (p) => [p.key ?? ''],
    shape: 'row',
  },
  // Rows picked together (round 15): each one's read and favorite state, for one Undo.
  'rows.state': {
    sql: 'SELECT Key AS key, ReadAt AS readAt, FavoritedAt AS favoritedAt, TrashedAt AS trashedAt FROM Posts WHERE Key IN (SELECT value FROM json_each(?1))',
    tables: ['Posts'],
    bind: (p) => [JSON.stringify(p.keys ?? [])],
    shape: 'rows',
  },
  // A swiped row (round 11; app/gestures.js): whether it's read and a favorite now.
  'swipe.item': {
    sql: 'SELECT ReadAt AS readAt, FavoritedAt AS favoritedAt FROM Posts WHERE Key = ?1',
    tables: ['Posts'],
    bind: (p) => [p.key],
    shape: 'row',
  },
  // A muted word's preview (0.12; app/MutedWords.jsx): the latest items in every section,
  // with what the matching reads (title, author, first lines), so the page can say how many
  // a phrase would fold before it's added. Newest first by the ItemsWhen index.
  'muted.sample': {
    sql: `SELECT i.ID AS id, i.Section AS section, i.Name AS title, i.AuthorName AS author, substr(plain_text(coalesce(b.Summary, b.Content)), 1, 360) AS summary
      FROM Posts i LEFT JOIN PostBodies b ON b.PostID = i.ID WHERE NOT i.InTrash ORDER BY i.PublishedAt DESC LIMIT ?1`,
    tables: ['Posts', 'PostBodies'],
    bind: (p) => [p.limit ?? 300],
    shape: 'rows',
  },
  // Clear the pile (round 12; app/Pile.jsx): a section's unread, one at a time, newest or
  // oldest first. Shorts and muted sources stay out, as they do from the counts.
  // Episodes and videos already in Up next are sorted: out of the pile (Sort the new ones,
  // the module research, Feed: media top idea 2).
  'pile.list': {
    // The pile's items first, in the order the section's unread index keeps
    // (ItemsSectionUnread), then each one's card: its first lines are worked out only for
    // the ones listed (November 23).
    sql: (p) => `WITH pile AS (
        SELECT i.ID FROM Posts i LEFT JOIN Feeds s ON s.ID = i.FeedID
        WHERE i.Section = ?1 AND i.IsUnread AND (?1 <> 'Videos' OR i.Kind <> 'Short') AND (s.ID IS NULL OR s.Status <> 'Muted') AND ${NOT_QUEUED}
        ORDER BY i.PublishedAt ${p.order === 'oldest' ? 'ASC' : 'DESC'} LIMIT ?3)
      SELECT i.ID AS id, i.Key AS key, lower(i.Section) AS section, i.Name AS title, i.AuthorName AS author, i.PublishedAt AS publishedAt, i.PostURL AS url,
        s.Name AS sourceName, coalesce(b.ImageURL, s.ImageURL) AS imageUrl, substr(plain_text(coalesce(b.Summary, b.Content)), 1, 360) AS excerpt,
        coalesce(e.DurationSeconds, v.DurationSeconds) AS duration, a.WordCount AS words, t.Replies AS replies
      FROM pile JOIN Posts i ON i.ID = pile.ID LEFT JOIN Feeds s ON s.ID = i.FeedID LEFT JOIN PostBodies b ON b.PostID = i.ID
        LEFT JOIN EpisodeDetails e ON e.PostID = i.ID LEFT JOIN VideoDetails v ON v.PostID = i.ID
        LEFT JOIN ArticleDetails a ON a.PostID = i.ID LEFT JOIN ThreadDetails t ON t.PostID = i.ID
      ORDER BY i.PublishedAt ${p.order === 'oldest' ? 'ASC' : 'DESC'}`,
    tables: ['Posts', 'Feeds', 'UpNext', 'PostBodies', 'EpisodeDetails', 'VideoDetails', 'ArticleDetails', 'ThreadDetails'],
    bind: (p) => [p.section, p.order ?? 'newest', p.limit ?? 300],
    shape: 'rows',
  },
  // The whole pile, past the 300 Clear the pile loads at once (glitch hunt 2, November 24):
  // each one's key, title and author, for its count and Mark the rest read (muted words
  // check the last two).
  'pile.keys': {
    sql: `SELECT i.ID AS id, i.Key AS key, i.Name AS title, i.AuthorName AS author FROM Posts i LEFT JOIN Feeds s ON s.ID = i.FeedID
      WHERE i.Section = ?1 AND i.IsUnread AND (?1 <> 'Videos' OR i.Kind <> 'Short') AND (s.ID IS NULL OR s.Status <> 'Muted') AND ${NOT_QUEUED}`,
    tables: ['Posts', 'Feeds', 'UpNext'],
    bind: (p) => [p.section ?? ''],
    shape: 'rows',
  },
  'home.newest': {
    sql: `SELECT i.Key AS key, lower(i.Section) AS section, i.Name AS title, i.PublishedAt AS publishedAt, i.ReadAt AS readAt, s.Name AS sourceName
      FROM Posts i LEFT JOIN Feeds s ON s.ID = i.FeedID
      WHERE i.Section <> 'Events' AND NOT i.InTrash AND ${WIDGET_FILTER} AND ${NOT_PRIVATE('i')}
      ORDER BY i.PublishedAt DESC LIMIT ?2`,
    tables: ['Posts', 'Feeds', 'PostTags', 'Tags', 'Categories', 'Settings'],
    bind: (p) => [p.filter || null, p.limit ?? 10],
    shape: 'rows',
  },
  // Today's briefing (1.1.18; the module research, Feed top idea 10): what's new and unread in
  // Articles, Forums and Social since ?1, a few from each category (or section, for ones with
  // none), the groups with the newest first. Finite on purpose: no count of the rest.
  'home.briefing': {
    sql: `SELECT key, section, title, publishedAt, sourceName, grp FROM (
        SELECT i.Key AS key, lower(i.Section) AS section, i.Name AS title, i.PublishedAt AS publishedAt, s.Name AS sourceName,
          coalesce(c.Name, i.Section) AS grp,
          row_number() OVER (PARTITION BY coalesce(c.Name, i.Section) ORDER BY i.PublishedAt DESC, i.ID) AS n,
          max(i.PublishedAt) OVER (PARTITION BY coalesce(c.Name, i.Section)) AS latest
        FROM Posts i LEFT JOIN Feeds s ON s.ID = i.FeedID LEFT JOIN Categories c ON c.ID = i.CategoryShown
        WHERE i.Section IN ('Articles', 'Forums', 'Social') AND i.IsUnread AND NOT i.InTrash AND ${NOT_PRIVATE('i')} AND i.PublishedAt >= ?1)
      WHERE n <= ?2 ORDER BY latest DESC, grp, publishedAt DESC LIMIT ?3`,
    tables: ['Posts', 'Feeds', 'Categories', 'Settings'],
    bind: (p) => [p.since ?? 0, p.each ?? 3, p.limit ?? 15],
    shape: 'rows',
  },
  // A section's own widget (1.1.8): what's unread there, newest first (Events: what's next).
  // Two forms, so each reads its own index in order and stops at the limit.
  'home.section': {
    sql: (p) => `SELECT i.Key AS key, lower(i.Section) AS section, i.Name AS title, i.PublishedAt AS publishedAt, s.Name AS sourceName, coalesce(b.ImageURL, s.ImageURL) AS imageUrl,
        coalesce(e.DurationSeconds, v.DurationSeconds) AS duration, i.Progress AS progress, ev.StartsAt AS startsAt
      FROM ${p.section === 'Events' ? 'EventDetails ev CROSS JOIN Posts i ON i.ID = ev.PostID' : 'Posts i LEFT JOIN EventDetails ev ON ev.PostID = i.ID'}
        LEFT JOIN Feeds s ON s.ID = i.FeedID LEFT JOIN PostBodies b ON b.PostID = i.ID
        LEFT JOIN EpisodeDetails e ON e.PostID = i.ID LEFT JOIN VideoDetails v ON v.PostID = i.ID
      WHERE i.Section = ?3 AND NOT i.InTrash AND ${WIDGET_FILTER} AND ${NOT_PRIVATE('i')}
        AND ${p.section === 'Events' ? "ev.StartsAt >= ?4 AND ev.Status <> 'Canceled'" : "i.IsUnread AND (?3 <> 'Videos' OR i.Kind <> 'Short') AND ?4 IS NOT NULL"}
      ORDER BY ${p.section === 'Events' ? 'ev.StartsAt' : 'i.PublishedAt DESC'} LIMIT ?2`,
    tables: ['Posts', 'Feeds', 'PostBodies', 'EpisodeDetails', 'VideoDetails', 'EventDetails', 'PostTags', 'Tags', 'Categories', 'Settings'],
    bind: (p) => [p.filter || null, p.limit ?? 5, p.section ?? 'Articles', p.now ?? 0],
    shape: 'rows',
  },
  // Tasks (1.1.4): overdue, then today, then the next few days.
  'home.tasks': {
    sql: `SELECT ${TASK_ROW} FROM Tasks t LEFT JOIN Projects p ON p.ID = t.ProjectID LEFT JOIN Posts i ON i.ID = t.FromItemID
      WHERE t.TrashedAt IS NULL AND ${OPEN_T} AND t.ParentTaskID IS NULL AND NOT t.IsSomeday AND t.DueAt < ?1 AND (t.StartAt IS NULL OR t.StartAt <= ?2)
      ORDER BY t.DueAt, t.Priority DESC LIMIT 8`,
    tables: TASK_TABLES,
    bind: (p) => [p.until ?? 0, p.now ?? 0],
    shape: 'rows',
  },
  // Dates ahead (December 16): what's coming up in your modules, from the dates they keep:
  // renewals, refills, vaccines, visits, warranties, domains, upkeep, harvests, releases and
  // occasions. ?1 the earliest date (a month back, for what's overdue), ?2 the latest,
  // ?3 and ?4 the same as UTC milliseconds. app/dates-ahead.js keeps each row's own window.
  'home.dates': {
    sql: `SELECT 'documents' AS module, CASE Category WHEN 'ID' THEN 'ids' WHEN 'Record' THEN 'records' ELSE 'licenses' END AS tab, 'expires' AS kind,
          Key AS key, coalesce(Name, DocumentType) AS name, NULL AS whose, ExpirationDate AS due, NULL AS at, NULL AS md, RenewalLeadDays AS ahead
        FROM PersonDocuments WHERE TrashedAt IS NULL AND (Status IS NULL OR Status IN ('Active', 'Renewing')) AND ExpirationDate BETWEEN ?1 AND ?2
      UNION ALL SELECT 'vehicles', '', lower(g.RegistrationType), g.Key, coalesce(v.Nickname, trim(coalesce(v.ModelYear || ' ', '') || coalesce(md.Name, ''))), NULL, g.ExpirationDate, NULL, NULL, NULL
        FROM VehicleRegistrations g JOIN Vehicles v ON v.ID = g.VehicleID LEFT JOIN VehicleModels md ON md.ID = v.VehicleModelID
        WHERE g.TrashedAt IS NULL AND v.TrashedAt IS NULL AND coalesce(v.Status, 'Active') = 'Active' AND g.RegistrationType <> 'Title' AND g.ExpirationDate BETWEEN ?1 AND ?2
          AND g.ExpirationDate = (SELECT max(h.ExpirationDate) FROM VehicleRegistrations h WHERE h.VehicleID = g.VehicleID AND h.RegistrationType = g.RegistrationType AND h.TrashedAt IS NULL)
      UNION ALL SELECT 'pets', 'vaccines', 'vaccine', x.Key, x.VaccineName, p.Name, x.NextDueDate, NULL, NULL, NULL
        FROM Vaccinations x JOIN Pets p ON p.ID = x.PetID
        WHERE x.TrashedAt IS NULL AND p.TrashedAt IS NULL AND p.DeathDate IS NULL AND x.NextDueDate BETWEEN ?1 AND ?2
          AND x.DateGiven = (SELECT max(y.DateGiven) FROM Vaccinations y WHERE y.PetID = x.PetID AND lower(y.VaccineName) = lower(x.VaccineName) AND y.TrashedAt IS NULL)
      UNION ALL SELECT CASE WHEN a.PetID IS NULL THEN 'medical' ELSE 'pets' END, CASE WHEN a.PetID IS NULL THEN 'appointments' ELSE 'visits' END, 'visit',
          a.Key, coalesce(a.Reason, a.AppointmentType), p.Name, NULL, a.ScheduledAt, NULL, NULL
        FROM Appointments a LEFT JOIN Pets p ON p.ID = a.PetID
        WHERE a.TrashedAt IS NULL AND a.PersonID IS NULL AND a.Status = 'Scheduled' AND a.ScheduledAt BETWEEN ?3 AND ?4 AND (a.PetID IS NULL OR p.TrashedAt IS NULL)
      UNION ALL SELECT 'medical', 'medicines', 'refill', pm.Key, m.Name, NULL, pm.NextRefillDate, NULL, NULL, NULL
        FROM PersonMedications pm JOIN Medications m ON m.ID = pm.MedicationID
        WHERE pm.TrashedAt IS NULL AND pm.PersonID IS NULL AND pm.PetID IS NULL AND pm.Status = 'Active' AND pm.NextRefillDate BETWEEN ?1 AND ?2
      UNION ALL SELECT 'devices', 'devices', 'warranty', h.Key, coalesce(h.Name, hm.Name), NULL, h.WarrantyEndDate, NULL, NULL, NULL
        FROM HardwareItems h LEFT JOIN HardwareModels hm ON hm.ID = h.HardwareModelID
        WHERE h.TrashedAt IS NULL AND h.Status IN ('In Use', 'In Storage', 'In Repair') AND h.WarrantyEndDate BETWEEN ?1 AND ?2
      UNION ALL SELECT 'websites', 'domains', 'domain', Key, Name, NULL, ExpirationDate, NULL, NULL, NULL
        FROM Domains WHERE TrashedAt IS NULL AND coalesce(IsAutoRenew, 0) = 0 AND ExpirationDate BETWEEN ?1 AND ?2
      UNION ALL SELECT 'garden', 'plants', 'harvest', pl.Key, coalesce(pl.Nickname, trim(coalesce(sp.CommonName, '') || coalesce(' (' || pl.Variety || ')', ''))), NULL, pl.ExpectedHarvestDate, NULL, NULL, NULL
        FROM Plantings pl LEFT JOIN PlantSpecies sp ON sp.ID = pl.PlantSpeciesID
        WHERE pl.TrashedAt IS NULL AND pl.Status IN ('Planned', 'Germinating', 'Growing') AND pl.ExpectedHarvestDate BETWEEN ?1 AND ?2
      UNION ALL SELECT CASE w.WorkType WHEN 'Album' THEN 'music' ELSE 'games' END, CASE w.WorkType WHEN 'Album' THEN 'albums' ELSE 'wishlist' END, 'release', pw.Key, w.Name, NULL, w.ReleaseDate, NULL, NULL, NULL
        FROM PersonWorks pw JOIN Works w ON w.ID = pw.WorkID
        WHERE pw.TrashedAt IS NULL AND pw.PersonID IS NULL AND pw.Status = 'Want To' AND w.WorkType IN ('Video Game', 'Album') AND w.ReleaseDate BETWEEN ?1 AND ?2
      UNION ALL SELECT 'gifts', 'occasions', 'occasion', o.Key, o.Name, p.Name, o.OccasionDate, NULL, o.MonthDay, o.RemindDaysBefore
        FROM Occasions o LEFT JOIN People p ON p.ID = o.PersonID
        WHERE o.TrashedAt IS NULL AND (o.MonthDay IS NOT NULL OR o.OccasionDate BETWEEN ?1 AND ?2)
      UNION ALL SELECT 'trips', 'upcoming', 'trip', Key, Name, NULL, StartDate, NULL, NULL, NULL
        FROM Trips WHERE TrashedAt IS NULL AND Status IN ('Planning', 'Booked') AND StartDate BETWEEN ?1 AND ?2 AND length(StartDate) = 10
      UNION ALL SELECT 'flights', 'upcoming', 'flight', f.Key, trim(coalesce(f.FlightNumber || ' ', '') || d.Code || ' to ' || a.Code), NULL, NULL, f.DepartureAt, NULL, NULL
        FROM FlightSegments f JOIN Reservations r ON r.ID = f.ReservationID JOIN Airports d ON d.ID = f.DepartureAirportID JOIN Airports a ON a.ID = f.ArrivalAirportID
        WHERE f.TrashedAt IS NULL AND r.TrashedAt IS NULL AND coalesce(f.Status, 'Scheduled') <> 'Cancelled' AND f.DepartureAt BETWEEN ?3 AND ?4 -- (its API's spelling)
      UNION ALL SELECT 'trips', 'bookings', 'cancelBy', Key, Name, NULL, NULL, CancellationDeadline, NULL, NULL
        FROM Reservations WHERE TrashedAt IS NULL AND Status IN ('Pending', 'Confirmed') AND CancellationDeadline BETWEEN ?3 AND ?4
      LIMIT 500`,
    tables: ['PersonDocuments', 'VehicleRegistrations', 'Vehicles', 'VehicleModels', 'Vaccinations', 'Pets', 'Appointments', 'PersonMedications', 'Medications', 'HardwareItems', 'HardwareModels',
      'Domains', 'Plantings', 'PlantSpecies', 'PersonWorks', 'Works', 'Occasions', 'People', 'Trips', 'FlightSegments', 'Reservations', 'Airports'],
    bind: (p) => [p.lo ?? '', p.hi ?? '', p.loMs ?? 0, p.hiMs ?? 0],
    shape: 'rows',
  },
  // By category (1.1.10): unread in each top category, everywhere.
  'home.byCategory': {
    sql: `SELECT top.Key AS key, top.Name AS name, top.Color AS color, sum(t.Unread) AS unread
      FROM TotalsCategory t JOIN CategoryTree ct ON ct.ID = t.CategoryID JOIN Categories top ON top.ID = coalesce(ct.ShownParentID, ct.ID)
      WHERE top.TrashedAt IS NULL AND top.ID NOT IN ${PRIVATE_IDS} GROUP BY top.ID HAVING sum(t.Unread) > 0 ORDER BY sum(t.Unread) DESC LIMIT 8`,
    tables: ['TotalsCategory', 'Categories', 'Settings'],
    bind: () => [],
    shape: 'rows',
  },
  // Stats (1.1.11): this week, arrived, read, listened and watched, and the time it took.
  'home.stats': {
    sql: `SELECT (SELECT count(*) FROM Posts WHERE CreatedAt >= ?1 AND Section <> 'Events') AS arrived,
        (SELECT count(*) FROM Posts WHERE ReadAt IS NOT NULL AND ReadAt >= ?1 AND Section IN ('Articles', 'Forums', 'Social')) AS read,
        (SELECT count(*) FROM Posts WHERE ReadAt IS NOT NULL AND ReadAt >= ?1 AND Section = 'Podcasts') AS listened,
        (SELECT count(*) FROM Posts WHERE ReadAt IS NOT NULL AND ReadAt >= ?1 AND Section = 'Videos') AS watched,
        (SELECT coalesce(sum(a.WordCount), 0) FROM Posts i JOIN ArticleDetails a ON a.PostID = i.ID WHERE i.ReadAt IS NOT NULL AND i.ReadAt >= ?1) / ${WPM} * 60
          + (SELECT coalesce(sum(coalesce(e.DurationSeconds, v.DurationSeconds, 0)), 0) FROM Posts i LEFT JOIN EpisodeDetails e ON e.PostID = i.ID LEFT JOIN VideoDetails v ON v.PostID = i.ID
             WHERE i.ReadAt IS NOT NULL AND i.ReadAt >= ?1 AND i.Section IN ('Podcasts', 'Videos')) AS seconds,
        (SELECT s.Name FROM Posts i JOIN Feeds s ON s.ID = i.FeedID WHERE i.CreatedAt >= ?1 GROUP BY s.ID ORDER BY count(*) DESC LIMIT 1) AS busiest`,
    tables: ['Posts', 'ArticleDetails', 'EpisodeDetails', 'VideoDetails', 'Feeds'],
    bind: (p) => [p.since ?? 0],
    shape: 'row',
  },
  // I have N minutes (1.1.13): unread things that fit, each with its time (articles by
  // their words, episodes and videos by what's left), shortest first.
  'home.fits': {
    sql: `SELECT * FROM (SELECT i.Key AS key, lower(i.Section) AS section, i.Name AS title, s.Name AS sourceName,
          CASE i.Section WHEN 'Articles' THEN (a.WordCount + ${WPM} - 1) / ${WPM} * 60
            ELSE coalesce(e.DurationSeconds, v.DurationSeconds) - coalesce(i.Progress, 0) END AS seconds
        FROM Posts i LEFT JOIN Feeds s ON s.ID = i.FeedID LEFT JOIN ArticleDetails a ON a.PostID = i.ID
          LEFT JOIN EpisodeDetails e ON e.PostID = i.ID LEFT JOIN VideoDetails v ON v.PostID = i.ID
        WHERE i.IsUnread AND i.Section IN ('Articles', 'Podcasts', 'Videos') AND ${NOT_PRIVATE('i')} AND (i.Section <> 'Videos' OR i.Kind NOT IN ('Short', 'Upcoming', 'Live', 'Premiere')))
      WHERE seconds > 0 AND seconds <= ?1 ORDER BY seconds LIMIT 40`,
    tables: ['Posts', 'Feeds', 'ArticleDetails', 'EpisodeDetails', 'VideoDetails', 'Settings', 'Categories'],
    bind: (p) => [(p.minutes ?? 20) * 60],
    shape: 'rows',
  },
  // ------------------------------------------------------------------ People (R10 step 5)
  // Everyone you've linked: where they appear, and how much of theirs is in your library.
  'people.list': {
    // Each person's items found from their identities outward, once for everyone (Quality
    // step 2), rather than the whole library through ItemPeople per person.
    sql: `WITH ids AS (SELECT x.PersonID AS person, x.Kind AS kind, x.Value AS value, x.FeedID AS sourceId FROM PersonIdentities x
          WHERE x.Answer = 'Yes' AND x.PersonID IS NOT NULL),
        hits AS (SELECT ids.person, i.ID AS id FROM ids JOIN Posts i ON i.AuthorKey = ids.value AND i.AuthorName IS NOT NULL
            WHERE ids.kind IN ('Byline', 'Channel') AND (ids.sourceId IS NULL OR i.FeedID = ids.sourceId)
          UNION SELECT ids.person, d.PostID FROM ids CROSS JOIN PostDetails d ON lower(d.Account) = ids.value WHERE ids.kind = 'Account'
          UNION SELECT ids.person, e.PostID FROM ids JOIN EpisodePeople e ON e.NameKey = ids.value WHERE ids.kind IN ('Guest', 'Host')),
        per AS (SELECT hits.person, count(*) AS items, group_concat(DISTINCT lower(i.Section)) AS sections FROM hits JOIN Posts i ON i.ID = hits.id
          WHERE NOT i.InTrash GROUP BY hits.person)
      SELECT p.Key AS key, p.Name AS name, p.FollowedAt AS followedAt, coalesce(per.items, 0) AS items, per.sections AS sections,
        (SELECT group_concat(x.Kind, ',') FROM PersonIdentities x WHERE x.PersonID = p.ID AND x.Answer = 'Yes') AS kinds
      FROM People p LEFT JOIN per ON per.person = p.ID WHERE p.TrashedAt IS NULL ORDER BY p.Name COLLATE NOCASE`,
    tables: ['People', 'PersonIdentities', 'Posts', 'EpisodePeople', 'PostDetails'],
    bind: () => [],
    shape: 'rows',
  },
  // Same person? About someone you have: a place their name turns up that you haven't answered.
  'people.questions': {
    sql: `SELECT DISTINCT p.Key AS personKey, p.Name AS name, s.Kind AS kind, s.Value AS value, src.Key AS sourceKey, src.Name AS sourceName, lower(src.Section) AS section
      FROM PersonSuggestions s JOIN People p ON p.ID = s.PersonID LEFT JOIN Feeds src ON src.ID = s.FeedID
      ORDER BY p.Name COLLATE NOCASE LIMIT 30`,
    tables: ['People', 'PersonIdentities', 'Posts', 'EpisodePeople', 'Feeds'],
    bind: () => [],
    shape: 'rows',
  },
  // Same person? About no one yet: a name that turns up in two places (a byline at two
  // sources, a byline and a podcast guest), never answered, never a generic byline. Counted
  // from the distinct places first (ItemsAuthorPlaces), and names and sources looked up for
  // the twenty shown: 6 times faster at 100,000 items (review, November 20).
  'people.candidates': {
    sql: `WITH places AS (
    SELECT 'Byline' AS kind, i.AuthorKey AS value, i.FeedID AS sourceId, lower(i.Section) AS section
      FROM Posts i WHERE i.AuthorName IS NOT NULL AND length(i.AuthorKey) > 4 AND instr(i.AuthorKey, ' ') > 0 AND NOT i.InTrash
      GROUP BY i.AuthorKey, i.FeedID, i.Section
    UNION SELECT e.Role, e.NameKey, i.FeedID, 'podcasts'
      FROM EpisodePeople e JOIN Posts i ON i.ID = e.PostID WHERE instr(e.NameKey, ' ') > 0
  ),
  counted AS (
    SELECT value, group_concat(DISTINCT section) AS sections, count(DISTINCT kind || '|' || coalesce(sourceId, 0)) AS places,
      json_group_array(DISTINCT json_object('kind', kind, 'sourceId', sourceId)) AS seenIds
    FROM places
    WHERE value NOT IN ('staff', 'admin', 'editor', 'editors', 'the editors', 'guest author', 'anonymous', 'unknown', 'team')
    GROUP BY value HAVING places >= 2
  )
  SELECT c.value,
    coalesce((SELECT min(i.AuthorName) FROM Posts i WHERE i.AuthorKey = c.value AND i.AuthorName IS NOT NULL AND NOT i.InTrash),
      (SELECT j.value ->> 'name' FROM EpisodePeople e JOIN EpisodeDetails d ON d.PostID = e.PostID, json_each(d.People) j
        WHERE e.NameKey = c.value AND lower(trim(j.value ->> 'name')) = c.value LIMIT 1), c.value) AS name,
    c.sections, c.places,
    (SELECT json_group_array(json_object('kind', s.value ->> 'kind', 'sourceKey', src.Key, 'sourceName', src.Name))
       FROM json_each(c.seenIds) s LEFT JOIN Feeds src ON src.ID = s.value ->> 'sourceId') AS seen
  FROM counted c
  WHERE NOT EXISTS (SELECT 1 FROM PersonIdentities x WHERE x.Value = c.value)
    AND NOT EXISTS (SELECT 1 FROM People p WHERE lower(trim(p.Name)) = c.value AND p.TrashedAt IS NULL)
  ORDER BY c.places DESC, c.value LIMIT 20`,
    tables: ['Posts', 'EpisodePeople', 'EpisodeDetails', 'PersonIdentities', 'People', 'Feeds'],
    bind: () => [],
    shape: 'rows',
  },
  'people.item': {
    sql: `SELECT p.Key AS key, p.Name AS name, p.Note AS note, p.FollowedAt AS followedAt FROM People p WHERE p.Key = ? AND p.TrashedAt IS NULL`,
    tables: ['People'],
    bind: (p) => [p.key ?? ''],
    shape: 'row',
  },
  // How often you've written about a person (their page; the module research, Contacts quick
  // wins): entries linked to them, and the latest.
  'people.written': {
    sql: `SELECT count(*) AS n, max(j.EntryDate) AS last,
        (SELECT j2.Key FROM JournalLinks l2 JOIN JournalEntries j2 ON j2.ID = l2.EntryID
          WHERE l2.TargetTable = 'People' AND l2.TargetKey = ?1 AND l2.LinkedAt IS NOT NULL AND j2.TrashedAt IS NULL ORDER BY j2.EntryDate DESC, j2.CreatedAt DESC LIMIT 1) AS lastKey
      FROM JournalLinks l JOIN JournalEntries j ON j.ID = l.EntryID
      WHERE l.TargetTable = 'People' AND l.TargetKey = ?1 AND l.LinkedAt IS NOT NULL AND j.TrashedAt IS NULL`,
    tables: ['JournalLinks', 'JournalEntries'],
    bind: (p) => [p.key ?? ''],
    shape: 'row',
  },
  // A person's dates (their page): the yearly events added for them, tied by ExternalID
  // ("person:<key>:…", store.addPersonDate), each with its next date from ?2 (today, as an
  // all-day date is kept: midnight UTC of the day here).
  'people.dates': {
    sql: `SELECT i.Key AS key, i.Name AS title, e.StartsAt AS firstStartsAt, e.IsAllDay AS allDay,
        (SELECT min(d.StartsAt) FROM EventDates d WHERE d.PostID = i.ID AND d.StartsAt >= ?2) AS next
      FROM PostBodies b JOIN Posts i ON i.ID = b.PostID JOIN EventDetails e ON e.PostID = i.ID
      WHERE substr(b.ExternalID, 1, length(?1)) = ?1 AND NOT i.InTrash ORDER BY next IS NULL, next, i.Name COLLATE NOCASE`,
    tables: ['Posts', 'PostBodies', 'EventDetails', 'EventDates'],
    bind: (p) => [`person:${p.key ?? ''}:`, allDayOf(p.now ?? Date.now())],
    shape: 'rows',
  },
  // Keep in touch (their page): the open task to reach out to them (store.keepInTouch), and
  // when you last did one.
  'people.touch': {
    sql: `WITH mine AS (SELECT t.* FROM Tasks t WHERE t.TrashedAt IS NULL AND t.WebLinks IS NOT NULL
          AND EXISTS (SELECT 1 FROM json_each(t.WebLinks) w WHERE json_extract(w.value, '$.person') = ?1))
      SELECT (SELECT Key FROM mine WHERE Status NOT IN ('Done', 'Dropped') ORDER BY DueAt LIMIT 1) AS key,
        (SELECT Title FROM mine WHERE Status NOT IN ('Done', 'Dropped') ORDER BY DueAt LIMIT 1) AS title,
        (SELECT DueAt FROM mine WHERE Status NOT IN ('Done', 'Dropped') ORDER BY DueAt LIMIT 1) AS dueAt,
        (SELECT RepeatRule FROM mine WHERE Status NOT IN ('Done', 'Dropped') ORDER BY DueAt LIMIT 1) AS rule,
        (SELECT max(CompletedAt) FROM mine WHERE Status = 'Done') AS lastAt`,
    tables: ['Tasks'],
    bind: (p) => [p.key ?? ''],
    shape: 'row',
  },
  'people.identities': {
    sql: `SELECT x.Key AS key, x.Kind AS kind, x.Value AS value, x.Answer AS answer, s.Key AS sourceKey, s.Name AS sourceName, lower(s.Section) AS section
      FROM PersonIdentities x LEFT JOIN Feeds s ON s.ID = x.FeedID WHERE x.PersonID = (SELECT ID FROM People WHERE Key = ?) ORDER BY x.Answer DESC, x.Kind, x.Value`,
    tables: ['PersonIdentities', 'People', 'Feeds'],
    bind: (p) => [p.key ?? ''],
    shape: 'rows',
  },
  // From the person's identities outward, as Home's From people you follow does.
  'people.items': {
    sql: `WITH ids AS (SELECT x.Kind AS kind, x.Value AS value, x.FeedID AS sourceId FROM PersonIdentities x
          WHERE x.PersonID = (SELECT ID FROM People WHERE Key = ?1) AND x.Answer = 'Yes'),
        hits AS (SELECT i.ID AS id FROM ids JOIN Posts i ON i.AuthorKey = ids.value AND i.AuthorName IS NOT NULL
            WHERE ids.kind IN ('Byline', 'Channel') AND (ids.sourceId IS NULL OR i.FeedID = ids.sourceId)
          UNION SELECT d.PostID FROM ids CROSS JOIN PostDetails d ON lower(d.Account) = ids.value WHERE ids.kind = 'Account'
          UNION SELECT e.PostID FROM ids JOIN EpisodePeople e ON e.NameKey = ids.value WHERE ids.kind IN ('Guest', 'Host'))
      SELECT i.Key AS key, lower(i.Section) AS section, i.Name AS title, i.PublishedAt AS publishedAt, i.ReadAt AS readAt, s.Name AS sourceName
      FROM hits JOIN Posts i ON i.ID = hits.id LEFT JOIN Feeds s ON s.ID = i.FeedID
      WHERE NOT i.InTrash ORDER BY i.PublishedAt DESC LIMIT ?2`,
    tables: ['PersonIdentities', 'People', 'Posts', 'EpisodePeople', 'PostDetails', 'Feeds'],
    bind: (p) => [p.key ?? '', p.limit ?? 30],
    shape: 'rows',
  },
  // Home's From people you follow: their newest, wherever it appeared.
  'home.people': {
    // From the people you follow outward (ItemPeople's three ways, for them alone), not
    // every item in the library through the view.
    sql: `WITH ids AS (SELECT x.Kind AS kind, x.Value AS value, x.FeedID AS sourceId, p.Name AS name FROM People p JOIN PersonIdentities x ON x.PersonID = p.ID
          WHERE p.FollowedAt IS NOT NULL AND p.TrashedAt IS NULL AND x.Answer = 'Yes'),
        hits AS (SELECT i.ID AS id, ids.name FROM ids JOIN Posts i ON i.AuthorKey = ids.value AND i.AuthorName IS NOT NULL
            WHERE ids.kind IN ('Byline', 'Channel') AND (ids.sourceId IS NULL OR i.FeedID = ids.sourceId)
          UNION SELECT d.PostID, ids.name FROM ids CROSS JOIN PostDetails d ON lower(d.Account) = ids.value WHERE ids.kind = 'Account'
          UNION SELECT e.PostID, ids.name FROM ids JOIN EpisodePeople e ON e.NameKey = ids.value WHERE ids.kind IN ('Guest', 'Host'))
      SELECT DISTINCT i.Key AS key, lower(i.Section) AS section, i.Name AS title, i.PublishedAt AS publishedAt, i.ReadAt AS readAt, hits.name AS sourceName
      FROM hits JOIN Posts i ON i.ID = hits.id WHERE NOT i.InTrash AND ${NOT_PRIVATE('i')} ORDER BY i.PublishedAt DESC LIMIT 8`,
    tables: ['People', 'PersonIdentities', 'Posts', 'EpisodePeople', 'PostDetails', 'Settings', 'Categories'],
    bind: () => [],
    shape: 'rows',
  },
  // ------------------------------------------------------------------ Search (R10)
  // Which of these addresses you follow already (Search's You could add says Following).
  'search.followed': {
    sql: `SELECT FeedURL AS address FROM Feeds WHERE TrashedAt IS NULL AND FeedURL IN (SELECT value FROM json_each(?1))
      UNION SELECT WebsiteURL FROM Feeds WHERE TrashedAt IS NULL AND WebsiteURL IN (SELECT value FROM json_each(?1))`,
    tables: ['Feeds'],
    bind: (p) => [JSON.stringify(p.addresses ?? [])],
    shape: 'rows',
  },
  // A section's saved views (Search's are searches), in your order.
  'views.list': {
    sql: `SELECT Key AS key, Name AS name, Filters AS definition FROM SavedViews WHERE TrashedAt IS NULL AND TableName = ?1 ORDER BY Position, Name COLLATE NOCASE`,
    tables: ['SavedViews'],
    bind: (p) => [p.section ?? ''],
    shape: 'rows',
  },
  // ------------------------------------------------------------------ Notes (3.5)
  // Every Moment: a highlight, a bookmark, a note, Why I saved it, an account note; what
  // it's on, to jump back. ?1 a section, ?2 a kind, ?3 words, ?4 how many.
  'notes.list': {
    sql: `SELECT (i.CategoryShown IN ${PRIVATE_IDS}) AS private, m.Key AS key, m.Kind AS kind, m.Quote AS quote, m.Note AS note, m.AtSeconds AS atSeconds, m.CreatedAt AS createdAt,
        i.Key AS itemKey, i.Name AS itemTitle, lower(coalesce(i.Section, s.Section)) AS section, i.PostURL AS url,
        s.Key AS sourceKey, coalesce(s.Name, (SELECT s2.Name FROM Feeds s2 WHERE s2.ID = i.FeedID)) AS sourceName,
        (SELECT group_concat(g.Name, ', ') FROM HighlightTags mt JOIN Tags g ON g.ID = mt.TagID WHERE mt.HighlightID = m.ID AND g.TrashedAt IS NULL) AS tags,
        count(*) OVER () AS shown
      FROM Highlights m LEFT JOIN Posts i ON i.ID = m.PostID LEFT JOIN Feeds s ON s.ID = m.FeedID
      WHERE m.TrashedAt IS NULL AND (i.ID IS NULL OR NOT i.InTrash)
        AND (?1 IS NULL OR lower(coalesce(i.Section, s.Section)) = ?1) AND (?2 IS NULL OR m.Kind = ?2)
        AND (?3 IS NULL OR m.ID IN (SELECT rowid FROM HighlightSearch WHERE HighlightSearch MATCH ?3) OR i.ID IN (SELECT rowid FROM ItemSearch WHERE ItemSearch MATCH ?3))
      ORDER BY m.CreatedAt DESC, m.ID DESC LIMIT ?4`,
    tables: ['Highlights', 'Posts', 'Feeds', 'HighlightTags', 'Tags', 'Settings', 'Categories'],
    bind: (p) => [p.section || null, p.kind || null, p.fts || null, p.limit ?? 200],
    shape: 'rows',
  },
  // Look again (3.5.3): a few of your older moments, a different few each day. Those with
  // words (a quote or a note), made before today, on nothing trashed or private; shuffled
  // by the day (?1), so the same few all day and others tomorrow. The shuffle squares a
  // scramble of the ID, kept under 2^31 so the square fits SQLite's whole numbers.
  // ?2 today's start, ?3 how many.
  'notes.lookAgain': {
    sql: `SELECT m.Key AS key, m.Kind AS kind, m.Quote AS quote, m.Note AS note, m.AtSeconds AS atSeconds, m.CreatedAt AS createdAt,
        i.Key AS itemKey, i.Name AS itemTitle, lower(coalesce(i.Section, s.Section)) AS section,
        s.Key AS sourceKey, coalesce(s.Name, (SELECT s2.Name FROM Feeds s2 WHERE s2.ID = i.FeedID)) AS sourceName
      FROM (SELECT mm.*, (mm.ID * 7919 + ?1 * 104729) % 2147483647 AS x FROM Highlights mm
          WHERE mm.TrashedAt IS NULL AND mm.CreatedAt < ?2 AND (coalesce(mm.Quote, '') <> '' OR coalesce(mm.Note, '') <> '')
            -- Ones you're remembering come back on their own day (cards.due), not at random.
            AND NOT EXISTS (SELECT 1 FROM HighlightCards c WHERE c.HighlightID = mm.ID AND c.PausedAt IS NULL)) m
        LEFT JOIN Posts i ON i.ID = m.PostID LEFT JOIN Feeds s ON s.ID = m.FeedID
      WHERE (i.ID IS NULL OR NOT i.InTrash) AND ${NOT_PRIVATE('i')} AND (s.ID IS NULL OR s.TrashedAt IS NULL)
      ORDER BY (m.x * m.x % 2147483647) * 48271 % 2147483647, m.ID LIMIT ?3`,
    tables: ['Highlights', 'Posts', 'Feeds', 'Settings', 'Categories', 'HighlightCards'],
    bind: (p) => [p.seed ?? 0, p.before ?? 0, p.limit ?? 5],
    shape: 'rows',
  },
  // Remember this (3.5.4): the ones due back by ?1 (the end of today here), longest waiting
  // first, at most ?2; the rest wait for another day, never counted.
  'cards.due': {
    sql: `SELECT m.Key AS key, m.Kind AS kind, m.Quote AS quote, m.Note AS note, m.AtSeconds AS atSeconds, m.CreatedAt AS createdAt,
        i.Key AS itemKey, i.Name AS itemTitle, lower(coalesce(i.Section, s.Section)) AS section,
        s.Key AS sourceKey, coalesce(s.Name, (SELECT s2.Name FROM Feeds s2 WHERE s2.ID = i.FeedID)) AS sourceName,
        c.GapDays AS gapDays, c.Reps AS reps, c.Lapses AS lapses, c.DueAt AS dueAt, 1 AS card
      FROM HighlightCards c JOIN Highlights m ON m.ID = c.HighlightID LEFT JOIN Posts i ON i.ID = m.PostID LEFT JOIN Feeds s ON s.ID = m.FeedID
      WHERE c.PausedAt IS NULL AND c.DueAt < ?1 AND m.TrashedAt IS NULL AND (i.ID IS NULL OR NOT i.InTrash) AND ${NOT_PRIVATE('i')}
      ORDER BY c.DueAt, m.ID LIMIT ?2`,
    tables: ['HighlightCards', 'Highlights', 'Posts', 'Feeds', 'Settings', 'Categories'],
    bind: (p) => [p.before ?? 0, p.limit ?? 10],
    shape: 'rows',
  },
  // ------------------------------------------------------------------ favorites (R9)
  // An item's tags (the Tags and note fields on its page), its Why I saved it, and what
  // Offer Done needs to know.
  'items.tagsOf': {
    sql: `SELECT g.Key AS key, g.Name AS name FROM PostTags it JOIN Tags g ON g.ID = it.TagID WHERE it.PostID = (SELECT ID FROM Posts WHERE Key = ?) AND g.TrashedAt IS NULL ORDER BY g.Name COLLATE NOCASE`,
    tables: ['PostTags', 'Tags', 'Posts'],
    bind: (p) => [p.key ?? ''],
    shape: 'rows',
  },
  'items.why': {
    sql: `SELECT m.Key AS key, m.Note AS note FROM Highlights m WHERE m.PostID = (SELECT ID FROM Posts WHERE Key = ?) AND m.Kind = 'Why I saved it' AND m.TrashedAt IS NULL
      ORDER BY m.CreatedAt DESC LIMIT 1`,
    tables: ['Highlights', 'Posts'],
    bind: (p) => [p.key ?? ''],
    shape: 'row',
  },
  'items.favoriteState': {
    sql: 'SELECT Key AS key, Name AS title, FavoritedAt AS favoritedAt, DoneAt AS doneAt FROM Posts WHERE Key = ?',
    tables: ['Posts'],
    bind: (p) => [p.key ?? ''],
    shape: 'row',
  },
  'tasks.tagsOf': {
    sql: `SELECT g.Key AS key, g.Name AS name FROM TaskTags tt JOIN Tags g ON g.ID = tt.TagID WHERE tt.TaskID = (SELECT ID FROM Tasks WHERE Key = ?) AND g.TrashedAt IS NULL ORDER BY g.Name COLLATE NOCASE`,
    tables: ['TaskTags', 'Tags', 'Tasks'],
    bind: (p) => [p.key ?? ''],
    shape: 'rows',
  },
  // Task reminders (5.3.2): open tasks due in a window, with the minutes before their due time to remind.
  'tasks.reminders': {
    sql: `SELECT t.Key AS key, t.Title AS title, t.DueAt AS startsAt, t.Reminders AS reminders, t.DueHasTime AS dueHasTime FROM Tasks t
      WHERE t.TrashedAt IS NULL AND t.Status NOT IN ('Done', 'Dropped') AND t.Reminders IS NOT NULL AND t.DueAt BETWEEN ?1 AND ?2`,
    tables: ['Tasks'],
    bind: (p) => [p.from ?? 0, p.to ?? 0],
    shape: 'rows',
  },
  // Every task, for an export (5.6.2): subtasks with the key of their task.
  // Take it all out (R15 step 5): how much of each part there is, for its sheet.
  'takeout.counts': {
    sql: `SELECT (SELECT count(*) FROM Feeds WHERE TrashedAt IS NULL) AS sources,
        (SELECT count(*) FROM Highlights m LEFT JOIN Posts i ON i.ID = m.PostID WHERE m.TrashedAt IS NULL AND (i.ID IS NULL OR NOT i.InTrash)) AS notes,
        (SELECT count(*) FROM JournalEntries WHERE TrashedAt IS NULL) AS journal,
        (SELECT count(*) FROM Tasks WHERE TrashedAt IS NULL) AS tasks,
        (SELECT count(*) FROM Posts i JOIN EventDetails e ON e.PostID = i.ID WHERE i.Section = 'Events' AND NOT i.InTrash AND e.Going IN ('Going', 'Maybe')) AS events,
        (SELECT count(*) FROM Posts WHERE IsFavorite AND NOT InTrash) AS favorites,
        (SELECT count(*) FROM Posts WHERE ReadAt IS NOT NULL AND NOT InTrash) AS history,
        (SELECT count(*) FROM OfflineCopies o JOIN Posts i ON i.ID = o.PostID WHERE o.Kind = 'Audio' AND o.Status = 'Done' AND o.Path IS NOT NULL AND NOT i.InTrash) AS audio,
        (SELECT coalesce(sum(o.Bytes), 0) FROM OfflineCopies o JOIN Posts i ON i.ID = o.PostID WHERE o.Kind = 'Audio' AND o.Status = 'Done' AND o.Path IS NOT NULL AND NOT i.InTrash) AS audioBytes`,
    tables: ['Feeds', 'Highlights', 'Posts', 'JournalEntries', 'Tasks', 'EventDates', 'EventDetails', 'OfflineCopies'],
    bind: () => [],
    shape: 'row',
  },
  // Take it all out (R15 step 5): what you've read, played and watched, and when; newest first.
  'takeout.history': {
    sql: `SELECT i.Name AS title, i.Section AS section, i.Kind AS kind, s.Name AS source, i.PostURL AS url, i.ReadAt AS readAt, i.Progress AS progress, i.FavoritedAt AS favoritedAt
      FROM Posts i LEFT JOIN Feeds s ON s.ID = i.FeedID WHERE i.ReadAt IS NOT NULL AND NOT i.InTrash ORDER BY i.ReadAt DESC, i.ID DESC`,
    tables: ['Posts', 'Feeds'],
    bind: () => [],
    shape: 'rows',
  },
  // Events you're going to, or might, for Take it all out's calendar file: each date (a repeating one's every date), or the event's own when its dates aren't worked out yet.
  'takeout.events': {
    sql: `SELECT i.Key AS key, i.Name AS title, coalesce(d.StartsAt, e.StartsAt) AS startsAt, CASE WHEN d.PostID IS NULL THEN e.EndsAt ELSE d.EndsAt END AS endsAt, e.IsAllDay AS allDay,
        e.Place AS place, e.Address AS address, e.OnlineURL AS onlineUrl, i.PostURL AS url, ${NOT_PRIVATE('i')} = 0 AS private
      FROM Posts i JOIN EventDetails e ON e.PostID = i.ID LEFT JOIN EventDates d ON d.PostID = i.ID
      WHERE i.Section = 'Events' AND NOT i.InTrash AND e.Going IN ('Going', 'Maybe') AND coalesce(d.StartsAt, e.StartsAt) IS NOT NULL ORDER BY 3, i.ID`,
    tables: ['Posts', 'EventDetails', 'EventDates', 'Settings', 'Categories'],
    bind: () => [],
    shape: 'rows',
  },
  // Episodes kept on this device, for Take it all out's downloads.
  'takeout.audio': {
    sql: `SELECT i.Name AS title, s.Name AS show, o.Path AS path, o.ContentType AS type, o.Bytes AS bytes FROM OfflineCopies o JOIN Posts i ON i.ID = o.PostID
      LEFT JOIN Feeds s ON s.ID = i.FeedID WHERE o.Kind = 'Audio' AND o.Status = 'Done' AND o.Path IS NOT NULL AND NOT i.InTrash ORDER BY s.Name, i.PublishedAt`,
    tables: ['OfflineCopies', 'Posts', 'Feeds'],
    bind: () => [],
    shape: 'rows',
  },
  'tasks.export': {
    sql: `SELECT t.Key AS key, t.Title AS title, t.Notes AS notes, t.Status AS status, t.DueAt AS dueAt, t.DueHasTime AS dueHasTime, t.Priority AS priority,
        t.EstimateMinutes AS estimate, p.Name AS project, t.ProjectSection AS section, t.RepeatRule AS repeat, t.CompletedAt AS completedAt, t.CreatedAt AS createdAt,
        par.Key AS parentKey,
        (SELECT group_concat(g.Name, ', ') FROM TaskTags tt JOIN Tags g ON g.ID = tt.TagID WHERE tt.TaskID = t.ID AND g.TrashedAt IS NULL) AS tags
      FROM Tasks t LEFT JOIN Projects p ON p.ID = t.ProjectID LEFT JOIN Tasks par ON par.ID = t.ParentTaskID
      WHERE t.TrashedAt IS NULL AND (?1 = 1 OR t.Status NOT IN ('Done', 'Dropped'))
      ORDER BY t.ParentTaskID IS NOT NULL, p.Name, t.DueAt IS NULL, t.DueAt, t.CreatedAt`,
    tables: ['Tasks', 'Projects', 'TaskTags', 'Tags'],
    bind: (p) => [p.done === false ? 0 : 1],
    shape: 'rows',
  },
  // Weekly review (5.4.4): open tasks two weeks old with no date, and projects with nothing next.
  'tasks.review': {
    sql: `SELECT 'stale' AS kind, t.Key AS key, t.Title AS title FROM Tasks t WHERE t.TrashedAt IS NULL AND t.ParentTaskID IS NULL AND t.Status NOT IN ('Done', 'Dropped')
        AND t.DueAt IS NULL AND NOT t.IsSomeday AND t.CreatedAt < ?1
      UNION ALL SELECT 'idle', p.Key, p.Name FROM Projects p WHERE p.TrashedAt IS NULL AND p.Status = 'Active'
        AND NOT EXISTS (SELECT 1 FROM Tasks t WHERE t.ProjectID = p.ID AND t.TrashedAt IS NULL AND t.Status NOT IN ('Done', 'Dropped') AND t.DueAt IS NOT NULL)
      UNION ALL SELECT 'waiting', t.Key, t.Title FROM Tasks t WHERE t.TrashedAt IS NULL AND t.Status = 'Waiting'`,
    tables: ['Tasks', 'Projects'],
    bind: (p) => [p.before ?? 0],
    shape: 'rows',
  },
  // The tasks made from one item, for its Add Task button (5.2.1).
  'tasks.fromItem': {
    sql: `SELECT t.Key AS key, t.Title AS title, t.Status AS status FROM Tasks t
      WHERE t.FromItemID = (SELECT ID FROM Posts WHERE Key = ?) AND t.TrashedAt IS NULL
      ORDER BY t.Status IN ('Done', 'Dropped'), t.CreatedAt DESC`,
    tables: ['Tasks', 'Posts'],
    bind: (p) => [p.key ?? ''],
    shape: 'rows',
  },
  // Open tasks to choose from (Blocked by), all but this one.
  'tasks.pick': {
    sql: `SELECT t.Key AS key, t.Title AS title FROM Tasks t WHERE t.TrashedAt IS NULL AND t.Status NOT IN ('Done', 'Dropped') AND t.Key <> ?
      ORDER BY t.Title COLLATE NOCASE LIMIT 300`,
    tables: ['Tasks'],
    bind: (p) => [p.key ?? ''],
    shape: 'rows',
  },
  // The projects a task can be in: not done, archived or in the Trash.
  'tasks.projects': {
    sql: `SELECT p.Key AS key, p.Name AS name, p.Color AS color, (SELECT count(*) FROM Tasks t WHERE t.ProjectID = p.ID AND ${OPEN_TASK.replaceAll(' AND ', ' AND t.').replace(/^/, 't.')}) AS open
      FROM Projects p WHERE p.TrashedAt IS NULL AND p.Status NOT IN ('Done', 'Archived') ORDER BY p.Position = '', p.Position, p.Name COLLATE NOCASE`,
    tables: ['Projects', 'Tasks'],
    bind: () => [],
    shape: 'rows',
  },
  // Projects (R8 step 3): each with its tasks counted, its next task, how it's doing, and the project it sits inside.
  'projects.list': {
    sql: `SELECT p.Key AS key, p.Name AS name, p.Area AS area, p.Status AS status, p.DueAt AS dueAt, p.Color AS color, p.Position AS position, par.Key AS parentKey,
        count(t.ID) AS total, coalesce(sum(t.Status IN ('Done', 'Dropped')), 0) AS done, coalesce(sum(t.Status NOT IN ('Done', 'Dropped')), 0) AS open,
        coalesce(sum(t.Status NOT IN ('Done', 'Dropped') AND t.DueAt < ?1), 0) AS overdue,
        coalesce(sum(CASE WHEN t.Status NOT IN ('Done', 'Dropped') THEN coalesce(t.EstimateMinutes, 0) END), 0) AS estimate,
        max(t.CompletedAt) AS lastDone,
        (SELECT x.Title FROM Tasks x WHERE x.ProjectID = p.ID AND x.TrashedAt IS NULL AND x.ParentTaskID IS NULL AND x.Status NOT IN ('Done', 'Dropped')
          ORDER BY x.DueAt IS NULL, x.DueAt, x.Position, x.CreatedAt LIMIT 1) AS next,
        (SELECT x.DueAt FROM Tasks x WHERE x.ProjectID = p.ID AND x.TrashedAt IS NULL AND x.ParentTaskID IS NULL AND x.Status NOT IN ('Done', 'Dropped')
          ORDER BY x.DueAt IS NULL, x.DueAt, x.Position, x.CreatedAt LIMIT 1) AS nextDue
      FROM Projects p LEFT JOIN ProjectOptions o ON o.ProjectID = p.ID LEFT JOIN Projects par ON par.ID = o.ParentID AND par.TrashedAt IS NULL
        LEFT JOIN Tasks t ON t.ProjectID = p.ID AND t.TrashedAt IS NULL AND t.ParentTaskID IS NULL
      WHERE p.TrashedAt IS NULL AND (?2 = 1 OR p.Status <> 'Archived') AND (?3 IS NULL OR p.Name LIKE '%' || ?3 || '%' OR coalesce(p.Notes, '') LIKE '%' || ?3 || '%')
      GROUP BY p.ID ORDER BY p.Position = '', p.Position, p.Name COLLATE NOCASE`,
    tables: ['Projects', 'ProjectOptions', 'Tasks'],
    bind: (p) => [p.today ?? 0, p.archived ? 1 : 0, p.q?.trim() || null],
    shape: 'rows',
  },
  // Goals (4.6; added November 26), at the top of Projects: each with its projects and
  // its progress, counted as a project's is (top-level tasks, Done or Dropped of all),
  // across its projects and the projects inside them, each counted once. Done goals only
  // with archived projects shown.
  'goals.list': {
    sql: `WITH linked AS (
        SELECT pg.GoalID AS gid, p.ID AS pid FROM ProjectGoals pg JOIN Projects p ON p.ID = pg.ProjectID AND p.TrashedAt IS NULL WHERE pg.GoalID IS NOT NULL
      ), covered AS (
        SELECT gid, pid FROM linked
        UNION SELECT l.gid, o.ProjectID FROM linked l JOIN ProjectOptions o ON o.ParentID = l.pid JOIN Projects k ON k.ID = o.ProjectID AND k.TrashedAt IS NULL
      ), counts AS (
        SELECT c.gid, count(t.ID) AS total, coalesce(sum(t.Status IN ('Done', 'Dropped')), 0) AS done,
          coalesce(sum(t.Status NOT IN ('Done', 'Dropped') AND t.DueAt < ?1), 0) AS overdue, max(t.CompletedAt) AS lastDone
        FROM covered c JOIN Tasks t ON t.ProjectID = c.pid AND t.TrashedAt IS NULL AND t.ParentTaskID IS NULL GROUP BY c.gid
      )
      SELECT g.Key AS key, g.Name AS name, g.Why AS why, g.Area AS area, g.DueAt AS dueAt, g.Status AS status, g.Position AS position,
        coalesce(n.total, 0) AS total, coalesce(n.done, 0) AS done, coalesce(n.total, 0) - coalesce(n.done, 0) AS open, coalesce(n.overdue, 0) AS overdue, n.lastDone AS lastDone,
        (SELECT json_group_array(json_object('key', x.Key, 'name', x.Name, 'status', x.Status, 'color', x.Color)) FROM (
          SELECT p.Key, p.Name, p.Status, p.Color FROM linked l JOIN Projects p ON p.ID = l.pid WHERE l.gid = g.ID ORDER BY p.Position = '', p.Position, p.Name COLLATE NOCASE) x) AS projects
      FROM Goals g LEFT JOIN counts n ON n.gid = g.ID
      WHERE g.TrashedAt IS NULL AND (?2 = 1 OR g.Status <> 'Done')
      ORDER BY g.Status = 'Done', g.Status = 'Paused', g.Position = '', g.Position, g.DueAt IS NULL, g.DueAt, g.Name COLLATE NOCASE`,
    tables: ['Goals', 'ProjectGoals', 'Projects', 'ProjectOptions', 'Tasks'],
    bind: (p) => [p.today ?? 0, p.done ? 1 : 0],
    shape: 'rows',
  },
  // A trip's days (4.7): your events on them (going, maybe, favorited or added by you), an
  // all-day one by its own day (?3 to ?4, midnight UTC), a timed one by the time here (?1
  // to ?2); each date of one that repeats.
  'trips.events': {
    sql: `SELECT i.Key AS key, i.Name AS title, d.StartsAt AS startsAt, d.EndsAt AS endsAt, e.IsAllDay AS allDay, e.Place AS place, e.Going AS going
      FROM EventDates d JOIN Posts i ON i.ID = d.PostID JOIN EventDetails e ON e.PostID = i.ID
      WHERE i.Section = 'Events' AND NOT i.InTrash AND coalesce(e.Status, '') <> 'Canceled'
        AND (e.Going IN ('Going', 'Maybe') OR i.FavoritedAt IS NOT NULL OR i.AddedBy = 'You')
        AND ((e.IsAllDay AND d.StartsAt >= ?3 AND d.StartsAt < ?4) OR (NOT e.IsAllDay AND d.StartsAt >= ?1 AND d.StartsAt < ?2))
      ORDER BY d.StartsAt LIMIT 300`,
    tables: ['Posts', 'EventDates', 'EventDetails'],
    bind: (p) => [p.lo ?? 0, p.hi ?? 0, p.loDay ?? 0, p.hiDay ?? 0],
    shape: 'rows',
  },
  // And what you wrote on them.
  'trips.journal': {
    sql: `SELECT Key AS key, Title AS title, EntryDate AS date, substr(Body, 1, 160) AS excerpt FROM JournalEntries
      WHERE TrashedAt IS NULL AND EntryDate BETWEEN ?1 AND ?2 ORDER BY EntryDate, CreatedAt`,
    tables: ['JournalEntries'],
    bind: (p) => [p.from ?? '', p.to ?? ''],
    shape: 'rows',
  },
  // The goals a project can be put under, on its page.
  'goals.options': {
    sql: `SELECT Key AS key, Name AS name, Status AS status FROM Goals WHERE TrashedAt IS NULL ORDER BY Status = 'Done', Name COLLATE NOCASE`,
    tables: ['Goals'],
    bind: () => [],
    shape: 'rows',
  },
  // One project, for its page.
  'projects.item': {
    sql: `SELECT p.Key AS key, p.Name AS name, p.Area AS area, p.Notes AS notes, p.Status AS status, p.DueAt AS dueAt, p.Color AS color, p.ProjectSections AS sections,
        p.TrashedAt AS trashedAt, p.CreatedAt AS createdAt, o.ProjectID IS NOT NULL AS hasOptions, o.Defaults AS defaults, par.Key AS parentKey, par.Name AS parentName,
        pg.ProjectID IS NOT NULL AS hasGoal, gl.Key AS goalKey, gl.Name AS goalName,
        pt.ProjectID IS NOT NULL AS hasTrip, pt.StartsOn AS tripStart, pt.EndsOn AS tripEnd, pt.Place AS tripPlace
      FROM Projects p LEFT JOIN ProjectOptions o ON o.ProjectID = p.ID LEFT JOIN Projects par ON par.ID = o.ParentID AND par.TrashedAt IS NULL
        LEFT JOIN ProjectGoals pg ON pg.ProjectID = p.ID LEFT JOIN Goals gl ON gl.ID = pg.GoalID AND gl.TrashedAt IS NULL
        LEFT JOIN ProjectTrips pt ON pt.ProjectID = p.ID WHERE p.Key = ?`,
    tables: ['Projects', 'ProjectOptions', 'ProjectGoals', 'Goals', 'ProjectTrips'],
    bind: (p) => [p.key ?? ''],
    shape: 'row',
  },
  // A project's tasks, by section, then in order.
  'projects.tasks': {
    sql: `SELECT ${TASK_ROW} FROM Tasks t LEFT JOIN Projects p ON p.ID = t.ProjectID LEFT JOIN Posts i ON i.ID = t.FromItemID
      WHERE t.ProjectID = (SELECT ID FROM Projects WHERE Key = ?1) AND t.TrashedAt IS NULL AND t.ParentTaskID IS NULL AND t.Status <> 'Dropped'
      ORDER BY t.Status IN ('Done', 'Dropped'), t.Position = '', t.Position, t.DueAt IS NULL, t.DueAt, t.CreatedAt`,
    tables: TASK_TABLES,
    bind: (p) => [p.key ?? ''],
    shape: 'rows',
  },
  // The projects inside one, and the areas projects are grouped by.
  'projects.children': {
    sql: `SELECT p.Key AS key, p.Name AS name FROM ProjectOptions o JOIN Projects p ON p.ID = o.ProjectID
      WHERE o.ParentID = (SELECT ID FROM Projects WHERE Key = ?) AND p.TrashedAt IS NULL ORDER BY p.Name COLLATE NOCASE`,
    tables: ['ProjectOptions', 'Projects'],
    bind: (p) => [p.key ?? ''],
    shape: 'rows',
  },
  'projects.areas': {
    sql: "SELECT DISTINCT Area AS area FROM Projects WHERE TrashedAt IS NULL AND Area IS NOT NULL AND Area <> '' ORDER BY Area COLLATE NOCASE",
    tables: ['Projects'],
    bind: () => [],
    shape: 'rows',
  },
  'projects.templates': {
    // body as the template's form reads it: {sections, tasks: [{title, days, priority, section}]}
    sql: `SELECT t.Key AS key, t.Name AS name, json_object('sections', json(t.Sections), 'tasks', json((
        SELECT json_group_array(json_object('title', i.Name, 'days', i.DueOffsetDays,
          'priority', CASE i.Priority WHEN 'Low' THEN 1 WHEN 'Medium' THEN 2 WHEN 'High' THEN 3 WHEN 'Urgent' THEN 4 ELSE 0 END, 'section', i.Section))
        FROM (SELECT * FROM TaskTemplateItems WHERE TaskTemplateID = t.ID AND TrashedAt IS NULL ORDER BY SortOrder) i))) AS body
      FROM TaskTemplates t WHERE t.TrashedAt IS NULL AND t.IsActive = 1 ORDER BY t.Name COLLATE NOCASE`,
    tables: ['TaskTemplates', 'TaskTemplateItems'],
    bind: () => [],
    shape: 'rows',
  },
  // Archive rules (4.4): projects done this long ago, by their last completed task (or when made, with none).
  'projects.toArchive': {
    sql: `SELECT p.Key AS key FROM Projects p WHERE p.TrashedAt IS NULL AND p.Status = 'Done'
        AND coalesce((SELECT max(t.CompletedAt) FROM Tasks t WHERE t.ProjectID = p.ID), p.CreatedAt) < ?`,
    tables: ['Projects', 'Tasks'],
    bind: (p) => [p.before ?? 0],
    shape: 'rows',
  },
  // One post, for its page (9.3).
  'social.item': {
    sql: `SELECT i.Key AS key, i.Name AS title, i.AuthorName AS author, i.PostURL AS url, i.Kind AS kind, i.PublishedAt AS publishedAt, i.ChangedAt AS changedAt,
        i.ReadAt AS readAt, i.FavoritedAt AS favoritedAt, i.DoneAt AS doneAt, i.InTrash AS inTrash, i.IsSensitive AS sensitive, b.ExternalID AS externalId, b.Content AS content, b.Summary AS summary,
        b.Media AS media, b.Language AS language, s.Key AS sourceKey, s.Name AS sourceName, s.FeedURL AS sourceAddress, s.Platform AS platform,
        d.Network AS network, d.Account AS account, d.BoostedBy AS boostedBy, d.Conversation AS conversation, d.Boosts AS boosts, d.Likes AS likes, d.Replies AS replies,
        d.ContentWarning AS cw, d.HasAltText AS hasAlt, d.Hashtags AS hashtags
      FROM Posts i JOIN PostDetails d ON d.PostID = i.ID LEFT JOIN PostBodies b ON b.PostID = i.ID LEFT JOIN Feeds s ON s.ID = i.FeedID
      WHERE i.Key = ?`,
    tables: ['Posts', 'PostDetails', 'PostBodies', 'Feeds'],
    bind: (p) => [p.key ?? ''],
    shape: 'row',
  },
  // A source's posts as last stored, to see whose counts or words moved (9.2).
  'checker.knownPosts': {
    sql: `SELECT b.ExternalID AS id, i.Name AS title, i.PublishedAt AS at, d.Boosts AS boosts, d.Likes AS likes, d.Replies AS replies
      FROM Posts i JOIN PostBodies b ON b.PostID = i.ID JOIN PostDetails d ON d.PostID = i.ID
      WHERE i.FeedID = (SELECT ID FROM Feeds WHERE Key = ?)`,
    tables: ['Posts', 'PostBodies', 'PostDetails'],
    bind: (p) => [p.key],
    shape: 'rows',
  },
  // A status page's incidents as stored, to store one again when the page updates it.
  'checker.knownIncidents': {
    sql: `SELECT b.ExternalID AS id, i.Key AS key, i.ChangedAt AS changedAt, i.ReadAt AS readAt, b.Content AS content, b.Summary AS summary
      FROM Posts i JOIN PostBodies b ON b.PostID = i.ID
      WHERE i.FeedID = (SELECT ID FROM Feeds WHERE Key = ?) AND i.TrashedAt IS NULL ORDER BY i.PublishedAt DESC LIMIT 100`,
    tables: ['Posts', 'PostBodies'],
    bind: (p) => [p.key],
    shape: 'rows',
  },
  'checker.knownThreads': {
    sql: `SELECT b.ExternalID AS id, i.Key AS key, t.Replies AS replies, t.LastActivityAt AS lastActivityAt, t.RepliesRead AS repliesRead,
        t.IsSolved AS solved, i.ReadAt AS readAt, i.Name AS title
      FROM Posts i JOIN PostBodies b ON b.PostID = i.ID JOIN ThreadDetails t ON t.PostID = i.ID
      WHERE i.FeedID = (SELECT ID FROM Feeds WHERE Key = ?)`,
    tables: ['Posts', 'PostBodies', 'ThreadDetails'],
    bind: (p) => [p.key],
    shape: 'rows',
  },

  'videos.list': {
    sql: (p) => {
      const dir = p.asc ? 'ASC' : 'DESC';
      return `SELECT (i.CategoryShown IN ${PRIVATE_IDS}) AS private, i.Key AS key, i.CreatedAt AS arrivedAt, i.Name AS title, i.AuthorName AS author, i.Kind AS kind, i.PublishedAt AS publishedAt, i.ReadAt AS readAt,
          i.Progress AS progress, i.FavoritedAt AS favoritedAt, i.DoneAt AS doneAt, s.Key AS sourceKey, s.Name AS sourceName,
          b.ImageURL AS imageUrl, v.Platform AS platform, v.VideoID AS videoId, v.DurationSeconds AS duration, v.StartsAt AS startsAt,
          EXISTS (SELECT 1 FROM UpNext u WHERE u.PostID = i.ID) AS queued, count(*) OVER () AS shown
        FROM Posts i JOIN VideoDetails v ON v.PostID = i.ID LEFT JOIN Feeds s ON s.ID = i.FeedID LEFT JOIN PostBodies b ON b.PostID = i.ID
        WHERE i.Section = 'Videos' AND NOT i.InTrash AND (?1 = 0 OR i.IsUnread OR i.Key IN (SELECT value FROM json_each(?6)))
          AND (?2 = 1 OR i.Kind <> 'Short') AND i.Kind NOT IN ('Episode', 'Movie', 'Special') AND (?3 IS NULL OR s.Key = ?3)
          AND (?4 IS NULL OR i.ID IN (SELECT rowid FROM ItemSearch WHERE ItemSearch MATCH ?4)) AND (?7 = 0 OR i.IsOpenFavorite OR (?7 = 2 AND i.IsFavorite))
          AND (?8 = 0 OR (i.Progress > 0 AND i.ReadAt IS NULL))
        ORDER BY (i.Kind = 'Live') DESC, ${VIDEO_SORT[p.sort] ?? VIDEO_SORT.published} ${dir}, i.ID ${dir} LIMIT ?5`;
    },
    tables: ['Posts', 'VideoDetails', 'Feeds', 'PostBodies', 'UpNext', 'Settings', 'Categories'],
    bind: (p) => [p.unwatched === false ? 0 : 1, p.shorts ? 1 : 0, p.source ?? null, p.fts || null, p.limit ?? 200, JSON.stringify(p.keep ?? []), favoritesBind(p), p.inProgress ? 1 : 0],
    shape: 'rows',
  },
  'videos.totals': {
    sql: `SELECT coalesce(sum(Posts), 0) AS items, coalesce(sum(Unread), 0) AS unread,
        (SELECT count(*) FROM Posts i WHERE i.Section = 'Videos' AND i.Kind = 'Short' AND i.IsUnread) AS shorts
      FROM TotalsSection WHERE Section = 'Videos'`,
    tables: ['TotalsSection', 'Posts'],
    bind: () => [],
    shape: 'row',
  },
  'videos.channels': {
    sql: "SELECT Key AS key, Name AS name FROM Feeds WHERE Section = 'Videos' AND TrashedAt IS NULL ORDER BY Name COLLATE NOCASE",
    tables: ['Feeds'],
    bind: () => [],
    shape: 'rows',
  },
  // A channel's unwatched videos, for Mark all watched.
  'videos.unwatchedKeys': {
    sql: `SELECT i.Key AS key FROM Posts i LEFT JOIN Feeds s ON s.ID = i.FeedID
      WHERE i.Section = 'Videos' AND i.IsUnread AND (?1 IS NULL OR s.Key = ?1) AND (?2 = 1 OR i.Kind <> 'Short') AND i.Kind NOT IN ('Episode', 'Movie', 'Special')`,
    tables: ['Posts', 'Feeds'],
    bind: (p) => [p.source ?? null, p.shorts ? 1 : 0],
    shape: 'rows',
  },
  // What the player needs to play one item, and what the episode page shows.
  'player.item': {
    sql: `SELECT i.Key AS key, lower(i.Section) AS section, i.Name AS title, i.AuthorName AS author, i.PostURL AS url, i.Kind AS kind, i.PublishedAt AS publishedAt,
        i.ReadAt AS readAt, i.Progress AS progress, i.ProgressAt AS progressAt, i.FavoritedAt AS favoritedAt, i.DoneAt AS doneAt, i.InTrash AS inTrash,
        s.Key AS sourceKey, s.Name AS sourceName, s.Options AS sourceOptions, coalesce(b.ImageURL, s.ImageURL) AS imageUrl,
        b.Summary AS summary, b.Content AS content, b.Transcript AS transcript,
        e.AudioURL AS audioUrl, e.AudioType AS audioType, e.DurationSeconds AS duration, e.Season AS season, e.Number AS number,
        e.ChaptersURL AS chaptersUrl, e.TranscriptURL AS transcriptUrl, e.People AS people, e.IsExplicit AS explicit,
        v.Platform AS platform, v.VideoID AS videoId, v.DurationSeconds AS videoDuration, v.StartsAt AS startsAt,
        EXISTS (SELECT 1 FROM UpNext u WHERE u.PostID = i.ID) AS queued
      FROM Posts i LEFT JOIN Feeds s ON s.ID = i.FeedID LEFT JOIN PostBodies b ON b.PostID = i.ID
        LEFT JOIN EpisodeDetails e ON e.PostID = i.ID LEFT JOIN VideoDetails v ON v.PostID = i.ID
      WHERE i.Key = ?1`,
    tables: ['Posts', 'Feeds', 'PostBodies', 'EpisodeDetails', 'VideoDetails', 'UpNext'],
    bind: (p) => [p.key ?? ''],
    shape: 'row',
  },
  // An episode's or a video's bookmarks: a time and a note (Highlights with AtSeconds).
  'player.bookmarks': {
    sql: `SELECT m.Key AS key, m.AtSeconds AS at, m.Note AS note, m.Quote AS quote FROM Highlights m JOIN Posts i ON i.ID = m.PostID
      WHERE i.Key = ?1 AND m.TrashedAt IS NULL AND m.AtSeconds IS NOT NULL ORDER BY m.AtSeconds`,
    tables: ['Highlights', 'Posts'],
    bind: (p) => [p.key ?? ''],
    shape: 'rows',
  },
  // One Up next for everything playable, in your order.
  // A channel's videos by title, for a series in it (11.5.2; core/series.js).
  'videos.ofChannel': {
    sql: `SELECT i.Key AS key, i.Name AS title, i.PublishedAt AS publishedAt, i.ReadAt AS readAt, (SELECT 1 FROM UpNext u WHERE u.PostID = i.ID) AS queued
      FROM Posts i WHERE i.FeedID = (SELECT ID FROM Feeds WHERE Key = ?1) AND i.Section = 'Videos' AND NOT i.InTrash
      ORDER BY i.PublishedAt DESC LIMIT 500`,
    tables: ['Posts', 'Feeds', 'UpNext'],
    bind: (p) => [p.key ?? ''],
    shape: 'rows',
  },
  'upnext.list': {
    sql: `SELECT i.Key AS key, lower(i.Section) AS section, i.Name AS title, u.Position AS position, s.Name AS sourceName,
        coalesce(b.ImageURL, s.ImageURL) AS imageUrl, coalesce(e.DurationSeconds, v.DurationSeconds) AS duration, i.Progress AS progress, s.Options AS sourceOptions
      FROM UpNext u CROSS JOIN Posts i ON i.ID = u.PostID LEFT JOIN Feeds s ON s.ID = i.FeedID LEFT JOIN PostBodies b ON b.PostID = i.ID
        LEFT JOIN EpisodeDetails e ON e.PostID = i.ID LEFT JOIN VideoDetails v ON v.PostID = i.ID
      WHERE NOT i.InTrash ORDER BY u.Position, u.CreatedAt`,
    tables: ['UpNext', 'Posts', 'Feeds', 'PostBodies', 'EpisodeDetails', 'VideoDetails'],
    bind: () => [],
    shape: 'rows',
  },
  // A show's unplayed episodes, oldest first, for Mark all played.
  // A back catalog (November 23): a section's unplayed or unwatched episodes and videos past
  // the newest `keep` from each show or channel, leaving out what you've begun, favorited or
  // put in Up next. A show followed with its whole history leaves hundreds unplayed.
  'backlog.keys': {
    // Each show's cut-off (its keep-th newest that could go) from its own index
    // (ItemsSource), then everything older: no sort over the whole section (November 23).
    sql: `WITH cut AS (
        SELECT s.ID AS sid, (SELECT i.PublishedAt FROM Posts i WHERE i.FeedID = s.ID AND i.IsUnread AND coalesce(i.Progress, 0) = 0 AND i.FavoritedAt IS NULL
            AND NOT EXISTS (SELECT 1 FROM UpNext u WHERE u.PostID = i.ID) ORDER BY i.PublishedAt DESC LIMIT 1 OFFSET ?2 - 1) AS at
        FROM Feeds s WHERE s.Section = ?1 AND s.TrashedAt IS NULL)
      SELECT i.Key AS key FROM cut JOIN Posts i ON i.FeedID = cut.sid AND i.PublishedAt < cut.at
      WHERE i.IsUnread AND coalesce(i.Progress, 0) = 0 AND i.FavoritedAt IS NULL AND NOT EXISTS (SELECT 1 FROM UpNext u WHERE u.PostID = i.ID)`,
    tables: ['Posts', 'Feeds', 'UpNext'],
    bind: (p) => [p.section, p.keep ?? 3],
    shape: 'rows',
  },
  // Listening stats (10.8; app/PodcastStats.jsx). What you heard is how far into each
  // episode you got (Posts.Progress), so one marked played without listening counts nothing;
  // a finished one counts when it was finished, one part-way when you last listened.
  'podcasts.listened': {
    sql: `SELECT s.Key AS key, s.Name AS name, s.Options AS options, sum(i.Progress) AS seconds, count(*) AS episodes
      FROM Posts i JOIN EpisodeDetails e ON e.PostID = i.ID LEFT JOIN Feeds s ON s.ID = i.FeedID
      WHERE i.Section = 'Podcasts' AND i.Progress > 0 AND (i.ReadAt >= ?1 OR (i.ReadAt IS NULL AND i.ProgressAt >= ?1))
      GROUP BY i.FeedID ORDER BY seconds DESC`,
    tables: ['Posts', 'EpisodeDetails', 'Feeds'],
    bind: (p) => [p.since ?? 0],
    shape: 'rows',
  },
  // When you listened, for the days this month you heard something: an episode's day is when you last listened to it.
  'podcasts.listenTimes': {
    sql: `SELECT coalesce(ReadAt, ProgressAt) AS at FROM Posts
      WHERE Section = 'Podcasts' AND Progress > 0 AND (ReadAt >= ?1 OR (ReadAt IS NULL AND ProgressAt >= ?1))`,
    tables: ['Posts'],
    bind: (p) => [p.since ?? 0],
    shape: 'rows',
  },
  // Recently played: the last episodes you listened to, newest first.
  'podcasts.recent': {
    sql: `SELECT i.Key AS key, i.Name AS title, s.Key AS sourceKey, s.Name AS sourceName, coalesce(i.ProgressAt, i.ReadAt) AS at,
        i.ReadAt AS readAt, i.Progress AS progress, e.DurationSeconds AS duration
      FROM Posts i JOIN EpisodeDetails e ON e.PostID = i.ID LEFT JOIN Feeds s ON s.ID = i.FeedID
      WHERE i.Section = 'Podcasts' AND i.Progress > 0 AND NOT i.InTrash
      ORDER BY coalesce(i.ProgressAt, i.ReadAt) DESC LIMIT ?1`,
    tables: ['Posts', 'EpisodeDetails', 'Feeds'],
    bind: (p) => [p.limit ?? 10],
    shape: 'rows',
  },
  'podcasts.unplayedKeys': {
    sql: `SELECT i.Key AS key FROM Posts i LEFT JOIN Feeds s ON s.ID = i.FeedID
      WHERE i.Section = 'Podcasts' AND i.IsUnread AND (?1 IS NULL OR s.Key = ?1)`,
    tables: ['Posts', 'Feeds'],
    bind: (p) => [p.source ?? null],
    shape: 'rows',
  },

  // ------------------------------------------------------------------ a source's page (R3)
  // One source with what its page shows (modules/articles.md, A source page; 6.5): health,
  // how often it posts, what you set for it, and its latest items.
  'source.page': {
    sql: `SELECT s.Key AS key, lower(s.Section) AS section, s.Name AS name, s.SourceKind AS kind, s.FeedURL AS address, s.WebsiteURL AS website,
        s.Status AS status, s.Health AS health, s.CheckEveryMinutes AS checkEvery, s.LastFetchedAt AS lastFetchedAt, s.LastSuccessAt AS lastSuccessAt,
        s.ErrorCount AS errors, s.Platform AS platform, s.PlatformID AS platformId, s.FeedFormat AS format, s.BackCatalogCursor AS cursor, s.CreatedAt AS followedAt, s.TrashedAt AS trashedAt, s.Options AS options, s.Rules AS rules, c.Key AS categoryKey,
        coalesce(t.Posts, 0) AS items, coalesce(t.Unread, 0) AS unread,
        (SELECT max(i.PublishedAt) FROM Posts i WHERE i.FeedID = s.ID) AS lastItemAt,
        (SELECT count(*) FROM Posts i WHERE i.FeedID = s.ID AND i.PublishedAt >= ?2 - ${8 * 7 * DAY}) AS lastEightWeeks
      FROM Feeds s LEFT JOIN TotalsSource t ON t.FeedID = s.ID LEFT JOIN Categories c ON c.ID = s.CategoryID
      WHERE s.Key = ?1`,
    tables: ['Feeds', 'TotalsSource', 'Categories', 'Posts'],
    bind: (p) => [p.key ?? '', p.now ?? Date.now()],
    shape: 'row',
  },
  // A source's latest items, newest first.
  'source.latest': {
    sql: `SELECT i.Key AS key, i.Name AS title, i.PublishedAt AS publishedAt, i.ReadAt AS readAt, i.FavoritedAt AS favoritedAt, i.DoneAt AS doneAt, a.WordCount AS words
      FROM Posts i JOIN Feeds s ON s.ID = i.FeedID LEFT JOIN ArticleDetails a ON a.PostID = i.ID
      WHERE s.Key = ?1 AND NOT i.InTrash ORDER BY i.PublishedAt DESC LIMIT ?2`,
    tables: ['Posts', 'Feeds', 'ArticleDetails'],
    bind: (p) => [p.key ?? '', p.limit ?? 10],
    shape: 'rows',
  },
  // A source's unread items, for its Mark all as read.
  // A source's learned schedule (11.6; core/schedule.js): when its last posts came out.
  'source.times': {
    sql: `SELECT i.PublishedAt AS at FROM Posts i WHERE i.FeedID = (SELECT ID FROM Feeds WHERE Key = ?1) AND i.PublishedAt >= ?2
      ORDER BY i.PublishedAt DESC LIMIT 300`,
    tables: ['Posts', 'Feeds'],
    bind: (p) => [p.key, p.since ?? 0],
    shape: 'rows',
  },
  // A source's name and options, fresh, for a change to one option (ad-skip memory, 10.2.3).
  // Category suggestions (0.21; core/category-suggest.js): each filed source's words (its
  // name, description, address and newest titles) with its category, and one source's own.
  'categories.filedWords': {
    sql: `SELECT c.Key AS categoryKey, s.Name AS name, s.Description AS description, s.FeedURL AS address,
        (SELECT group_concat(Name, char(10)) FROM (SELECT Name FROM Posts WHERE FeedID = s.ID AND Name IS NOT NULL ORDER BY PublishedAt DESC LIMIT 20)) AS titles
      FROM Feeds s JOIN Categories c ON c.ID = s.CategoryID
      WHERE s.TrashedAt IS NULL AND c.TrashedAt IS NULL AND s.Key <> ?1 ORDER BY s.ID DESC LIMIT 500`,
    tables: ['Feeds', 'Categories', 'Posts'],
    bind: (p) => [p.key ?? ''],
    shape: 'rows',
  },
  'source.words': {
    sql: `SELECT s.Name AS name, s.Description AS description, s.FeedURL AS address, (SELECT group_concat(Name, char(10)) FROM (SELECT Name FROM Posts WHERE FeedID = s.ID AND Name IS NOT NULL ORDER BY PublishedAt DESC LIMIT 20)) AS titles FROM Feeds s WHERE s.Key = ?1`,
    tables: ['Feeds', 'Posts'],
    bind: (p) => [p.key ?? ''],
    shape: 'row',
  },
  'source.options': {
    sql: 'SELECT Name AS name, Options AS options FROM Feeds WHERE Key = ?1',
    tables: ['Feeds'],
    bind: (p) => [p.key ?? ''],
    shape: 'row',
  },
  'source.unreadKeys': {
    sql: 'SELECT i.Key AS key FROM Posts i JOIN Feeds s ON s.ID = i.FeedID WHERE s.Key = ?1 AND i.IsUnread',
    tables: ['Posts', 'Feeds'],
    bind: (p) => [p.key ?? ''],
    shape: 'rows',
  },

  // ------------------------------------------------------------------ Articles (R3)
  // The Articles table (modules/articles.md, Table): unread only or everything, open
  // favorites, one source, words found in the library's full-text index; sorted by one of
  // ARTICLE_SORT (never the page's own text), newest first by default. `shown` is how many
  // match before the limit. The excerpt is worked out only for the rows returned.
  'articles.list': {
    sql: (p) => `SELECT x.*, (SELECT pi.CategoryShown IN ${PRIVATE_IDS} FROM Posts pi WHERE pi.ID = x.id) AS private, substr(plain_text(coalesce(b.Summary, b.Content)), 1, 240) AS excerpt, b.ImageURL AS imageUrl,
        (SELECT group_concat(g.Name, ', ') FROM PostTags it JOIN Tags g ON g.ID = it.TagID WHERE it.PostID = x.id AND g.TrashedAt IS NULL) AS tags,
        (SELECT coalesce(s2.Name, '') FROM Posts o LEFT JOIN Feeds s2 ON s2.ID = o.FeedID
          WHERE x.storyHash IS NOT NULL AND o.StoryHash = x.storyHash AND o.ID <> x.id AND o.Section = 'Articles' AND NOT o.InTrash LIMIT 1) AS alsoIn
      FROM (${articlesShown(p)}) x LEFT JOIN PostBodies b ON b.PostID = x.id`,
    tables: ['Posts', 'Feeds', 'ArticleDetails', 'Categories', 'PostBodies', 'PostTags', 'Tags', 'Settings'],
    bind: articleBind,
    shape: 'rows',
  },
  // Feeds (prototype, December 16): Articles, Forums and Social in one list, newest first.
  'feeds.totals': {
    sql: `SELECT (SELECT count(*) FROM Feeds WHERE Section IN ('Articles', 'Forums', 'Social') AND TrashedAt IS NULL) AS sources,
        (SELECT coalesce(sum(Unread), 0) FROM TotalsSection WHERE Section IN ('Articles', 'Forums', 'Social')) AS unread,
        (SELECT coalesce(sum(Posts), 0) FROM TotalsSection WHERE Section IN ('Articles', 'Forums', 'Social')) AS posts`,
    tables: ['Feeds', 'TotalsSection'],
    bind: () => [],
    shape: 'row',
  },
  'feeds.latest': {
    sql: `SELECT p.Key AS key, p.Section AS section, p.Name AS title, p.PublishedAt AS at, p.ReadAt AS readAt, p.FavoritedAt AS favoritedAt,
        s.Name AS source, s.Key AS sourceKey, a.WordCount AS words
      FROM Posts p LEFT JOIN Feeds s ON s.ID = p.FeedID LEFT JOIN ArticleDetails a ON a.PostID = p.ID
      WHERE p.Section IN ('Articles', 'Forums', 'Social') AND NOT p.InTrash AND p.MutedAt IS NULL
        AND (?1 = 0 OR p.IsUnread) AND (?2 IS NULL OR s.Key = ?2)
      ORDER BY p.PublishedAt DESC LIMIT ?3`,
    tables: ['Posts', 'Feeds', 'ArticleDetails'],
    bind: (p) => [p.unread ? 1 : 0, p.source ?? null, Math.min(Number(p.limit) || 100, 500)],
    shape: 'rows',
  },
  'feeds.unreadKeys': {
    sql: `SELECT p.Key AS key FROM Posts p LEFT JOIN Feeds s ON s.ID = p.FeedID
      WHERE p.Section IN ('Articles', 'Forums', 'Social') AND p.IsUnread AND (?1 IS NULL OR s.Key = ?1)`,
    tables: ['Posts', 'Feeds'],
    bind: (p) => [p.source ?? null],
    shape: 'rows',
  },
  // One article for the reader: what it is, its text in all three forms, its source's
  // name and full text choice, and yours for this article.
  'articles.item': {
    sql: `SELECT i.Key AS key, i.Section AS section, i.Name AS title, i.AuthorName AS author, i.PostURL AS url, i.Kind AS kind, i.AddedBy AS addedBy,
        i.PublishedAt AS publishedAt, i.ChangedAt AS changedAt, i.ReadAt AS readAt, i.Progress AS progress, i.ProgressAt AS progressAt,
        i.FavoritedAt AS favoritedAt, i.DoneAt AS doneAt, i.InTrash AS inTrash, s.Key AS sourceKey, s.Name AS sourceName, s.WebsiteURL AS website,
        json_extract(s.Options, '$.fullText') AS sourceFullText, a.WordCount AS words, a.HasImages AS images, a.CommentCount AS comments,
        a.IsPaywalled AS paywalled, a.FullTextChoice AS fullTextChoice, b.Summary AS summary, b.Content AS content, b.FullContent AS fullContent,
        b.ImageURL AS imageUrl, b.CommentsURL AS commentsUrl, b.Language AS language,
        (SELECT json_group_array(o.Key) FROM Posts o WHERE i.StoryHash IS NOT NULL AND o.StoryHash = i.StoryHash AND o.ID <> i.ID AND o.Section = 'Articles' AND NOT o.InTrash) AS alsoKeys,
        (SELECT group_concat(coalesce(s2.Name, ''), ', ') FROM Posts o LEFT JOIN Feeds s2 ON s2.ID = o.FeedID
          WHERE i.StoryHash IS NOT NULL AND o.StoryHash = i.StoryHash AND o.ID <> i.ID AND o.Section = 'Articles' AND NOT o.InTrash) AS alsoIn
      FROM Posts i LEFT JOIN Feeds s ON s.ID = i.FeedID LEFT JOIN ArticleDetails a ON a.PostID = i.ID LEFT JOIN PostBodies b ON b.PostID = i.ID
      WHERE i.Key = ?1`,
    tables: ['Posts', 'Feeds', 'ArticleDetails', 'PostBodies'],
    bind: (p) => [p.key ?? ''],
    shape: 'row',
  },
  // An article already in your library at this page address (URLKey), so Add opens it
  // instead of adding it twice.
  'articles.byUrl': {
    sql: "SELECT Key AS key, Name AS title FROM Posts WHERE URLKey = ?1 AND Section = 'Articles' AND NOT InTrash ORDER BY AddedBy = 'You' DESC LIMIT 1",
    tables: ['Posts'],
    bind: (p) => [p.url ?? ''],
    shape: 'row',
  },
  // How many articles there are at all, and unread, for the screen's line.
  'articles.totals': {
    sql: "SELECT coalesce(sum(Posts), 0) AS items, coalesce(sum(Unread), 0) AS unread FROM TotalsSection WHERE Section = 'Articles'",
    tables: ['TotalsSection'],
    bind: () => [],
    shape: 'row',
  },
  // The sources that have articles, for the source picker.
  'articles.sources': {
    sql: `SELECT s.Key AS key, s.Name AS name FROM Feeds s WHERE s.Section = 'Articles' AND s.TrashedAt IS NULL
      ORDER BY s.Name COLLATE NOCASE`,
    tables: ['Feeds'],
    bind: () => [],
    shape: 'rows',
  },
  // The unread articles a Mark all as read would mark: what the list shows, without the limit.
  'articles.unreadKeys': {
    sql: (p) => `WITH shown AS (${articlesShown({ ...p, sort: 'published' })})
      SELECT key FROM shown WHERE readAt IS NULL
      UNION SELECT o.Key FROM Posts o JOIN shown ON o.StoryHash = shown.storyHash WHERE o.Section = 'Articles' AND o.IsUnread`,
    tables: ['Posts', 'Feeds', 'ArticleDetails', 'ItemSearch'],
    bind: (p) => articleBind({ ...p, unread: true, limit: -1, keep: [] }),
    shape: 'rows',
  },
  // Your highlights and notes on one article, in the order you made them.
  'articles.moments': {
    sql: `SELECT m.Key AS key, m.Kind AS kind, m.Quote AS quote, m.Note AS note, m.Anchor AS anchor, m.CreatedAt AS createdAt
      FROM Highlights m JOIN Posts i ON i.ID = m.PostID WHERE i.Key = ?1 AND m.TrashedAt IS NULL ORDER BY m.CreatedAt, m.ID`,
    tables: ['Highlights', 'Posts'],
    bind: (p) => [p.key ?? ''],
    shape: 'rows',
  },
  // Reading stats (6.4.2): what you've read since a time, the words in it, what's unread, and
  // how many have your highlights; each source's read and total; when you read, for the days this month you read.
  'articles.stats': {
    sql: `SELECT (SELECT count(*) FROM Posts WHERE Section = 'Articles' AND ReadAt >= ?1) AS readSince,
        (SELECT coalesce(sum(a.WordCount), 0) FROM Posts i JOIN ArticleDetails a ON a.PostID = i.ID WHERE i.Section = 'Articles' AND i.ReadAt >= ?1) AS wordsSince,
        (SELECT coalesce(sum(Unread), 0) FROM TotalsSection WHERE Section = 'Articles') AS unread,
        (SELECT count(DISTINCT m.PostID) FROM Highlights m JOIN Posts i ON i.ID = m.PostID WHERE i.Section = 'Articles' AND m.TrashedAt IS NULL) AS highlighted`,
    tables: ['Posts', 'ArticleDetails', 'TotalsSection', 'Highlights'],
    bind: (p) => [p.since ?? 0],
    shape: 'row',
  },
  'articles.statsBySource': {
    sql: `SELECT s.Key AS key, s.Name AS name, count(i.ID) AS items, count(i.ReadAt) AS read, max(i.ReadAt) AS lastRead
      FROM Feeds s LEFT JOIN Posts i ON i.FeedID = s.ID AND NOT i.InTrash
      WHERE s.Section = 'Articles' AND s.TrashedAt IS NULL GROUP BY s.ID ORDER BY read DESC, s.Name COLLATE NOCASE`,
    tables: ['Feeds', 'Posts'],
    bind: () => [],
    shape: 'rows',
  },
  'articles.readTimes': {
    sql: "SELECT ReadAt AS at FROM Posts WHERE Section = 'Articles' AND ReadAt >= ?1 ORDER BY ReadAt DESC",
    tables: ['Posts'],
    bind: (p) => [p.since ?? 0],
    shape: 'rows',
  },
  // The bylines among your articles, most frequent first, for the author filter.
  'articles.authors': {
    sql: `SELECT AuthorName AS name, count(*) AS n FROM Posts WHERE Section = 'Articles' AND AuthorName IS NOT NULL AND trim(AuthorName) <> '' AND NOT InTrash
      GROUP BY AuthorKey ORDER BY n DESC, name COLLATE NOCASE LIMIT 300`,
    tables: ['Posts'],
    bind: () => [],
    shape: 'rows',
  },
  // The muted words in force: the page folds what matches them (db/v2/muted.js).
  'muted.active': {
    sql: `SELECT Key AS key, Phrase, WholeWord, Sections, ExpiresAt FROM MutedWords
      WHERE TrashedAt IS NULL AND (ExpiresAt IS NULL OR ExpiresAt > ?1) ORDER BY Phrase COLLATE NOCASE`,
    tables: ['MutedWords'],
    bind: (p) => [p.now ?? Date.now()],
    shape: 'rows',
  },

  // Sports (December 16): the teams you follow are calendars (Events sources of the kind Team),
  // so their games are on your calendar too. Each team with its next and last game.
  'sports.teams': {
    sql: `SELECT s.Key AS key, s.Name AS name, s.FeedURL AS url, s.Health AS health, json_extract(s.Options, '$.league') AS league,
        (SELECT json_object('key', i.Key, 'title', i.Name, 'at', d.StartsAt, 'place', e.Place, 'status', e.Status) FROM EventDates d JOIN Posts i ON i.ID = d.PostID JOIN EventDetails e ON e.PostID = i.ID
          WHERE i.FeedID = s.ID AND NOT i.InTrash AND d.StartsAt >= ?1 ORDER BY d.StartsAt LIMIT 1) AS next,
        (SELECT json_object('key', i.Key, 'title', i.Name, 'at', d.StartsAt, 'place', e.Place, 'status', e.Status, 'summary', b.Summary) FROM EventDates d JOIN Posts i ON i.ID = d.PostID
          JOIN EventDetails e ON e.PostID = i.ID JOIN PostBodies b ON b.PostID = i.ID
          WHERE i.FeedID = s.ID AND NOT i.InTrash AND d.StartsAt < ?1 ORDER BY d.StartsAt DESC LIMIT 1) AS last,
        (SELECT count(*) FROM EventDates d JOIN Posts i ON i.ID = d.PostID WHERE i.FeedID = s.ID AND NOT i.InTrash AND d.StartsAt >= ?1 AND d.StartsAt < ?1 + 604800000) AS week
      FROM Feeds s WHERE s.Section = 'Events' AND s.SourceKind = 'Team' AND s.TrashedAt IS NULL ORDER BY s.Name COLLATE NOCASE`,
    tables: ['Feeds', 'Posts', 'EventDates', 'EventDetails', 'PostBodies'],
    bind: (p) => [Number(p.now) || 0],
    shape: 'rows',
  },
  'sports.games': {
    sql: `SELECT i.Key AS key, i.Name AS title, d.StartsAt AS at, e.IsAllDay AS allDay, e.Place AS place, e.Status AS status, b.Summary AS summary, s.Key AS teamKey, s.Name AS team
      FROM EventDates d JOIN Posts i ON i.ID = d.PostID JOIN EventDetails e ON e.PostID = i.ID JOIN PostBodies b ON b.PostID = i.ID JOIN Feeds s ON s.ID = i.FeedID
      WHERE i.Section = 'Events' AND NOT i.InTrash AND s.SourceKind = 'Team' AND s.TrashedAt IS NULL
        AND (CASE WHEN ?2 THEN d.StartsAt < ?1 AND d.StartsAt >= ?1 - 5184000000 ELSE d.StartsAt >= ?1 END)
      ORDER BY CASE WHEN ?2 THEN -d.StartsAt ELSE d.StartsAt END LIMIT 200`,
    tables: ['Feeds', 'Posts', 'EventDates', 'EventDetails', 'PostBodies'],
    bind: (p) => [Number(p.now) || 0, p.past ? 1 : 0],
    shape: 'rows',
  },
  // Places (December 16): what else in Seymour is at a place, by its places keys (the place's
  // own and its town's), as kind, key, name and a line: jobs, job searches, work, schools, homes.
  'places.linked': {
    sql: `SELECT * FROM (
        SELECT 'job' AS kind, a.Key AS key, a.JobTitle || coalesce(', ' || (SELECT o.Name FROM Organizations o WHERE o.ID = a.OrganizationID), '') AS name, a.Status AS line, a.UpdatedAt AS at FROM JobApplications a WHERE a.TrashedAt IS NULL AND a.PlaceKey IN (SELECT value FROM json_each(?1))
        UNION ALL SELECT 'search', s.Key, s.Name, s.Query, s.UpdatedAt FROM JobSearches s WHERE s.PlaceKey IN (SELECT value FROM json_each(?1))
        UNION ALL SELECT 'work', po.Key, coalesce(po.JobTitle || ', ', '') || o.Name, po.StartDate, po.UpdatedAt FROM PersonOrganizations po JOIN Organizations o ON o.ID = po.OrganizationID
          WHERE po.TrashedAt IS NULL AND po.PlaceKey IN (SELECT value FROM json_each(?1))
        UNION ALL SELECT 'school', pe.Key, o.Name, pe.Credential, pe.UpdatedAt FROM PersonEducation pe JOIN Organizations o ON o.ID = pe.OrganizationID
          WHERE pe.TrashedAt IS NULL AND pe.PlaceKey IN (SELECT value FROM json_each(?1))
        UNION ALL SELECT 'home', h.Key, h.Name, h.HomeType, h.UpdatedAt FROM Homes h WHERE h.TrashedAt IS NULL AND h.PlaceKey IN (SELECT value FROM json_each(?1))
      ) ORDER BY at DESC LIMIT 40`,
    tables: ['JobApplications', 'JobSearches', 'PersonOrganizations', 'PersonEducation', 'Organizations', 'Homes'],
    bind: (p) => [JSON.stringify((Array.isArray(p.refs) ? p.refs : []).filter((/** @type {unknown} */ r) => typeof r === 'string').slice(0, 4))],
    shape: 'rows',
  },
  // My places (December 11): in your order.
  'places.list': {
    sql: `SELECT p.Key AS key, p.Name AS name, p.Label AS label, p.Latitude AS lat, p.Longitude AS lon, p.Country AS country, p.SortOrder AS position,
        p.PlaceKey AS ref, p.PlaceKey IS NOT NULL AS hasRefRow
      FROM SavedPlaces p WHERE p.TrashedAt IS NULL ORDER BY p.SortOrder, p.CreatedAt`,
    tables: ['SavedPlaces'],
    bind: () => [],
    shape: 'rows',
  },

  // Jobs (December 11): the boards you follow, in your order, and the jobs you track, newest change first.
  'jobs.boards': {
    sql: `SELECT Key AS key, Company AS company, Ats AS ats, Org AS org FROM JobBoards ORDER BY Position, CreatedAt`,
    tables: ['JobBoards'],
    bind: () => [],
    shape: 'rows',
  },
  'jobs.searches': {
    sql: `SELECT Key AS key, Name AS name, Query AS query, Seen AS seen, Hits AS hits, CheckedAt AS checkedAt, CreatedAt AS createdAt FROM JobSearches ORDER BY CreatedAt`,
    tables: ['JobSearches'],
    bind: () => [],
    shape: 'rows',
  },
  // The jobs you track, for Today's job card and the openings already tracked (Openings).
  'jobs.tracked': {
    sql: `SELECT a.Key AS key, a.JobTitle AS title, o.Name AS company, a.Location AS location, a.JobURL AS url, a.BoardJob AS boardJob,
        a.Status AS stage, a.StatusAt AS stageAt, a.AppliedDate AS appliedDate, a.Priority AS priority, a.NextStep AS nextStep, a.NextAt AS nextAt, a.CreatedAt AS createdAt,
        (SELECT min(i.ScheduledAt) FROM Interviews i WHERE i.JobApplicationID = a.ID AND i.TrashedAt IS NULL AND i.Status IN ('Scheduled', 'Rescheduled')) AS interviewAt
      FROM JobApplications a JOIN Organizations o ON o.ID = a.OrganizationID WHERE a.TrashedAt IS NULL AND a.PersonID IS NULL ORDER BY COALESCE(a.StatusAt, a.CreatedAt) DESC`,
    tables: ['JobApplications', 'Organizations', 'Interviews'],
    bind: () => [],
    shape: 'rows',
  },

  // Documents (Government; December 15, commons PersonDocuments): the soonest to expire first,
  // then those that don't expire, by name.
  'documents.list': {
    sql: `SELECT Key AS key, Category AS category, DocumentType AS type, Name AS name, IssuingPlaceKey AS place, DocumentLastFour AS last,
        IssueDate AS issued, ExpirationDate AS expires, RenewalLeadDays AS lead, RenewalURL AS url, RenewalRuleID AS ruleId, KeptAt AS keptAt, Status AS status, Notes AS notes
      FROM PersonDocuments WHERE TrashedAt IS NULL
      ORDER BY ExpirationDate IS NULL, ExpirationDate, COALESCE(Name, DocumentType)`,
    tables: ['PersonDocuments'],
    bind: () => [],
    shape: 'rows',
  },

  // Commons' renewal rules (a standard list, the same on every device), for Documents.
  'documents.rules': {
    sql: `SELECT ID AS id, DocumentType AS type, IssuingPlaceKey AS place, Variant AS variant, ValidYears AS years, RenewEarliestMonths AS earliestMonths,
        SuggestedLeadDays AS leadDays, CanRenewOnline AS online, RenewalURL AS url, SourceURL AS source, CheckedAt AS checked, Notes AS notes
      FROM DocumentRenewalRules WHERE TrashedAt IS NULL ORDER BY ID`,
    tables: ['DocumentRenewalRules'],
    bind: () => [],
    shape: 'rows',
  },

  // Résumé (redesign): jobs, current first, then newest; "Job title, Organization (Location)".
  'career.jobs': {
    sql: `SELECT p.Key AS key, p.JobTitle AS title, o.Name AS org, o.Key AS orgKey, p.EmploymentType AS type, p.Description AS about, p.StartDate AS start, p.EndDate AS end,
        p.Location AS location, p.PlaceKey AS placeKey, p.WorkArrangement AS arrangement
      FROM PersonOrganizations p JOIN Organizations o ON o.ID = p.OrganizationID WHERE p.TrashedAt IS NULL AND p.PersonID IS NULL
      ORDER BY p.EndDate IS NOT NULL, p.EndDate DESC, p.StartDate DESC`,
    tables: ['PersonOrganizations', 'Organizations'],
    bind: () => [],
    shape: 'rows',
  },
  'career.schools': {
    sql: `SELECT p.Key AS key, o.Name AS school, o.WebsiteURL AS website, p.Credential AS credential, p.StartDate AS start, p.EndDate AS end, p.ExpectedEndDate AS expected,
        p.Honors AS honors, p.Description AS about, p.Location AS location, p.PlaceKey AS placeKey, p.WorkArrangement AS arrangement, p.GPA AS gpa, p.GPAScale AS gpaScale,
        (SELECT group_concat(s.Name, ' and ') FROM PersonEducationSubjects ps JOIN Subjects s ON s.ID = ps.SubjectID WHERE ps.PersonEducationID = p.ID AND ps.SubjectType = 'Major' AND ps.TrashedAt IS NULL) AS major,
        (SELECT group_concat(s.Name, ' and ') FROM PersonEducationSubjects ps JOIN Subjects s ON s.ID = ps.SubjectID WHERE ps.PersonEducationID = p.ID AND ps.SubjectType = 'Minor' AND ps.TrashedAt IS NULL) AS minor
      FROM PersonEducation p JOIN Organizations o ON o.ID = p.OrganizationID WHERE p.TrashedAt IS NULL AND p.PersonID IS NULL
      ORDER BY p.EndDate IS NOT NULL, coalesce(p.EndDate, p.ExpectedEndDate) DESC, p.StartDate DESC`,
    tables: ['PersonEducation', 'Organizations', 'PersonEducationSubjects', 'Subjects'],
    bind: () => [],
    shape: 'rows',
  },
  // Schools, News and Events (December 16): articles, and events not past (?2), from the feeds
  // you follow on your schools' own sites; ?1 is a JSON list of their hosts ("usf.edu").
  'schools.posts': {
    sql: `SELECT DISTINCT i.Key AS key, i.Name AS title, lower(i.Section) AS section, i.PublishedAt AS at, s.Name AS source, h.value AS host,
        e.StartsAt AS startsAt, e.IsAllDay AS allDay, e.Place AS place
      FROM json_each(?1) h JOIN Feeds s ON s.TrashedAt IS NULL AND s.Section IN ('Articles', 'Events')
        AND (instr(lower(coalesce(s.WebsiteURL, '') || ' ' || s.FeedURL), '//' || h.value) > 0 OR instr(lower(coalesce(s.WebsiteURL, '') || ' ' || s.FeedURL), '.' || h.value) > 0)
      JOIN Posts i ON i.FeedID = s.ID AND NOT i.InTrash LEFT JOIN EventDetails e ON e.PostID = i.ID
      WHERE i.Section = 'Articles' OR (i.Section = 'Events' AND e.StartsAt >= ?2)
      ORDER BY i.Section = 'Events', CASE WHEN i.Section = 'Events' THEN e.StartsAt ELSE -i.PublishedAt END LIMIT 300`,
    tables: ['Feeds', 'Posts', 'EventDetails'],
    bind: (p) => [JSON.stringify(Array.isArray(p.hosts) ? p.hosts : []), p.since ?? 0],
    shape: 'rows',
  },
  // Schools and Courses (Education, deeper; December 16): rows for app/records/schools.jsx and
  // courses.jsx, each with its key and its table's columns (a ref column holds its row's key).
  // A school's major and minor are its PersonEducationSubjects rows; a course's details are on
  // the course itself (Courses), the rest on your row of it.
  'education.schools': {
    sql: `SELECT x.Key AS key, o.Key AS OrganizationID, o.Name AS School, o.WebsiteURL AS Website, x.Credential, x.StartDate, x.EndDate, x.ExpectedEndDate,
        x.GPA, x.GPAScale, x.Honors, x.Description, x.Location, x.PlaceKey, x.WorkArrangement, x.CreatedAt,
        (SELECT s.Name FROM PersonEducationSubjects ps JOIN Subjects s ON s.ID = ps.SubjectID WHERE ps.PersonEducationID = x.ID AND ps.SubjectType = 'Major' AND ps.TrashedAt IS NULL ORDER BY ps.CreatedAt LIMIT 1) AS Major,
        (SELECT s.Key FROM PersonEducationSubjects ps JOIN Subjects s ON s.ID = ps.SubjectID WHERE ps.PersonEducationID = x.ID AND ps.SubjectType = 'Major' AND ps.TrashedAt IS NULL ORDER BY ps.CreatedAt LIMIT 1) AS MajorKey,
        (SELECT s.Name FROM PersonEducationSubjects ps JOIN Subjects s ON s.ID = ps.SubjectID WHERE ps.PersonEducationID = x.ID AND ps.SubjectType = 'Minor' AND ps.TrashedAt IS NULL ORDER BY ps.CreatedAt LIMIT 1) AS Minor,
        (SELECT s.Key FROM PersonEducationSubjects ps JOIN Subjects s ON s.ID = ps.SubjectID WHERE ps.PersonEducationID = x.ID AND ps.SubjectType = 'Minor' AND ps.TrashedAt IS NULL ORDER BY ps.CreatedAt LIMIT 1) AS MinorKey,
        ${RES('PersonEducationID')}
      FROM PersonEducation x JOIN Organizations o ON o.ID = x.OrganizationID WHERE x.TrashedAt IS NULL AND x.PersonID IS NULL
      ORDER BY x.EndDate IS NOT NULL, coalesce(x.EndDate, x.ExpectedEndDate) DESC, x.StartDate DESC`,
    tables: ['PersonEducation', 'Organizations', 'PersonEducationSubjects', 'Subjects', 'ResumeItems', 'Resumes'],
    bind: () => [],
    shape: 'rows',
  },
  'education.subjects': {
    sql: 'SELECT Key AS key, Name AS name, Code AS code FROM Subjects WHERE TrashedAt IS NULL ORDER BY Name COLLATE NOCASE',
    tables: ['Subjects'],
    bind: () => [],
    shape: 'rows',
  },
  'education.courses': {
    sql: `SELECT x.Key AS key, c.Key AS CourseID, c.Name AS CourseName, o.Name AS Provider, s.Name AS Subject, s.Key AS SubjectKey, c.Level, c.DurationHours AS Hours, c.Cost, c.CourseURL,
        x.Status, x.StartDate, x.CompletedDate, x.CertificateURL, x.ProgressPercent, x.NextStep, x.CreatedAt
      FROM PersonCourses x JOIN Courses c ON c.ID = x.CourseID JOIN Organizations o ON o.ID = c.OrganizationID LEFT JOIN Subjects s ON s.ID = c.SubjectID
      WHERE x.TrashedAt IS NULL AND x.PersonID IS NULL ORDER BY x.Status = 'Dropped', x.CompletedDate DESC, x.UpdatedAt DESC`,
    tables: ['PersonCourses', 'Courses', 'Organizations', 'Subjects'],
    bind: () => [],
    shape: 'rows',
  },
  'education.courseNames': {
    sql: `SELECT c.Key AS key, c.Name || ' (' || o.Name || ')' AS name FROM Courses c JOIN Organizations o ON o.ID = c.OrganizationID WHERE c.TrashedAt IS NULL ORDER BY c.Name COLLATE NOCASE`,
    tables: ['Courses', 'Organizations'],
    bind: () => [],
    shape: 'rows',
  },
  // Textbooks (Round 2): each course's books with their authors, and the course they're for.
  'education.textbooks': {
    sql: `SELECT b.Key AS key, c.Key AS CourseID, c.Name AS CourseName, w.Key AS WorkID, w.Name AS Title, w.WebsiteURL AS Link,
        (SELECT group_concat(CreditedAs, ', ') FROM (SELECT x.CreditedAs FROM WorkCredits x WHERE x.WorkID = w.ID AND x.CreditRole = 'Author' AND x.TrashedAt IS NULL ORDER BY x.BillingOrder, x.ID)) AS Author,
        b.Requirement, b.HaveStatus, b.ISBN13, b.Price, b.ReturnBy, b.Notes,
        (SELECT p.Status FROM PersonCourses p WHERE p.CourseID = c.ID AND p.PersonID IS NULL AND p.TrashedAt IS NULL ORDER BY p.UpdatedAt DESC LIMIT 1) AS CourseStatus
      FROM CourseBooks b JOIN Courses c ON c.ID = b.CourseID JOIN Works w ON w.ID = b.WorkID
      WHERE b.TrashedAt IS NULL ORDER BY b.HaveStatus <> 'Need', c.Name COLLATE NOCASE, w.Name COLLATE NOCASE LIMIT 2000`,
    tables: ['CourseBooks', 'Courses', 'Works', 'WorkCredits', 'PersonCourses'],
    bind: () => [],
    shape: 'rows',
  },
  // An exam sitting with the exam's own name, code and scores, who runs it and the
  // certification it leads to. Cancelled is commons' option (its API's spelling).
  'education.exams': {
    sql: `SELECT x.Key AS key, e.Key AS ExamID, e.Name AS ExamName, e.Code AS ExamCode, o.Name AS Provider, c.Key AS LeadsTo, c.Name AS CertName,
        e.MaxScore, e.PassingScore, x.Status, x.ScheduledAt, x.Score, x.CreatedAt
      FROM PersonExams x JOIN Exams e ON e.ID = x.ExamID JOIN Organizations o ON o.ID = e.OrganizationID LEFT JOIN Certifications c ON c.ID = e.CertificationID
      WHERE x.TrashedAt IS NULL AND x.PersonID IS NULL ORDER BY x.Status <> 'Scheduled', x.Status = 'Cancelled', CASE WHEN x.Status = 'Scheduled' THEN x.ScheduledAt END, x.ScheduledAt DESC -- (its API's spelling)`,
    tables: ['PersonExams', 'Exams', 'Organizations', 'Certifications'],
    bind: () => [],
    shape: 'rows',
  },
  'education.examNames': {
    sql: `SELECT e.Key AS key, e.Name || ' (' || o.Name || ')' AS name FROM Exams e JOIN Organizations o ON o.ID = e.OrganizationID WHERE e.TrashedAt IS NULL ORDER BY e.Name COLLATE NOCASE`,
    tables: ['Exams', 'Organizations'],
    bind: () => [],
    shape: 'rows',
  },

  // Vehicles (redesign): each vehicle with its mileage (the highest odometer anywhere), the first
  // and latest readings (for miles a month) and its registration.
  'vehicles.list': {
    sql: `SELECT v.Key AS key, v.ModelYear AS year, mk.Name AS make, md.Name AS model, md.VehicleType AS type, v.Trim AS trim, v.Nickname AS nickname,
        v.FuelType AS fuel, v.LicensePlate AS plate, v.Color AS color, v.Status AS status,
        nullif(max(coalesce(v.PurchaseMileage, 0),
          coalesce((SELECT max(Odometer) FROM OdometerReadings r WHERE r.VehicleID = v.ID AND r.TrashedAt IS NULL), 0),
          coalesce((SELECT max(Odometer) FROM ServiceRecords r WHERE r.VehicleID = v.ID AND r.TrashedAt IS NULL), 0),
          coalesce((SELECT max(Odometer) FROM FuelLogs r WHERE r.VehicleID = v.ID AND r.TrashedAt IS NULL), 0)), 0) AS mileage,
        (SELECT ReadingDate || ' ' || Odometer FROM OdometerReadings r WHERE r.VehicleID = v.ID AND r.TrashedAt IS NULL ORDER BY ReadingDate, Odometer LIMIT 1) AS firstReading,
        (SELECT ReadingDate || ' ' || Odometer FROM OdometerReadings r WHERE r.VehicleID = v.ID AND r.TrashedAt IS NULL ORDER BY ReadingDate DESC, Odometer DESC LIMIT 1) AS lastReading,
        (SELECT Key FROM VehicleRegistrations g WHERE g.VehicleID = v.ID AND g.TrashedAt IS NULL AND g.RegistrationType = 'Registration' ORDER BY ExpirationDate DESC LIMIT 1) AS regKey,
        (SELECT ExpirationDate FROM VehicleRegistrations g WHERE g.VehicleID = v.ID AND g.TrashedAt IS NULL AND g.RegistrationType = 'Registration' ORDER BY ExpirationDate DESC LIMIT 1) AS regExpires,
        (SELECT DocumentURL FROM VehicleRegistrations g WHERE g.VehicleID = v.ID AND g.TrashedAt IS NULL AND g.RegistrationType = 'Registration' ORDER BY ExpirationDate DESC LIMIT 1) AS regUrl
      FROM Vehicles v LEFT JOIN VehicleModels md ON md.ID = v.VehicleModelID LEFT JOIN VehicleMakes mk ON mk.ID = md.VehicleMakeID
      WHERE v.TrashedAt IS NULL ORDER BY v.Status <> 'Active', v.CreatedAt`,
    tables: ['Vehicles', 'VehicleModels', 'VehicleMakes', 'OdometerReadings', 'ServiceRecords', 'FuelLogs', 'VehicleRegistrations'],
    bind: () => [],
    shape: 'rows',
  },
  'vehicles.reminders': {
    sql: `SELECT s.Key AS key, v.Key AS vehicleKey, s.ServiceType AS type, s.IntervalMiles AS miles, s.IntervalMonths AS months, s.LastDoneDate AS lastDate, s.LastDoneOdometer AS lastOdometer
      FROM ServiceReminders s JOIN Vehicles v ON v.ID = s.VehicleID WHERE s.TrashedAt IS NULL AND s.IsActive = 1 AND v.TrashedAt IS NULL ORDER BY s.ServiceType`,
    tables: ['ServiceReminders', 'Vehicles'],
    bind: () => [],
    shape: 'rows',
  },
  'vehicles.service': {
    sql: `SELECT s.Key AS key, v.Key AS vehicleKey, s.ServiceDate AS date, s.Odometer AS odometer, s.ServiceType AS type, s.Description AS about, s.Cost AS cost
      FROM ServiceRecords s JOIN Vehicles v ON v.ID = s.VehicleID WHERE s.TrashedAt IS NULL AND v.TrashedAt IS NULL ORDER BY s.ServiceDate DESC, s.CreatedAt DESC LIMIT 500`,
    tables: ['ServiceRecords', 'Vehicles'],
    bind: () => [],
    shape: 'rows',
  },
  'vehicles.fuel': {
    sql: `SELECT f.Key AS key, v.Key AS vehicleKey, f.FilledAt AS at, f.Odometer AS odometer, coalesce(f.Gallons, f.EnergyKWh) AS units, f.EnergyKWh IS NOT NULL AND f.Gallons IS NULL AS kwh,
        f.TotalCost AS total, f.IsFullTank AS full
      FROM FuelLogs f JOIN Vehicles v ON v.ID = f.VehicleID WHERE f.TrashedAt IS NULL AND v.TrashedAt IS NULL ORDER BY f.FilledAt DESC LIMIT 1000`,
    tables: ['FuelLogs', 'Vehicles'],
    bind: () => [],
    shape: 'rows',
  },
  'vehicles.names': {
    sql: `SELECT md.Key AS key, mk.Name AS make, md.Name AS model, md.VehicleType AS type FROM VehicleModels md JOIN VehicleMakes mk ON mk.ID = md.VehicleMakeID
      WHERE md.TrashedAt IS NULL ORDER BY mk.Name, md.Name`,
    tables: ['VehicleModels', 'VehicleMakes'],
    bind: () => [],
    shape: 'rows',
  },
  // Pets (redesign): your pets with their next vaccine due (from each vaccine's latest dose)
  // and next visit; their vaccines, the latest dose of each first; their visits.
  'pets.list': {
    sql: `SELECT p.Key AS key, p.Name, p.Species, p.Breed, p.Sex, p.IsSpayedNeutered, p.Birthdate, p.DeathDate, p.MicrochipID, p.Notes,
        (SELECT min(v.NextDueDate) FROM Vaccinations v WHERE v.PetID = p.ID AND v.TrashedAt IS NULL AND v.NextDueDate IS NOT NULL
          AND v.DateGiven = (SELECT max(w.DateGiven) FROM Vaccinations w WHERE w.PetID = v.PetID AND lower(w.VaccineName) = lower(v.VaccineName) AND w.TrashedAt IS NULL)) AS NextVaccineDue,
        (SELECT min(a.ScheduledAt) FROM Appointments a WHERE a.PetID = p.ID AND a.TrashedAt IS NULL AND a.Status IN ('Scheduled', 'Rescheduled')
          AND a.ScheduledAt >= CAST(unixepoch('subsec') * 1000 AS INTEGER) - 86400000) AS NextVisitAt
      FROM Pets p WHERE p.TrashedAt IS NULL ORDER BY p.DeathDate IS NOT NULL, p.Name COLLATE NOCASE`,
    tables: ['Pets', 'Vaccinations', 'Appointments'],
    bind: () => [],
    shape: 'rows',
  },
  // Every row Reproductive health keeps, the Trash's too: what its Erase deletes for good.
  'privacy.reproductive': {
    sql: `SELECT 'CycleLog' AS tbl, Key AS key FROM CycleLog
      UNION ALL SELECT 'PersonMedications', Key FROM PersonMedications WHERE RowTab LIKE 'health.reproductive.%'
      UNION ALL SELECT 'Appointments', Key FROM Appointments WHERE RowTab LIKE 'health.reproductive.%'`,
    tables: ['CycleLog', 'PersonMedications', 'Appointments'],
    bind: () => [],
    shape: 'rows',
  },
  'pets.names': {
    sql: 'SELECT Key AS key, Name AS name FROM Pets WHERE TrashedAt IS NULL ORDER BY DeathDate IS NOT NULL, Name COLLATE NOCASE',
    tables: ['Pets'],
    bind: () => [],
    shape: 'rows',
  },
  'pets.vaccines': {
    sql: `SELECT v.Key AS key, p.Key AS PetID, p.Name AS PetName, v.VaccineName, v.DoseNumber, v.DateGiven, v.NextDueDate, v.LotNumber,
        v.DateGiven = (SELECT max(w.DateGiven) FROM Vaccinations w WHERE w.PetID = v.PetID AND lower(w.VaccineName) = lower(v.VaccineName) AND w.TrashedAt IS NULL) AS IsLatest
      FROM Vaccinations v JOIN Pets p ON p.ID = v.PetID
      WHERE v.TrashedAt IS NULL AND p.TrashedAt IS NULL AND p.DeathDate IS NULL
      ORDER BY IsLatest DESC, v.NextDueDate IS NULL, v.NextDueDate, v.DateGiven DESC LIMIT 1000`,
    tables: ['Vaccinations', 'Pets'],
    bind: () => [],
    shape: 'rows',
  },
  'pets.visits': {
    sql: `SELECT a.Key AS key, p.Key AS PetID, p.Name AS PetName, a.AppointmentType, a.Status, a.ScheduledAt, a.DurationMinutes, a.Reason, a.Notes
      FROM Appointments a JOIN Pets p ON p.ID = a.PetID
      WHERE a.TrashedAt IS NULL AND p.TrashedAt IS NULL ORDER BY a.ScheduledAt DESC LIMIT 1000`,
    tables: ['Appointments', 'Pets'],
    bind: () => [],
    shape: 'rows',
  },
  // Collections (redesign): items with their collection's name; collections with their counts.
  'collections.items': {
    sql: `SELECT i.Key AS key, c.Key AS CollectionID, c.Name AS CollectionName, i.Name, i.Category, i.Year, i.Edition, i.Identifier, i.Condition, i.Grade, i.GradingCompany,
        i.Quantity, i.StorageLocation, i.Status, i.PhotoURL, i.Notes
      FROM CollectibleItems i LEFT JOIN Collections c ON c.ID = i.CollectionID AND c.TrashedAt IS NULL
      WHERE i.TrashedAt IS NULL ORDER BY c.Name COLLATE NOCASE, i.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['CollectibleItems', 'Collections'],
    bind: () => [],
    shape: 'rows',
  },
  'collections.list': {
    sql: `SELECT c.Key AS key, c.Name, c.CollectionType, c.Description,
        (SELECT coalesce(sum(i.Quantity), 0) FROM CollectibleItems i WHERE i.CollectionID = c.ID AND i.TrashedAt IS NULL AND i.Status IN ('Keeping', 'For Sale', 'Listed')) AS Items
      FROM Collections c WHERE c.TrashedAt IS NULL ORDER BY c.Name COLLATE NOCASE`,
    tables: ['Collections', 'CollectibleItems'],
    bind: () => [],
    shape: 'rows',
  },
  'collections.names': {
    sql: 'SELECT Key AS key, Name AS name FROM Collections WHERE TrashedAt IS NULL ORDER BY Name COLLATE NOCASE',
    tables: ['Collections'],
    bind: () => [],
    shape: 'rows',
  },
  // Garden (redesign): plants with their species, garden and next care; care by due date; what
  // was done; species and gardens with how many plants each.
  'garden.plants': {
    sql: `SELECT p.Key AS key, g.Key AS GardenID, g.Name AS GardenName, s.Key AS PlantSpeciesID, s.CommonName, s.PlantType, s.IsToxicToPets, s.DaysToMaturity,
        p.Variety, p.Quantity, p.StartMethod, p.PlantedDate, p.ExpectedHarvestDate, p.Status, p.Nickname,
        (SELECT min(c.NextDueDate) FROM PlantCareSchedules c WHERE c.PlantingID = p.ID AND c.TrashedAt IS NULL) AS NextCareDate
      FROM Plantings p JOIN Gardens g ON g.ID = p.GardenID JOIN PlantSpecies s ON s.ID = p.PlantSpeciesID
      WHERE p.TrashedAt IS NULL AND g.TrashedAt IS NULL AND s.TrashedAt IS NULL
      ORDER BY p.Status IN ('Done', 'Died'), g.Name COLLATE NOCASE, coalesce(p.Nickname, s.CommonName) COLLATE NOCASE LIMIT 5000`,
    tables: ['Plantings', 'Gardens', 'PlantSpecies', 'PlantCareSchedules'],
    bind: () => [],
    shape: 'rows',
  },
  'garden.plantNames': {
    sql: `SELECT p.Key AS key, coalesce(p.Nickname || ' (' || s.CommonName || ')', s.CommonName || coalesce(', ' || p.Variety, '')) || ', ' || g.Name AS name
      FROM Plantings p JOIN Gardens g ON g.ID = p.GardenID JOIN PlantSpecies s ON s.ID = p.PlantSpeciesID
      WHERE p.TrashedAt IS NULL AND g.TrashedAt IS NULL AND s.TrashedAt IS NULL AND p.Status NOT IN ('Done', 'Died') ORDER BY name COLLATE NOCASE`,
    tables: ['Plantings', 'Gardens', 'PlantSpecies'],
    bind: () => [],
    shape: 'rows',
  },
  'garden.care': {
    sql: `SELECT c.Key AS key, p.Key AS PlantingID, coalesce(p.Nickname, s.CommonName || coalesce(', ' || p.Variety, '')) AS PlantName, g.Name AS GardenName,
        c.CareType, c.IntervalDays, c.NextDueDate,
        (SELECT max(l.DoneAt) FROM PlantCareLogs l WHERE l.PlantingID = p.ID AND l.CareType = c.CareType AND l.TrashedAt IS NULL) AS LastDoneAt
      FROM PlantCareSchedules c JOIN Plantings p ON p.ID = c.PlantingID JOIN Gardens g ON g.ID = p.GardenID JOIN PlantSpecies s ON s.ID = p.PlantSpeciesID
      WHERE c.TrashedAt IS NULL AND p.TrashedAt IS NULL AND g.TrashedAt IS NULL AND s.TrashedAt IS NULL AND p.Status NOT IN ('Done', 'Died')
      ORDER BY c.NextDueDate IS NULL, c.NextDueDate, PlantName COLLATE NOCASE LIMIT 5000`,
    tables: ['PlantCareSchedules', 'PlantCareLogs', 'Plantings', 'Gardens', 'PlantSpecies'],
    bind: () => [],
    shape: 'rows',
  },
  'garden.log': {
    sql: `SELECT l.Key AS key, p.Key AS PlantingID, coalesce(p.Nickname, s.CommonName || coalesce(', ' || p.Variety, '')) AS PlantName, l.CareType, l.DoneAt, l.Notes, l.PhotoURL
      FROM PlantCareLogs l JOIN Plantings p ON p.ID = l.PlantingID JOIN PlantSpecies s ON s.ID = p.PlantSpeciesID
      WHERE l.TrashedAt IS NULL AND p.TrashedAt IS NULL ORDER BY l.DoneAt DESC LIMIT 1000`,
    tables: ['PlantCareLogs', 'Plantings', 'PlantSpecies'],
    bind: () => [],
    shape: 'rows',
  },
  'garden.species': {
    sql: `SELECT s.Key AS key, s.CommonName, s.ScientificName, s.PlantType, s.Sunlight, s.WaterNeeds, s.HardinessZones, s.DaysToMaturity, s.IsPerennial, s.IsToxicToPets, s.Notes,
        (SELECT count(*) FROM Plantings p WHERE p.PlantSpeciesID = s.ID AND p.TrashedAt IS NULL AND p.Status NOT IN ('Done', 'Died')) AS Growing
      FROM PlantSpecies s WHERE s.TrashedAt IS NULL ORDER BY s.CommonName COLLATE NOCASE`,
    tables: ['PlantSpecies', 'Plantings'],
    bind: () => [],
    shape: 'rows',
  },
  'garden.speciesNames': {
    sql: 'SELECT Key AS key, CommonName AS name FROM PlantSpecies WHERE TrashedAt IS NULL ORDER BY CommonName COLLATE NOCASE',
    tables: ['PlantSpecies'],
    bind: () => [],
    shape: 'rows',
  },
  'garden.gardens': {
    sql: `SELECT g.Key AS key, g.Name, g.GardenType, g.HardinessZone, g.Notes,
        (SELECT count(*) FROM Plantings p WHERE p.GardenID = g.ID AND p.TrashedAt IS NULL AND p.Status NOT IN ('Done', 'Died')) AS Growing
      FROM Gardens g WHERE g.TrashedAt IS NULL ORDER BY g.Name COLLATE NOCASE`,
    tables: ['Gardens', 'Plantings'],
    bind: () => [],
    shape: 'rows',
  },
  'garden.gardenNames': {
    sql: 'SELECT Key AS key, Name AS name FROM Gardens WHERE TrashedAt IS NULL ORDER BY Name COLLATE NOCASE',
    tables: ['Gardens'],
    bind: () => [],
    shape: 'rows',
  },
  // Medical (redesign): your own medicines (with when you last took each), conditions,
  // appointments and measurements: rows with no PersonID and no PetID. A blood pressure reading's
  // diastolic row (<key>:dia) comes with its systolic one.
  'medical.medicines': {
    sql: `SELECT pm.Key AS key, m.Key AS MedicationID, m.Name AS MedicineName, m.GenericName, m.MedicationType, m.Strength,
        pm.Dosage, pm.Frequency, pm.Instructions, pm.StartDate, pm.EndDate, pm.RefillsRemaining, pm.Status, pm.LastFilledDate, pm.DaysSupply, pm.NextRefillDate,
        (SELECT max(d.TakenAt) FROM MedicationDoses d WHERE d.PersonMedicationID = pm.ID AND d.Status = 'Taken' AND d.TrashedAt IS NULL) AS LastTakenAt,
        dr.Key AS PrescribedByDoctorID, dp.Name AS PrescriberName, ph.Key AS PharmacyEstablishmentID, ph.Name AS PharmacyName, ph.Phone AS PharmacyPhone
      FROM PersonMedications pm JOIN Medications m ON m.ID = pm.MedicationID
        LEFT JOIN Doctors dr ON dr.ID = pm.PrescribedByDoctorID AND dr.TrashedAt IS NULL LEFT JOIN People dp ON dp.ID = dr.PersonID
        LEFT JOIN Establishments ph ON ph.ID = pm.PharmacyEstablishmentID AND ph.TrashedAt IS NULL
      WHERE pm.TrashedAt IS NULL AND m.TrashedAt IS NULL AND pm.PersonID IS NULL AND pm.PetID IS NULL
      ORDER BY pm.Status = 'Stopped', m.Name COLLATE NOCASE LIMIT 1000`,
    tables: ['PersonMedications', 'Medications', 'MedicationDoses', 'Doctors', 'People', 'Establishments'],
    bind: () => [],
    shape: 'rows',
  },
  'medical.medicineNames': {
    sql: 'SELECT Key AS key, Name AS name FROM Medications WHERE TrashedAt IS NULL ORDER BY Name COLLATE NOCASE',
    tables: ['Medications'],
    bind: () => [],
    shape: 'rows',
  },
  'medical.conditions': {
    sql: `SELECT c.Key AS key, c.Name, c.ConditionType, c.Status, c.Severity, c.Reaction, c.DiagnosedDate, c.ResolvedDate, c.Notes,
        dr.Key AS DiagnosedByDoctorID, dp.Name AS DiagnosedByName
      FROM MedicalConditions c LEFT JOIN Doctors dr ON dr.ID = c.DiagnosedByDoctorID AND dr.TrashedAt IS NULL LEFT JOIN People dp ON dp.ID = dr.PersonID
      WHERE c.TrashedAt IS NULL AND c.PersonID IS NULL AND c.PetID IS NULL
      ORDER BY c.Status = 'Resolved', c.ConditionType <> 'Allergy', c.Name COLLATE NOCASE LIMIT 1000`,
    tables: ['MedicalConditions', 'Doctors', 'People'],
    bind: () => [],
    shape: 'rows',
  },
  'medical.appointments': {
    sql: `SELECT a.Key AS key, a.AppointmentType, a.Status, a.ScheduledAt, a.DurationMinutes, a.Reason, a.Notes,
        dr.Key AS DoctorID, dp.Name AS DoctorName, e.Key AS EstablishmentID, e.Name AS PlaceName, e.AddressText AS PlaceAddress, e.Phone AS PlacePhone,
        ip.Key AS InsurancePolicyID, coalesce(ip.Name, io.Name) AS PolicyName
      FROM Appointments a LEFT JOIN Doctors dr ON dr.ID = a.DoctorID AND dr.TrashedAt IS NULL LEFT JOIN People dp ON dp.ID = dr.PersonID
        LEFT JOIN Establishments e ON e.ID = a.EstablishmentID AND e.TrashedAt IS NULL
        LEFT JOIN InsurancePolicies ip ON ip.ID = a.InsurancePolicyID AND ip.TrashedAt IS NULL LEFT JOIN Organizations io ON io.ID = ip.ProviderOrganizationID
      WHERE a.TrashedAt IS NULL AND a.PersonID IS NULL AND a.PetID IS NULL ORDER BY a.ScheduledAt DESC LIMIT 1000`,
    tables: ['Appointments', 'Doctors', 'People', 'Establishments', 'InsurancePolicies', 'Organizations'],
    bind: () => [],
    shape: 'rows',
  },
  // Doctors and places of care (Round 2): who looks after you and where, each with the visits,
  // medicines and diagnoses tied to them. A doctor's phone is their person's; a place's is its own.
  'medical.doctors': {
    sql: `SELECT d.Key AS key, p.Key AS PersonID, p.Name AS PersonName, p.Note, d.Specialty, d.NPI, d.AcceptingNewPatients,
        e.Key AS EstablishmentID, e.Name AS PlaceName, e.AddressText AS PlaceAddress, coalesce(ph.Phone, e.Phone) AS Phone, ph.Phone AS OwnPhone,
        (SELECT min(a.ScheduledAt) FROM Appointments a WHERE a.DoctorID = d.ID AND a.TrashedAt IS NULL AND a.Status IN ('Scheduled', 'Rescheduled') AND a.ScheduledAt >= CAST(unixepoch('subsec') * 1000 AS INTEGER)) AS NextVisit,
        (SELECT max(a.ScheduledAt) FROM Appointments a WHERE a.DoctorID = d.ID AND a.TrashedAt IS NULL AND a.Status = 'Completed') AS LastVisit,
        (SELECT count(*) FROM PersonMedications m WHERE m.PrescribedByDoctorID = d.ID AND m.TrashedAt IS NULL AND m.Status = 'Active') AS Medicines,
        (SELECT count(*) FROM MedicalConditions c WHERE c.DiagnosedByDoctorID = d.ID AND c.TrashedAt IS NULL AND c.Status <> 'Resolved') AS Conditions
      FROM Doctors d JOIN People p ON p.ID = d.PersonID
        LEFT JOIN Establishments e ON e.ID = d.EstablishmentID AND e.TrashedAt IS NULL
        LEFT JOIN PersonPhones ph ON ph.Key = p.Key || '>phone' AND ph.TrashedAt IS NULL
      WHERE d.TrashedAt IS NULL AND p.TrashedAt IS NULL ORDER BY d.Specialty <> 'Primary Care', p.Name COLLATE NOCASE LIMIT 1000`,
    tables: ['Doctors', 'People', 'Establishments', 'PersonPhones', 'Appointments', 'PersonMedications', 'MedicalConditions'],
    bind: () => [],
    shape: 'rows',
  },
  'medical.places': {
    sql: `SELECT f.Key AS key, e.Key AS EstablishmentID, e.Name, f.FacilityType, e.AddressText, e.Phone, e.WebsiteURL, f.AcceptsWalkIns, f.HasEmergencyServices,
        (SELECT group_concat(p.Name, ', ') FROM Doctors d JOIN People p ON p.ID = d.PersonID WHERE d.EstablishmentID = e.ID AND d.TrashedAt IS NULL) AS DoctorNames,
        (SELECT min(a.ScheduledAt) FROM Appointments a WHERE a.EstablishmentID = e.ID AND a.TrashedAt IS NULL AND a.Status IN ('Scheduled', 'Rescheduled') AND a.ScheduledAt >= CAST(unixepoch('subsec') * 1000 AS INTEGER)) AS NextVisit,
        (SELECT count(*) FROM PersonMedications m WHERE m.PharmacyEstablishmentID = e.ID AND m.TrashedAt IS NULL AND m.Status = 'Active') AS Medicines
      FROM MedicalFacilities f JOIN Establishments e ON e.ID = f.EstablishmentID
      WHERE f.TrashedAt IS NULL AND e.TrashedAt IS NULL ORDER BY e.Name COLLATE NOCASE LIMIT 1000`,
    tables: ['MedicalFacilities', 'Establishments', 'Doctors', 'People', 'Appointments', 'PersonMedications'],
    bind: () => [],
    shape: 'rows',
  },
  'medical.doctorNames': {
    sql: `SELECT d.Key AS key, p.Name AS name, e.Key AS office FROM Doctors d JOIN People p ON p.ID = d.PersonID
        LEFT JOIN Establishments e ON e.ID = d.EstablishmentID AND e.TrashedAt IS NULL
      WHERE d.TrashedAt IS NULL AND p.TrashedAt IS NULL ORDER BY p.Name COLLATE NOCASE`,
    tables: ['Doctors', 'People', 'Establishments'],
    bind: () => [],
    shape: 'rows',
  },
  'medical.placeNames': {
    sql: `SELECT e.Key AS key, e.Name AS name FROM MedicalFacilities f JOIN Establishments e ON e.ID = f.EstablishmentID
      WHERE f.TrashedAt IS NULL AND e.TrashedAt IS NULL ORDER BY e.Name COLLATE NOCASE`,
    tables: ['MedicalFacilities', 'Establishments'],
    bind: () => [],
    shape: 'rows',
  },
  'medical.pharmacyNames': {
    sql: `SELECT e.Key AS key, e.Name AS name FROM MedicalFacilities f JOIN Establishments e ON e.ID = f.EstablishmentID
      WHERE f.FacilityType = 'Pharmacy' AND f.TrashedAt IS NULL AND e.TrashedAt IS NULL ORDER BY e.Name COLLATE NOCASE`,
    tables: ['MedicalFacilities', 'Establishments'],
    bind: () => [],
    shape: 'rows',
  },
  'medical.measurements': {
    sql: `SELECT m.Key AS key, m.MeasurementType, m.Name, m.Value, m.Unit, m.ReferenceLow, m.ReferenceHigh, m.MeasuredAt, m.Notes, d.Value AS Diastolic
      FROM HealthMeasurements m LEFT JOIN HealthMeasurements d ON d.Key = m.Key || ':dia' AND d.TrashedAt IS NULL
      WHERE m.TrashedAt IS NULL AND m.PersonID IS NULL AND m.PetID IS NULL AND NOT (m.MeasurementType = 'Blood Pressure Diastolic' AND m.Key GLOB '*:dia')
      ORDER BY m.MeasuredAt DESC LIMIT 2000`,
    tables: ['HealthMeasurements'],
    bind: () => [],
    shape: 'rows',
  },
  // Fitness (redesign): your workouts and nights of sleep, newest first.
  'fitness.workouts': {
    sql: `SELECT Key AS key, Name, WorkoutType, StartedAt, DurationMinutes, DistanceMiles, CaloriesBurned, AvgHeartRate, Notes
      FROM Workouts WHERE TrashedAt IS NULL AND PersonID IS NULL ORDER BY StartedAt DESC LIMIT 2000`,
    tables: ['Workouts'],
    bind: () => [],
    shape: 'rows',
  },
  'fitness.sleep': {
    sql: `SELECT Key AS key, SleepStart, SleepEnd, Quality, Notes FROM SleepLog WHERE TrashedAt IS NULL AND PersonID IS NULL ORDER BY SleepEnd DESC LIMIT 2000`,
    tables: ['SleepLog'],
    bind: () => [],
    shape: 'rows',
  },
  // Recipes, Groceries and Meals (redesign). A recipe's ingredients come as its lines of text.
  'recipes.list': {
    sql: `SELECT r.Key AS key, r.Name, r.Description, r.MealType, r.Servings, r.PrepMinutes, r.CookMinutes, r.Instructions, r.SourceURL,
        (SELECT c.Key FROM Cuisines c WHERE c.ID = r.CuisineID) AS CuisineID, (SELECT c.Name FROM Cuisines c WHERE c.ID = r.CuisineID) AS CuisineName,
        (SELECT group_concat(Name, char(10)) FROM (SELECT Name FROM RecipeIngredients i WHERE i.RecipeID = r.ID AND i.TrashedAt IS NULL ORDER BY i.SortOrder)) AS Ingredients,
        (SELECT count(*) FROM RecipeIngredients i WHERE i.RecipeID = r.ID) AS IngredientRows,
        (SELECT count(*) FROM FoodLog f WHERE f.RecipeID = r.ID AND f.TrashedAt IS NULL) AS Made,
        (SELECT max(f.EatenAt) FROM FoodLog f WHERE f.RecipeID = r.ID AND f.TrashedAt IS NULL) AS LastMadeAt
      FROM Recipes r WHERE r.TrashedAt IS NULL ORDER BY r.Name COLLATE NOCASE LIMIT 2000`,
    tables: ['Recipes', 'RecipeIngredients', 'FoodLog', 'Cuisines'],
    bind: () => [],
    shape: 'rows',
  },
  'recipes.names': {
    sql: 'SELECT Key AS key, Name AS name FROM Recipes WHERE TrashedAt IS NULL ORDER BY Name COLLATE NOCASE',
    tables: ['Recipes'],
    bind: () => [],
    shape: 'rows',
  },
  'recipes.plan': {
    sql: `SELECT pm.Key AS key, r.Key AS RecipeID, r.Name AS RecipeName, pm.MealDate, pm.MealType, pm.Name, pm.Servings, pm.Notes,
        (SELECT group_concat(Name, char(10)) FROM (SELECT Name FROM RecipeIngredients i WHERE i.RecipeID = r.ID AND i.TrashedAt IS NULL ORDER BY i.SortOrder)) AS Ingredients,
        (SELECT count(*) FROM FoodLog f WHERE f.Key = pm.Key || '@ate' AND f.TrashedAt IS NULL) AS Eaten
      FROM PlannedMeals pm LEFT JOIN Recipes r ON r.ID = pm.RecipeID AND r.TrashedAt IS NULL
      WHERE pm.TrashedAt IS NULL ORDER BY pm.MealDate DESC, CASE pm.MealType WHEN 'Breakfast' THEN 1 WHEN 'Lunch' THEN 2 WHEN 'Dinner' THEN 3 ELSE 4 END LIMIT 500`,
    tables: ['PlannedMeals', 'Recipes', 'RecipeIngredients', 'FoodLog'],
    bind: () => [],
    shape: 'rows',
  },
  'pantry.list': {
    sql: `SELECT i.Key AS key, i.Name, i.Quantity, i.Unit, i.Aisle, i.IsChecked, i.SortOrder, i.CreatedAt,
        f.Key AS FoodID, f.UPC, f.Description AS FoodFacts, f.ServingDescription AS Size
      FROM ShoppingListItems i JOIN ShoppingLists l ON l.ID = i.ShoppingListID LEFT JOIN Foods f ON f.ID = i.FoodID AND f.TrashedAt IS NULL
      WHERE i.TrashedAt IS NULL AND l.Key = 'shopping:list' ORDER BY i.IsChecked, i.Aisle IS NULL, i.Aisle COLLATE NOCASE, i.Name COLLATE NOCASE LIMIT 2000`,
    tables: ['ShoppingListItems', 'ShoppingLists', 'Foods'],
    bind: () => [],
    shape: 'rows',
  },
  // Restaurants (Food, Round 2): each restaurant with its cuisine and visits (Reviews about it),
  // each visit with its restaurant, and each cuisine with its restaurants and recipes.
  'restaurants.places': {
    sql: `SELECT e.Key AS key, e.Name, e.AddressText, e.Phone, e.WebsiteURL, e.PlaceKey,
        (SELECT c.Name FROM EstablishmentCuisines x JOIN Cuisines c ON c.ID = x.CuisineID WHERE x.EstablishmentID = e.ID AND x.TrashedAt IS NULL ORDER BY x.ID LIMIT 1) AS Cuisine,
        (SELECT c.Key FROM EstablishmentCuisines x JOIN Cuisines c ON c.ID = x.CuisineID WHERE x.EstablishmentID = e.ID AND x.TrashedAt IS NULL ORDER BY x.ID LIMIT 1) AS CuisineKey,
        (SELECT count(*) FROM Reviews v WHERE v.EntityType = 'Establishments' AND v.EntityKey = e.Key AND v.TrashedAt IS NULL) AS Visits,
        (SELECT max(v.ReviewedAt) FROM Reviews v WHERE v.EntityType = 'Establishments' AND v.EntityKey = e.Key AND v.TrashedAt IS NULL) AS LastVisit,
        (SELECT round(avg(v.Rating), 1) FROM Reviews v WHERE v.EntityType = 'Establishments' AND v.EntityKey = e.Key AND v.TrashedAt IS NULL) AS Stars,
        (SELECT v.Title FROM Reviews v WHERE v.EntityType = 'Establishments' AND v.EntityKey = e.Key AND v.TrashedAt IS NULL AND v.Title IS NOT NULL ORDER BY v.ReviewedAt DESC LIMIT 1) AS LastHad
      FROM Establishments e WHERE e.TrashedAt IS NULL AND e.EstablishmentType = 'Restaurant' ORDER BY e.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Establishments', 'EstablishmentCuisines', 'Cuisines', 'Reviews'],
    bind: () => [],
    shape: 'rows',
  },
  'restaurants.names': {
    sql: `SELECT Key AS key, Name AS name FROM Establishments WHERE TrashedAt IS NULL AND EstablishmentType = 'Restaurant' ORDER BY Name COLLATE NOCASE`,
    tables: ['Establishments'],
    bind: () => [],
    shape: 'rows',
  },
  'restaurants.visits': {
    sql: `SELECT v.Key AS key, v.EntityKey AS Restaurant, e.Name AS PlaceName, v.Rating, v.Title, v.Body, v.ReviewedAt,
        (SELECT c.Name FROM EstablishmentCuisines x JOIN Cuisines c ON c.ID = x.CuisineID WHERE x.EstablishmentID = e.ID AND x.TrashedAt IS NULL ORDER BY x.ID LIMIT 1) AS Cuisine
      FROM Reviews v JOIN Establishments e ON e.Key = v.EntityKey
      WHERE v.TrashedAt IS NULL AND v.EntityType = 'Establishments' AND e.EstablishmentType = 'Restaurant' ORDER BY v.ReviewedAt DESC LIMIT 5000`,
    tables: ['Reviews', 'Establishments', 'EstablishmentCuisines', 'Cuisines'],
    bind: () => [],
    shape: 'rows',
  },
  'restaurants.cuisines': {
    sql: `SELECT c.Key AS key, c.Name AS name,
        (SELECT count(*) FROM EstablishmentCuisines x JOIN Establishments e ON e.ID = x.EstablishmentID WHERE x.CuisineID = c.ID AND x.TrashedAt IS NULL AND e.TrashedAt IS NULL) AS Places,
        (SELECT count(*) FROM Recipes r WHERE r.CuisineID = c.ID AND r.TrashedAt IS NULL) AS Recipes,
        (SELECT group_concat(r.Name, ', ') FROM (SELECT r.Name FROM Recipes r WHERE r.CuisineID = c.ID AND r.TrashedAt IS NULL ORDER BY r.Name LIMIT 4) r) AS RecipeNames,
        (SELECT count(*) FROM Reviews v JOIN Establishments e ON e.Key = v.EntityKey JOIN EstablishmentCuisines x ON x.EstablishmentID = e.ID AND x.CuisineID = c.ID AND x.TrashedAt IS NULL
          WHERE v.EntityType = 'Establishments' AND v.TrashedAt IS NULL) AS Visits
      FROM Cuisines c WHERE c.TrashedAt IS NULL ORDER BY c.Name COLLATE NOCASE`,
    tables: ['Cuisines', 'EstablishmentCuisines', 'Establishments', 'Recipes', 'Reviews'],
    bind: () => [],
    shape: 'rows',
  },
  // Goals (Planning, Round 2): each goal with how far along it is: its projects' tasks done (as
  // goals.list counts them), or what it measures in other modules since it started: books
  // finished, workouts and their miles, days written in the journal, courses completed, and
  // restaurants visited for the first time.
  'goals.records': {
    sql: `WITH linked AS (
        SELECT pg.GoalID AS gid, p.ID AS pid FROM ProjectGoals pg JOIN Projects p ON p.ID = pg.ProjectID AND p.TrashedAt IS NULL WHERE pg.GoalID IS NOT NULL
      ), covered AS (
        SELECT gid, pid FROM linked
        UNION SELECT l.gid, o.ProjectID FROM linked l JOIN ProjectOptions o ON o.ParentID = l.pid JOIN Projects k ON k.ID = o.ProjectID AND k.TrashedAt IS NULL
      ), counts AS (
        SELECT c.gid, count(t.ID) AS total, coalesce(sum(t.Status IN ('Done', 'Dropped')), 0) AS done
        FROM covered c JOIN Tasks t ON t.ProjectID = c.pid AND t.TrashedAt IS NULL AND t.ParentTaskID IS NULL GROUP BY c.gid
      ), firsts AS (
        SELECT v.EntityKey AS place, min(v.ReviewedAt) AS first FROM Reviews v WHERE v.EntityType = 'Establishments' AND v.TrashedAt IS NULL GROUP BY v.EntityKey
      )
      SELECT g.Key AS key, g.Name, g.Why, g.Area, g.DueAt, g.Status, g.MeasureType, g.TargetValue, g.StartDate, g.StartsAt, g.CompletedAt, g.CreatedAt,
        coalesce(n.total, 0) AS Tasks, coalesce(n.done, 0) AS TasksDone,
        (SELECT count(*) FROM linked l WHERE l.gid = g.ID) AS Projects,
        CASE g.MeasureType
          WHEN 'Tasks' THEN coalesce(n.done, 0)
          WHEN 'Books' THEN (SELECT count(*) FROM PersonWorks pw JOIN Works w ON w.ID = pw.WorkID WHERE w.WorkType = 'Book' AND pw.PersonID IS NULL AND pw.TrashedAt IS NULL
            AND pw.Status = 'Completed' AND pw.FinishedDate IS NOT NULL AND pw.FinishedDate >= substr(coalesce(g.StartDate, '0000'), 1, length(pw.FinishedDate)))
          WHEN 'Workouts' THEN (SELECT count(*) FROM Workouts x WHERE x.PersonID IS NULL AND x.TrashedAt IS NULL AND x.StartedAt >= coalesce(g.StartsAt, 0))
          WHEN 'Miles' THEN (SELECT round(coalesce(sum(x.DistanceMiles), 0), 1) FROM Workouts x WHERE x.PersonID IS NULL AND x.TrashedAt IS NULL AND x.StartedAt >= coalesce(g.StartsAt, 0))
          WHEN 'Journal' THEN (SELECT count(DISTINCT j.EntryDate) FROM JournalEntries j WHERE j.TrashedAt IS NULL AND j.EntryDate >= coalesce(g.StartDate, '0000'))
          WHEN 'Courses' THEN (SELECT count(*) FROM PersonCourses pc WHERE pc.PersonID IS NULL AND pc.TrashedAt IS NULL AND pc.Status = 'Completed'
            AND coalesce(pc.CompletedDate, '9999') >= substr(coalesce(g.StartDate, '0000'), 1, length(coalesce(pc.CompletedDate, '9999'))))
          WHEN 'Restaurants' THEN (SELECT count(*) FROM firsts f JOIN Establishments e ON e.Key = f.place AND e.TrashedAt IS NULL WHERE f.first >= coalesce(g.StartsAt, 0))
        END AS Value
      FROM Goals g LEFT JOIN counts n ON n.gid = g.ID
      WHERE g.TrashedAt IS NULL
      ORDER BY g.Status = 'Done', g.Status = 'Paused', g.DueAt IS NULL, g.DueAt, g.Name COLLATE NOCASE LIMIT 1000`,
    tables: ['Goals', 'ProjectGoals', 'Projects', 'ProjectOptions', 'Tasks', 'PersonWorks', 'Works', 'Workouts', 'JournalEntries', 'PersonCourses', 'Reviews', 'Establishments'],
    bind: () => [],
    shape: 'rows',
  },
  'goals.areas': {
    sql: `SELECT DISTINCT Area AS key, Area AS name FROM Goals WHERE Area IS NOT NULL AND TrashedAt IS NULL ORDER BY Area COLLATE NOCASE`,
    tables: ['Goals'],
    bind: () => [],
    shape: 'rows',
  },
  // Rows a looked-up food needs (its brand, the brand's company, the food), by key, so a lookup
  // makes only the ones that aren't there yet.
  'food.known': {
    sql: `SELECT Key AS key, Name AS name FROM Foods WHERE TrashedAt IS NULL
      UNION ALL SELECT Key, Name FROM Brands WHERE TrashedAt IS NULL
      UNION ALL SELECT Key, Name FROM Organizations WHERE TrashedAt IS NULL`,
    tables: ['Foods', 'Brands', 'Organizations'],
    bind: () => [],
    shape: 'rows',
  },
  'pantry.aisles': {
    sql: `SELECT DISTINCT Aisle AS key, Aisle AS name FROM ShoppingListItems WHERE Aisle IS NOT NULL AND TrashedAt IS NULL ORDER BY Aisle COLLATE NOCASE`,
    tables: ['ShoppingListItems'],
    bind: () => [],
    shape: 'rows',
  },
  'pantry.items': {
    sql: `SELECT p.Key AS key, p.Name, p.Quantity, p.Unit, p.Location, p.PurchasedDate, p.ExpirationDate, p.LowStockThreshold,
        f.Key AS FoodID, f.UPC, f.Description AS FoodFacts, f.ServingDescription AS Size
      FROM PantryItems p LEFT JOIN Foods f ON f.ID = p.FoodID AND f.TrashedAt IS NULL
      WHERE p.TrashedAt IS NULL ORDER BY p.ExpirationDate IS NULL, p.ExpirationDate, p.Name COLLATE NOCASE LIMIT 2000`,
    tables: ['PantryItems', 'Foods'],
    bind: () => [],
    shape: 'rows',
  },
  'food.log': {
    sql: `SELECT f.Key AS key, r.Key AS RecipeID, r.Name AS RecipeName, f.Name, f.MealType, f.EatenAt, f.Servings, f.Calories, f.Notes,
        f.ProteinGrams, f.CarbGrams, f.FatGrams, f.FiberGrams, f.SugarGrams, f.SodiumMg
      FROM FoodLog f LEFT JOIN Recipes r ON r.ID = f.RecipeID AND r.TrashedAt IS NULL
      WHERE f.TrashedAt IS NULL AND f.PersonID IS NULL ORDER BY f.EatenAt DESC LIMIT 2000`,
    tables: ['FoodLog', 'Recipes'],
    bind: () => [],
    shape: 'rows',
  },
  // Budget (Finances): transactions of the last 25 months, newest first, with their account and
  // spending line; the plan's lines with what each spent by month; accounts with their balance.
  'budget.tx': {
    sql: `SELECT t.Key AS key, a.Key AS AccountID, a.Name AS AccountName, t.TransactionDate, t.Amount, t.PayeeName, l.Key AS BudgetLineID, l.Name AS LineName,
        t.Status, t.IsTaxDeductible, t.ReceiptURL, t.Notes
      FROM Transactions t JOIN Accounts a ON a.ID = t.AccountID LEFT JOIN BudgetLines l ON l.ID = t.BudgetLineID AND l.TrashedAt IS NULL
      WHERE t.TrashedAt IS NULL AND a.TrashedAt IS NULL AND t.TransactionDate >= date('now', '-25 months')
      ORDER BY t.TransactionDate DESC, t.ID DESC LIMIT 20000`,
    tables: ['Transactions', 'Accounts', 'BudgetLines'],
    bind: () => [],
    shape: 'rows',
  },
  'budget.lines': {
    sql: `SELECT l.Key AS key, l.Name, l.PlannedAmount, l.RollsOver, l.AlertPercent, l.SortOrder, l.CreatedAt, a.Key AS AccountID,
        (SELECT json_group_object(m, s) FROM (SELECT substr(t.TransactionDate, 1, 7) AS m, round(sum(t.Amount), 2) AS s FROM Transactions t
          WHERE t.BudgetLineID = l.ID AND t.TrashedAt IS NULL AND t.TransactionDate >= date('now', '-13 months') GROUP BY m)) AS Months
      FROM BudgetLines l JOIN Budgets b ON b.ID = l.BudgetID LEFT JOIN Accounts a ON a.ID = l.AccountID AND a.TrashedAt IS NULL
      WHERE l.TrashedAt IS NULL AND b.Key = 'budget:monthly' ORDER BY l.SortOrder IS NULL, l.SortOrder, l.Name COLLATE NOCASE`,
    tables: ['BudgetLines', 'Budgets', 'Transactions', 'Accounts'],
    bind: () => [],
    shape: 'rows',
  },
  'budget.lineNames': {
    sql: `SELECT l.Key AS key, l.Name AS name FROM BudgetLines l JOIN Budgets b ON b.ID = l.BudgetID WHERE l.TrashedAt IS NULL AND b.Key = 'budget:monthly' ORDER BY l.Name COLLATE NOCASE`,
    tables: ['BudgetLines', 'Budgets'],
    bind: () => [],
    shape: 'rows',
  },
  'budget.accounts': {
    sql: `SELECT a.Key AS key, a.Name, a.AccountType, a.LastFour, a.OpeningBalance, a.OpeningDate, a.CreditLimit, a.InterestRate, a.IsClosed, a.ClosedDate, a.Notes,
        round(a.OpeningBalance + coalesce((SELECT sum(t.Amount) FROM Transactions t WHERE t.AccountID = a.ID AND t.TrashedAt IS NULL), 0), 2) AS Balance,
        (SELECT count(*) FROM Transactions t WHERE t.AccountID = a.ID AND t.TrashedAt IS NULL) AS TxCount,
        (SELECT max(t.TransactionDate) FROM Transactions t WHERE t.AccountID = a.ID AND t.TrashedAt IS NULL) AS LastDate
      FROM Accounts a WHERE a.TrashedAt IS NULL ORDER BY a.IsClosed, a.Name COLLATE NOCASE`,
    tables: ['Accounts', 'Transactions'],
    bind: () => [],
    shape: 'rows',
  },
  'budget.accountNames': {
    sql: 'SELECT Key AS key, Name AS name FROM Accounts WHERE TrashedAt IS NULL AND NOT IsClosed ORDER BY Name COLLATE NOCASE',
    tables: ['Accounts'],
    bind: () => [],
    shape: 'rows',
  },
  // A bank file's import: every transaction's key (in the Trash too, which an import brings back),
  // and the payee and line of each sorted one, so a payee sorted once is sorted the same way again.
  'budget.known': {
    sql: `SELECT t.Key AS key, t.PayeeName AS payee, l.Key AS line, t.TrashedAt IS NOT NULL AS trashed, t.TransactionDate AS date
      FROM Transactions t LEFT JOIN BudgetLines l ON l.ID = t.BudgetLineID AND l.TrashedAt IS NULL ORDER BY t.TransactionDate`,
    tables: ['Transactions', 'BudgetLines'],
    bind: () => [],
    shape: 'rows',
  },  // Insurance (Round 2): each policy with its provider and what it covers (people, pets, assets:
  // keys for the form, names for the card), and the visits billed to it.
  'insurance.policies': {
    sql: `SELECT p.Key AS key, o.Key AS ProviderOrganizationID, o.Name AS Provider, o.WebsiteURL AS ProviderSite, p.PolicyType, p.Name, p.LastFour, p.Status, p.Premium, p.PremiumFrequency,
        p.Deductible, p.OutOfPocketMax, p.CoverageAmount, p.StartDate, p.RenewalDate, p.EndDate, p.DocumentURL, p.Notes,
        (SELECT json_group_array(pe.Key) FROM InsuredPeople i JOIN People pe ON pe.ID = i.PersonID WHERE i.PolicyID = p.ID AND i.TrashedAt IS NULL) AS People_,
        (SELECT group_concat(pe.Name, ', ') FROM InsuredPeople i JOIN People pe ON pe.ID = i.PersonID WHERE i.PolicyID = p.ID AND i.TrashedAt IS NULL) AS PeopleNames,
        (SELECT json_group_array(x.Key) FROM InsuredPets i JOIN Pets x ON x.ID = i.PetID WHERE i.PolicyID = p.ID AND i.TrashedAt IS NULL) AS Pets_,
        (SELECT group_concat(x.Name, ', ') FROM InsuredPets i JOIN Pets x ON x.ID = i.PetID WHERE i.PolicyID = p.ID AND i.TrashedAt IS NULL) AS PetNames,
        (SELECT json_group_array(x.Key) FROM InsuredAssets i JOIN Assets x ON x.ID = i.AssetID WHERE i.PolicyID = p.ID AND i.TrashedAt IS NULL) AS Assets_,
        (SELECT group_concat(x.Name, ', ') FROM InsuredAssets i JOIN Assets x ON x.ID = i.AssetID WHERE i.PolicyID = p.ID AND i.TrashedAt IS NULL) AS AssetNames,
        (SELECT count(*) FROM Appointments a WHERE a.InsurancePolicyID = p.ID AND a.TrashedAt IS NULL) AS Visits
      FROM InsurancePolicies p JOIN Organizations o ON o.ID = p.ProviderOrganizationID
      WHERE p.TrashedAt IS NULL ORDER BY p.Status IN ('Lapsed', 'Cancelled'), p.RenewalDate IS NULL, p.RenewalDate, p.PolicyType`, // (its API's spelling)
    tables: ['InsurancePolicies', 'Organizations', 'InsuredPeople', 'People', 'InsuredPets', 'Pets', 'InsuredAssets', 'Assets', 'Appointments'],
    bind: () => [],
    shape: 'rows',
  },
  // What a policy can cover: your assets, and vehicles and homes you own that aren't assets yet
  // (their asset's key-to-be; picking one makes it: src and srcKey say from what).
  'insurance.assetPicks': {
    sql: `SELECT * FROM (
        SELECT a.Key AS key, a.Name AS name, NULL AS src, NULL AS srcKey, a.AssetType AS type FROM Assets a WHERE a.TrashedAt IS NULL AND NOT a.IsSold
        UNION ALL SELECT 'asset:' || v.Key, coalesce(v.Nickname, trim(coalesce(v.ModelYear || ' ', '') || coalesce(mk.Name || ' ', '') || coalesce(md.Name, ''))), 'Vehicles', v.Key, 'Vehicle'
          FROM Vehicles v LEFT JOIN VehicleModels md ON md.ID = v.VehicleModelID LEFT JOIN VehicleMakes mk ON mk.ID = md.VehicleMakeID
          WHERE v.TrashedAt IS NULL AND v.AssetID IS NULL AND v.Status IN ('Active', 'Stored')
        UNION ALL SELECT 'asset:' || h.Key, h.Name, 'Homes', h.Key, 'Real Estate' FROM Homes h
          WHERE h.TrashedAt IS NULL AND h.AssetID IS NULL AND h.MoveOutDate IS NULL AND coalesce(h.Ownership, 'Own') = 'Own'
      ) ORDER BY name COLLATE NOCASE`,
    tables: ['Assets', 'Vehicles', 'VehicleModels', 'VehicleMakes', 'Homes'],
    bind: () => [],
    shape: 'rows',
  },
  // The people a policy can cover: family in Contacts, and anyone a policy already covers.
  'insurance.people': {
    sql: `SELECT p.Key AS key, p.Name AS name FROM People p WHERE p.TrashedAt IS NULL AND (
        EXISTS (SELECT 1 FROM Contacts c WHERE c.PersonID = p.ID AND c.Relationship = 'Family' AND c.TrashedAt IS NULL)
        OR EXISTS (SELECT 1 FROM InsuredPeople i WHERE i.PersonID = p.ID AND i.TrashedAt IS NULL))
      ORDER BY p.Name COLLATE NOCASE`,
    tables: ['People', 'Contacts', 'InsuredPeople'],
    bind: () => [],
    shape: 'rows',
  },
  // Health, dental and vision policies, for a visit's Insurance.
  'insurance.healthNames': {
    sql: `SELECT p.Key AS key, coalesce(p.Name, o.Name || ' (' || p.PolicyType || ')') AS name FROM InsurancePolicies p JOIN Organizations o ON o.ID = p.ProviderOrganizationID
      WHERE p.TrashedAt IS NULL AND p.PolicyType IN ('Health', 'Dental', 'Vision', 'Pet') AND p.Status IN ('Active', 'Pending') ORDER BY name COLLATE NOCASE`,
    tables: ['InsurancePolicies', 'Organizations'],
    bind: () => [],
    shape: 'rows',
  },
  // What should have a policy, and the policies it has: vehicles on the road (auto), homes you
  // own (homeowners) or rent (renters), and pets (pet insurance, which is a choice, not a gap).
  'insurance.things': {
    sql: `SELECT * FROM (
        SELECT 'vehicle' AS kind, v.Key AS key, coalesce(v.Nickname, trim(coalesce(v.ModelYear || ' ', '') || coalesce(mk.Name || ' ', '') || coalesce(md.Name, ''))) AS name,
          coalesce((SELECT s.Key FROM Assets s WHERE s.ID = v.AssetID), 'asset:' || v.Key) AS asset,
          (SELECT group_concat(coalesce(p.Name, o.Name), ', ') FROM InsuredAssets i JOIN InsurancePolicies p ON p.ID = i.PolicyID JOIN Organizations o ON o.ID = p.ProviderOrganizationID
            WHERE i.AssetID = v.AssetID AND i.TrashedAt IS NULL AND p.TrashedAt IS NULL AND p.Status IN ('Active', 'Pending')) AS policies
          FROM Vehicles v LEFT JOIN VehicleModels md ON md.ID = v.VehicleModelID LEFT JOIN VehicleMakes mk ON mk.ID = md.VehicleMakeID
          WHERE v.TrashedAt IS NULL AND v.Status = 'Active'
        UNION ALL SELECT CASE WHEN coalesce(h.Ownership, 'Own') = 'Rent' THEN 'rental' ELSE 'home' END, h.Key, h.Name,
          CASE WHEN coalesce(h.Ownership, 'Own') = 'Rent' THEN NULL ELSE coalesce((SELECT s.Key FROM Assets s WHERE s.ID = h.AssetID), 'asset:' || h.Key) END,
          CASE WHEN coalesce(h.Ownership, 'Own') = 'Rent' THEN
            (SELECT group_concat(coalesce(p.Name, o.Name), ', ') FROM InsurancePolicies p JOIN Organizations o ON o.ID = p.ProviderOrganizationID
              WHERE p.TrashedAt IS NULL AND p.PolicyType = 'Renters' AND p.Status IN ('Active', 'Pending'))
          ELSE (SELECT group_concat(coalesce(p.Name, o.Name), ', ') FROM InsuredAssets i JOIN InsurancePolicies p ON p.ID = i.PolicyID JOIN Organizations o ON o.ID = p.ProviderOrganizationID
            WHERE i.AssetID = h.AssetID AND i.TrashedAt IS NULL AND p.TrashedAt IS NULL AND p.Status IN ('Active', 'Pending')) END
          FROM Homes h WHERE h.TrashedAt IS NULL AND h.MoveOutDate IS NULL AND coalesce(h.Ownership, 'Own') IN ('Own', 'Rent')
        UNION ALL SELECT 'pet', x.Key, x.Name, NULL,
          (SELECT group_concat(coalesce(p.Name, o.Name), ', ') FROM InsuredPets i JOIN InsurancePolicies p ON p.ID = i.PolicyID JOIN Organizations o ON o.ID = p.ProviderOrganizationID
            WHERE i.PetID = x.ID AND i.TrashedAt IS NULL AND p.TrashedAt IS NULL AND p.Status IN ('Active', 'Pending'))
          FROM Pets x WHERE x.TrashedAt IS NULL AND x.DeathDate IS NULL
      ) ORDER BY policies IS NOT NULL, kind, name COLLATE NOCASE`,
    tables: ['Vehicles', 'VehicleModels', 'VehicleMakes', 'Homes', 'Pets', 'InsuredAssets', 'InsuredPets', 'InsurancePolicies', 'Organizations'],
    bind: () => [],
    shape: 'rows',
  },
  // Investments and Net worth (Round 2): holdings with their account; statement balances with
  // the one before; assets with their newest value and their loan; savings goals with their
  // account's balance.
  'worth.holdings': {
    sql: `SELECT i.Key AS key, a.Key AS AccountID, a.Name AS AccountName, i.InvestmentType, i.Symbol, i.Name, i.Quantity, i.CostBasis, i.CurrentPrice, i.PriceAsOf, i.CurrencyCode,
        CASE WHEN i.CurrentPrice IS NOT NULL THEN round(i.Quantity * i.CurrentPrice, 2) END AS Value
      FROM Investments i JOIN Accounts a ON a.ID = i.AccountID WHERE i.TrashedAt IS NULL AND a.TrashedAt IS NULL AND i.Quantity > 0
      ORDER BY a.Name COLLATE NOCASE, coalesce(i.Quantity * i.CurrentPrice, i.CostBasis, 0) DESC`,
    tables: ['Investments', 'Accounts'],
    bind: () => [],
    shape: 'rows',
  },
  'worth.balances': {
    sql: `SELECT b.Key AS key, a.Key AS AccountID, a.Name AS AccountName, a.AccountType, b.BalanceDate, b.Balance, b.Source,
        (SELECT p.Balance FROM AccountBalances p WHERE p.AccountID = b.AccountID AND p.TrashedAt IS NULL AND p.BalanceDate < b.BalanceDate ORDER BY p.BalanceDate DESC LIMIT 1) AS Before
      FROM AccountBalances b JOIN Accounts a ON a.ID = b.AccountID WHERE b.TrashedAt IS NULL AND a.TrashedAt IS NULL
      ORDER BY b.BalanceDate DESC, a.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['AccountBalances', 'Accounts'],
    bind: () => [],
    shape: 'rows',
  },
  'worth.assets': {
    sql: `SELECT s.Key AS key, s.Name, s.AssetType, s.Identifier, l.Key AS LoanAccountID, l.Name AS LoanName, s.PurchaseDate, s.PurchasePrice, s.IsSold, s.SoldDate, s.SalePrice, s.Notes,
        v.Value AS Value_, v.ValuationDate AS ValueDate, v.Source AS ValueSource,
        CASE WHEN l.ID IS NOT NULL THEN round(l.OpeningBalance + coalesce((SELECT sum(t.Amount) FROM Transactions t WHERE t.AccountID = l.ID AND t.TrashedAt IS NULL), 0), 2) END AS LoanBalance,
        (SELECT json_group_array(json_object('d', x.ValuationDate, 'v', x.Value)) FROM (SELECT ValuationDate, Value FROM AssetValuations WHERE AssetID = s.ID AND TrashedAt IS NULL ORDER BY ValuationDate) x) AS History,
        (SELECT group_concat(coalesce(p.Name, o.Name), ', ') FROM InsuredAssets i JOIN InsurancePolicies p ON p.ID = i.PolicyID JOIN Organizations o ON o.ID = p.ProviderOrganizationID
          WHERE i.AssetID = s.ID AND i.TrashedAt IS NULL AND p.TrashedAt IS NULL AND p.Status IN ('Active', 'Pending')) AS InsuredBy
      FROM Assets s LEFT JOIN Accounts l ON l.ID = s.LoanAccountID AND l.TrashedAt IS NULL
      LEFT JOIN AssetValuations v ON v.ID = (SELECT ID FROM AssetValuations WHERE AssetID = s.ID AND TrashedAt IS NULL ORDER BY ValuationDate DESC, ID DESC LIMIT 1)
      WHERE s.TrashedAt IS NULL ORDER BY s.IsSold, coalesce(v.Value, s.PurchasePrice, 0) DESC`,
    tables: ['Assets', 'AssetValuations', 'Accounts', 'Transactions', 'InsuredAssets', 'InsurancePolicies', 'Organizations'],
    bind: () => [],
    shape: 'rows',
  },
  // Things in other modules that are worth something and aren't assets yet: vehicles on the
  // road, homes you own, and belongings with a price or a value.
  'worth.unlinked': {
    sql: `SELECT * FROM (
        SELECT 'Vehicles' AS src, v.Key AS key, coalesce(v.Nickname, trim(coalesce(v.ModelYear || ' ', '') || coalesce(mk.Name || ' ', '') || coalesce(md.Name, ''))) AS name, 'Vehicle' AS type,
          v.PurchaseDate AS bought, NULL AS price, NULL AS value, v.VIN AS identifier
          FROM Vehicles v LEFT JOIN VehicleModels md ON md.ID = v.VehicleModelID LEFT JOIN VehicleMakes mk ON mk.ID = md.VehicleMakeID
          WHERE v.TrashedAt IS NULL AND v.AssetID IS NULL AND v.Status IN ('Active', 'Stored')
        UNION ALL SELECT 'Homes', h.Key, h.Name, 'Real Estate', h.MoveInDate, NULL, NULL, NULL FROM Homes h
          WHERE h.TrashedAt IS NULL AND h.AssetID IS NULL AND h.MoveOutDate IS NULL AND coalesce(h.Ownership, 'Own') = 'Own'
        UNION ALL SELECT 'Belongings', b.Key, b.Name, CASE b.Category WHEN 'Electronics' THEN 'Electronics' WHEN 'Jewelry' THEN 'Jewelry' WHEN 'Furniture' THEN 'Furniture' ELSE 'Other' END,
          b.PurchaseDate, b.PurchasePrice, b.EstimatedValue, b.SerialNumber FROM Belongings b
          WHERE b.TrashedAt IS NULL AND b.AssetID IS NULL AND coalesce(b.EstimatedValue, b.PurchasePrice) >= 100
      ) ORDER BY src, name COLLATE NOCASE`,
    tables: ['Vehicles', 'VehicleModels', 'VehicleMakes', 'Homes', 'Belongings'],
    bind: () => [],
    shape: 'rows',
  },
  'worth.goals': {
    sql: `SELECT g.Key AS key, g.Name, a.Key AS AccountID, a.Name AS AccountName, g.TargetAmount, g.CurrencyCode, g.TargetDate, g.StartingAmount, g.Status, g.Notes,
        CASE WHEN a.ID IS NOT NULL THEN round(a.OpeningBalance + coalesce((SELECT sum(t.Amount) FROM Transactions t WHERE t.AccountID = a.ID AND t.TrashedAt IS NULL), 0), 2) END AS AccountBalance,
        (SELECT b.Balance FROM AccountBalances b WHERE b.AccountID = a.ID AND b.TrashedAt IS NULL ORDER BY b.BalanceDate DESC LIMIT 1) AS StatementBalance,
        (SELECT b.BalanceDate FROM AccountBalances b WHERE b.AccountID = a.ID AND b.TrashedAt IS NULL ORDER BY b.BalanceDate DESC LIMIT 1) AS StatementDate,
        (SELECT max(t.TransactionDate) FROM Transactions t WHERE t.AccountID = a.ID AND t.TrashedAt IS NULL) AS LastDate
      FROM SavingsGoals g LEFT JOIN Accounts a ON a.ID = g.AccountID AND a.TrashedAt IS NULL
      WHERE g.TrashedAt IS NULL ORDER BY g.Status <> 'Active', g.TargetDate IS NULL, g.TargetDate, g.Name COLLATE NOCASE`,
    tables: ['SavingsGoals', 'Accounts', 'Transactions', 'AccountBalances'],
    bind: () => [],
    shape: 'rows',
  },
  // Every open account with what it holds, for net worth: its balance worked out from
  // transactions, its newest statement balance, and its holdings' value.
  'worth.accounts': {
    sql: `SELECT a.Key AS key, a.Name AS name, a.AccountType AS type, a.CreditLimit AS creditLimit, a.InterestRate AS rate,
        round(a.OpeningBalance + coalesce((SELECT sum(t.Amount) FROM Transactions t WHERE t.AccountID = a.ID AND t.TrashedAt IS NULL), 0), 2) AS computed,
        (SELECT max(t.TransactionDate) FROM Transactions t WHERE t.AccountID = a.ID AND t.TrashedAt IS NULL) AS lastTx,
        (SELECT count(*) FROM Transactions t WHERE t.AccountID = a.ID AND t.TrashedAt IS NULL) AS txCount,
        (SELECT json_group_array(json_object('d', b.BalanceDate, 'v', b.Balance)) FROM (SELECT BalanceDate, Balance FROM AccountBalances WHERE AccountID = a.ID AND TrashedAt IS NULL ORDER BY BalanceDate) b) AS statements,
        (SELECT round(sum(i.Quantity * coalesce(i.CurrentPrice, i.CostBasis / nullif(i.Quantity, 0), 0)), 2) FROM Investments i WHERE i.AccountID = a.ID AND i.TrashedAt IS NULL) AS holdings,
        (SELECT max(i.PriceAsOf) FROM Investments i WHERE i.AccountID = a.ID AND i.TrashedAt IS NULL) AS pricedAt
      FROM Accounts a WHERE a.TrashedAt IS NULL AND NOT a.IsClosed ORDER BY a.Name COLLATE NOCASE`,
    tables: ['Accounts', 'Transactions', 'AccountBalances', 'Investments'],
    bind: () => [],
    shape: 'rows',
  },
  'worth.loanNames': {
    sql: `SELECT Key AS key, Name AS name FROM Accounts WHERE TrashedAt IS NULL AND NOT IsClosed AND AccountType IN ('Loan', 'Mortgage', 'Credit Card', 'Other') ORDER BY Name COLLATE NOCASE`,
    tables: ['Accounts'],
    bind: () => [],
    shape: 'rows',
  },

  // Taxes (Finances): each year's documents and returns, and the transactions marked deductible.
  'taxes.docs': {
    sql: `SELECT d.Key AS key, d.TaxYear, d.DocumentType, o.Key AS IssuerOrganizationID, o.Name AS IssuerName, d.Amount, d.ReceivedDate, d.FileURL, r.Key AS TaxReturnID
      FROM TaxDocuments d LEFT JOIN Organizations o ON o.ID = d.IssuerOrganizationID LEFT JOIN TaxReturns r ON r.ID = d.TaxReturnID AND r.TrashedAt IS NULL
      WHERE d.TrashedAt IS NULL AND d.PersonID IS NULL ORDER BY d.TaxYear DESC, d.ReceivedDate IS NOT NULL, d.DocumentType, o.Name COLLATE NOCASE LIMIT 2000`,
    tables: ['TaxDocuments', 'Organizations', 'TaxReturns'],
    bind: () => [],
    shape: 'rows',
  },
  'taxes.returns': {
    sql: `SELECT r.Key AS key, r.TaxYear, r.Jurisdiction, r.FilingStatus, r.Status, r.FiledDate, r.RefundOrAmountOwed, r.FileURL,
        (SELECT count(*) FROM TaxDocuments d WHERE d.TaxYear = r.TaxYear AND d.TrashedAt IS NULL AND d.PersonID IS NULL) AS Docs,
        (SELECT count(*) FROM TaxDocuments d WHERE d.TaxYear = r.TaxYear AND d.TrashedAt IS NULL AND d.PersonID IS NULL AND d.ReceivedDate IS NOT NULL) AS DocsIn
      FROM TaxReturns r WHERE r.TrashedAt IS NULL AND r.PersonID IS NULL ORDER BY r.TaxYear DESC, CASE r.Jurisdiction WHEN 'Federal' THEN 1 WHEN 'State' THEN 2 ELSE 3 END LIMIT 500`,
    tables: ['TaxReturns', 'TaxDocuments'],
    bind: () => [],
    shape: 'rows',
  },
  'taxes.returnNames': {
    sql: `SELECT Key AS key, TaxYear || ' ' || Jurisdiction AS name FROM TaxReturns WHERE TrashedAt IS NULL AND PersonID IS NULL ORDER BY TaxYear DESC, Jurisdiction`,
    tables: ['TaxReturns'],
    bind: () => [],
    shape: 'rows',
  },
  'taxes.deductions': {
    sql: `SELECT t.Key AS key, a.Key AS AccountID, a.Name AS AccountName, t.TransactionDate, t.Amount, t.PayeeName, l.Key AS BudgetLineID, l.Name AS LineName,
        t.Status, t.IsTaxDeductible, t.ReceiptURL, t.Notes
      FROM Transactions t JOIN Accounts a ON a.ID = t.AccountID LEFT JOIN BudgetLines l ON l.ID = t.BudgetLineID AND l.TrashedAt IS NULL
      WHERE t.TrashedAt IS NULL AND t.IsTaxDeductible ORDER BY t.TransactionDate DESC, t.ID DESC LIMIT 5000`,
    tables: ['Transactions', 'Accounts', 'BudgetLines'],
    bind: () => [],
    shape: 'rows',
  },
  // Devices (Technology): each device with its model, maker and kind, when its updates end, and
  // the release feed linked to it (RecordLinks) with that feed's newest release.
  'devices.items': {
    sql: `SELECT i.Key AS key, i.Name, i.SerialNumber, i.Status, i.PurchaseDate, i.PurchasePrice, v.Key AS VendorOrganizationID, v.Name AS VendorName, i.WarrantyEndDate, i.Notes,
        m.Key AS HardwareModelID, m.Name AS Model, o.Name AS Maker, c.Name AS Kind, m.EndOfSupportDate AS UpdatesEnd,
        f.Key AS Updates, f.Name AS FeedName,
        (SELECT p.Name FROM Posts p WHERE p.FeedID = f.ID AND p.TrashedAt IS NULL ORDER BY p.PublishedAt DESC, p.ID DESC LIMIT 1) AS Release,
        (SELECT p.PublishedAt FROM Posts p WHERE p.FeedID = f.ID AND p.TrashedAt IS NULL ORDER BY p.PublishedAt DESC, p.ID DESC LIMIT 1) AS ReleaseAt
      FROM HardwareItems i JOIN HardwareModels m ON m.ID = i.HardwareModelID JOIN Organizations o ON o.ID = m.ManufacturerOrganizationID
      LEFT JOIN HardwareCategories c ON c.ID = m.HardwareCategoryID LEFT JOIN Organizations v ON v.ID = i.VendorOrganizationID
      LEFT JOIN Feeds f ON f.TrashedAt IS NULL AND f.Key = (SELECT l.ToEntityKey FROM RecordLinks l WHERE l.FromEntityType = 'HardwareItems' AND l.FromEntityKey = i.Key
        AND l.ToEntityType = 'Feeds' AND l.TrashedAt IS NULL ORDER BY l.CreatedAt DESC LIMIT 1)
      WHERE i.TrashedAt IS NULL ORDER BY coalesce(i.Name, o.Name || ' ' || m.Name) COLLATE NOCASE LIMIT 2000`,
    tables: ['HardwareItems', 'HardwareModels', 'Organizations', 'HardwareCategories', 'Feeds', 'Posts', 'RecordLinks'],
    bind: () => [],
    shape: 'rows',
  },
  'devices.models': {
    sql: `SELECT m.Key AS key, m.Name AS name, o.Name AS maker, c.Name AS kind, m.EndOfSupportDate AS updatesEnd FROM HardwareModels m JOIN Organizations o ON o.ID = m.ManufacturerOrganizationID
      LEFT JOIN HardwareCategories c ON c.ID = m.HardwareCategoryID WHERE m.TrashedAt IS NULL ORDER BY m.Name COLLATE NOCASE`,
    tables: ['HardwareModels', 'Organizations', 'HardwareCategories'],
    bind: () => [],
    shape: 'rows',
  },
  'devices.feeds': {
    sql: `SELECT Key AS key, Name AS name FROM Feeds WHERE TrashedAt IS NULL AND SourceKind = 'Releases' ORDER BY Name COLLATE NOCASE`,
    tables: ['Feeds'],
    bind: () => [],
    shape: 'rows',
  },
  'devices.accounts': {
    sql: `SELECT a.Key AS key, o.Key AS OrganizationID, o.Name AS OrgName, o.WebsiteURL AS website, a.Username, a.LoginEmail, a.MFAEnabled, a.MFAMethod, a.PasswordManagerEntry,
        a.RecoveryEmail, a.LastPasswordChangeDate, a.Status, a.Notes
      FROM OnlineAccounts a JOIN Organizations o ON o.ID = a.OrganizationID WHERE a.TrashedAt IS NULL ORDER BY a.Status, a.MFAEnabled, o.Name COLLATE NOCASE LIMIT 2000`,
    tables: ['OnlineAccounts', 'Organizations'],
    bind: () => [],
    shape: 'rows',
  },
  // Websites (Technology): the sites you run with their domain's renewal, and the domains.
  'websites.sites': {
    sql: `SELECT w.Key AS key, w.Name, w.URL, d.Key AS DomainID, d.Name AS DomainName, d.ExpirationDate AS DomainEnds, d.IsAutoRenew AS DomainAuto, w.Status, w.LaunchedDate, w.Notes
      FROM Websites w LEFT JOIN Domains d ON d.ID = w.DomainID AND d.TrashedAt IS NULL WHERE w.TrashedAt IS NULL
      ORDER BY CASE w.Status WHEN 'Live' THEN 0 WHEN 'In Development' THEN 1 WHEN 'Paused' THEN 2 WHEN 'Planned' THEN 3 ELSE 4 END, w.Name COLLATE NOCASE LIMIT 500`,
    tables: ['Websites', 'Domains'],
    bind: () => [],
    shape: 'rows',
  },
  'websites.domains': {
    sql: `SELECT d.Key AS key, d.Name, r.Key AS RegistrarOrganizationID, r.Name AS RegistrarName, n.Key AS DNSProviderOrganizationID, n.Name AS DNSName,
        d.RegisteredDate, d.ExpirationDate, d.IsAutoRenew, d.Notes, (SELECT count(*) FROM Websites w WHERE w.DomainID = d.ID AND w.TrashedAt IS NULL) AS Sites
      FROM Domains d LEFT JOIN Organizations r ON r.ID = d.RegistrarOrganizationID LEFT JOIN Organizations n ON n.ID = d.DNSProviderOrganizationID
      WHERE d.TrashedAt IS NULL ORDER BY d.ExpirationDate IS NULL, d.ExpirationDate, d.Name LIMIT 1000`,
    tables: ['Domains', 'Organizations', 'Websites'],
    bind: () => [],
    shape: 'rows',
  },
  'websites.domainNames': {
    sql: 'SELECT Key AS key, Name AS name FROM Domains WHERE TrashedAt IS NULL ORDER BY Name',
    tables: ['Domains'],
    bind: () => [],
    shape: 'rows',
  },
  // Gifts (Personal): ideas for people, the occasions coming up, and gifts given and received.
  // Books and Games (Entertainment): you and each book or game, with its title, authors, copy
  // and release date. PersonID empty means you.
  'books.list': {
    sql: `SELECT pw.Key AS key, w.Key AS WorkID, w.Name AS Title, w.ReleaseYear AS Year, w.WebsiteURL AS Link,
        (SELECT group_concat(CreditedAs, ', ') FROM (SELECT c.CreditedAs FROM WorkCredits c WHERE c.WorkID = w.ID AND c.CreditRole = 'Author' AND c.TrashedAt IS NULL ORDER BY c.BillingOrder, c.ID)) AS Author,
        e.Format, e.PageCount AS Pages, pw.Status, pw.Rating, pw.ProgressValue, pw.StartedDate, pw.FinishedDate, pw.TimesCompleted, pw.Review, pw.UpdatedAt
      FROM PersonWorks pw JOIN Works w ON w.ID = pw.WorkID LEFT JOIN BookEditions e ON e.Key = w.Key || '>copy' AND e.TrashedAt IS NULL
      WHERE w.WorkType = 'Book' AND pw.PersonID IS NULL AND pw.TrashedAt IS NULL
      ORDER BY coalesce(pw.FinishedDate, '') DESC, pw.UpdatedAt DESC LIMIT 5000`,
    tables: ['PersonWorks', 'Works', 'WorkCredits', 'BookEditions'],
    bind: () => [],
    shape: 'rows',
  },
  // Music (December 16): artists you follow (Interests keyed artist:), and albums you want to
  // hear or have heard, with their artists' credits.
  'music.artists': {
    sql: `SELECT Key AS key, Name, Keywords, IsFollowing, CreatedAt FROM Interests
      WHERE Key LIKE 'artist:%' AND TrashedAt IS NULL ORDER BY Name COLLATE NOCASE LIMIT 2000`,
    tables: ['Interests'],
    bind: () => [],
    shape: 'rows',
  },
  'music.albums': {
    sql: `SELECT pw.Key AS key, w.Key AS WorkID, w.Name AS Title, w.ReleaseDate AS Release, w.WebsiteURL AS Link,
        (SELECT group_concat(CreditedAs, ', ') FROM (SELECT c.CreditedAs FROM WorkCredits c WHERE c.WorkID = w.ID AND c.CreditRole = 'Primary Artist' AND c.TrashedAt IS NULL ORDER BY c.BillingOrder, c.ID)) AS Artist,
        pw.Status, pw.Rating, pw.StartedDate, pw.FinishedDate, pw.TimesCompleted, pw.Review, pw.UpdatedAt
      FROM PersonWorks pw JOIN Works w ON w.ID = pw.WorkID
      WHERE w.WorkType = 'Album' AND pw.PersonID IS NULL AND pw.TrashedAt IS NULL
      ORDER BY coalesce(pw.FinishedDate, '') DESC, pw.UpdatedAt DESC LIMIT 5000`,
    tables: ['PersonWorks', 'Works', 'WorkCredits'],
    bind: () => [],
    shape: 'rows',
  },
  'games.list': {
    sql: `SELECT pw.Key AS key, w.Key AS WorkID, w.Name AS Title, w.ReleaseDate AS Release, pw.Platform, pw.Status, pw.Rating, pw.ProgressValue,
        pw.StartedDate, pw.FinishedDate, pw.TimesCompleted, pw.Review, pw.UpdatedAt
      FROM PersonWorks pw JOIN Works w ON w.ID = pw.WorkID
      WHERE w.WorkType = 'Video Game' AND pw.PersonID IS NULL AND pw.TrashedAt IS NULL
      ORDER BY coalesce(pw.FinishedDate, '') DESC, pw.UpdatedAt DESC LIMIT 5000`,
    tables: ['PersonWorks', 'Works'],
    bind: () => [],
    shape: 'rows',
  },
  'games.platforms': {
    sql: `SELECT DISTINCT Platform AS key, Platform AS name FROM PersonWorks WHERE Platform IS NOT NULL AND TrashedAt IS NULL ORDER BY Platform COLLATE NOCASE LIMIT 200`,
    tables: ['PersonWorks'],
    bind: () => [],
    shape: 'rows',
  },
  'gifts.ideas': {
    sql: `SELECT i.Key AS key, p.Key AS ForPersonID, p.Name AS PersonName, i.Name, i.URL, i.EstimatedPrice, i.Priority, i.Status, i.Notes, i.CreatedAt
      FROM GiftIdeas i LEFT JOIN People p ON p.ID = i.ForPersonID WHERE i.TrashedAt IS NULL
      ORDER BY CASE i.Status WHEN 'Purchased' THEN 0 WHEN 'Idea' THEN 1 ELSE 2 END, CASE i.Priority WHEN 'High' THEN 0 WHEN 'Medium' THEN 1 ELSE 2 END, p.Name COLLATE NOCASE, i.Name COLLATE NOCASE LIMIT 2000`,
    tables: ['GiftIdeas', 'People'],
    bind: () => [],
    shape: 'rows',
  },
  'gifts.occasions': {
    sql: `SELECT o.Key AS key, p.Key AS PersonID, p.Name AS PersonName, o.Name, o.OccasionType, o.OccasionDate, o.MonthDay, o.RemindDaysBefore,
        (SELECT count(*) FROM GiftIdeas i WHERE i.ForPersonID = o.PersonID AND i.TrashedAt IS NULL AND i.Status IN ('Idea', 'Purchased')) AS Ideas,
        (SELECT count(*) FROM GiftIdeas i WHERE i.ForPersonID = o.PersonID AND i.TrashedAt IS NULL AND i.Status = 'Purchased') AS Bought
      FROM Occasions o LEFT JOIN People p ON p.ID = o.PersonID WHERE o.TrashedAt IS NULL ORDER BY o.Name COLLATE NOCASE LIMIT 2000`,
    tables: ['Occasions', 'People', 'GiftIdeas'],
    bind: () => [],
    shape: 'rows',
  },
  'gifts.given': {
    sql: `SELECT g.Key AS key, g.Direction, p.Key AS PersonID, p.Name AS PersonName, o.Key AS OccasionID, o.Name AS OccasionName, gi.Key AS GiftIdeaID,
        g.Description, g.GiftDate, g.Cost, g.ThankYouSentAt
      FROM Gifts g LEFT JOIN People p ON p.ID = g.PersonID LEFT JOIN Occasions o ON o.ID = g.OccasionID AND o.TrashedAt IS NULL LEFT JOIN GiftIdeas gi ON gi.ID = g.GiftIdeaID
      WHERE g.TrashedAt IS NULL ORDER BY g.GiftDate IS NULL, g.GiftDate DESC, g.ID DESC LIMIT 2000`,
    tables: ['Gifts', 'People', 'Occasions', 'GiftIdeas'],
    bind: () => [],
    shape: 'rows',
  },
  // Trips and Flights (December 16). A trip's bookings count its flights too (a flight is a
  // Reservation of type Flight with its legs); what's booked adds up their costs.
  'travel.trips': {
    sql: `SELECT t.Key AS key, t.Name, t.Description, t.Purpose, t.Status, t.StartDate, t.EndDate, t.EstimatedCost, t.Notes, t.CreatedAt,
        (SELECT count(*) FROM Reservations r WHERE r.TripID = t.ID AND r.TrashedAt IS NULL AND r.ReservationType <> 'Flight') AS Bookings,
        (SELECT count(*) FROM FlightSegments f JOIN Reservations r ON r.ID = f.ReservationID WHERE r.TripID = t.ID AND f.TrashedAt IS NULL AND r.TrashedAt IS NULL) AS Flights,
        (SELECT sum(r.Cost) FROM Reservations r WHERE r.TripID = t.ID AND r.TrashedAt IS NULL AND r.Status <> 'Cancelled' -- (its API's spelling)
          AND (r.ReservationType <> 'Flight' OR EXISTS (SELECT 1 FROM FlightSegments f WHERE f.ReservationID = r.ID AND f.TrashedAt IS NULL))) AS Booked,
        (SELECT count(*) FROM ItineraryItems i WHERE i.TripID = t.ID AND i.TrashedAt IS NULL) AS Plans,
        (SELECT count(*) FROM PackingItems k WHERE k.TripID = t.ID AND k.TrashedAt IS NULL) AS Packing,
        (SELECT count(*) FROM PackingItems k WHERE k.TripID = t.ID AND k.TrashedAt IS NULL AND k.IsPacked = 1) AS Packed,
        -- The countries the trip flies to (outside the United States), for their travel advisories.
        (SELECT group_concat(DISTINCT a.CountryCode) FROM FlightSegments f JOIN Reservations r ON r.ID = f.ReservationID JOIN Airports a ON a.ID = f.ArrivalAirportID
          WHERE r.TripID = t.ID AND f.TrashedAt IS NULL AND r.TrashedAt IS NULL AND a.CountryCode IS NOT NULL AND a.CountryCode <> 'US') AS Countries
      FROM Trips t WHERE t.TrashedAt IS NULL ORDER BY t.StartDate IS NULL, t.StartDate, t.Name COLLATE NOCASE LIMIT 2000`,
    tables: ['Trips', 'Reservations', 'FlightSegments', 'ItineraryItems', 'PackingItems'],
    bind: () => [],
    shape: 'rows',
  },
  // Trips to pick, the coming ones first.
  'travel.tripNames': {
    sql: `SELECT Key AS key, Name AS name, StartDate AS start, EndDate AS end, Status AS status FROM Trips WHERE TrashedAt IS NULL
      ORDER BY Status IN ('Completed', 'Cancelled'), coalesce(EndDate, StartDate, '9999') < date('now'), StartDate IS NULL, StartDate, Name COLLATE NOCASE LIMIT 2000 -- (its API's spelling)`,
    tables: ['Trips'],
    bind: () => [],
    shape: 'rows',
  },
  'travel.plans': {
    sql: `SELECT i.Key AS key, t.Key AS TripID, t.Name AS TripName, t.StartDate AS TripStart, t.EndDate AS TripEnd, t.Status AS TripStatus,
        i.Name, i.ItemType, i.StartAt, i.EndAt, i.Cost, i.URL, i.Notes, i.CreatedAt
      FROM ItineraryItems i JOIN Trips t ON t.ID = i.TripID WHERE i.TrashedAt IS NULL AND t.TrashedAt IS NULL
      ORDER BY t.StartDate IS NULL, t.StartDate, i.StartAt IS NULL, i.StartAt, i.SortOrder, i.Name COLLATE NOCASE LIMIT 2000`,
    tables: ['ItineraryItems', 'Trips'],
    bind: () => [],
    shape: 'rows',
  },
  // Bookings other than flights (Flights shows those).
  'travel.bookings': {
    sql: `SELECT r.Key AS key, t.Key AS TripID, t.Name AS TripName, t.StartDate AS TripStart, t.EndDate AS TripEnd, t.Status AS TripStatus,
        r.ReservationType, r.Name, r.ConfirmationCode, r.Status, r.StartAt, r.EndAt, r.PartySize, r.Details, r.Cost, r.IsPaid, r.CancellationDeadline, r.BookingURL, r.Notes, r.CreatedAt
      FROM Reservations r LEFT JOIN Trips t ON t.ID = r.TripID AND t.TrashedAt IS NULL
      WHERE r.TrashedAt IS NULL AND r.ReservationType <> 'Flight'
      ORDER BY r.StartAt IS NULL, r.StartAt, r.Name COLLATE NOCASE LIMIT 2000`,
    tables: ['Reservations', 'Trips'],
    bind: () => [],
    shape: 'rows',
  },
  'travel.packing': {
    sql: `SELECT k.Key AS key, t.Key AS TripID, t.Name AS TripName, t.StartDate AS TripStart, t.EndDate AS TripEnd, t.Status AS TripStatus,
        k.Name, k.Category, k.Quantity, k.IsPacked, k.SortOrder, k.CreatedAt
      FROM PackingItems k JOIN Trips t ON t.ID = k.TripID WHERE k.TrashedAt IS NULL AND t.TrashedAt IS NULL
      ORDER BY t.StartDate IS NULL, t.StartDate, t.Name COLLATE NOCASE, k.IsPacked, k.Category IS NULL, k.Category, k.SortOrder, k.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['PackingItems', 'Trips'],
    bind: () => [],
    shape: 'rows',
  },
  // Each leg of a flight, with its airports' codes, cities and time zones, and its trip.
  'travel.flights': {
    sql: `SELECT f.Key AS key, r.Key AS ReservationID, t.Key AS TripID, t.Name AS TripName, r.ConfirmationCode, r.Cost,
        f.FlightNumber, d.Key AS DepartureAirportID, a.Key AS ArrivalAirportID, d.Code AS DepCode, d.City AS DepCity, d.Name AS DepName, d.TimeZone AS DepZone,
        a.Code AS ArrCode, a.City AS ArrCity, a.Name AS ArrName, a.TimeZone AS ArrZone, d.CountryCode AS DepCountry, a.CountryCode AS ArrCountry,
        f.DepartureAt, f.ArrivalAt, f.DepartureTerminal, f.CabinClass, f.Seats, f.Status, f.CreatedAt
      FROM FlightSegments f JOIN Reservations r ON r.ID = f.ReservationID JOIN Airports d ON d.ID = f.DepartureAirportID JOIN Airports a ON a.ID = f.ArrivalAirportID
        LEFT JOIN Trips t ON t.ID = r.TripID AND t.TrashedAt IS NULL
      WHERE f.TrashedAt IS NULL AND r.TrashedAt IS NULL ORDER BY f.DepartureAt LIMIT 5000`,
    tables: ['FlightSegments', 'Reservations', 'Airports', 'Trips'],
    bind: () => [],
    shape: 'rows',
  },
  // Airports this library knows (each made the first time a flight used it).
  'travel.airports': {
    sql: `SELECT Key AS key, Code AS name, TimeZone AS zone, City AS city FROM Airports WHERE TrashedAt IS NULL ORDER BY Code LIMIT 5000`,
    tables: ['Airports'],
    bind: () => [],
    shape: 'rows',
  },
  // Your IDs that run out by a day: checked against a trip's last day.
  'travel.ids': {
    sql: `SELECT Key AS key, DocumentType AS type, Name AS name, ExpirationDate AS expires FROM PersonDocuments
      WHERE TrashedAt IS NULL AND PersonID IS NULL AND Category = 'ID' AND ExpirationDate IS NOT NULL AND length(ExpirationDate) = 10
        AND coalesce(Status, 'Active') IN ('Active', 'Renewing') AND ExpirationDate <= ?1 ORDER BY ExpirationDate LIMIT 20`,
    tables: ['PersonDocuments'],
    bind: (p) => [p.by ?? ''],
    shape: 'rows',
  },
  'gifts.occasionNames': {
    sql: 'SELECT Key AS key, Name AS name FROM Occasions WHERE TrashedAt IS NULL ORDER BY Name COLLATE NOCASE',
    tables: ['Occasions'],
    bind: () => [],
    shape: 'rows',
  },
  // Notebook (Planning): your notes, pinned first, each with the name of what it's about.
  'notebook.notes': {
    sql: `SELECT n.Key AS key, n.Name, n.Content, n.IsPinned, n.IsArchived, n.EntityType, n.EntityKey, n.CreatedAt, n.UpdatedAt,
        CASE WHEN n.EntityKey IS NULL THEN NULL ELSE n.EntityType || '|' || n.EntityKey END AS About,
        CASE n.EntityType
          WHEN 'People' THEN (SELECT Name FROM People WHERE Key = n.EntityKey AND TrashedAt IS NULL)
          WHEN 'Organizations' THEN (SELECT Name FROM Organizations WHERE Key = n.EntityKey AND TrashedAt IS NULL)
          WHEN 'SavedPlaces' THEN (SELECT Name FROM SavedPlaces WHERE Key = n.EntityKey AND TrashedAt IS NULL)
          WHEN 'Pets' THEN (SELECT Name FROM Pets WHERE Key = n.EntityKey AND TrashedAt IS NULL)
          WHEN 'HardwareItems' THEN (SELECT coalesce(i.Name, m.Name) FROM HardwareItems i JOIN HardwareModels m ON m.ID = i.HardwareModelID WHERE i.Key = n.EntityKey AND i.TrashedAt IS NULL)
        END AS AboutName
      FROM Notes n WHERE n.TrashedAt IS NULL ORDER BY n.IsPinned DESC, n.UpdatedAt DESC, n.ID DESC LIMIT 5000`,
    tables: ['Notes', 'People', 'Organizations', 'SavedPlaces', 'Pets', 'HardwareItems', 'HardwareModels'],
    bind: () => [],
    shape: 'rows',
  },
  // What a note can be about: people, organizations, your places, pets and devices.
  'notebook.things': {
    sql: `SELECT * FROM (
        SELECT 'People|' || Key AS key, Name AS name, 'person' AS kind FROM People WHERE TrashedAt IS NULL
        UNION ALL SELECT 'Organizations|' || Key, Name, 'organization' FROM Organizations WHERE TrashedAt IS NULL
        UNION ALL SELECT 'SavedPlaces|' || Key, Name, 'place' FROM SavedPlaces WHERE TrashedAt IS NULL
        UNION ALL SELECT 'Pets|' || Key, Name, 'pet' FROM Pets WHERE TrashedAt IS NULL
        UNION ALL SELECT 'HardwareItems|' || i.Key, coalesce(i.Name, m.Name), 'device' FROM HardwareItems i JOIN HardwareModels m ON m.ID = i.HardwareModelID WHERE i.TrashedAt IS NULL
      ) ORDER BY name COLLATE NOCASE LIMIT 3000`,
    tables: ['People', 'Organizations', 'SavedPlaces', 'Pets', 'HardwareItems', 'HardwareModels'],
    bind: () => [],
    shape: 'rows',
  },
  // Updates (redesign): the software projects and status pages you follow (feeds of kind
  // Releases or Status page), each with its newest three posts and the start of their text.
  'updates.list': {
    sql: `SELECT f.Key AS key, f.Name AS name, f.SourceKind AS kind, f.WebsiteURL AS website, f.FeedURL AS address, f.Status AS status, f.Health AS health,
        f.LastSuccessAt AS checkedAt, p.Key AS post, p.Name AS title, p.PostURL AS url, p.PublishedAt AS at, p.IsUnread AS unread,
        substr(coalesce(b.Content, b.Summary, ''), 1, 3000) AS body
      FROM Feeds f
      LEFT JOIN (SELECT ID, Key, Name, PostURL, PublishedAt, IsUnread, FeedID, row_number() OVER (PARTITION BY FeedID ORDER BY PublishedAt DESC, ID DESC) AS n
        FROM Posts WHERE TrashedAt IS NULL AND FeedID IN (SELECT ID FROM Feeds WHERE SourceKind IN ('Releases', 'Status page') AND TrashedAt IS NULL)) p ON p.FeedID = f.ID AND p.n <= 3
      LEFT JOIN PostBodies b ON b.PostID = p.ID
      WHERE f.TrashedAt IS NULL AND f.SourceKind IN ('Releases', 'Status page')
      ORDER BY f.Name COLLATE NOCASE, f.Key, p.PublishedAt DESC`,
    tables: ['Feeds', 'Posts', 'PostBodies'],
    bind: () => [],
    shape: 'rows',
  },
  // Recalls (redesign): things you own (with their brand), the brands named so far, and the
  // recalls kept for your things and vehicles, open ones first.
  'recalls.things': {
    sql: `SELECT g.Key AS key, g.Name AS name, g.Category AS category, b.Name AS brand, g.ModelNumber AS model, g.PurchaseDate AS purchased, g.WarrantyEndDate AS warranty, g.Notes AS notes,
        (SELECT count(*) FROM Recalls r WHERE r.BelongingID = g.ID AND r.TrashedAt IS NULL AND r.Status IN ('Open', 'Scheduled')) AS open
      FROM Belongings g LEFT JOIN Brands b ON b.ID = g.BrandID WHERE g.TrashedAt IS NULL ORDER BY g.Name COLLATE NOCASE`,
    tables: ['Belongings', 'Brands', 'Recalls'],
    bind: () => [],
    shape: 'rows',
  },
  'recalls.brands': {
    sql: 'SELECT Key AS key, Name AS name FROM Brands WHERE TrashedAt IS NULL ORDER BY Name COLLATE NOCASE',
    tables: ['Brands'],
    bind: () => [],
    shape: 'rows',
  },
  'recalls.list': {
    sql: `SELECT r.Key AS key, r.Source AS source, r.CampaignNumber AS campaign, r.Component AS component, r.Summary AS summary, r.IssuedDate AS issued, r.Status AS status,
        r.RepairedDate AS repaired, r.Hazard AS hazard, r.Remedy AS remedy, r.URL AS url, v.Key AS vehicleKey, g.Key AS thingKey
      FROM Recalls r LEFT JOIN Vehicles v ON v.ID = r.VehicleID LEFT JOIN Belongings g ON g.ID = r.BelongingID
      WHERE r.TrashedAt IS NULL AND (v.ID IS NULL OR v.TrashedAt IS NULL) AND (g.ID IS NULL OR g.TrashedAt IS NULL)
      ORDER BY CASE r.Status WHEN 'Open' THEN 0 WHEN 'Scheduled' THEN 1 ELSE 2 END, r.IssuedDate DESC, r.CreatedAt DESC LIMIT 1000`,
    tables: ['Recalls', 'Vehicles', 'Belongings'],
    bind: () => [],
    shape: 'rows',
  },
  // Watchlist (commons Works): what you're watching, with where you are in each show.
  'watch.list': {
    sql: `SELECT w.Key AS key, k.Key AS workKey, k.WorkType AS type, k.Name AS name, k.ReleaseDate AS released, k.Description AS about,
        k.IMDbSlug AS imdb, k.WikipediaSlug AS wiki, k.WebsiteURL AS site, k.WikidataID AS qid,
        w.Status AS status, w.Rating AS rating, w.StartedDate AS started, w.FinishedDate AS finished, w.TimesCompleted AS times,
        p.Key AS progressKey, p.Name AS progressName, pe.Position AS progressNumber, ps.Position AS progressSeason,
        d.Status AS seriesStatus, d.LastAirDate AS ended, d.EpisodeRuntimeMinutes AS epRuntime, md.RuntimeMinutes AS runtime,
        r.CountryCode AS releaseCountry, o.Name AS whereName, a.AvailabilityType AS whereType, a.Key AS whereKey, w.CreatedAt AS addedAt
      FROM PersonWorks w JOIN Works k ON k.ID = w.WorkID
        LEFT JOIN Works p ON p.ID = w.ProgressWorkID
        LEFT JOIN WorkParts pe ON pe.ChildWorkID = p.ID AND pe.TrashedAt IS NULL
        LEFT JOIN WorkParts ps ON ps.ChildWorkID = pe.ParentWorkID AND ps.TrashedAt IS NULL
        LEFT JOIN TVSeriesDetails d ON d.WorkID = k.ID
        LEFT JOIN MovieDetails md ON md.WorkID = k.ID
        LEFT JOIN WorkReleases r ON r.WorkID = k.ID AND r.IsPrimary = 1 AND r.TrashedAt IS NULL
        LEFT JOIN WorkAvailability a ON a.WorkID = k.ID AND a.TrashedAt IS NULL
        LEFT JOIN Organizations o ON o.ID = a.OrganizationID
      WHERE w.TrashedAt IS NULL AND k.WorkType IN ('Movie', 'TV Series')
      ORDER BY w.UpdatedAt DESC`,
    tables: ['PersonWorks', 'Works', 'WorkParts', 'TVSeriesDetails', 'MovieDetails', 'WorkReleases', 'WorkAvailability', 'Organizations'],
    bind: () => [],
    shape: 'rows',
  },
  // A movie's release dates, to keep them current.
  'watch.releases': {
    sql: `SELECT k.Key AS workKey, r.Key AS key, r.IsPrimary AS isPrimary FROM WorkReleases r JOIN Works k ON k.ID = r.WorkID WHERE r.TrashedAt IS NULL`,
    tables: ['WorkReleases', 'Works'],
    bind: () => [],
    shape: 'rows',
  },
  // Every work's key and every service's, so adding one that's there already sets instead of replacing it.
  'watch.known': {
    sql: `SELECT 'Works ' || Key AS k FROM Works UNION ALL SELECT 'PersonWorks ' || Key FROM PersonWorks UNION ALL SELECT 'WorkParts ' || Key FROM WorkParts
      UNION ALL SELECT 'TVEpisodeDetails ' || Key FROM TVEpisodeDetails UNION ALL SELECT 'Organizations ' || Key FROM Organizations UNION ALL SELECT 'WorkAvailability ' || Key FROM WorkAvailability`,
    tables: ['Works', 'PersonWorks', 'WorkParts', 'TVEpisodeDetails', 'Organizations', 'WorkAvailability'],
    bind: () => [],
    shape: 'rows',
  },
  // What this device keeps from TVmaze or Wikidata (WorkCache).
  'watch.cache': {
    sql: `SELECT ExternalID AS id, Body AS body, FetchedAt AS fetchedAt FROM WorkCache WHERE Source = ?1`,
    tables: ['WorkCache'],
    bind: (/** @type {{ source: string }} */ p) => [p.source],
    shape: 'rows',
  },
  // Bills (redesign): what you pay, soonest first.
  // Bills (December 16): money out in the last 14 months, for repeating payments (core/repeating.js).
  'bills.repeating': {
    sql: `SELECT t.PayeeName AS payee, t.TransactionDate AS date, t.Amount AS amount FROM Transactions t JOIN Accounts a ON a.ID = t.AccountID
      WHERE t.TrashedAt IS NULL AND a.TrashedAt IS NULL AND t.Amount < 0 AND t.PayeeName IS NOT NULL AND t.TransactionDate >= date('now', '-14 months')
      ORDER BY t.TransactionDate LIMIT 20000`,
    tables: ['Transactions', 'Accounts'],
    bind: () => [],
    shape: 'rows',
  },
  'bills.list': {
    sql: `SELECT Key AS key, PayeeName AS payee, RecurringType AS type, Amount AS amount, IsVariableAmount AS variable, Frequency AS frequency, NextDueDate AS due,
        IsAutoPay AS autopay, IsActive AS active, Notes AS notes, NewAmount AS newAmount, NewAmountDate AS newAmountDate
      FROM RecurringTransactions WHERE TrashedAt IS NULL AND RecurringType <> 'Paycheck' ORDER BY NextDueDate, PayeeName COLLATE NOCASE`,
    tables: ['RecurringTransactions'],
    bind: () => [],
    shape: 'rows',
  },
  // Contacts (redesign): who you keep in touch with, and when you last were.
  'contacts.list': {
    sql: `SELECT c.Key AS key, p.Key AS personKey, p.Name AS name, c.Relationship AS relationship, c.ReachOutEveryDays AS every,
        (SELECT i.InteractionDate FROM Interactions i WHERE i.ContactPersonID = c.PersonID AND i.TrashedAt IS NULL ORDER BY i.InteractionDate DESC, i.CreatedAt DESC LIMIT 1) AS lastDate,
        (SELECT i.InteractionType FROM Interactions i WHERE i.ContactPersonID = c.PersonID AND i.TrashedAt IS NULL ORDER BY i.InteractionDate DESC, i.CreatedAt DESC LIMIT 1) AS lastType,
        (SELECT count(*) FROM Interactions i WHERE i.ContactPersonID = c.PersonID AND i.TrashedAt IS NULL) AS times
      FROM Contacts c JOIN People p ON p.ID = c.PersonID WHERE c.TrashedAt IS NULL AND p.TrashedAt IS NULL
      ORDER BY p.Name COLLATE NOCASE`,
    tables: ['Contacts', 'People', 'Interactions'],
    bind: () => [],
    shape: 'rows',
  },
  'contacts.history': {
    sql: `SELECT i.Key AS key, i.InteractionType AS type, i.InteractionDate AS date, i.Notes AS notes FROM Interactions i
      WHERE i.ContactPersonID = (SELECT ID FROM People WHERE Key = ?) AND i.TrashedAt IS NULL ORDER BY i.InteractionDate DESC, i.CreatedAt DESC LIMIT 20`,
    tables: ['Interactions', 'People'],
    bind: (p) => [p.personKey],
    shape: 'rows',
  },
  'contacts.people': {
    sql: 'SELECT Key AS key, Name AS name FROM People WHERE TrashedAt IS NULL ORDER BY Name COLLATE NOCASE LIMIT 2000',
    tables: ['People'],
    bind: () => [],
    shape: 'rows',
  },
  // Contacts, Import: everyone you have, whether they're a contact yet, and whether they have
  // a birthday or anniversary in Gifts, so a contacts file adds nobody twice.
  'contacts.known': {
    sql: `SELECT p.Key AS key, p.Name AS name,
        EXISTS (SELECT 1 FROM Contacts c WHERE c.PersonID = p.ID AND c.TrashedAt IS NULL) AS contact,
        EXISTS (SELECT 1 FROM Occasions o WHERE o.PersonID = p.ID AND o.TrashedAt IS NULL AND o.OccasionType = 'Birthday') AS birthday,
        EXISTS (SELECT 1 FROM Occasions o WHERE o.PersonID = p.ID AND o.TrashedAt IS NULL AND o.OccasionType = 'Anniversary') AS anniversary
      FROM People p WHERE p.TrashedAt IS NULL`,
    tables: ['People', 'Contacts', 'Occasions'],
    bind: () => [],
    shape: 'rows',
  },
  'career.courseNames': {
    sql: 'SELECT Key AS key FROM Courses WHERE TrashedAt IS NULL',
    tables: ['Courses'],
    bind: () => [],
    shape: 'rows',
  },
  // (An office Medical knows only by its address is keyed office:, and isn't a company to pick.)
  'career.orgs': {
    sql: "SELECT Key AS key, Name AS name FROM Organizations WHERE TrashedAt IS NULL AND Key NOT GLOB 'office:*' ORDER BY Name",
    tables: ['Organizations'],
    bind: () => [],
    shape: 'rows',
  },
  'career.skills': {
    sql: `SELECT p.Key AS key, s.Name AS name, p.Proficiency AS level, p.YearsOfExperience AS years, p.TrashedAt IS NOT NULL AS trashed
      FROM PersonSkills p JOIN Skills s ON s.ID = p.SkillID WHERE p.PersonID IS NULL
      ORDER BY CASE p.Proficiency WHEN 'Expert' THEN 0 WHEN 'Advanced' THEN 1 WHEN 'Intermediate' THEN 2 WHEN 'Beginner' THEN 3 ELSE 4 END, s.Name`,
    tables: ['PersonSkills', 'Skills'],
    bind: () => [],
    shape: 'rows',
  },
  'career.skillNames': {
    sql: 'SELECT Key AS key, Name AS name FROM Skills WHERE TrashedAt IS NULL ORDER BY Name',
    tables: ['Skills'],
    bind: () => [],
    shape: 'rows',
  },
  'career.achievements': {
    sql: `SELECT a.Key AS key, a.AchievementType AS type, a.Name AS name, a.Description AS about, a.AchievedDate AS date, a.URL AS url,
        p.JobTitle AS jobTitle, o.Name AS jobOrg
      FROM Achievements a LEFT JOIN PersonOrganizations p ON p.ID = a.PersonOrganizationID LEFT JOIN Organizations o ON o.ID = p.OrganizationID
      WHERE a.TrashedAt IS NULL AND a.PersonID IS NULL ORDER BY a.AchievedDate IS NULL, a.AchievedDate DESC, a.CreatedAt DESC`,
    tables: ['Achievements', 'PersonOrganizations', 'Organizations'],
    bind: () => [],
    shape: 'rows',
  },
  'career.certs': {
    sql: `SELECT p.Key AS key, c.Key AS certKey, c.Name AS name, c.Abbreviation AS abbr, o.Name AS issuer, p.Status AS status, p.CredentialID AS credentialId,
        p.IssueDate AS issued, p.ExpirationDate AS expires, p.CredentialURL AS url
      FROM PersonCertifications p JOIN Certifications c ON c.ID = p.CertificationID JOIN Organizations o ON o.ID = c.IssuingOrganizationID
      WHERE p.TrashedAt IS NULL AND p.PersonID IS NULL ORDER BY p.Status = 'Expired', p.IssueDate DESC`,
    tables: ['PersonCertifications', 'Certifications', 'Organizations'],
    bind: () => [],
    shape: 'rows',
  },
  // Career, deeper (December 16): Jobs' and Résumé's records tabs (app/records/jobs.jsx and
  // resume.jsx). A ref column holds its row's key; "Resumes" is the résumé versions an entry is on.
  'jobs.applications': {
    sql: `SELECT a.Key AS key, a.JobTitle, o.Key AS OrganizationID, o.Name AS OrgName, o.CareersURL AS OrgCareers, a.Location, a.PlaceKey, a.WorkArrangement, a.EmploymentType, a.ExperienceLevel, a.Schedule,
        a.SalaryMin, a.SalaryMax, a.SalaryPeriod, a.JobURL, a.JobDescription, a.Source, r.Key AS ResumeID, r.Name AS ResumeName, c.Key AS CoverLetterID, c.Name AS LetterName, c.Content AS LetterContent,
        a.Priority, a.Status, a.StatusAt, a.ApplicationDeadline, a.AppliedDate, a.ClosedDate, a.ClosedReason, a.NextStep, a.NextAt, a.Notes, a.BoardJob, a.CreatedAt,
        (SELECT json_group_array(w.Key) FROM ApplicationReferences ar JOIN WorkReferences w ON w.ID = ar.WorkReferenceID WHERE ar.JobApplicationID = a.ID AND ar.TrashedAt IS NULL AND w.TrashedAt IS NULL) AS References_,
        (SELECT group_concat(p.Name, ', ') FROM ApplicationReferences ar JOIN WorkReferences w ON w.ID = ar.WorkReferenceID JOIN People p ON p.ID = w.ReferencePersonID WHERE ar.JobApplicationID = a.ID AND ar.TrashedAt IS NULL AND w.TrashedAt IS NULL) AS ReferenceNames,
        (SELECT min(i.ScheduledAt) FROM Interviews i WHERE i.JobApplicationID = a.ID AND i.TrashedAt IS NULL AND i.Status IN ('Scheduled', 'Rescheduled') AND i.ScheduledAt >= CAST(unixepoch('subsec') * 1000 AS INTEGER) - 3600000) AS NextInterviewAt,
        (SELECT count(*) FROM Interviews i WHERE i.JobApplicationID = a.ID AND i.TrashedAt IS NULL AND i.Status <> 'Cancelled') AS Interviews, -- (its API's spelling)
        (SELECT json_group_array(json_object('stage', x.Status, 'at', x.ChangedAt)) FROM (SELECT Status, ChangedAt FROM ApplicationStatusHistory WHERE JobApplicationID = a.ID ORDER BY ChangedAt) x) AS Statuses,
        (SELECT group_concat(k.Name, ', ') FROM (SELECT p.Name FROM PersonOrganizations w JOIN People p ON p.ID = w.PersonID WHERE w.OrganizationID = a.OrganizationID AND w.PersonID IS NOT NULL AND w.TrashedAt IS NULL AND w.EndDate IS NULL AND p.TrashedAt IS NULL ORDER BY p.Name COLLATE NOCASE) k) AS KnownHere,
        (SELECT count(*) FROM Interactions i WHERE i.JobApplicationID = a.ID AND i.TrashedAt IS NULL) AS Talks
      FROM JobApplications a JOIN Organizations o ON o.ID = a.OrganizationID LEFT JOIN Resumes r ON r.ID = a.ResumeID AND r.TrashedAt IS NULL LEFT JOIN CoverLetters c ON c.ID = a.CoverLetterID AND c.TrashedAt IS NULL
      WHERE a.TrashedAt IS NULL AND a.PersonID IS NULL
      ORDER BY a.Status IN ('Accepted', 'Declined', 'Rejected', 'Withdrawn'), COALESCE(a.StatusAt, a.CreatedAt) DESC LIMIT 5000`,
    tables: ['JobApplications', 'Organizations', 'Resumes', 'CoverLetters', 'ApplicationReferences', 'WorkReferences', 'People', 'Interviews', 'ApplicationStatusHistory', 'PersonOrganizations', 'Interactions'],
    bind: () => [],
    shape: 'rows',
  },
  'jobs.applicationNames': {
    sql: `SELECT a.Key AS key, a.JobTitle || ', ' || o.Name AS name FROM JobApplications a JOIN Organizations o ON o.ID = a.OrganizationID
      WHERE a.TrashedAt IS NULL AND a.PersonID IS NULL ORDER BY a.Status IN ('Accepted', 'Declined', 'Rejected', 'Withdrawn'), COALESCE(a.StatusAt, a.CreatedAt) DESC`,
    tables: ['JobApplications', 'Organizations'],
    bind: () => [],
    shape: 'rows',
  },
  'jobs.interviews': {
    sql: `SELECT i.Key AS key, a.Key AS JobApplicationID, a.JobTitle, o.Name AS OrgName, a.Location, i.InterviewType, i.Status, i.ScheduledAt, i.DurationMinutes, i.MeetingURL, i.ThankYouSentAt, i.SelfRating, i.Notes,
        (SELECT group_concat(p.Name, ', ') FROM InterviewParticipants ip JOIN People p ON p.ID = ip.PersonID WHERE ip.InterviewID = i.ID AND ip.TrashedAt IS NULL) AS Interviewers,
        (SELECT json_group_array(q.Key) FROM InterviewQuestionsAsked qa JOIN InterviewQuestions q ON q.ID = qa.InterviewQuestionID WHERE qa.InterviewID = i.ID AND qa.TrashedAt IS NULL AND q.TrashedAt IS NULL) AS Asked
      FROM Interviews i JOIN JobApplications a ON a.ID = i.JobApplicationID JOIN Organizations o ON o.ID = a.OrganizationID
      WHERE i.TrashedAt IS NULL AND a.TrashedAt IS NULL ORDER BY i.ScheduledAt DESC LIMIT 5000`,
    tables: ['Interviews', 'JobApplications', 'Organizations', 'InterviewParticipants', 'People', 'InterviewQuestionsAsked', 'InterviewQuestions'],
    bind: () => [],
    shape: 'rows',
  },
  'jobs.questions': {
    sql: `SELECT q.Key AS key, q.QuestionType, q.AskedBy, q.Question, q.PreparedAnswer, s.Key AS SkillID, s.Name AS SkillName, o.Key AS OrganizationID, o.Name AS OrgName,
        (SELECT count(*) FROM InterviewQuestionsAsked qa WHERE qa.InterviewQuestionID = q.ID AND qa.TrashedAt IS NULL) AS TimesAsked
      FROM InterviewQuestions q LEFT JOIN Skills s ON s.ID = q.SkillID LEFT JOIN Organizations o ON o.ID = q.OrganizationID
      WHERE q.TrashedAt IS NULL AND q.PersonID IS NULL ORDER BY q.AskedBy, q.QuestionType IS NULL, q.QuestionType, q.CreatedAt LIMIT 5000`,
    tables: ['InterviewQuestions', 'Skills', 'Organizations', 'InterviewQuestionsAsked'],
    bind: () => [],
    shape: 'rows',
  },
  'jobs.questionNames': {
    sql: `SELECT Key AS key, Question AS name FROM InterviewQuestions WHERE TrashedAt IS NULL AND PersonID IS NULL AND AskedBy = 'Interviewer' ORDER BY Question COLLATE NOCASE`,
    tables: ['InterviewQuestions'],
    bind: () => [],
    shape: 'rows',
  },
  // Organizations for your career: any you've applied to, worked at or added from Jobs (a
  // company or other employer kind), with its industry, how many applications and jobs.
  'jobs.orgs': {
    sql: `SELECT o.Key AS key, o.Name, o.OrganizationType, n.Key AS IndustryID, n.Name AS IndustryName, n.Code AS IndustryCode, o.EmployeeCount, o.EmployeeCountRange, o.YearFounded, o.WebsiteURL, o.CareersURL, o.LinkedInSlug,
        (SELECT count(*) FROM JobApplications a WHERE a.OrganizationID = o.ID AND a.TrashedAt IS NULL) AS Applications,
        (SELECT count(*) FROM JobApplications a WHERE a.OrganizationID = o.ID AND a.TrashedAt IS NULL AND a.Status IN ('Saved', 'Applied', 'Interviewing', 'Offer')) AS Active,
        (SELECT count(*) FROM PersonOrganizations p WHERE p.OrganizationID = o.ID AND p.TrashedAt IS NULL AND p.PersonID IS NULL) AS JobsHeld,
        (SELECT b.Key FROM JobBoards b WHERE lower(b.Company) = lower(o.Name) LIMIT 1) AS Board,
        (SELECT count(*) FROM PersonOrganizations w JOIN People p ON p.ID = w.PersonID WHERE w.OrganizationID = o.ID AND w.PersonID IS NOT NULL AND w.TrashedAt IS NULL AND w.EndDate IS NULL AND p.TrashedAt IS NULL) AS Known
      FROM Organizations o LEFT JOIN Industries n ON n.ID = o.IndustryID
      WHERE o.TrashedAt IS NULL AND (o.OrganizationType IN ('Company', 'Nonprofit', 'Government Agency')
        OR EXISTS (SELECT 1 FROM JobApplications a WHERE a.OrganizationID = o.ID AND a.TrashedAt IS NULL)
        OR EXISTS (SELECT 1 FROM PersonOrganizations p WHERE p.OrganizationID = o.ID AND p.TrashedAt IS NULL))
      ORDER BY Active > 0 DESC, o.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Organizations', 'Industries', 'JobApplications', 'PersonOrganizations', 'JobBoards', 'People'],
    bind: () => [],
    shape: 'rows',
  },
  'jobs.industries': {
    sql: 'SELECT Key AS key, Name AS name FROM Industries WHERE TrashedAt IS NULL ORDER BY Name',
    tables: ['Industries'],
    bind: () => [],
    shape: 'rows',
  },
  'jobs.references': {
    sql: `SELECT w.Key AS key, p.Key AS ReferencePersonID, p.Name AS PersonName, p.LinkedInSlug,
        (SELECT e.Email FROM PersonEmails e WHERE e.PersonID = p.ID AND e.TrashedAt IS NULL ORDER BY e.IsPrimary DESC LIMIT 1) AS Email,
        (SELECT f.Phone FROM PersonPhones f WHERE f.PersonID = p.ID AND f.TrashedAt IS NULL ORDER BY f.IsPrimary DESC LIMIT 1) AS Phone,
        w.Relationship, j.Key AS PersonOrganizationID, j.JobTitle, jo.Name AS JobOrg, w.PermissionDate, w.IsActive,
        (SELECT count(*) FROM ApplicationReferences ar JOIN JobApplications a ON a.ID = ar.JobApplicationID WHERE ar.WorkReferenceID = w.ID AND ar.TrashedAt IS NULL AND a.TrashedAt IS NULL) AS Used
      FROM WorkReferences w JOIN People p ON p.ID = w.ReferencePersonID LEFT JOIN PersonOrganizations j ON j.ID = w.PersonOrganizationID AND j.TrashedAt IS NULL LEFT JOIN Organizations jo ON jo.ID = j.OrganizationID
      WHERE w.TrashedAt IS NULL AND w.PersonID IS NULL ORDER BY w.IsActive DESC, p.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['WorkReferences', 'People', 'PersonEmails', 'PersonPhones', 'PersonOrganizations', 'Organizations', 'ApplicationReferences', 'JobApplications'],
    bind: () => [],
    shape: 'rows',
  },
  // Network (Career, Round 2, December 16; app/records/network.jsx): the people you know
  // through work (Contacts with a work relationship), recruiters, and every talk that wasn't
  // with family or a friend. Where someone works now is their "work:<person key>" row.
  'network.people': {
    sql: `SELECT c.Key AS key, p.Key AS PersonID, p.Name AS PersonName, p.LinkedInSlug, p.Note,
        (SELECT e.Email FROM PersonEmails e WHERE e.PersonID = p.ID AND e.TrashedAt IS NULL ORDER BY e.IsPrimary DESC LIMIT 1) AS Email,
        (SELECT f.Phone FROM PersonPhones f WHERE f.PersonID = p.ID AND f.TrashedAt IS NULL ORDER BY f.IsPrimary DESC LIMIT 1) AS Phone,
        c.Relationship, c.ReachOutEveryDays, o.Key AS OrganizationID, o.Name AS OrgName, w.JobTitle,
        (SELECT i.InteractionDate FROM Interactions i WHERE i.ContactPersonID = p.ID AND i.TrashedAt IS NULL ORDER BY i.InteractionDate DESC, i.CreatedAt DESC LIMIT 1) AS LastDate,
        (SELECT i.InteractionType FROM Interactions i WHERE i.ContactPersonID = p.ID AND i.TrashedAt IS NULL ORDER BY i.InteractionDate DESC, i.CreatedAt DESC LIMIT 1) AS LastType,
        (SELECT count(*) FROM Interactions i WHERE i.ContactPersonID = p.ID AND i.TrashedAt IS NULL) AS Talks,
        (SELECT count(DISTINCT i.JobApplicationID) FROM Interactions i JOIN JobApplications a ON a.ID = i.JobApplicationID AND a.TrashedAt IS NULL WHERE i.ContactPersonID = p.ID AND i.TrashedAt IS NULL) AS Jobs,
        (SELECT r.Key FROM WorkReferences r WHERE r.ReferencePersonID = p.ID AND r.TrashedAt IS NULL AND r.PersonID IS NULL LIMIT 1) AS ReferenceKey
      FROM Contacts c JOIN People p ON p.ID = c.PersonID
        LEFT JOIN PersonOrganizations w ON w.Key = 'work:' || p.Key AND w.TrashedAt IS NULL LEFT JOIN Organizations o ON o.ID = w.OrganizationID AND o.TrashedAt IS NULL
      WHERE c.TrashedAt IS NULL AND p.TrashedAt IS NULL AND c.Relationship IN ('Coworker', 'Client', 'Mentor')
      ORDER BY p.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Contacts', 'People', 'PersonEmails', 'PersonPhones', 'PersonOrganizations', 'Organizations', 'Interactions', 'JobApplications', 'WorkReferences'],
    bind: () => [],
    shape: 'rows',
  },
  'network.recruiters': {
    sql: `SELECT c.Key AS key, p.Key AS PersonID, p.Name AS PersonName, p.LinkedInSlug, p.Note,
        (SELECT e.Email FROM PersonEmails e WHERE e.PersonID = p.ID AND e.TrashedAt IS NULL ORDER BY e.IsPrimary DESC LIMIT 1) AS Email,
        (SELECT f.Phone FROM PersonPhones f WHERE f.PersonID = p.ID AND f.TrashedAt IS NULL ORDER BY f.IsPrimary DESC LIMIT 1) AS Phone,
        c.Relationship, c.ReachOutEveryDays, o.Key AS OrganizationID, o.Name AS OrgName, w.JobTitle,
        (SELECT i.InteractionDate FROM Interactions i WHERE i.ContactPersonID = p.ID AND i.TrashedAt IS NULL ORDER BY i.InteractionDate DESC, i.CreatedAt DESC LIMIT 1) AS LastDate,
        (SELECT i.InteractionType FROM Interactions i WHERE i.ContactPersonID = p.ID AND i.TrashedAt IS NULL ORDER BY i.InteractionDate DESC, i.CreatedAt DESC LIMIT 1) AS LastType,
        (SELECT count(*) FROM Interactions i WHERE i.ContactPersonID = p.ID AND i.TrashedAt IS NULL) AS Talks,
        (SELECT count(DISTINCT i.JobApplicationID) FROM Interactions i JOIN JobApplications a ON a.ID = i.JobApplicationID AND a.TrashedAt IS NULL WHERE i.ContactPersonID = p.ID AND i.TrashedAt IS NULL) AS Jobs,
        (SELECT r.Key FROM WorkReferences r WHERE r.ReferencePersonID = p.ID AND r.TrashedAt IS NULL AND r.PersonID IS NULL LIMIT 1) AS ReferenceKey
      FROM Contacts c JOIN People p ON p.ID = c.PersonID
        LEFT JOIN PersonOrganizations w ON w.Key = 'work:' || p.Key AND w.TrashedAt IS NULL LEFT JOIN Organizations o ON o.ID = w.OrganizationID AND o.TrashedAt IS NULL
      WHERE c.TrashedAt IS NULL AND p.TrashedAt IS NULL AND c.Relationship = 'Recruiter'
      ORDER BY p.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Contacts', 'People', 'PersonEmails', 'PersonPhones', 'PersonOrganizations', 'Organizations', 'Interactions', 'JobApplications', 'WorkReferences'],
    bind: () => [],
    shape: 'rows',
  },
  'network.log': {
    sql: `SELECT i.Key AS key, p.Key AS ContactPersonID, p.Name AS PersonName, i.InteractionType, i.InteractionDate, o.Key AS OrganizationID, o.Name AS OrgName,
        a.Key AS JobApplicationID, a.JobTitle, ao.Name AS JobOrg, i.Notes, i.CreatedAt
      FROM Interactions i JOIN People p ON p.ID = i.ContactPersonID LEFT JOIN Organizations o ON o.ID = i.OrganizationID AND o.TrashedAt IS NULL
        LEFT JOIN JobApplications a ON a.ID = i.JobApplicationID AND a.TrashedAt IS NULL LEFT JOIN Organizations ao ON ao.ID = a.OrganizationID
      WHERE i.TrashedAt IS NULL AND i.PersonID IS NULL AND p.TrashedAt IS NULL
        AND NOT EXISTS (SELECT 1 FROM Contacts c WHERE c.PersonID = p.ID AND c.TrashedAt IS NULL AND c.Relationship IN ('Family', 'Friend'))
      ORDER BY i.InteractionDate DESC, i.CreatedAt DESC LIMIT 5000`,
    tables: ['Interactions', 'People', 'Organizations', 'JobApplications', 'Contacts'],
    bind: () => [],
    shape: 'rows',
  },
  'jobs.referenceNames': {
    sql: `SELECT w.Key AS key, p.Name AS name FROM WorkReferences w JOIN People p ON p.ID = w.ReferencePersonID WHERE w.TrashedAt IS NULL AND w.PersonID IS NULL AND w.IsActive = 1 ORDER BY p.Name COLLATE NOCASE`,
    tables: ['WorkReferences', 'People'],
    bind: () => [],
    shape: 'rows',
  },
  'people.names': {
    sql: 'SELECT Key AS key, Name AS name FROM People WHERE TrashedAt IS NULL ORDER BY Name COLLATE NOCASE LIMIT 20000',
    tables: ['People'],
    bind: () => [],
    shape: 'rows',
  },
  'resume.jobNames': {
    sql: `SELECT p.Key AS key, coalesce(p.JobTitle || ', ', '') || o.Name || CASE WHEN p.Location IS NOT NULL THEN ' (' || p.Location || ')' WHEN p.WorkArrangement = 'Remote' THEN ' (Remote)' ELSE '' END AS name
      FROM PersonOrganizations p JOIN Organizations o ON o.ID = p.OrganizationID
      WHERE p.TrashedAt IS NULL AND p.PersonID IS NULL ORDER BY p.EndDate IS NOT NULL, p.EndDate DESC, p.StartDate DESC`,
    tables: ['PersonOrganizations', 'Organizations'],
    bind: () => [],
    shape: 'rows',
  },
  'resume.jobs': {
    sql: `SELECT x.Key AS key, x.JobTitle, o.Key AS OrganizationID, o.Name AS OrgName, x.EmploymentType, x.WorkArrangement, x.Location, x.PlaceKey, x.StartDate, x.EndDate, x.Description,
        s.Key AS SupervisorPersonID, s.Name AS SupervisorName, x.ReasonForLeaving,
        (SELECT json_group_array(json_object('key', b.Key, 'name', b.Name)) FROM (SELECT Key, Name FROM Achievements b WHERE b.PersonOrganizationID = x.ID AND b.TrashedAt IS NULL AND b.AchievementType = 'Accomplishment' ORDER BY b.AchievedDate, b.CreatedAt) b) AS Bullets,
        ${RES('PersonOrganizationID')}
      FROM PersonOrganizations x JOIN Organizations o ON o.ID = x.OrganizationID LEFT JOIN People s ON s.ID = x.SupervisorPersonID
      WHERE x.TrashedAt IS NULL AND x.PersonID IS NULL ORDER BY x.EndDate IS NOT NULL, x.EndDate DESC, x.StartDate DESC`,
    tables: ['PersonOrganizations', 'Organizations', 'People', 'Achievements', 'ResumeItems', 'Resumes'],
    bind: () => [],
    shape: 'rows',
  },
  'resume.skills': {
    sql: `SELECT x.Key AS key, s.Key AS SkillID, s.Name AS SkillName, c.Name AS Category, x.Proficiency, x.YearsOfExperience, ${RES('PersonSkillID')}
      FROM PersonSkills x JOIN Skills s ON s.ID = x.SkillID LEFT JOIN Skills c ON c.ID = s.ParentID
      WHERE x.TrashedAt IS NULL AND x.PersonID IS NULL
      ORDER BY c.Name IS NULL, c.Name COLLATE NOCASE, CASE x.Proficiency WHEN 'Expert' THEN 0 WHEN 'Advanced' THEN 1 WHEN 'Intermediate' THEN 2 WHEN 'Beginner' THEN 3 ELSE 4 END, s.Name COLLATE NOCASE`,
    tables: ['PersonSkills', 'Skills', 'ResumeItems', 'Resumes'],
    bind: () => [],
    shape: 'rows',
  },
  'resume.skillNames': {
    sql: 'SELECT Key AS key, Name AS name FROM Skills WHERE TrashedAt IS NULL ORDER BY Name COLLATE NOCASE',
    tables: ['Skills'],
    bind: () => [],
    shape: 'rows',
  },
  'resume.achievements': {
    sql: `SELECT x.Key AS key, x.AchievementType, x.Name, x.Description, j.Key AS PersonOrganizationID, j.JobTitle, o.Name AS JobOrg, x.AchievedDate, x.URL, ${RES('AchievementID')}
      FROM Achievements x LEFT JOIN PersonOrganizations j ON j.ID = x.PersonOrganizationID AND j.TrashedAt IS NULL LEFT JOIN Organizations o ON o.ID = j.OrganizationID
      WHERE x.TrashedAt IS NULL AND x.PersonID IS NULL ORDER BY x.AchievementType <> 'Accomplishment', j.StartDate DESC, x.AchievedDate IS NULL, x.AchievedDate DESC, x.CreatedAt LIMIT 5000`,
    tables: ['Achievements', 'PersonOrganizations', 'Organizations', 'ResumeItems', 'Resumes'],
    bind: () => [],
    shape: 'rows',
  },
  'resume.certs': {
    sql: `SELECT x.Key AS key, c.Key AS CertificationID, c.Name AS CertName, c.Abbreviation, o.Name AS Issuer, o.Key AS IssuerKey, x.Status, x.CredentialID, x.IssueDate, x.ExpirationDate, x.CredentialURL, ${RES('PersonCertificationID')}
      FROM PersonCertifications x JOIN Certifications c ON c.ID = x.CertificationID JOIN Organizations o ON o.ID = c.IssuingOrganizationID
      WHERE x.TrashedAt IS NULL AND x.PersonID IS NULL ORDER BY x.Status = 'Expired', x.Status = 'In Progress', x.IssueDate DESC`,
    tables: ['PersonCertifications', 'Certifications', 'Organizations', 'ResumeItems', 'Resumes'],
    bind: () => [],
    shape: 'rows',
  },
  'resume.certNames': {
    sql: `SELECT c.Key AS key, c.Name || ' (' || o.Name || ')' AS name, c.Name AS cert, o.Name AS issuer FROM Certifications c JOIN Organizations o ON o.ID = c.IssuingOrganizationID WHERE c.TrashedAt IS NULL ORDER BY c.Name COLLATE NOCASE`,
    tables: ['Certifications', 'Organizations'],
    bind: () => [],
    shape: 'rows',
  },
  'resume.resumes': {
    sql: `SELECT x.Key AS key, x.Name, x.Summary, x.IsDefault, x.CreatedAt,
        (SELECT count(*) FROM ResumeItems i WHERE i.ResumeID = x.ID AND i.TrashedAt IS NULL AND i.PersonOrganizationID IS NOT NULL) AS Jobs,
        (SELECT count(*) FROM ResumeItems i WHERE i.ResumeID = x.ID AND i.TrashedAt IS NULL AND i.AchievementID IS NOT NULL) AS Achievements,
        (SELECT count(*) FROM ResumeItems i WHERE i.ResumeID = x.ID AND i.TrashedAt IS NULL AND i.PersonSkillID IS NOT NULL) AS Skills,
        (SELECT count(*) FROM ResumeItems i WHERE i.ResumeID = x.ID AND i.TrashedAt IS NULL AND i.PersonCertificationID IS NOT NULL) AS Certs,
        (SELECT count(*) FROM ResumeItems i WHERE i.ResumeID = x.ID AND i.TrashedAt IS NULL AND i.PersonEducationID IS NOT NULL) AS Schools,
        (SELECT count(*) FROM JobApplications a WHERE a.ResumeID = x.ID AND a.TrashedAt IS NULL) AS Sent
      FROM Resumes x WHERE x.TrashedAt IS NULL AND x.PersonID IS NULL ORDER BY x.IsDefault DESC, x.Name COLLATE NOCASE`,
    tables: ['Resumes', 'ResumeItems', 'JobApplications'],
    bind: () => [],
    shape: 'rows',
  },
  'resume.names': {
    sql: 'SELECT Key AS key, Name AS name FROM Resumes WHERE TrashedAt IS NULL AND PersonID IS NULL ORDER BY IsDefault DESC, Name COLLATE NOCASE',
    tables: ['Resumes'],
    bind: () => [],
    shape: 'rows',
  },
  'resume.letters': {
    sql: `SELECT x.Key AS key, x.Name, x.Content, x.CreatedAt, (SELECT count(*) FROM JobApplications a WHERE a.CoverLetterID = x.ID AND a.TrashedAt IS NULL) AS Sent
      FROM CoverLetters x WHERE x.TrashedAt IS NULL AND x.PersonID IS NULL ORDER BY x.Name COLLATE NOCASE`,
    tables: ['CoverLetters', 'JobApplications'],
    bind: () => [],
    shape: 'rows',
  },
  'resume.letterNames': {
    sql: 'SELECT Key AS key, Name AS name FROM CoverLetters WHERE TrashedAt IS NULL AND PersonID IS NULL ORDER BY Name COLLATE NOCASE',
    tables: ['CoverLetters'],
    bind: () => [],
    shape: 'rows',
  },
  // A résumé version's entries, for its page: each with its kind and what it says.
  // Every entry a résumé can hold, for "Start with everything": kind and key.
  'resume.entries': {
    sql: `SELECT 'PersonOrganizationID' AS name, Key AS key FROM PersonOrganizations WHERE TrashedAt IS NULL AND PersonID IS NULL
      UNION ALL SELECT 'PersonSkillID', Key FROM PersonSkills WHERE TrashedAt IS NULL AND PersonID IS NULL
      UNION ALL SELECT 'AchievementID', Key FROM Achievements WHERE TrashedAt IS NULL AND PersonID IS NULL
      UNION ALL SELECT 'PersonCertificationID', Key FROM PersonCertifications WHERE TrashedAt IS NULL AND PersonID IS NULL AND Status <> 'Expired'
      UNION ALL SELECT 'PersonEducationID', Key FROM PersonEducation WHERE TrashedAt IS NULL AND PersonID IS NULL`,
    tables: ['PersonOrganizations', 'PersonSkills', 'Achievements', 'PersonCertifications', 'PersonEducation'],
    bind: () => [],
    shape: 'rows',
  },
  'resume.items': {
    sql: `SELECT i.Key AS key, i.SortOrder, i.CustomText,
        j.Key AS jobKey, a.Key AS achievementKey, k.Key AS skillKey, c.Key AS certKey, e.Key AS schoolKey
      FROM ResumeItems i JOIN Resumes r ON r.ID = i.ResumeID
        LEFT JOIN PersonOrganizations j ON j.ID = i.PersonOrganizationID AND j.TrashedAt IS NULL LEFT JOIN Achievements a ON a.ID = i.AchievementID AND a.TrashedAt IS NULL
        LEFT JOIN PersonSkills k ON k.ID = i.PersonSkillID AND k.TrashedAt IS NULL LEFT JOIN PersonCertifications c ON c.ID = i.PersonCertificationID AND c.TrashedAt IS NULL
        LEFT JOIN PersonEducation e ON e.ID = i.PersonEducationID AND e.TrashedAt IS NULL
      WHERE r.Key = ?1 AND i.TrashedAt IS NULL ORDER BY i.SortOrder, i.CreatedAt`,
    tables: ['ResumeItems', 'Resumes', 'PersonOrganizations', 'Achievements', 'PersonSkills', 'PersonCertifications', 'PersonEducation'],
    bind: (/** @type {{ resume: string }} */ p) => [p.resume],
    shape: 'rows',
  },
  'career.certNames': {
    sql: 'SELECT Key AS key FROM Certifications WHERE TrashedAt IS NULL',
    tables: ['Certifications'],
    bind: () => [],
    shape: 'rows',
  },

  // Lists (redesign): every list with how many items and how many are checked; newest first.
  // Organizations you've called or written to (Organizations > Contacts): the latest contact with each,
  // who you spoke to and what was noted, newest first.
  'organizations.calls': {
    sql: `SELECT o.Key AS org, o.Name AS name, o.SupportURL AS support, i.InteractionDate AS last, i.InteractionType AS way, i.Notes AS notes, p.Name AS who,
        (SELECT count(*) FROM Interactions j WHERE j.OrganizationID = o.ID AND j.TrashedAt IS NULL) AS n
      FROM Organizations o
        JOIN Interactions i ON i.ID = (SELECT j.ID FROM Interactions j WHERE j.OrganizationID = o.ID AND j.TrashedAt IS NULL ORDER BY j.InteractionDate DESC, j.CreatedAt DESC LIMIT 1)
        LEFT JOIN People p ON p.ID = i.ContactPersonID
      WHERE o.TrashedAt IS NULL ORDER BY i.InteractionDate DESC, o.Name COLLATE NOCASE LIMIT 500`,
    tables: ['Organizations', 'Interactions', 'People'],
    bind: () => [],
    shape: 'rows',
  },
  // Parenting > Growth chart: a child's saved weights, heights and head sizes (HealthMeasurements
  // naming them; head size is an Other row named "Head circumference"), newest first.
  'parenting.growth': {
    sql: `SELECT m.Key AS key, m.MeasurementType AS type, m.Value AS value, m.Unit AS unit, m.MeasuredAt AS at
      FROM HealthMeasurements m JOIN People p ON p.ID = m.PersonID
      WHERE p.Key = ?1 AND m.TrashedAt IS NULL
        AND (m.MeasurementType IN ('Weight', 'Height') OR (m.MeasurementType = 'Other' AND m.Name = 'Head circumference'))
      ORDER BY m.MeasuredAt DESC LIMIT 600`,
    tables: ['HealthMeasurements', 'People'],
    bind: (p) => [p.key ?? ''],
    shape: 'rows',
  },
  'lists.all': {
    sql: `SELECT l.Key AS key, l.Name AS name, l.Description AS about, l.ListType AS type, l.IsOrdered AS ordered, l.CreatedAt AS createdAt,
        (SELECT count(*) FROM ListItems i WHERE i.ListID = l.ID) AS n, (SELECT count(*) FROM ListItems i WHERE i.ListID = l.ID AND i.IsChecked = 1) AS done
      FROM Lists l WHERE l.TrashedAt IS NULL ORDER BY l.CreatedAt DESC`,
    tables: ['Lists', 'ListItems'],
    bind: () => [],
    shape: 'rows',
  },
  // One list's items, in their order (then when added).
  'lists.items': {
    sql: `SELECT i.Key AS key, i.Text AS text, i.IsChecked AS checked, i.SortOrder AS sort, i.Notes AS notes, i.EntityType AS entityType, i.EntityKey AS entityKey
      FROM ListItems i JOIN Lists l ON l.ID = i.ListID WHERE l.Key = ?1 ORDER BY i.SortOrder IS NULL, i.SortOrder, i.CreatedAt`,
    tables: ['Lists', 'ListItems'],
    bind: (p) => [p.key],
    shape: 'rows',
  },

  // Products (December 11): newest first.
  'products.list': {
    sql: `SELECT Key AS key, ProductURL AS url, Name AS title, Store AS store, ImageURL AS image, Price AS price, CurrencyCode AS currency, InStock AS inStock,
        LowestPrice AS lowest, LowestPriceAt AS lowestAt, TargetPrice AS target, Status AS status, Notes AS notes, TargetToldAt AS toldAt, CheckedAt AS checkedAt, Problem AS problem, CreatedAt AS createdAt,
        (SELECT json_group_array(json_object('at', x.CreatedAt, 'price', x.Price)) FROM (SELECT CreatedAt, Price FROM ProductPrices WHERE ProductID = p.ID ORDER BY CreatedAt) x) AS prices,
        (SELECT count(*) FROM ProductPrices WHERE ProductID = p.ID) AS priceRows
      FROM Products p ORDER BY Position DESC, CreatedAt DESC`,
    tables: ['Products', 'ProductPrices'],
    bind: () => [],
    shape: 'rows',
  },

  // Shopping, Wishlist (December 16): what's on your Wishlist lists and not yet checked off, and
  // gift ideas not bought yet, with whom each is for.
  'products.wishlist': {
    sql: `SELECT 'list' AS kind, i.Key AS key, i.Text AS name, l.Name AS list, NULL AS person, NULL AS url, NULL AS price, i.Notes AS notes, i.CreatedAt AS createdAt
      FROM ListItems i JOIN Lists l ON l.ID = i.ListID
      WHERE l.TrashedAt IS NULL AND l.ListType = 'Wishlist' AND i.TrashedAt IS NULL AND i.IsChecked = 0 AND i.Text IS NOT NULL
      UNION ALL
      SELECT 'gift', g.Key, g.Name, NULL, p.Name, g.URL, g.EstimatedPrice, g.Notes, g.CreatedAt
      FROM GiftIdeas g LEFT JOIN People p ON p.ID = g.ForPersonID WHERE g.TrashedAt IS NULL AND g.Status = 'Idea'
      ORDER BY createdAt DESC LIMIT 500`,
    tables: ['Lists', 'ListItems', 'GiftIdeas', 'People'],
    bind: () => [],
    shape: 'rows',
  },
  // Shopping, Purchases (December 16): things you own with a purchase date or a warranty (a
  // bought product becomes one), and your devices, newest bought first.
  'products.purchases': {
    sql: `SELECT * FROM (SELECT 'thing' AS kind, g.Key AS key, g.Name AS name, g.PurchaseDate AS purchased, g.PurchasePrice AS price, g.CurrencyCode AS currency, g.WarrantyEndDate AS warranty, NULL AS store
      FROM Belongings g WHERE g.TrashedAt IS NULL AND (g.PurchaseDate IS NOT NULL OR g.WarrantyEndDate IS NOT NULL)
      UNION ALL
      SELECT 'device', i.Key, coalesce(i.Name, o.Name || ' ' || m.Name), i.PurchaseDate, i.PurchasePrice, i.CurrencyCode, i.WarrantyEndDate, v.Name
      FROM HardwareItems i JOIN HardwareModels m ON m.ID = i.HardwareModelID JOIN Organizations o ON o.ID = m.ManufacturerOrganizationID
      LEFT JOIN Organizations v ON v.ID = i.VendorOrganizationID
      WHERE i.TrashedAt IS NULL AND i.Status NOT IN ('Sold', 'Lost') AND (i.PurchaseDate IS NOT NULL OR i.WarrantyEndDate IS NOT NULL)
      ) ORDER BY purchased IS NULL, purchased DESC, name COLLATE NOCASE LIMIT 500`,
    tables: ['Belongings', 'HardwareItems', 'HardwareModels', 'Organizations'],
    bind: () => [],
    shape: 'rows',
  },

  // What changed (modules redesign, December 15): everything your modules noticed since ?1,
  // newest first. Watch hits (words, weather warnings and the kinds to come), new lowest
  // prices, job applications that moved, and new posts counted by section (never a private category's).
  'changed.hits': {
    sql: `SELECT h.Key AS key, h.FoundAt AS at, h.Summary AS title, h.URL AS path, w.Name AS watch, w.WatchType AS kind
      FROM WatchHits h JOIN Watches w ON w.ID = h.WatchID
      WHERE h.TrashedAt IS NULL AND w.TrashedAt IS NULL AND h.FoundAt >= ?1 ORDER BY h.FoundAt DESC LIMIT 100`,
    tables: ['Watches', 'WatchHits'],
    bind: (p) => [p.since ?? 0],
    shape: 'rows',
  },
  'changed.prices': {
    sql: `SELECT Key AS key, Name AS title, Store AS store, Price AS price, CurrencyCode AS currency, TargetPrice AS target, LowestPriceAt AS at
      FROM Products WHERE Status = 'Watching' AND LowestPriceAt >= ?1 AND Price IS NOT NULL AND Price <= LowestPrice ORDER BY LowestPriceAt DESC LIMIT 50`,
    tables: ['Products'],
    bind: (p) => [p.since ?? 0],
    shape: 'rows',
  },
  'changed.jobs': {
    sql: `SELECT a.Key AS key, a.JobTitle AS title, o.Name AS company, a.Status AS stage, a.StatusAt AS at
      FROM JobApplications a JOIN Organizations o ON o.ID = a.OrganizationID WHERE a.TrashedAt IS NULL AND a.StatusAt >= ?1 ORDER BY a.StatusAt DESC LIMIT 50`,
    tables: ['JobApplications', 'Organizations'],
    bind: (p) => [p.since ?? 0],
    shape: 'rows',
  },
  'changed.posts': {
    sql: `SELECT lower(p.Section) AS section, count(*) AS n, max(p.CreatedAt) AS at FROM Posts p
      WHERE p.IsUnread AND p.CreatedAt >= ?1 AND p.PublishedAt >= ?2 - ${14 * DAY} AND ${NOT_PRIVATE('p')} GROUP BY p.Section ORDER BY at DESC`,
    tables: ['Posts'],
    // News is what's new and recent: a show's back catalog, brought in when it's followed, isn't (Podcasts offers to tidy it).
    bind: (p) => [p.since ?? 0, p.now ?? Date.now()],
    shape: 'rows',
  },

  // Watches (December 11): in your order.
  'watches.list': {
    // seen: what each has told, by DedupeKey; hits: the latest 20, newest first.
    sql: `SELECT w.Key AS key, w.WatchType AS kind, w.Name AS name, w.Rule AS target,
        CASE WHEN w.IsActive = 0 THEN 1 END AS pausedAt, w.LastCheckedAt AS checkedAt, w.CreatedAt AS createdAt,
        (SELECT json_group_array(h.DedupeKey) FROM WatchHits h WHERE h.WatchID = w.ID) AS seen,
        (SELECT json_group_array(json_object('at', x.FoundAt, 'title', x.Summary, 'path', x.URL))
          FROM (SELECT * FROM WatchHits h WHERE h.WatchID = w.ID AND h.TrashedAt IS NULL ORDER BY h.FoundAt DESC, h.ID DESC LIMIT 20) x) AS hits
      FROM Watches w WHERE w.TrashedAt IS NULL ORDER BY w.Position, w.CreatedAt`,
    tables: ['Watches', 'WatchHits'],
    bind: () => [],
    shape: 'rows',
  },
  // A words watch: titles that arrived after ?1 holding the words (?2, a LIKE pattern, lower
  // case), in the sections named in ?3 ('|articles|forums|', or none for all); never a private category's.
  'watches.words': {
    sql: `SELECT i.Key AS key, i.Name AS title, lower(i.Section) AS section, i.CreatedAt AS at FROM Posts i
      WHERE i.CreatedAt > ?1 AND NOT i.InTrash AND lower(i.Name) LIKE ?2 ESCAPE '\\'
        AND (?3 IS NULL OR instr(?3, '|' || lower(i.Section) || '|') > 0) AND ${NOT_PRIVATE('i')}
      ORDER BY i.CreatedAt LIMIT 50`,
    tables: ['Posts'],
    bind: (p) => [p.since ?? 0, p.like, p.sections ?? null],
    shape: 'rows',
  },

  // ------------------------------------------------------------------ the Journal (R12)
  // Entries newest day first: searched (JournalSearch), by status, one day, a tag, or a span of days.
  'journal.list': {
    sql: `SELECT ${JOURNAL_ROW}, count(*) OVER () AS shown
      FROM JournalEntries j LEFT JOIN Categories c ON c.ID = j.CategoryID AND c.TrashedAt IS NULL
      WHERE j.TrashedAt IS NULL AND (?1 IS NULL OR j.Status = ?1)
        AND (?2 IS NULL OR j.ID IN (SELECT rowid FROM JournalSearch WHERE JournalSearch MATCH ?2))
        AND (?3 IS NULL OR j.EntryDate = ?3)
        AND (?4 IS NULL OR j.ID IN (SELECT jt.EntryID FROM JournalTags jt JOIN Tags g ON g.ID = jt.TagID WHERE g.Key = ?4))
        AND (?6 IS NULL OR j.EntryDate >= ?6) AND (?7 IS NULL OR j.EntryDate <= ?7)
      ORDER BY j.EntryDate DESC, j.CreatedAt DESC LIMIT ?5`,
    tables: JOURNAL_TABLES,
    bind: (p) => [p.status || null, p.fts || null, p.day || null, p.tag || null, p.limit ?? 200, p.from || null, p.to || null],
    shape: 'rows',
  },
  // How many entries, and how many are drafts.
  'journal.counts': {
    sql: `SELECT count(*) AS total, coalesce(sum(Status = 'Draft'), 0) AS drafts FROM JournalEntries WHERE TrashedAt IS NULL`,
    tables: ['JournalEntries'],
    bind: () => [],
    shape: 'row',
  },
  // On this day (14.2.1): entries about the same month and day in earlier years, newest first.
  'journal.onThisDay': {
    sql: `SELECT ${JOURNAL_ROW}, CAST(substr(?1, 1, 4) AS INTEGER) - CAST(substr(j.EntryDate, 1, 4) AS INTEGER) AS yearsAgo
      FROM JournalEntries j LEFT JOIN Categories c ON c.ID = j.CategoryID AND c.TrashedAt IS NULL
      WHERE j.TrashedAt IS NULL AND substr(j.EntryDate, 6) = substr(?1, 6) AND j.EntryDate < ?1 ORDER BY j.EntryDate DESC LIMIT 10`,
    tables: JOURNAL_TABLES,
    bind: (p) => [p.today ?? ''],
    shape: 'rows',
  },
  // On this day for your notes (14.2.1): highlights and notes with words made on this day in
  // earlier years (?1: each year's start and end here, with how many years ago, from
  // sameDayBefore in core/time.js), on nothing trashed or private; the nearest year first.
  'notes.onThisDay': {
    sql: `SELECT m.Key AS key, m.Kind AS kind, m.Quote AS quote, m.Note AS note, m.AtSeconds AS atSeconds, m.CreatedAt AS createdAt,
        i.Key AS itemKey, i.Name AS itemTitle, lower(coalesce(i.Section, s.Section)) AS section, s.Key AS sourceKey,
        coalesce(s.Name, (SELECT s2.Name FROM Feeds s2 WHERE s2.ID = i.FeedID)) AS sourceName, json_extract(r.value, '$[2]') AS yearsAgo
      FROM json_each(?1) r JOIN Highlights m ON m.TrashedAt IS NULL AND m.CreatedAt >= json_extract(r.value, '$[0]') AND m.CreatedAt < json_extract(r.value, '$[1]')
        LEFT JOIN Posts i ON i.ID = m.PostID LEFT JOIN Feeds s ON s.ID = m.FeedID
      WHERE (coalesce(m.Quote, '') <> '' OR coalesce(m.Note, '') <> '')
        AND (i.ID IS NULL OR NOT i.InTrash) AND ${NOT_PRIVATE('i')} AND (s.ID IS NULL OR s.TrashedAt IS NULL)
      ORDER BY yearsAgo, m.CreatedAt, m.ID LIMIT ?2`,
    tables: ['Highlights', 'Posts', 'Feeds', 'Settings', 'Categories'],
    bind: (p) => [JSON.stringify(p.days ?? []), p.limit ?? 5],
    shape: 'rows',
  },
  // The Calendar's month: each day you wrote, with how many entries.
  'journal.days': {
    sql: `SELECT EntryDate AS date, count(*) AS n FROM JournalEntries WHERE TrashedAt IS NULL AND EntryDate BETWEEN ?1 AND ?2 GROUP BY EntryDate`,
    tables: ['JournalEntries'],
    bind: (p) => [p.from ?? '', p.to ?? ''],
    shape: 'rows',
  },
  // Check-ins (14.5): one day's, and a month's for the Journal's calendar.
  'checkins.day': {
    sql: `SELECT Day AS day, Mood AS mood, Energy AS energy, 1 AS saved FROM DayCheckIns WHERE Day = ?`,
    tables: ['DayCheckIns'],
    bind: (p) => [p.day ?? ''],
    shape: 'row',
  },
  'checkins.range': {
    sql: `SELECT Day AS day, Mood AS mood, Energy AS energy FROM DayCheckIns WHERE Day BETWEEN ?1 AND ?2 AND (Mood IS NOT NULL OR Energy IS NOT NULL) ORDER BY Day`,
    tables: ['DayCheckIns'],
    bind: (p) => [p.from ?? '', p.to ?? ''],
    shape: 'rows',
  },
  'journal.item': {
    sql: `SELECT j.Key AS key, j.Title AS title, j.Body AS body, j.EntryDate AS date, j.Status AS status, c.Key AS categoryKey,
        j.TrashedAt AS trashedAt, j.CreatedAt AS createdAt, j.UpdatedAt AS updatedAt
      FROM JournalEntries j LEFT JOIN Categories c ON c.ID = j.CategoryID WHERE j.Key = ?`,
    tables: ['JournalEntries', 'Categories'],
    bind: (p) => [p.key ?? ''],
    shape: 'row',
  },
  // From your day (14.1.3): what you did on an entry's day, offered to link. ?1 and ?2 bound the
  // day here; ?3 the entry, so what it already links is left out. Read, heard or watched means
  // some progress made (marking a whole list read isn't reading it), or a favorite or a note
  // made that day; events you said you're going to that fall on it; tasks done that day.
  // Private categories stay out (0.19); what was opened while history was paused left no trace.
  'journal.fromDay': {
    sql: `SELECT * FROM (SELECT 'Posts' AS tbl, i.Key AS key, i.Name AS name, lower(i.Section) AS section,
          CASE WHEN i.FavoritedAt >= ?1 AND i.FavoritedAt < ?2 THEN 'favorite'
            WHEN EXISTS (SELECT 1 FROM Highlights m WHERE m.PostID = i.ID AND m.TrashedAt IS NULL AND m.CreatedAt >= ?1 AND m.CreatedAt < ?2) THEN 'noted'
            WHEN i.ReadAt >= ?1 AND i.ReadAt < ?2 THEN 'finished' ELSE 'partway' END AS why,
          max(coalesce(i.ReadAt, 0), coalesce(i.ProgressAt, 0), coalesce(i.FavoritedAt, 0)) AS at
        FROM Posts i
        WHERE NOT i.InTrash AND i.Section <> 'Events' AND ${NOT_PRIVATE('i')}
          AND ((i.Progress > 0 AND ((i.ReadAt >= ?1 AND i.ReadAt < ?2) OR (i.ProgressAt >= ?1 AND i.ProgressAt < ?2)))
            OR (i.FavoritedAt >= ?1 AND i.FavoritedAt < ?2)
            OR i.ID IN (SELECT m.PostID FROM Highlights m WHERE m.PostID IS NOT NULL AND m.TrashedAt IS NULL AND m.CreatedAt >= ?1 AND m.CreatedAt < ?2))
          AND NOT EXISTS (SELECT 1 FROM JournalLinks l JOIN JournalEntries j ON j.ID = l.EntryID WHERE j.Key = ?3 AND l.TargetTable = 'Posts' AND l.TargetKey = i.Key AND l.LinkedAt IS NOT NULL)
        ORDER BY at DESC LIMIT 16)
      UNION ALL SELECT * FROM (SELECT 'Posts', i.Key, i.Name, 'events', 'going', e.StartsAt AS at
        FROM Posts i JOIN EventDetails e ON e.PostID = i.ID
        WHERE NOT i.InTrash AND e.Going = 'Going' AND e.Status <> 'Canceled' AND ${NOT_PRIVATE('i')}
          -- An all-day event's date is midnight UTC of its day: it's on this day by ?4 and ?5, the day written that way.
          AND (CASE WHEN e.IsAllDay THEN (e.StartsAt >= ?4 AND e.StartsAt < ?5) OR EXISTS (SELECT 1 FROM EventDates d WHERE d.PostID = i.ID AND d.StartsAt >= ?4 AND d.StartsAt < ?5)
            ELSE (e.StartsAt >= ?1 AND e.StartsAt < ?2) OR EXISTS (SELECT 1 FROM EventDates d WHERE d.PostID = i.ID AND d.StartsAt >= ?1 AND d.StartsAt < ?2) END)
          AND NOT EXISTS (SELECT 1 FROM JournalLinks l JOIN JournalEntries j ON j.ID = l.EntryID WHERE j.Key = ?3 AND l.TargetTable = 'Posts' AND l.TargetKey = i.Key AND l.LinkedAt IS NOT NULL)
        ORDER BY at LIMIT 6)
      UNION ALL SELECT * FROM (SELECT 'Tasks', t.Key, t.Title, NULL, 'done', t.CompletedAt FROM Tasks t
        WHERE t.TrashedAt IS NULL AND t.Status = 'Done' AND t.CompletedAt >= ?1 AND t.CompletedAt < ?2
          AND NOT EXISTS (SELECT 1 FROM JournalLinks l JOIN JournalEntries j ON j.ID = l.EntryID WHERE j.Key = ?3 AND l.TargetTable = 'Tasks' AND l.TargetKey = t.Key AND l.LinkedAt IS NOT NULL)
        ORDER BY t.CompletedAt DESC LIMIT 10)`,
    tables: ['Posts', 'Highlights', 'EventDetails', 'EventDates', 'Tasks', 'JournalLinks', 'JournalEntries', 'Settings', 'Categories'],
    bind: (p) => [p.start ?? 0, p.end ?? 0, p.key ?? '', allDayOf(p.start ?? 0), (allDayOf(p.start ?? 0) ?? 0) + 86_400_000],
    shape: 'rows',
  },
  'journal.links': {
    sql: `SELECT ${JOURNAL_LINK} AS link FROM JournalLinks l WHERE l.EntryID = (SELECT ID FROM JournalEntries WHERE Key = ?) AND l.LinkedAt IS NOT NULL ORDER BY l.CreatedAt`,
    tables: ['JournalLinks', 'JournalEntries', 'Posts', 'People', 'Tasks', 'Projects', 'Feeds'],
    bind: (p) => [p.key ?? ''],
    shape: 'rows',
  },
  'journal.tagsOf': {
    sql: `SELECT g.Key AS key, g.Name AS name FROM JournalTags jt JOIN Tags g ON g.ID = jt.TagID WHERE jt.EntryID = (SELECT ID FROM JournalEntries WHERE Key = ?) AND g.TrashedAt IS NULL ORDER BY g.Name COLLATE NOCASE`,
    tables: ['JournalTags', 'Tags', 'JournalEntries'],
    bind: (p) => [p.key ?? ''],
    shape: 'rows',
  },
  // The tags on any entry, for the filter.
  'journal.tags': {
    sql: `SELECT g.Key AS key, g.Name AS name, count(*) AS n FROM JournalTags jt JOIN Tags g ON g.ID = jt.TagID JOIN JournalEntries j ON j.ID = jt.EntryID
      WHERE g.TrashedAt IS NULL AND j.TrashedAt IS NULL GROUP BY g.ID ORDER BY g.Name COLLATE NOCASE`,
    tables: ['JournalTags', 'Tags', 'JournalEntries'],
    bind: () => [],
    shape: 'rows',
  },
  // Export (14.3): entries with their whole text, all or the ones named.
  'journal.export': {
    sql: `SELECT j.Key AS key, j.Title AS title, j.EntryDate AS date, j.Status AS status, j.Body AS body,
        (SELECT json_group_array(g.Name) FROM JournalTags jt JOIN Tags g ON g.ID = jt.TagID WHERE jt.EntryID = j.ID AND g.TrashedAt IS NULL) AS tags,
        (SELECT json_group_array(${JOURNAL_LINK}) FROM JournalLinks l WHERE l.EntryID = j.ID AND l.LinkedAt IS NOT NULL) AS links
      FROM JournalEntries j WHERE j.TrashedAt IS NULL AND (?1 IS NULL OR j.Key IN (SELECT value FROM json_each(?1))) ORDER BY j.EntryDate, j.CreatedAt`,
    tables: JOURNAL_TABLES,
    bind: (p) => [p.keys ? JSON.stringify(p.keys) : null],
    shape: 'rows',
  },
  // Link to…: what an entry can link to, matching the words typed (newest first), or the latest when nothing is typed.
  // Tasks' stats (5.6.1; app/TaskStats.jsx): what was completed since a time (when, whether
  // by its due, its project, from a post or typed), and the time logged with the timer.
  'tasks.statsDone': {
    sql: `SELECT e.At AS at, t.DueAt AS dueAt, t.DueHasTime AS dueHasTime, p.Name AS project, t.FromItemID IS NOT NULL AS fromPost
      FROM TaskEvents e JOIN Tasks t ON t.ID = e.TaskID LEFT JOIN Projects p ON p.ID = t.ProjectID
      WHERE e.Kind IN ('Done', 'Repeated') AND e.At >= ?1 AND t.TrashedAt IS NULL`,
    tables: ['TaskEvents', 'Tasks', 'Projects'],
    bind: (p) => [p.since ?? 0],
    shape: 'rows',
  },
  'tasks.statsTime': {
    sql: `SELECT e.At AS at, json_extract(e.Detail, '$.minutes') AS minutes, t.Title AS title, p.Name AS project
      FROM TaskEvents e JOIN Tasks t ON t.ID = e.TaskID LEFT JOIN Projects p ON p.ID = t.ProjectID
      WHERE e.Kind = 'Time' AND e.At >= ?1 AND t.TrashedAt IS NULL`,
    tables: ['TaskEvents', 'Tasks', 'Projects'],
    bind: (p) => [p.since ?? 0],
    shape: 'rows',
  },
  // The requests log (0.18.2): the last 100 requests that left this device, newest first.
  'privacy.requests': {
    sql: `SELECT ID AS id, Timestamp AS at, Purpose AS purpose, Via AS via, Host AS host, Path AS path, Status AS status, Failure AS failure, Ms AS ms, Bytes AS bytes
      FROM Requests ORDER BY ID DESC LIMIT 100`,
    tables: ['Requests'],
    bind: () => [],
    shape: 'rows',
  },
  // Settings, Privacy, Clear (12.12): what has a place kept in it, by section, to forget it
  // (and put it back with Undo).
  'privacy.progress': {
    sql: `SELECT i.Key AS key, i.Progress AS progress FROM Posts i
      WHERE i.Progress > 0 AND i.Section IN (SELECT value FROM json_each(?1)) AND NOT i.InTrash`,
    tables: ['Posts'],
    bind: (p) => [JSON.stringify(p.sections ?? [])],
    shape: 'rows',
  },
  'journal.pick': {
    sql: `SELECT * FROM (SELECT 'Posts' AS tbl, i.Key AS key, i.Name AS name, lower(i.Section) AS section, i.PublishedAt AS at FROM Posts i
          WHERE NOT i.InTrash AND (?1 IS NULL OR i.ID IN (SELECT rowid FROM ItemSearch WHERE ItemSearch MATCH ?1)) ORDER BY i.PublishedAt DESC LIMIT 8)
      UNION ALL SELECT * FROM (SELECT 'People', p.Key, p.Name, NULL, p.CreatedAt FROM People p WHERE p.TrashedAt IS NULL AND (?2 IS NULL OR p.Name LIKE ?2) ORDER BY p.Name LIMIT 4)
      UNION ALL SELECT * FROM (SELECT 'Tasks', t.Key, t.Title, NULL, t.CreatedAt FROM Tasks t WHERE t.TrashedAt IS NULL AND (?2 IS NULL OR t.Title LIKE ?2) ORDER BY t.CreatedAt DESC LIMIT 4)
      UNION ALL SELECT * FROM (SELECT 'Projects', p.Key, p.Name, NULL, p.CreatedAt FROM Projects p WHERE p.TrashedAt IS NULL AND (?2 IS NULL OR p.Name LIKE ?2) ORDER BY p.CreatedAt DESC LIMIT 3)
      UNION ALL SELECT * FROM (SELECT 'Feeds', s.Key, s.Name, lower(s.Section), s.CreatedAt FROM Feeds s WHERE s.TrashedAt IS NULL AND (?2 IS NULL OR s.Name LIKE ?2) ORDER BY s.Name LIMIT 3)`,
    tables: ['Posts', 'People', 'Tasks', 'Projects', 'Feeds'],
    bind: (p) => [p.fts || null, p.like || null],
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
  // Credit (Finances, Round 3).
  'credit.scores': {
    sql: `SELECT x.Key AS key, x.Score, x.Model, x.Bureau, x.Source, x.ScoredDate, x.CreatedAt
      FROM CreditScores x
      WHERE x.TrashedAt IS NULL ORDER BY x.ScoredDate DESC LIMIT 5000`,
    tables: ['CreditScores'],
    bind: () => [],
    shape: 'rows',
  },
  'credit.reports': {
    sql: `SELECT x.Key AS key, x.Bureau, x.PulledDate, x.Source, x.IssuesFound, x.NextFreeDate, x.CreatedAt
      FROM CreditReports x
      WHERE x.TrashedAt IS NULL ORDER BY x.PulledDate DESC LIMIT 5000`,
    tables: ['CreditReports'],
    bind: () => [],
    shape: 'rows',
  },
  'credit.freezes': {
    sql: `SELECT x.Key AS key, x.Bureau, x.Status, x.ChangedDate, x.ThawUntil, x.Notes, x.CreatedAt
      FROM CreditFreezes x
      WHERE x.TrashedAt IS NULL ORDER BY CASE x.Status WHEN 'Thawed' THEN 0 WHEN 'Not Frozen' THEN 1 ELSE 2 END, x.Bureau LIMIT 5000`,
    tables: ['CreditFreezes'],
    bind: () => [],
    shape: 'rows',
  },
  'credit.disputes': {
    sql: `SELECT x.Key AS key, x.Item, x.Bureau, x.SentDate, x.ResponseDueDate, x.Outcome, x.Notes, x.CreatedAt
      FROM CreditDisputes x
      WHERE x.TrashedAt IS NULL ORDER BY x.Outcome <> 'Waiting', x.SentDate DESC LIMIT 5000`,
    tables: ['CreditDisputes'],
    bind: () => [],
    shape: 'rows',
  },
  // Free Stuff (Finances, Round 3).
  'freestuff.opportunities': {
    sql: `SELECT x.Key AS key, x.Name, x.OpportunityType, x.URL, x.EstimatedValue, x.EntryFrequency, x.EndDate, x.Eligibility, x.Status, x.Notes, x.CreatedAt
      FROM FreeOpportunities x
      WHERE x.TrashedAt IS NULL ORDER BY x.Status IN ('Won', 'Ended'), x.EndDate IS NULL, x.EndDate, x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['FreeOpportunities'],
    bind: () => [],
    shape: 'rows',
  },
  'freestuff.wins': {
    sql: `SELECT x.Key AS key, x.Prize, r_FreeOpportunityID.Key AS FreeOpportunityID, r_FreeOpportunityID.Name AS FreeOpportunityName, x.WonDate, x.Value, x.TaxFormExpected, x.ReceivedDate, x.CreatedAt
      FROM FreeWins x LEFT JOIN FreeOpportunities r_FreeOpportunityID ON r_FreeOpportunityID.ID = x.FreeOpportunityID
      WHERE x.TrashedAt IS NULL ORDER BY x.WonDate DESC LIMIT 5000`,
    tables: ['FreeWins', 'FreeOpportunities'],
    bind: () => [],
    shape: 'rows',
  },
  'r3.freeOpportunitiesNames': {
    sql: `SELECT Key AS key, Name AS name FROM FreeOpportunities WHERE TrashedAt IS NULL ORDER BY Name COLLATE NOCASE LIMIT 5000`,
    tables: ['FreeOpportunities'],
    bind: () => [],
    shape: 'rows',
  },
  // Income (Finances, Round 3).
  'income.sources': {
    sql: `SELECT x.Key AS key, x.Name, x.IncomeType, x.ExpectedAmount, x.Frequency, x.StartDate, x.EndDate, x.TaxForm, x.Notes, x.CreatedAt
      FROM IncomeSources x
      WHERE x.TrashedAt IS NULL ORDER BY x.EndDate IS NOT NULL, x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['IncomeSources'],
    bind: () => [],
    shape: 'rows',
  },
  'income.stubs': {
    sql: `SELECT x.Key AS key, r_IncomeSourceID.Key AS IncomeSourceID, r_IncomeSourceID.Name AS IncomeSourceName, x.PayDate, x.PeriodStart, x.PeriodEnd, x.Gross, x.FederalIncomeTax, x.StateIncomeTax, x.LocalIncomeTax, x.SocialSecurityTax, x.MedicareTax, x.RetirementContribution, x.HealthInsurance, x.OtherDeductions, x.Net, x.Hours, x.CreatedAt
      FROM PayStubs x LEFT JOIN IncomeSources r_IncomeSourceID ON r_IncomeSourceID.ID = x.IncomeSourceID
      WHERE x.TrashedAt IS NULL ORDER BY x.PayDate DESC LIMIT 5000`,
    tables: ['PayStubs', 'IncomeSources'],
    bind: () => [],
    shape: 'rows',
  },
  'r3.incomeSourcesNames': {
    sql: `SELECT Key AS key, Name AS name FROM IncomeSources WHERE TrashedAt IS NULL ORDER BY Name COLLATE NOCASE LIMIT 5000`,
    tables: ['IncomeSources'],
    bind: () => [],
    shape: 'rows',
  },
  // Liabilities (Finances, Round 3).
  'liabilities.debts': {
    sql: `SELECT x.Key AS key, x.Name, x.AccountType, x.LastFour, x.InterestRate, x.CreditLimit, x.Notes, x.CreatedAt
      FROM Accounts x
      WHERE x.TrashedAt IS NULL AND (x.AccountType IN ('Credit Card', 'Loan', 'Mortgage') AND x.IsClosed = 0) ORDER BY x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Accounts'],
    bind: () => [],
    shape: 'rows',
  },
  'liabilities.terms': {
    sql: `SELECT x.Key AS key, r_AccountID.Key AS AccountID, r_AccountID.Name AS AccountName, x.LoanType, x.StatementBalance, x.StatementDate, x.MinimumPayment, x.PaymentDueDay, x.OriginalAmount, x.TermMonths, x.StartDate, x.PayoffDate, x.Servicer, x.Notes, x.CreatedAt
      FROM LoanDetails x LEFT JOIN Accounts r_AccountID ON r_AccountID.ID = x.AccountID
      WHERE x.TrashedAt IS NULL ORDER BY x.StatementBalance DESC LIMIT 5000`,
    tables: ['LoanDetails', 'Accounts'],
    bind: () => [],
    shape: 'rows',
  },
  'r3.accountsNames': {
    sql: `SELECT Key AS key, Name AS name FROM Accounts WHERE TrashedAt IS NULL ORDER BY Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Accounts'],
    bind: () => [],
    shape: 'rows',
  },
  // Nutrition (Food, Round 3).
  'nutrition.targets': {
    sql: `SELECT x.Key AS key, x.Nutrient, x.Direction, x.Amount, x.Notes, x.CreatedAt
      FROM NutritionTargets x
      WHERE x.TrashedAt IS NULL ORDER BY CASE x.Nutrient WHEN 'Calories' THEN 0 WHEN 'Protein' THEN 1 WHEN 'Carbohydrates' THEN 2 WHEN 'Fat' THEN 3 WHEN 'Fiber' THEN 4 WHEN 'Sugar' THEN 5 ELSE 6 END LIMIT 5000`,
    tables: ['NutritionTargets'],
    bind: () => [],
    shape: 'rows',
  },
  // Sides (Food, Round 3).
  // Snacks (Food, Round 3).
  // Beverages (Food, Round 3).
  // Dental (Health, Round 3).
  'dental.treatments': {
    sql: `SELECT x.Key AS key, x.Procedure, x.Tooth, x.Status, x.PlannedDate, x.DoneDate, x.Cost, x.InsurancePays, x.Notes, x.CreatedAt
      FROM DentalTreatments x
      WHERE x.TrashedAt IS NULL ORDER BY x.Status IN ('Done', 'Declined'), coalesce(x.PlannedDate, x.DoneDate) DESC LIMIT 5000`,
    tables: ['DentalTreatments'],
    bind: () => [],
    shape: 'rows',
  },
  // Hygiene (Health, Round 3).
  'hygiene.routines': {
    sql: `SELECT x.Key AS key, x.Name, x.Schedule, x.Steps, x.LastDoneDate, x.Notes, x.CreatedAt
      FROM CareRoutines x
      WHERE x.TrashedAt IS NULL ORDER BY CASE x.Schedule WHEN 'Morning' THEN 0 WHEN 'Evening' THEN 1 WHEN 'Daily' THEN 2 WHEN 'Weekly' THEN 3 WHEN 'Monthly' THEN 4 ELSE 5 END, x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['CareRoutines'],
    bind: () => [],
    shape: 'rows',
  },
  'hygiene.products': {
    sql: `SELECT x.Key AS key, x.Name, x.ProductType, x.BrandName, x.OpenedDate, x.ReplaceDate, x.Price, x.StoreName, x.Notes, x.CreatedAt
      FROM CareProducts x
      WHERE x.TrashedAt IS NULL ORDER BY x.ReplaceDate IS NULL, x.ReplaceDate, x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['CareProducts'],
    bind: () => [],
    shape: 'rows',
  },
  'hygiene.visits': {
    sql: `SELECT x.Key AS key, x.VisitType, x.PlaceName, x.VisitAt, x.Cost, x.Tip, x.RepeatEveryWeeks, x.Notes, x.CreatedAt
      FROM GroomingVisits x
      WHERE x.TrashedAt IS NULL ORDER BY x.VisitAt DESC LIMIT 5000`,
    tables: ['GroomingVisits'],
    bind: () => [],
    shape: 'rows',
  },
  // Mental (Health, Round 3).
  'mental.coping': {
    sql: `SELECT x.Key AS key, x.Name, x.ToolType, x.Steps, x.HelpfulRating, x.CreatedAt
      FROM CopingTools x
      WHERE x.TrashedAt IS NULL ORDER BY CASE x.ToolType WHEN 'Warning Sign' THEN 0 WHEN 'Calming' THEN 1 WHEN 'Movement' THEN 2 WHEN 'Grounding' THEN 3 WHEN 'Distraction' THEN 4 WHEN 'Safe Place' THEN 5 WHEN 'Reach Out' THEN 6 WHEN 'Professional' THEN 7 ELSE 8 END, x.HelpfulRating DESC LIMIT 5000`,
    tables: ['CopingTools'],
    bind: () => [],
    shape: 'rows',
  },
  // Institutions (Government, Round 3).
  'institutions.bodies': {
    sql: `SELECT x.Key AS key, r_OrganizationID.Key AS OrganizationID, r_OrganizationID.Name AS OrganizationName, x.BodyType, x.Branch, x.JurisdictionLevel, x.PlaceName, x.WebsiteURL, x.Phone, x.Services, x.CreatedAt
      FROM GovernmentBodies x LEFT JOIN Organizations r_OrganizationID ON r_OrganizationID.ID = x.OrganizationID
      WHERE x.TrashedAt IS NULL ORDER BY CASE x.JurisdictionLevel WHEN 'National' THEN 0 WHEN 'State' THEN 1 WHEN 'County' THEN 2 WHEN 'Local' THEN 3 ELSE 4 END, x.Branch LIMIT 5000`,
    tables: ['GovernmentBodies', 'Organizations'],
    bind: () => [],
    shape: 'rows',
  },
  'r3.organizationsNames': {
    sql: `SELECT Key AS key, Name AS name FROM Organizations WHERE TrashedAt IS NULL ORDER BY Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Organizations'],
    bind: () => [],
    shape: 'rows',
  },
  // Laws (Government, Round 3).
  'laws.bills': {
    sql: `SELECT x.Key AS key, x.Name, x.LawType, x.Citation, x.Body, x.Status, x.IntroducedDate, x.EnactedDate, x.Summary, x.FullTextURL, x.CreatedAt
      FROM Laws x
      WHERE x.TrashedAt IS NULL AND (x.LawType NOT IN ('Regulation', 'Executive Order', 'Ballot Measure')) ORDER BY x.Status IN ('Failed', 'Repealed', 'Struck Down', 'Vetoed'), x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Laws'],
    bind: () => [],
    shape: 'rows',
  },
  'laws.policies': {
    sql: `SELECT x.Key AS key, x.Name, x.LawType, x.Citation, x.Body, x.Status, x.IntroducedDate, x.EnactedDate, x.Summary, x.FullTextURL, x.CreatedAt
      FROM Laws x
      WHERE x.TrashedAt IS NULL AND (x.LawType IN ('Regulation', 'Executive Order')) ORDER BY x.Status IN ('Failed', 'Repealed', 'Struck Down', 'Vetoed'), x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Laws'],
    bind: () => [],
    shape: 'rows',
  },
  'laws.rights': {
    sql: `SELECT x.Key AS key, x.Name, x.Topic, x.PlaceName, x.Summary, x.SourceURL, x.CreatedAt
      FROM Rights x
      WHERE x.TrashedAt IS NULL ORDER BY x.Topic, x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Rights'],
    bind: () => [],
    shape: 'rows',
  },
  'laws.cases': {
    sql: `SELECT x.Key AS key, x.Name, x.Court, x.DocketNumber, x.Citation, x.Status, x.FiledDate, x.DecidedDate, x.Outcome, x.OpinionURL, x.CreatedAt
      FROM CourtCases x
      WHERE x.TrashedAt IS NULL ORDER BY x.Status <> 'Pending', x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['CourtCases'],
    bind: () => [],
    shape: 'rows',
  },
  // Elections (Government, Round 3).
  'elections.upcoming': {
    sql: `SELECT x.Key AS key, x.Name, x.ElectionType, x.ElectionDate, x.JurisdictionLevel, x.PlaceName, x.RegistrationDeadline, x.MailBallotRequestDeadline, x.EarlyVotingStart, x.EarlyVotingEnd, x.InfoURL, x.ResultsURL, x.CreatedAt
      FROM Elections x
      WHERE x.TrashedAt IS NULL ORDER BY x.ElectionDate < date('now'), x.ElectionDate LIMIT 5000`,
    tables: ['Elections'],
    bind: () => [],
    shape: 'rows',
  },
  'elections.candidates': {
    sql: `SELECT x.Key AS key, x.Name, r_ElectionID.Key AS ElectionID, r_ElectionID.Name AS ElectionName, x.Office, x.Party, x.IsIncumbent, x.Outcome, x.WebsiteURL, x.Notes, x.CreatedAt
      FROM Candidates x LEFT JOIN Elections r_ElectionID ON r_ElectionID.ID = x.ElectionID
      WHERE x.TrashedAt IS NULL ORDER BY x.Outcome <> 'Pending', x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Candidates', 'Elections'],
    bind: () => [],
    shape: 'rows',
  },
  'elections.measures': {
    sql: `SELECT x.Key AS key, x.Name, x.LawType, x.Citation, x.Body, x.Status, x.IntroducedDate, x.EnactedDate, x.Summary, x.FullTextURL, x.CreatedAt
      FROM Laws x
      WHERE x.TrashedAt IS NULL AND (x.LawType = 'Ballot Measure') ORDER BY x.Status IN ('Failed', 'Repealed', 'Struck Down', 'Vetoed'), x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Laws'],
    bind: () => [],
    shape: 'rows',
  },
  'r3.electionsNames': {
    sql: `SELECT Key AS key, Name AS name FROM Elections WHERE TrashedAt IS NULL ORDER BY Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Elections'],
    bind: () => [],
    shape: 'rows',
  },
  // Knowledge (Education, Round 3).
  'knowledge.museums': {
    sql: `SELECT x.Key AS key, x.Name, x.AttractionType, x.PlaceName, x.Address, x.Cost, x.FreeDays, x.Status, x.VisitedDate, x.WebsiteURL, x.Phone, x.Notes, x.CreatedAt
      FROM Attractions x
      WHERE x.TrashedAt IS NULL AND (x.AttractionType IN ('Museum', 'Art Museum', 'History Museum', 'Science Center', 'Natural History Museum', 'Children’s Museum', 'Historic Site', 'Zoo or Aquarium', 'Botanical Garden', 'Planetarium')) ORDER BY x.Status = 'Been', x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Attractions'],
    bind: () => [],
    shape: 'rows',
  },
  'knowledge.cards': {
    sql: `SELECT x.Key AS key, x.Name, x.CardLastFour, x.PlaceName, x.ExpiresDate, x.Lends, x.WebsiteURL, x.CatalogURL, x.Notes, x.CreatedAt
      FROM LibraryCards x
      WHERE x.TrashedAt IS NULL ORDER BY x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['LibraryCards'],
    bind: () => [],
    shape: 'rows',
  },
  'knowledge.loans': {
    sql: `SELECT x.Key AS key, x.Title, r_LibraryCardID.Key AS LibraryCardID, r_LibraryCardID.Name AS LibraryCardName, x.Format, x.Status, x.BorrowedDate, x.DueDate, x.ReturnedDate, x.Renewals, x.Notes, x.CreatedAt
      FROM LibraryLoans x LEFT JOIN LibraryCards r_LibraryCardID ON r_LibraryCardID.ID = x.LibraryCardID
      WHERE x.TrashedAt IS NULL ORDER BY x.Status = 'Returned', x.DueDate IS NULL, x.DueDate LIMIT 5000`,
    tables: ['LibraryLoans', 'LibraryCards'],
    bind: () => [],
    shape: 'rows',
  },
  'knowledge.datasets': {
    sql: `SELECT x.Key AS key, x.Name, x.PublisherName, x.Topic, x.Format, x.UpdateFrequency, x.License, x.DataURL, x.LastCheckedDate, x.Notes, x.CreatedAt
      FROM Datasets x
      WHERE x.TrashedAt IS NULL ORDER BY x.Topic, x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Datasets'],
    bind: () => [],
    shape: 'rows',
  },
  'r3.libraryCardsNames': {
    sql: `SELECT Key AS key, Name AS name FROM LibraryCards WHERE TrashedAt IS NULL ORDER BY Name COLLATE NOCASE LIMIT 5000`,
    tables: ['LibraryCards'],
    bind: () => [],
    shape: 'rows',
  },
  // Movies (Entertainment, Round 3).
  'movies.cinemas': {
    sql: `SELECT x.Key AS key, x.Name, x.VenueType, x.PlaceName, x.Address, x.Phone, x.WebsiteURL, x.CalendarURL, x.IsFavorite, x.Notes, x.CreatedAt
      FROM Venues x
      WHERE x.TrashedAt IS NULL AND (x.VenueType IN ('Cinema', 'Drive-in')) ORDER BY x.IsFavorite DESC, x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Venues'],
    bind: () => [],
    shape: 'rows',
  },
  'movies.filmmakers': {
    sql: `SELECT x.Key AS key, x.Name, x.Role, x.KnownFor, x.WebsiteURL, x.Notes, x.CreatedAt
      FROM Creators x
      WHERE x.TrashedAt IS NULL AND (x.Role IN ('Actor', 'Director', 'Writer', 'Composer', 'Studio')) ORDER BY x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Creators'],
    bind: () => [],
    shape: 'rows',
  },
  // Radio (Entertainment, Round 3).
  'radio.stations': {
    sql: `SELECT x.Key AS key, x.Name, x.CallSign, x.Band, x.Frequency, x.PlaceName, x.Genre, x.StreamURL, x.WebsiteURL, x.IsFavorite, x.Notes, x.CreatedAt
      FROM RadioStations x
      WHERE x.TrashedAt IS NULL ORDER BY x.IsFavorite DESC, x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['RadioStations'],
    bind: () => [],
    shape: 'rows',
  },
  'radio.hosts': {
    sql: `SELECT x.Key AS key, x.Name, x.Role, x.KnownFor, x.WebsiteURL, x.Notes, x.CreatedAt
      FROM Creators x
      WHERE x.TrashedAt IS NULL AND (x.Role = 'Host') ORDER BY x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Creators'],
    bind: () => [],
    shape: 'rows',
  },
  // Stand-up (Entertainment, Round 3).
  'standup.comics': {
    sql: `SELECT x.Key AS key, x.Name, x.Role, x.KnownFor, x.WebsiteURL, x.Notes, x.CreatedAt
      FROM Creators x
      WHERE x.TrashedAt IS NULL AND (x.Role = 'Comedian') ORDER BY x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Creators'],
    bind: () => [],
    shape: 'rows',
  },
  'standup.shows': {
    sql: `SELECT x.Key AS key, x.Name, x.ShowType, x.Performer, r_VenueID.Key AS VenueID, r_VenueID.Name AS VenueName, x.StartsAt, x.EndsOn, x.Status, x.TicketPrice, x.Seats, x.TicketURL, x.Notes, x.CreatedAt
      FROM Shows x LEFT JOIN Venues r_VenueID ON r_VenueID.ID = x.VenueID
      WHERE x.TrashedAt IS NULL AND (x.ShowType IN ('Comedy show', 'Open mic')) ORDER BY x.Status IN ('Went', 'Skipped'), x.StartsAt IS NULL, x.StartsAt LIMIT 5000`,
    tables: ['Shows', 'Venues'],
    bind: () => [],
    shape: 'rows',
  },
  'standup.specials': {
    sql: `SELECT x.Key AS key, x.Name, x.ComedianName, x.ReleaseYear, x.WhereToWatch, x.WatchURL, x.Status, x.Rating, x.Notes, x.CreatedAt
      FROM Specials x
      WHERE x.TrashedAt IS NULL ORDER BY x.Status = 'Watched', x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Specials'],
    bind: () => [],
    shape: 'rows',
  },
  'standup.clubs': {
    sql: `SELECT x.Key AS key, x.Name, x.VenueType, x.PlaceName, x.Address, x.Phone, x.WebsiteURL, x.CalendarURL, x.IsFavorite, x.Notes, x.CreatedAt
      FROM Venues x
      WHERE x.TrashedAt IS NULL AND (x.VenueType = 'Comedy club') ORDER BY x.IsFavorite DESC, x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Venues'],
    bind: () => [],
    shape: 'rows',
  },
  'r3.venuesNames': {
    sql: `SELECT Key AS key, Name AS name FROM Venues WHERE TrashedAt IS NULL ORDER BY Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Venues'],
    bind: () => [],
    shape: 'rows',
  },
  // Television (Entertainment, Round 3).
  'television.people': {
    sql: `SELECT x.Key AS key, x.Name, x.Role, x.KnownFor, x.WebsiteURL, x.Notes, x.CreatedAt
      FROM Creators x
      WHERE x.TrashedAt IS NULL AND (x.Role IN ('Actor', 'Writer', 'Director', 'Host')) ORDER BY x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Creators'],
    bind: () => [],
    shape: 'rows',
  },
  'television.networks': {
    sql: `SELECT x.Key AS key, x.Name, x.Role, x.KnownFor, x.WebsiteURL, x.Notes, x.CreatedAt
      FROM Creators x
      WHERE x.TrashedAt IS NULL AND (x.Role IN ('Network', 'Studio')) ORDER BY x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Creators'],
    bind: () => [],
    shape: 'rows',
  },
  // Theater (Entertainment, Round 3).
  'theater.productions': {
    sql: `SELECT x.Key AS key, x.Name, x.ShowType, x.Performer, r_VenueID.Key AS VenueID, r_VenueID.Name AS VenueName, x.StartsAt, x.EndsOn, x.Status, x.TicketPrice, x.Seats, x.TicketURL, x.Notes, x.CreatedAt
      FROM Shows x LEFT JOIN Venues r_VenueID ON r_VenueID.ID = x.VenueID
      WHERE x.TrashedAt IS NULL AND (x.ShowType IN ('Play', 'Musical', 'Opera', 'Dance')) ORDER BY x.Status IN ('Went', 'Skipped'), x.StartsAt IS NULL, x.StartsAt LIMIT 5000`,
    tables: ['Shows', 'Venues'],
    bind: () => [],
    shape: 'rows',
  },
  'theater.companies': {
    sql: `SELECT x.Key AS key, x.Name, x.Role, x.KnownFor, x.WebsiteURL, x.Notes, x.CreatedAt
      FROM Creators x
      WHERE x.TrashedAt IS NULL AND (x.Role IN ('Theater company', 'Playwright')) ORDER BY x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Creators'],
    bind: () => [],
    shape: 'rows',
  },
  'theater.stages': {
    sql: `SELECT x.Key AS key, x.Name, x.VenueType, x.PlaceName, x.Address, x.Phone, x.WebsiteURL, x.CalendarURL, x.IsFavorite, x.Notes, x.CreatedAt
      FROM Venues x
      WHERE x.TrashedAt IS NULL AND (x.VenueType IN ('Theater', 'Amphitheater', 'Concert hall')) ORDER BY x.IsFavorite DESC, x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Venues'],
    bind: () => [],
    shape: 'rows',
  },
  // Regulations (Local, Round 3).
  'regulations.rules': {
    sql: `SELECT x.Key AS key, x.Name, x.Topic, x.Level, x.PlaceName, x.Summary, x.Penalty, x.SourceURL, x.CheckedDate, x.CreatedAt
      FROM LocalRules x
      WHERE x.TrashedAt IS NULL ORDER BY x.Topic, x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['LocalRules'],
    bind: () => [],
    shape: 'rows',
  },
  'regulations.permits': {
    sql: `SELECT x.Key AS key, x.Name, x.PermitType, x.Issuer, x.PermitNumber, x.Status, x.AppliedDate, x.IssuedDate, x.ExpiresDate, x.Fee, x.InfoURL, x.Notes, x.CreatedAt
      FROM Permits x
      WHERE x.TrashedAt IS NULL ORDER BY x.Status IN ('Expired', 'Denied'), x.ExpiresDate IS NULL, x.ExpiresDate LIMIT 5000`,
    tables: ['Permits'],
    bind: () => [],
    shape: 'rows',
  },
  // Locals (Local, Round 3).
  'locals.services': {
    sql: `SELECT x.Key AS key, x.Name, x.ServiceType, x.ContactName, x.Phone, x.WebsiteURL, x.PlaceName, x.LastUsedDate, x.Rating, x.LicenseChecked, x.LicenseNumber, x.Notes, x.CreatedAt
      FROM LocalServices x
      WHERE x.TrashedAt IS NULL ORDER BY x.ServiceType, x.Rating DESC, x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['LocalServices'],
    bind: () => [],
    shape: 'rows',
  },
  'locals.groups': {
    sql: `SELECT x.Key AS key, x.Name, x.GroupType, x.PlaceName, x.MeetingSchedule, x.Phone, x.WebsiteURL, x.IsMember, x.Notes, x.CreatedAt
      FROM CommunityGroups x
      WHERE x.TrashedAt IS NULL ORDER BY x.IsMember DESC, x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['CommunityGroups'],
    bind: () => [],
    shape: 'rows',
  },
  // History (Local, Round 3).
  'heritage.places': {
    sql: `SELECT x.Key AS key, x.Name, x.SiteType, x.PlaceName, x.Period, x.NRHPReferenceNumber, x.Status, x.VisitedDate, x.WebsiteURL, x.Story, x.CreatedAt
      FROM HistoricPlaces x
      WHERE x.TrashedAt IS NULL ORDER BY x.Status = 'Visited', x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['HistoricPlaces'],
    bind: () => [],
    shape: 'rows',
  },
  'heritage.stories': {
    sql: `SELECT x.Key AS key, x.Title, x.PlaceName, x.Period, x.Story, x.SourceName, x.SourceURL, x.CreatedAt
      FROM HistoryNotes x
      WHERE x.TrashedAt IS NULL ORDER BY x.Period, x.Title COLLATE NOCASE LIMIT 5000`,
    tables: ['HistoryNotes'],
    bind: () => [],
    shape: 'rows',
  },
  // Attractions (Local, Round 3).
  'attractions.places': {
    sql: `SELECT x.Key AS key, x.Name, x.AttractionType, x.PlaceName, x.Address, x.Cost, x.FreeDays, x.Status, x.VisitedDate, x.WebsiteURL, x.Phone, x.Notes, x.CreatedAt
      FROM Attractions x
      WHERE x.TrashedAt IS NULL ORDER BY x.Status = 'Been', x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Attractions'],
    bind: () => [],
    shape: 'rows',
  },
  'attractions.events': {
    sql: `SELECT x.Key AS key, x.Name, x.EventType, x.PlaceName, x.StartsAt, x.EndsOn, x.Cost, x.Price, x.Status, x.InfoURL, x.Notes, x.CreatedAt
      FROM LocalEvents x
      WHERE x.TrashedAt IS NULL ORDER BY x.Status IN ('Went', 'Skipped'), x.StartsAt LIMIT 5000`,
    tables: ['LocalEvents'],
    bind: () => [],
    shape: 'rows',
  },
  // Fauna (Nature, Round 3).
  'fauna.species': {
    sql: `SELECT x.Key AS key, x.CommonName, x.ScientificName, x.Kingdom, x.TaxonGroup, x.NativeStatus, x.ConservationStatus, x.Hazard, x.ListStatus, x.INaturalistTaxonID, x.InfoURL, x.Notes, x.CreatedAt
      FROM Species x
      WHERE x.TrashedAt IS NULL AND (x.Kingdom = 'Animalia') ORDER BY x.ListStatus = 'Seen', x.CommonName COLLATE NOCASE LIMIT 5000`,
    tables: ['Species'],
    bind: () => [],
    shape: 'rows',
  },
  'fauna.sightings': {
    sql: `SELECT x.Key AS key, r_SpeciesID.Key AS SpeciesID, r_SpeciesID.CommonName AS SpeciesName, x.SeenAt, x.PlaceName, x.Count, x.ObservationURL, x.Notes, x.CreatedAt
      FROM Sightings x LEFT JOIN Species r_SpeciesID ON r_SpeciesID.ID = x.SpeciesID
      WHERE x.TrashedAt IS NULL AND (r_SpeciesID.Kingdom = 'Animalia') ORDER BY x.SeenAt DESC LIMIT 5000`,
    tables: ['Sightings', 'Species'],
    bind: () => [],
    shape: 'rows',
  },
  'r3.speciesNames': {
    sql: `SELECT Key AS key, CommonName AS name FROM Species WHERE TrashedAt IS NULL ORDER BY CommonName COLLATE NOCASE LIMIT 5000`,
    tables: ['Species'],
    bind: () => [],
    shape: 'rows',
  },
  // Flora (Nature, Round 3).
  'flora.species': {
    sql: `SELECT x.Key AS key, x.CommonName, x.ScientificName, x.Kingdom, x.TaxonGroup, x.NativeStatus, x.ConservationStatus, x.Hazard, x.ListStatus, x.INaturalistTaxonID, x.InfoURL, x.Notes, x.CreatedAt
      FROM Species x
      WHERE x.TrashedAt IS NULL AND (x.Kingdom = 'Plantae') ORDER BY x.ListStatus = 'Seen', x.CommonName COLLATE NOCASE LIMIT 5000`,
    tables: ['Species'],
    bind: () => [],
    shape: 'rows',
  },
  'flora.sightings': {
    sql: `SELECT x.Key AS key, r_SpeciesID.Key AS SpeciesID, r_SpeciesID.CommonName AS SpeciesName, x.SeenAt, x.PlaceName, x.Count, x.ObservationURL, x.Notes, x.CreatedAt
      FROM Sightings x LEFT JOIN Species r_SpeciesID ON r_SpeciesID.ID = x.SpeciesID
      WHERE x.TrashedAt IS NULL AND (r_SpeciesID.Kingdom = 'Plantae') ORDER BY x.SeenAt DESC LIMIT 5000`,
    tables: ['Sightings', 'Species'],
    bind: () => [],
    shape: 'rows',
  },
  // Fungi (Nature, Round 3).
  'fungi.species': {
    sql: `SELECT x.Key AS key, x.CommonName, x.ScientificName, x.Kingdom, x.TaxonGroup, x.NativeStatus, x.ConservationStatus, x.Hazard, x.ListStatus, x.INaturalistTaxonID, x.InfoURL, x.Notes, x.CreatedAt
      FROM Species x
      WHERE x.TrashedAt IS NULL AND (x.Kingdom = 'Fungi') ORDER BY x.ListStatus = 'Seen', x.CommonName COLLATE NOCASE LIMIT 5000`,
    tables: ['Species'],
    bind: () => [],
    shape: 'rows',
  },
  'fungi.sightings': {
    sql: `SELECT x.Key AS key, r_SpeciesID.Key AS SpeciesID, r_SpeciesID.CommonName AS SpeciesName, x.SeenAt, x.PlaceName, x.Count, x.ObservationURL, x.Notes, x.CreatedAt
      FROM Sightings x LEFT JOIN Species r_SpeciesID ON r_SpeciesID.ID = x.SpeciesID
      WHERE x.TrashedAt IS NULL AND (r_SpeciesID.Kingdom = 'Fungi') ORDER BY x.SeenAt DESC LIMIT 5000`,
    tables: ['Sightings', 'Species'],
    bind: () => [],
    shape: 'rows',
  },
  // Microbes (Nature, Round 3).
  'microbes.species': {
    sql: `SELECT x.Key AS key, x.CommonName, x.ScientificName, x.Kingdom, x.TaxonGroup, x.NativeStatus, x.ConservationStatus, x.Hazard, x.ListStatus, x.INaturalistTaxonID, x.InfoURL, x.Notes, x.CreatedAt
      FROM Species x
      WHERE x.TrashedAt IS NULL AND (x.Kingdom IN ('Chromista', 'Protozoa', 'Bacteria')) ORDER BY x.ListStatus = 'Seen', x.CommonName COLLATE NOCASE LIMIT 5000`,
    tables: ['Species'],
    bind: () => [],
    shape: 'rows',
  },
  'microbes.sightings': {
    sql: `SELECT x.Key AS key, r_SpeciesID.Key AS SpeciesID, r_SpeciesID.CommonName AS SpeciesName, x.SeenAt, x.PlaceName, x.Count, x.ObservationURL, x.Notes, x.CreatedAt
      FROM Sightings x LEFT JOIN Species r_SpeciesID ON r_SpeciesID.ID = x.SpeciesID
      WHERE x.TrashedAt IS NULL AND (r_SpeciesID.Kingdom IN ('Chromista', 'Protozoa', 'Bacteria')) ORDER BY x.SeenAt DESC LIMIT 5000`,
    tables: ['Sightings', 'Species'],
    bind: () => [],
    shape: 'rows',
  },
  // Sources (Personal, Round 3).
  'sources.bookmarks': {
    sql: `SELECT x.Key AS key, x.Name, x.URL, x.Description, x.IsFavorite, x.IsRead, x.Notes, x.CreatedAt
      FROM Bookmarks x
      WHERE x.TrashedAt IS NULL ORDER BY x.IsFavorite DESC, x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['Bookmarks'],
    bind: () => [],
    shape: 'rows',
  },
  // Apps (Technology, Round 3).
  'apps.apps': {
    sql: `SELECT x.Key AS key, x.Name, x.SoftwareType, r_DeveloperOrganizationID.Key AS DeveloperOrganizationID, r_DeveloperOrganizationID.Name AS DeveloperOrganizationName, x.LicenseModel, x.OpenSourceLicense, x.WebsiteURL, x.RepositoryURL, x.Description, x.CreatedAt
      FROM SoftwareProducts x LEFT JOIN Organizations r_DeveloperOrganizationID ON r_DeveloperOrganizationID.ID = x.DeveloperOrganizationID
      WHERE x.TrashedAt IS NULL AND (x.SoftwareType <> 'Operating System') ORDER BY x.Name COLLATE NOCASE LIMIT 5000`,
    tables: ['SoftwareProducts', 'Organizations'],
    bind: () => [],
    shape: 'rows',
  },
  'apps.licenses': {
    sql: `SELECT x.Key AS key, r_SoftwareProductID.Key AS SoftwareProductID, r_SoftwareProductID.Name AS SoftwareProductName, x.LicenseType, x.LicenseKeyLastFour, x.Seats, x.PurchaseDate, x.ExpirationDate, x.Cost, x.BillingFrequency, x.Notes, x.CreatedAt
      FROM SoftwareLicenses x LEFT JOIN SoftwareProducts r_SoftwareProductID ON r_SoftwareProductID.ID = x.SoftwareProductID
      WHERE x.TrashedAt IS NULL ORDER BY x.ExpirationDate IS NULL, x.ExpirationDate LIMIT 5000`,
    tables: ['SoftwareLicenses', 'SoftwareProducts'],
    bind: () => [],
    shape: 'rows',
  },
  'r3.softwareProductsNames': {
    sql: `SELECT Key AS key, Name AS name FROM SoftwareProducts WHERE TrashedAt IS NULL ORDER BY Name COLLATE NOCASE LIMIT 5000`,
    tables: ['SoftwareProducts'],
    bind: () => [],
    shape: 'rows',
  },
  // Systems (Technology, Round 3).
  'systems.systems': {
    sql: `SELECT x.Key AS key, r_SoftwareProductID.Key AS SoftwareProductID, r_SoftwareProductID.Name AS SoftwareProductName, x.VersionNumber, x.ReleaseChannel, x.ReleaseDate, x.EndOfSupportDate, x.IsLTS, x.ReleaseNotesURL, x.CreatedAt
      FROM SoftwareVersions x LEFT JOIN SoftwareProducts r_SoftwareProductID ON r_SoftwareProductID.ID = x.SoftwareProductID
      WHERE x.TrashedAt IS NULL AND (r_SoftwareProductID.SoftwareType = 'Operating System') ORDER BY x.EndOfSupportDate IS NULL, x.EndOfSupportDate LIMIT 5000`,
    tables: ['SoftwareVersions', 'SoftwareProducts'],
    bind: () => [],
    shape: 'rows',
  },
  'systems.devices': {
    sql: `SELECT x.Key AS key, r_HardwareItemID.Key AS HardwareItemID, COALESCE(r_HardwareItemID.Name, (SELECT TRIM(COALESCE(o.Name || ' ', '') || m.Name) FROM HardwareModels m LEFT JOIN Organizations o ON o.ID = m.ManufacturerOrganizationID WHERE m.ID = r_HardwareItemID.HardwareModelID)) AS HardwareItemName, r_SoftwareVersionID.Key AS SoftwareVersionID, (SELECT p.Name || ' ' || r_SoftwareVersionID.VersionNumber FROM SoftwareProducts p WHERE p.ID = r_SoftwareVersionID.SoftwareProductID) AS SoftwareVersionName, r_SoftwareVersionID.EndOfSupportDate, x.InstalledDate, x.IsAutoUpdate, x.CreatedAt
      FROM SoftwareInstallations x LEFT JOIN HardwareItems r_HardwareItemID ON r_HardwareItemID.ID = x.HardwareItemID LEFT JOIN SoftwareVersions r_SoftwareVersionID ON r_SoftwareVersionID.ID = x.SoftwareVersionID
      WHERE x.TrashedAt IS NULL ORDER BY HardwareItemName COLLATE NOCASE, x.InstalledDate DESC LIMIT 5000`,
    tables: ['SoftwareInstallations', 'HardwareItems', 'HardwareModels', 'Organizations', 'SoftwareVersions', 'SoftwareProducts'],
    bind: () => [],
    shape: 'rows',
  },
  'r3.hardwareItemsNames': {
    sql: `SELECT h.Key AS key, COALESCE(h.Name, (SELECT TRIM(COALESCE(o.Name || ' ', '') || m.Name) FROM HardwareModels m LEFT JOIN Organizations o ON o.ID = m.ManufacturerOrganizationID WHERE m.ID = h.HardwareModelID)) AS name FROM HardwareItems h WHERE h.TrashedAt IS NULL AND h.Status NOT IN ('Retired', 'Lost', 'Sold') ORDER BY name COLLATE NOCASE LIMIT 5000`,
    tables: ['HardwareItems', 'HardwareModels', 'Organizations'],
    bind: () => [],
    shape: 'rows',
  },
  'r3.softwareVersionsNames': {
    sql: `SELECT v.Key AS key, p.Name || ' ' || v.VersionNumber AS name FROM SoftwareVersions v JOIN SoftwareProducts p ON p.ID = v.SoftwareProductID WHERE v.TrashedAt IS NULL AND p.SoftwareType = 'Operating System' ORDER BY name COLLATE NOCASE LIMIT 5000`,
    tables: ['SoftwareVersions', 'SoftwareProducts'],
    bind: () => [],
    shape: 'rows',
  },
};

// The in-depth design's new tables (db/v2/spec-queries.js, written by scripts/spec-app.mjs): each tab's rows and
// each table's names. A hand-written query of the same name wins.
for (const [name, q] of Object.entries(SPEC_QUERIES)) QUERIES[name] ??= q;
// What links to a person, an organization, a home… (db/v2/link-queries.js, written by scripts/spec-app.mjs).
for (const [name, q] of Object.entries(LINK_QUERIES)) QUERIES[name] ??= q;

// Round 3 modules that show part of another module's rows (Sides shows Recipes' sides): the
// other module's query, kept to these rows by one more condition on its own last WHERE.
/** @param {string} base the other module's query @param {string} where */
const narrowed = (base, where) => {
  const q = QUERIES[/** @type {keyof typeof QUERIES} */ (base)], sql = /** @type {string} */ (q.sql), i = sql.lastIndexOf(' WHERE ');
  return { ...q, sql: `${sql.slice(0, i)} WHERE (${where}) AND ${sql.slice(i + 7)}` };
};
/** @type {Record<string, typeof QUERIES[keyof typeof QUERIES]>} */
const NARROWED = {
  'sides.recipes': narrowed('recipes.list', "r.MealType = 'Side'"),
  'snacks.recipes': narrowed('recipes.list', "r.MealType IN ('Snack', 'Dessert')"),
  'beverages.recipes': narrowed('recipes.list', "r.MealType = 'Beverage'"),
  'dental.doctors': narrowed('medical.doctors', "d.Specialty IN ('Dentist', 'Orthodontist')"),
  'dental.appointments': narrowed('medical.appointments', "a.AppointmentType = 'Dental Cleaning' OR dr.Specialty IN ('Dentist', 'Orthodontist')"),
  'mental.doctors': narrowed('medical.doctors', "d.Specialty IN ('Therapist', 'Psychiatrist')"),
  'mental.appointments': narrowed('medical.appointments', "a.AppointmentType = 'Therapy' OR dr.Specialty IN ('Therapist', 'Psychiatrist')"),
  'mental.conditions': narrowed('medical.conditions', "c.ConditionType = 'Mental Health'"),
};
Object.assign(QUERIES, NARROWED);

// A category from the panel (?cat= in a section's address): the lists, and Mark all read,
// keep to what's filed under it, its subcategories included (two levels: CategoryTree).
// Added to each query's section filter as its last numbered place, so their own binds
// stay as they are.
const BY_CATEGORY = ['articles.list', 'articles.unreadKeys', 'podcasts.list', 'videos.list', 'events.list', 'social.list', 'social.unreadKeys', 'forums.list', 'forums.unreadKeys'];
const SECTION_WHERE = /WHERE i\.Section = '(Articles|Podcasts|Videos|Events|Forums|Social)' AND (?:NOT i\.InTrash|i\.IsUnread)/g;
/** @param {number} n the numbered place the category's key takes */
const inCategory = (n) => ` AND (?${n} IS NULL OR i.CategoryShown IN (SELECT ct.ID FROM CategoryTree ct
    WHERE ct.Key = ?${n} OR ct.ShownParentID = (SELECT ID FROM Categories WHERE Key = ?${n})))`;
for (const name of BY_CATEGORY) {
  const q = /** @type {any} */ (QUERIES)[name];
  const { sql, bind } = q;
  q.sql = (/** @type {any} */ p) => {
    const text = typeof sql === 'function' ? sql(p) : sql;
    const n = bind(p).length + 1;
    if (!SECTION_WHERE.test(text)) throw new Error(`${name} has no section filter to add a category to`);
    SECTION_WHERE.lastIndex = 0;
    return text.replace(SECTION_WHERE, (/** @type {string} */ m) => m + inCategory(n));
  };
  q.bind = (/** @type {any} */ p) => [...bind(p), p.cat || null];
  if (!q.tables.includes('Categories')) q.tables = [...q.tables, 'Categories'];
}

