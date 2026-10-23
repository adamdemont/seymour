-- Seymour library database, schema version 1.
--
-- One library is one SQLite database file on each device. docs/data-model.md explains
-- every table and column, which of them sync between devices, and why the design differs
-- from the Core, Taxonomy and Feeds templates it started from.
--
-- Conventions
--   * Times are UTC, stored as whole milliseconds since 1970 (INTEGER).
--   * Booleans are 0 or 1.
--   * Option lists are TEXT spelled as the app shows them. The app checks them, not the
--     database, so a value added by a newer version of Seymour on one device can't break
--     syncing on a device that hasn't updated yet.
--   * Synced tables have a Key that is the same on every device. ID is this device's own
--     number for the row: other rows link to it, and it is never reused.
--   * Links between synced rows use ON DELETE SET NULL (or CASCADE for a row's own
--     parts), so changes merged from other devices can never fail on a missing row.
--
-- Before running this file the app must, on every connection:
--   PRAGMA foreign_keys = ON;
--   register plain_text(html): turns sanitized HTML into plain text for the search index.

-------------------------------------------------------------------------------- Core

-- Settings you changed that apply to the whole library. Defaults, labels and value types
-- live in the app; a setting with no row here uses its default.
CREATE TABLE IF NOT EXISTS Settings (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  SettingKey TEXT NOT NULL UNIQUE,
  SettingValue TEXT NOT NULL CHECK (json_valid(SettingValue)),
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- Settings that belong to this device only (storage levels, which library it opens,
-- column widths...). Never synced.
CREATE TABLE IF NOT EXISTS DeviceSettings (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  SettingKey TEXT NOT NULL UNIQUE,
  SettingValue TEXT NOT NULL CHECK (json_valid(SettingValue)),
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- The Logs tab, in three parts, all on this device only (docs/logs.md):
--   Problems  one row per thing that's wrong, however often it happens, until it's fixed
--   Logs      the timeline: what Seymour did, and when each problem started, worsened or ended
--   Requests  every network request, for diagnosis; kept for days, not forever
-- Messages, tips and fix buttons come from the app's catalog by Code, so they can be
-- translated and always name the feed or post as it's called now. FeedID and PostID are
-- plain numbers rather than links, so the log outlives what it mentions.

CREATE TABLE IF NOT EXISTS Problems (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Code TEXT NOT NULL,              -- catalog entry, e.g. feed.not-found
  Subject TEXT NOT NULL,           -- what it's about: feed:12, post:345, sync, storage, connection:youtube...
  Source TEXT NOT NULL,            -- area
  LogLevel TEXT NOT NULL,          -- Warning (worked around) or Error (needs you); can rise while open
  FeedID INTEGER,
  PostID INTEGER,
  Params TEXT CHECK (Params IS NULL OR json_valid(Params)), -- values for the message, from the latest occurrence
  Detail TEXT,                     -- technical detail from the latest occurrence, at most 4 KB
  Trail TEXT CHECK (Trail IS NULL OR json_valid(Trail)), -- the last few requests about it, kept after request details expire
  Count INTEGER NOT NULL DEFAULT 1,
  FirstSeenAt INTEGER NOT NULL,
  LastSeenAt INTEGER NOT NULL,
  DismissedAt INTEGER,             -- you hid it; it comes back if it ends and happens again
  ResolvedAt INTEGER,              -- empty while it's still happening
  ResolvedBy TEXT                  -- Seymour (it cleared on its own) or You
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS ProblemsOpen ON Problems (Code, Subject) WHERE ResolvedAt IS NULL;
CREATE INDEX IF NOT EXISTS ProblemsFeed ON Problems (FeedID) WHERE ResolvedAt IS NULL AND FeedID IS NOT NULL;
CREATE INDEX IF NOT EXISTS ProblemsRecent ON Problems (LastSeenAt);

CREATE TABLE IF NOT EXISTS Logs (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Timestamp INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  LastAt INTEGER,                  -- when the latest of its folded repeats happened
  Count INTEGER NOT NULL DEFAULT 1, -- repeats folded into this entry ("Synced 14 times")
  LogLevel TEXT NOT NULL,          -- Normal, Debug, Warning, Error
  Source TEXT NOT NULL,            -- area: Feeds, Posts, Organize, Offline and storage, Sync, Downloads, Connections, Data, App
  Code TEXT NOT NULL,              -- catalog entry: message, tip and fix button
  Params TEXT CHECK (Params IS NULL OR json_valid(Params)), -- values for the message: names, counts, statuses
  Detail TEXT,                     -- technical detail, at most 4 KB
  DurationMs INTEGER,              -- how long the action took
  FeedID INTEGER,
  PostID INTEGER,
  ProblemID INTEGER                -- the problem this entry opened, raised or ended
) STRICT;
CREATE INDEX IF NOT EXISTS LogsTime ON Logs (Timestamp);
CREATE INDEX IF NOT EXISTS LogsFeed ON Logs (FeedID, Timestamp) WHERE FeedID IS NOT NULL;
CREATE INDEX IF NOT EXISTS LogsProblem ON Logs (ProblemID) WHERE ProblemID IS NOT NULL;

-- Request details: the Debug level. Rows are added in time order, so ID order is time
-- order and old ones are removed from the start without an index on time.
CREATE TABLE IF NOT EXISTS Requests (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Timestamp INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  Purpose TEXT NOT NULL,           -- Feed, Older posts, Page, Full text, Media, Lookup, Sync
  Via TEXT NOT NULL,               -- Relay, Direct
  Host TEXT NOT NULL,
  Path TEXT,                       -- no query string; parts that look like keys or tokens masked
  Status INTEGER,                  -- HTTP status; empty if there was no answer
  Failure TEXT,                    -- why there was no usable answer: Timeout, Network, Refused, Too big...
  Ms INTEGER NOT NULL,
  Bytes INTEGER,
  FeedID INTEGER,
  PostID INTEGER,
  Note TEXT                        -- e.g. Not modified, Wayback Machine, page 3
) STRICT;
CREATE INDEX IF NOT EXISTS RequestsFeed ON Requests (FeedID, ID) WHERE FeedID IS NOT NULL;

-------------------------------------------------------------------------------- Taxonomy

-- Categories, subcategories and topics in one tree.
CREATE TABLE IF NOT EXISTS Categories (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  ParentID INTEGER REFERENCES Categories (ID) ON DELETE SET NULL,
  CategoryLevel TEXT NOT NULL,     -- Category, Subcategory, Topic
  Name TEXT NOT NULL,
  Description TEXT,
  Color TEXT,                      -- #rrggbb; empty = a lighter shade of the parent's color
  Position TEXT NOT NULL DEFAULT '', -- sort order among siblings (fractional index)
  IsDefault INTEGER NOT NULL DEFAULT 0 CHECK (IsDefault IN (0, 1)),
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS CategoriesParent ON Categories (ParentID, Position);

-- A category has no parent, a subcategory's parent is a category, and a topic's parent is
-- a subcategory. (A subcategory or topic can be left without a parent when another device
-- deleted it; the app offers to re-file it.)
CREATE TRIGGER IF NOT EXISTS CategoriesLevelsInsert BEFORE INSERT ON Categories
WHEN (new.CategoryLevel = 'Category' AND new.ParentID IS NOT NULL)
  OR (new.ParentID IS NOT NULL AND (SELECT CategoryLevel FROM Categories WHERE ID = new.ParentID)
      IS NOT CASE new.CategoryLevel WHEN 'Subcategory' THEN 'Category' WHEN 'Topic' THEN 'Subcategory' END)
BEGIN
  SELECT RAISE(ABORT, 'A category has no parent, a subcategory sits under a category, and a topic under a subcategory');
END;
CREATE TRIGGER IF NOT EXISTS CategoriesLevelsUpdate BEFORE UPDATE OF ParentID, CategoryLevel ON Categories
WHEN (new.CategoryLevel = 'Category' AND new.ParentID IS NOT NULL)
  OR (new.ParentID IS NOT NULL AND (SELECT CategoryLevel FROM Categories WHERE ID = new.ParentID)
      IS NOT CASE new.CategoryLevel WHEN 'Subcategory' THEN 'Category' WHEN 'Topic' THEN 'Subcategory' END)
BEGIN
  SELECT RAISE(ABORT, 'A category has no parent, a subcategory sits under a category, and a topic under a subcategory');
END;

CREATE TABLE IF NOT EXISTS Tags (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  Description TEXT,
  Color TEXT,                      -- #rrggbb
  Position TEXT NOT NULL DEFAULT '',
  IsDefault INTEGER NOT NULL DEFAULT 0 CHECK (IsDefault IN (0, 1)),
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-------------------------------------------------------------------------------- Feeds

CREATE TABLE IF NOT EXISTS Feeds (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- derived from the address it was first added with
  FeedType TEXT NOT NULL,          -- Blog, Calendar, Forum, Podcast, Software, YouTube
  PostType TEXT GENERATED ALWAYS AS (CASE FeedType
    WHEN 'Blog' THEN 'Article' WHEN 'Calendar' THEN 'Event' WHEN 'Forum' THEN 'Message'
    WHEN 'Podcast' THEN 'Podcast' WHEN 'Software' THEN 'Release' WHEN 'YouTube' THEN 'Video' END) VIRTUAL,
  TypeSource TEXT NOT NULL DEFAULT 'Detected', -- Detected, You (a type you pick stops re-detection)
  TypeReason TEXT,                 -- why the type was detected, in plain words
  Name TEXT NOT NULL,
  Description TEXT,
  WebsiteURL TEXT,
  FeedURL TEXT NOT NULL,
  PreviousFeedURLs TEXT CHECK (PreviousFeedURLs IS NULL OR json_valid(PreviousFeedURLs)), -- JSON list
  FeedFormat TEXT NOT NULL,        -- RSS, Atom, JSON Feed, iCal, Web page
  Platform TEXT,                   -- where its history comes from: GitHub, npm, PyPI, YouTube, Discourse, Lemmy, Hacker News...
  PlatformID TEXT,                 -- that platform's id: a channel, repository, package or community
  ImageURL TEXT,
  CategoryID INTEGER REFERENCES Categories (ID) ON DELETE SET NULL, -- filing for its new posts
  Status TEXT NOT NULL DEFAULT 'Active', -- Active, Paused (checks off), Unsubscribed (posts kept)
  IsFavorite INTEGER NOT NULL DEFAULT 0 CHECK (IsFavorite IN (0, 1)),
  Notes TEXT,                      -- sanitized HTML
  FullText TEXT NOT NULL DEFAULT 'Follow setting', -- Follow setting, Always, Never
  OlderPostsFetchedAt INTEGER,     -- when fetching its older posts last finished
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  -- This device only:
  KeepOffline INTEGER NOT NULL DEFAULT 0 CHECK (KeepOffline IN (0, 1)),
  LastFetchedAt INTEGER,
  LastSuccessAt INTEGER,
  ErrorCount INTEGER NOT NULL DEFAULT 0, -- failures in a row, for checking failing feeds less often; what failed is in Problems
  NextFetchAt INTEGER,
  HttpETag TEXT,                   -- lets unchanged feeds be skipped
  HttpLastModified TEXT,
  OlderPostsCursor TEXT            -- where an unfinished older-posts fetch should carry on
) STRICT;
CREATE INDEX IF NOT EXISTS FeedsURL ON Feeds (FeedURL);
CREATE INDEX IF NOT EXISTS FeedsCategory ON Feeds (CategoryID);

-- The list part of each post: small rows, many to a page.
CREATE TABLE IF NOT EXISTS Posts (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- derived from the feed and ExternalID; random for posts added by hand
  FeedID INTEGER REFERENCES Feeds (ID) ON DELETE SET NULL, -- empty for posts added by hand
  PostType TEXT NOT NULL,          -- Article, Event, Message, Podcast, Release, Video; follows the feed
  Name TEXT NOT NULL,              -- the title
  AuthorName TEXT,
  PublishedAt INTEGER NOT NULL,
  StartTime INTEGER,               -- events (the first date of a repeating event)
  EndTime INTEGER,
  IsAllDay INTEGER NOT NULL DEFAULT 0 CHECK (IsAllDay IN (0, 1)),
  DurationSeconds INTEGER,         -- episodes and videos
  WordCount INTEGER,               -- for reading time and the length rule
  IsPrerelease INTEGER NOT NULL DEFAULT 0 CHECK (IsPrerelease IN (0, 1)),
  ThreadExternalID TEXT,           -- messages: the conversation's first message
  StoryHash INTEGER,               -- the same story from several feeds shares this
  TrackersRemoved INTEGER NOT NULL DEFAULT 0,
  -- Your choices:
  CategoryID INTEGER REFERENCES Categories (ID) ON DELETE SET NULL, -- lowest level picked: category, subcategory or topic
  FiledBy TEXT,                    -- Feed, Rule, You (rules and feed changes never re-file what you filed)
  ReadAt INTEGER,                  -- empty = unread
  FavoritedAt INTEGER,
  SavedAt INTEGER,                 -- Read, Listen or Watch later
  PlaybackPosition INTEGER,        -- seconds; empty = not started or finished
  Mark TEXT,                       -- Watched or Muted, from watch and mute lists
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  -- Worked out from the columns above:
  IsRead INTEGER GENERATED ALWAYS AS (ReadAt IS NOT NULL) VIRTUAL,
  IsFavorite INTEGER GENERATED ALWAYS AS (FavoritedAt IS NOT NULL) VIRTUAL,
  IsSaved INTEGER GENERATED ALWAYS AS (SavedAt IS NOT NULL) VIRTUAL,
  IsUnread INTEGER GENERATED ALWAYS AS (ReadAt IS NULL AND Mark IS NOT 'Muted') VIRTUAL -- what unread counts count
) STRICT;
CREATE INDEX IF NOT EXISTS PostsUnread ON Posts (PublishedAt) WHERE IsUnread;
CREATE INDEX IF NOT EXISTS PostsPublished ON Posts (PublishedAt);
CREATE INDEX IF NOT EXISTS PostsFeed ON Posts (FeedID, PublishedAt);
CREATE INDEX IF NOT EXISTS PostsFeedUnread ON Posts (FeedID, PublishedAt) WHERE IsUnread;
CREATE INDEX IF NOT EXISTS PostsCategory ON Posts (CategoryID, PublishedAt);
CREATE INDEX IF NOT EXISTS PostsCategoryUnread ON Posts (CategoryID, PublishedAt) WHERE IsUnread;
CREATE INDEX IF NOT EXISTS PostsType ON Posts (PostType, PublishedAt);
CREATE INDEX IF NOT EXISTS PostsTypeUnread ON Posts (PostType, PublishedAt) WHERE IsUnread;
CREATE INDEX IF NOT EXISTS PostsFavorites ON Posts (PublishedAt) WHERE FavoritedAt IS NOT NULL;
CREATE INDEX IF NOT EXISTS PostsSaved ON Posts (PublishedAt) WHERE SavedAt IS NOT NULL;
CREATE INDEX IF NOT EXISTS PostsHalfFinished ON Posts (PublishedAt) WHERE PlaybackPosition > 0;
CREATE INDEX IF NOT EXISTS PostsReadAt ON Posts (ReadAt) WHERE ReadAt IS NOT NULL;
CREATE INDEX IF NOT EXISTS PostsStory ON Posts (StoryHash) WHERE StoryHash IS NOT NULL;
CREATE INDEX IF NOT EXISTS PostsThread ON Posts (FeedID, ThreadExternalID) WHERE ThreadExternalID IS NOT NULL;

-- A feed post's type follows its feed on every device: set when the post arrives, and
-- moved along when the feed's type changes. Posts added by hand keep their own.
CREATE TRIGGER IF NOT EXISTS PostsTypeFromFeed AFTER INSERT ON Posts
WHEN new.FeedID IS NOT NULL
  AND new.PostType IS NOT coalesce((SELECT PostType FROM Feeds WHERE ID = new.FeedID), new.PostType)
BEGIN
  UPDATE Posts SET PostType = (SELECT PostType FROM Feeds WHERE ID = new.FeedID) WHERE ID = new.ID;
END;
CREATE TRIGGER IF NOT EXISTS FeedsTypeToPosts AFTER UPDATE OF FeedType ON Feeds
WHEN new.PostType IS NOT NULL AND old.PostType IS NOT new.PostType
BEGIN
  UPDATE Posts SET PostType = new.PostType WHERE FeedID = new.ID;
END;

-- The heavy part of each post, read only when it's opened, searched or downloaded.
-- Belongs to its post: same Key, synced with it.
CREATE TABLE IF NOT EXISTS PostBodies (
  PostID INTEGER PRIMARY KEY REFERENCES Posts (ID) ON DELETE CASCADE,
  ExternalID TEXT NOT NULL,        -- the item's id in its feed (RSS guid, iCal UID...); the page address for posts added by hand
  PostURL TEXT,
  Summary TEXT,                    -- sanitized HTML
  Content TEXT,                    -- sanitized HTML, as the feed sent it
  FullContent TEXT,                -- sanitized HTML of the whole article, when fetched
  ImageURL TEXT,
  MediaURL TEXT,
  MediaType TEXT,                  -- e.g. audio/mpeg
  MediaBytes INTEGER,              -- as the feed states it; offline files record their real size
  ChaptersURL TEXT,
  Version TEXT,                    -- releases
  LocationText TEXT,               -- events
  EventTimeZone TEXT,              -- events: IANA time zone
  Recurrence TEXT,                 -- events: the iCalendar repeat rules (RRULE, RDATE, EXDATE lines)
  ParentExternalID TEXT,           -- messages: the message this one replies to
  CommentsURL TEXT,
  Notes TEXT                       -- yours: sanitized HTML
) STRICT;
CREATE INDEX IF NOT EXISTS PostBodiesNotes ON PostBodies (PostID) WHERE Notes IS NOT NULL;

-- Full-text search over titles, summaries and text. Accents are ignored. The index holds
-- only the words; the text itself stays in Posts and PostBodies.
CREATE VIRTUAL TABLE IF NOT EXISTS PostSearch USING fts5 (
  Name, Summary, Content,
  content = '', contentless_delete = 1,
  tokenize = 'unicode61 remove_diacritics 2'
);
CREATE TRIGGER IF NOT EXISTS PostSearchInsert AFTER INSERT ON PostBodies BEGIN
  INSERT INTO PostSearch (rowid, Name, Summary, Content)
    SELECT p.ID, p.Name, plain_text(new.Summary), plain_text(coalesce(new.FullContent, new.Content))
    FROM Posts p WHERE p.ID = new.PostID;
END;
CREATE TRIGGER IF NOT EXISTS PostSearchUpdateBody AFTER UPDATE OF Summary, Content, FullContent ON PostBodies BEGIN
  DELETE FROM PostSearch WHERE rowid = new.PostID;
  INSERT INTO PostSearch (rowid, Name, Summary, Content)
    SELECT p.ID, p.Name, plain_text(new.Summary), plain_text(coalesce(new.FullContent, new.Content))
    FROM Posts p WHERE p.ID = new.PostID;
END;
CREATE TRIGGER IF NOT EXISTS PostSearchUpdateName AFTER UPDATE OF Name ON Posts BEGIN
  DELETE FROM PostSearch WHERE rowid = new.ID;
  INSERT INTO PostSearch (rowid, Name, Summary, Content)
    SELECT new.ID, new.Name, plain_text(b.Summary), plain_text(coalesce(b.FullContent, b.Content))
    FROM PostBodies b WHERE b.PostID = new.ID;
END;
CREATE TRIGGER IF NOT EXISTS PostSearchDelete AFTER DELETE ON PostBodies BEGIN
  DELETE FROM PostSearch WHERE rowid = old.PostID;
END;

-- Every date an event happens on, worked out on each device from its repeat rules for the
-- range the Calendars settings show. One row for an event that doesn't repeat.
CREATE TABLE IF NOT EXISTS EventDates (
  PostID INTEGER NOT NULL REFERENCES Posts (ID) ON DELETE CASCADE,
  StartTime INTEGER NOT NULL,
  EndTime INTEGER,
  PRIMARY KEY (PostID, StartTime)
) STRICT, WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS EventDatesStart ON EventDates (StartTime);

CREATE TABLE IF NOT EXISTS PostTags (
  PostID INTEGER NOT NULL REFERENCES Posts (ID) ON DELETE CASCADE,
  TagID INTEGER NOT NULL REFERENCES Tags (ID) ON DELETE CASCADE,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  PRIMARY KEY (PostID, TagID)
) STRICT, WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS PostTagsTag ON PostTags (TagID, PostID);

CREATE TABLE IF NOT EXISTS FeedTags (
  FeedID INTEGER NOT NULL REFERENCES Feeds (ID) ON DELETE CASCADE,
  TagID INTEGER NOT NULL REFERENCES Tags (ID) ON DELETE CASCADE,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  PRIMARY KEY (FeedID, TagID)
) STRICT, WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS FeedTagsTag ON FeedTags (TagID, FeedID);

-------------------------------------------------------------------------------- Organizing and views

-- Rules, including watch and mute lists. Conditions and actions are JSON; they name feeds,
-- categories and tags by Key, so a rule still means the same thing on every device.
CREATE TABLE IF NOT EXISTS Rules (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  Position TEXT NOT NULL DEFAULT '',
  IsEnabled INTEGER NOT NULL DEFAULT 1 CHECK (IsEnabled IN (0, 1)),
  MatchAll INTEGER NOT NULL DEFAULT 1 CHECK (MatchAll IN (0, 1)), -- 1 = every condition, 0 = any
  Conditions TEXT NOT NULL CHECK (json_valid(Conditions)),
  Actions TEXT NOT NULL CHECK (json_valid(Actions)),
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

CREATE TABLE IF NOT EXISTS SavedSearches (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  Filters TEXT NOT NULL CHECK (json_valid(Filters)), -- names feeds, categories and tags by Key
  Position TEXT NOT NULL DEFAULT '',
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- The podcast player's Up Next queue.
CREATE TABLE IF NOT EXISTS UpNext (
  PostID INTEGER PRIMARY KEY REFERENCES Posts (ID) ON DELETE CASCADE,
  Position TEXT NOT NULL,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT, WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS CustomThemes (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  BaseTheme TEXT NOT NULL,         -- the built-in theme it started from
  Colors TEXT NOT NULL CHECK (json_valid(Colors)),
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- Dashboard widgets: the built-in ones (Key = their type) and charts you build.
CREATE TABLE IF NOT EXISTS DashboardWidgets (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  WidgetType TEXT NOT NULL,        -- e.g. summary, activity, by-category... or chart
  Name TEXT,                       -- your charts' titles
  Definition TEXT CHECK (Definition IS NULL OR json_valid(Definition)), -- your charts: measure, grouping, style, filters
  Position TEXT NOT NULL DEFAULT '',
  IsVisible INTEGER NOT NULL DEFAULT 1 CHECK (IsVisible IN (0, 1)),
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-------------------------------------------------------------------------------- Offline and storage (this device only)

-- Everything saved on this device: kept offline, cached, or downloaded into Seymour.
-- The files themselves are in the browser's private file storage, at Path.
CREATE TABLE IF NOT EXISTS OfflineItems (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PostID INTEGER NOT NULL REFERENCES Posts (ID) ON DELETE CASCADE,
  Kind TEXT NOT NULL,              -- Text, Images, Media, Thread, Download
  Format TEXT,                     -- downloads: Word, PDF, Web page, Markdown, Text, Calendar, MP3...
  Reason TEXT NOT NULL,            -- You, Feed, Rule, Cache (Cache is the recent-reading cache, the only automatic store)
  Status TEXT NOT NULL DEFAULT 'Queued', -- Queued, Downloading, Paused, Done, Failed
  Path TEXT,
  SourceURL TEXT,
  ContentType TEXT,
  Bytes INTEGER NOT NULL DEFAULT 0, -- size on this device, added up by the Storage screen
  TotalBytes INTEGER,              -- expected size, when known
  CheckModified TEXT,              -- the server's Last-Modified, to resume only the same file
  Error TEXT,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CompletedAt INTEGER
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS OfflineItemsPost ON OfflineItems (PostID, Kind, coalesce(Format, ''));
CREATE INDEX IF NOT EXISTS OfflineItemsWaiting ON OfflineItems (CreatedAt) WHERE Status <> 'Done';

-- What the last few undoable actions changed, so Undo can put it back without holding
-- thousands of posts in memory. Cleared when the action can no longer be undone.
CREATE TABLE IF NOT EXISTS UndoRows (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  ActionID INTEGER NOT NULL,
  TableName TEXT NOT NULL,
  RowData TEXT NOT NULL CHECK (json_valid(RowData))
) STRICT;
CREATE INDEX IF NOT EXISTS UndoRowsAction ON UndoRows (ActionID);

-------------------------------------------------------------------------------- Running totals (this device only)

-- Counts for the sidebar and dashboard, kept exact by the triggers below so nothing has
-- to count every post. FeedID 0 holds posts added by hand; CategoryID 0 holds posts with
-- no category. Bulk changes put a row in TotalsPaused, adjust the totals in one step,
-- then remove it, all in one transaction (spike 1: 15 times faster).
CREATE TABLE IF NOT EXISTS TotalsPaused (Paused INTEGER) STRICT;
CREATE TABLE IF NOT EXISTS TotalsFeed (
  FeedID INTEGER PRIMARY KEY,
  Posts INTEGER NOT NULL DEFAULT 0,
  Unread INTEGER NOT NULL DEFAULT 0,
  TrackersRemoved INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE TABLE IF NOT EXISTS TotalsCategory (
  CategoryID INTEGER PRIMARY KEY,  -- the post's own CategoryID; the app adds up each branch
  Posts INTEGER NOT NULL DEFAULT 0,
  Unread INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE TABLE IF NOT EXISTS TotalsType (
  PostType TEXT PRIMARY KEY,
  Posts INTEGER NOT NULL DEFAULT 0,
  Unread INTEGER NOT NULL DEFAULT 0
) STRICT, WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS TotalsTag (
  TagID INTEGER PRIMARY KEY,
  Posts INTEGER NOT NULL DEFAULT 0,
  Unread INTEGER NOT NULL DEFAULT 0
) STRICT;
-- Months in the device's time zone; rebuilt once if the time zone changes.
CREATE TABLE IF NOT EXISTS TotalsMonth (
  Month TEXT PRIMARY KEY,          -- YYYY-MM
  Posts INTEGER NOT NULL DEFAULT 0
) STRICT, WITHOUT ROWID;

CREATE TRIGGER IF NOT EXISTS TotalsPostAdded AFTER INSERT ON Posts
WHEN NOT EXISTS (SELECT 1 FROM TotalsPaused)
BEGIN
  INSERT INTO TotalsFeed (FeedID, Posts, Unread, TrackersRemoved)
    VALUES (coalesce(new.FeedID, 0), 1, new.IsUnread, new.TrackersRemoved)
    ON CONFLICT (FeedID) DO UPDATE SET Posts = Posts + 1, Unread = Unread + excluded.Unread,
      TrackersRemoved = TrackersRemoved + excluded.TrackersRemoved;
  INSERT INTO TotalsCategory (CategoryID, Posts, Unread) VALUES (coalesce(new.CategoryID, 0), 1, new.IsUnread)
    ON CONFLICT (CategoryID) DO UPDATE SET Posts = Posts + 1, Unread = Unread + excluded.Unread;
  INSERT INTO TotalsType (PostType, Posts, Unread) VALUES (new.PostType, 1, new.IsUnread)
    ON CONFLICT (PostType) DO UPDATE SET Posts = Posts + 1, Unread = Unread + excluded.Unread;
  INSERT INTO TotalsMonth (Month, Posts)
    VALUES (strftime('%Y-%m', new.PublishedAt / 1000, 'unixepoch', 'localtime'), 1)
    ON CONFLICT (Month) DO UPDATE SET Posts = Posts + 1;
END;

-- Tag totals are taken off here, while the post's tags still exist; the tag rows deleted
-- with the post then leave the totals alone.
CREATE TRIGGER IF NOT EXISTS TotalsPostRemovingTags BEFORE DELETE ON Posts
WHEN NOT EXISTS (SELECT 1 FROM TotalsPaused)
BEGIN
  UPDATE TotalsTag SET Posts = Posts - 1, Unread = Unread - old.IsUnread
    WHERE TagID IN (SELECT TagID FROM PostTags WHERE PostID = old.ID);
END;
CREATE TRIGGER IF NOT EXISTS TotalsPostRemoved AFTER DELETE ON Posts
WHEN NOT EXISTS (SELECT 1 FROM TotalsPaused)
BEGIN
  UPDATE TotalsFeed SET Posts = Posts - 1, Unread = Unread - old.IsUnread,
    TrackersRemoved = TrackersRemoved - old.TrackersRemoved WHERE FeedID = coalesce(old.FeedID, 0);
  UPDATE TotalsCategory SET Posts = Posts - 1, Unread = Unread - old.IsUnread WHERE CategoryID = coalesce(old.CategoryID, 0);
  UPDATE TotalsType SET Posts = Posts - 1, Unread = Unread - old.IsUnread WHERE PostType = old.PostType;
  UPDATE TotalsMonth SET Posts = Posts - 1
    WHERE Month = strftime('%Y-%m', old.PublishedAt / 1000, 'unixepoch', 'localtime');
END;

-- Read, unread, muted or unmuted: the change lands wherever the post now is. The moves
-- below carry the post's earlier state, so any mix of changes in one update adds up.
CREATE TRIGGER IF NOT EXISTS TotalsPostUnread AFTER UPDATE OF ReadAt, Mark ON Posts
WHEN old.IsUnread <> new.IsUnread AND NOT EXISTS (SELECT 1 FROM TotalsPaused)
BEGIN
  INSERT INTO TotalsFeed (FeedID, Unread) VALUES (coalesce(new.FeedID, 0), new.IsUnread - old.IsUnread)
    ON CONFLICT (FeedID) DO UPDATE SET Unread = Unread + excluded.Unread;
  INSERT INTO TotalsCategory (CategoryID, Unread) VALUES (coalesce(new.CategoryID, 0), new.IsUnread - old.IsUnread)
    ON CONFLICT (CategoryID) DO UPDATE SET Unread = Unread + excluded.Unread;
  INSERT INTO TotalsType (PostType, Unread) VALUES (new.PostType, new.IsUnread - old.IsUnread)
    ON CONFLICT (PostType) DO UPDATE SET Unread = Unread + excluded.Unread;
  UPDATE TotalsTag SET Unread = Unread + new.IsUnread - old.IsUnread
    WHERE TagID IN (SELECT TagID FROM PostTags WHERE PostID = new.ID);
END;
CREATE TRIGGER IF NOT EXISTS TotalsPostFeedMoved AFTER UPDATE OF FeedID ON Posts
WHEN old.FeedID IS NOT new.FeedID AND NOT EXISTS (SELECT 1 FROM TotalsPaused)
BEGIN
  UPDATE TotalsFeed SET Posts = Posts - 1, Unread = Unread - old.IsUnread,
    TrackersRemoved = TrackersRemoved - old.TrackersRemoved WHERE FeedID = coalesce(old.FeedID, 0);
  INSERT INTO TotalsFeed (FeedID, Posts, Unread, TrackersRemoved)
    VALUES (coalesce(new.FeedID, 0), 1, old.IsUnread, old.TrackersRemoved)
    ON CONFLICT (FeedID) DO UPDATE SET Posts = Posts + 1, Unread = Unread + excluded.Unread,
      TrackersRemoved = TrackersRemoved + excluded.TrackersRemoved;
END;
CREATE TRIGGER IF NOT EXISTS TotalsPostRefiled AFTER UPDATE OF CategoryID ON Posts
WHEN old.CategoryID IS NOT new.CategoryID AND NOT EXISTS (SELECT 1 FROM TotalsPaused)
BEGIN
  UPDATE TotalsCategory SET Posts = Posts - 1, Unread = Unread - old.IsUnread WHERE CategoryID = coalesce(old.CategoryID, 0);
  INSERT INTO TotalsCategory (CategoryID, Posts, Unread) VALUES (coalesce(new.CategoryID, 0), 1, old.IsUnread)
    ON CONFLICT (CategoryID) DO UPDATE SET Posts = Posts + 1, Unread = Unread + excluded.Unread;
END;
CREATE TRIGGER IF NOT EXISTS TotalsPostRetyped AFTER UPDATE OF PostType ON Posts
WHEN old.PostType IS NOT new.PostType AND NOT EXISTS (SELECT 1 FROM TotalsPaused)
BEGIN
  UPDATE TotalsType SET Posts = Posts - 1, Unread = Unread - old.IsUnread WHERE PostType = old.PostType;
  INSERT INTO TotalsType (PostType, Posts, Unread) VALUES (new.PostType, 1, old.IsUnread)
    ON CONFLICT (PostType) DO UPDATE SET Posts = Posts + 1, Unread = Unread + excluded.Unread;
END;
CREATE TRIGGER IF NOT EXISTS TotalsPostRedated AFTER UPDATE OF PublishedAt ON Posts
WHEN old.PublishedAt IS NOT new.PublishedAt AND NOT EXISTS (SELECT 1 FROM TotalsPaused)
BEGIN
  UPDATE TotalsMonth SET Posts = Posts - 1
    WHERE Month = strftime('%Y-%m', old.PublishedAt / 1000, 'unixepoch', 'localtime');
  INSERT INTO TotalsMonth (Month, Posts)
    VALUES (strftime('%Y-%m', new.PublishedAt / 1000, 'unixepoch', 'localtime'), 1)
    ON CONFLICT (Month) DO UPDATE SET Posts = Posts + 1;
END;
CREATE TRIGGER IF NOT EXISTS TotalsPostRetracked AFTER UPDATE OF TrackersRemoved ON Posts
WHEN old.TrackersRemoved <> new.TrackersRemoved AND NOT EXISTS (SELECT 1 FROM TotalsPaused)
BEGIN
  UPDATE TotalsFeed SET TrackersRemoved = TrackersRemoved + new.TrackersRemoved - old.TrackersRemoved
    WHERE FeedID = coalesce(new.FeedID, 0);
END;

CREATE TRIGGER IF NOT EXISTS TotalsTagAdded AFTER INSERT ON PostTags
WHEN NOT EXISTS (SELECT 1 FROM TotalsPaused)
BEGIN
  INSERT INTO TotalsTag (TagID, Posts, Unread)
    VALUES (new.TagID, 1, (SELECT IsUnread FROM Posts WHERE ID = new.PostID))
    ON CONFLICT (TagID) DO UPDATE SET Posts = Posts + 1, Unread = Unread + excluded.Unread;
END;
CREATE TRIGGER IF NOT EXISTS TotalsTagRemoved AFTER DELETE ON PostTags
WHEN EXISTS (SELECT 1 FROM Posts WHERE ID = old.PostID) AND NOT EXISTS (SELECT 1 FROM TotalsPaused)
BEGIN
  UPDATE TotalsTag SET Posts = Posts - 1, Unread = Unread - (SELECT IsUnread FROM Posts WHERE ID = old.PostID)
    WHERE TagID = old.TagID;
END;

-- Totals for rows that no longer exist are dropped with them.
CREATE TRIGGER IF NOT EXISTS TotalsFeedGone AFTER DELETE ON Feeds BEGIN
  DELETE FROM TotalsFeed WHERE FeedID = old.ID;
END;
CREATE TRIGGER IF NOT EXISTS TotalsCategoryGone AFTER DELETE ON Categories BEGIN
  DELETE FROM TotalsCategory WHERE CategoryID = old.ID;
END;
CREATE TRIGGER IF NOT EXISTS TotalsTagGone AFTER DELETE ON Tags BEGIN
  DELETE FROM TotalsTag WHERE TagID = old.ID;
END;

-------------------------------------------------------------------------------- Sync bookkeeping

-- How this device merges changes from every device (docs/sync.md). SyncClock, SyncHeld,
-- SyncWaiting and SyncApplied travel in snapshots; SyncOutbox and SyncState stay on the
-- device.

-- Per synced row: the stamp of its newest put (Field ''), its delete ('~', kept for good
-- so a deleted row can't be created again), and each group's newest set. Value holds a
-- set's values only while the row itself hasn't arrived.
CREATE TABLE IF NOT EXISTS SyncClock (
  TableName TEXT NOT NULL,
  Key TEXT NOT NULL,
  Field TEXT NOT NULL,
  Stamp TEXT NOT NULL,             -- hybrid clock: time, counter, device
  Value TEXT,
  PRIMARY KEY (TableName, Key, Field)
) STRICT, WITHOUT ROWID;
-- Rows that exist in the library but can't be shown yet: waiting for a parent that hasn't
-- arrived (Reason 'parent'), or a tag or queue entry switched off ('off').
CREATE TABLE IF NOT EXISTS SyncHeld (
  TableName TEXT NOT NULL,
  Key TEXT NOT NULL,
  Data TEXT NOT NULL CHECK (json_valid(Data)), -- its values, links as keys
  Reason TEXT NOT NULL,
  PRIMARY KEY (TableName, Key)
) STRICT, WITHOUT ROWID;
-- Links to rows that haven't arrived yet: filled in when they do. Field '*' is a held
-- row waiting for its parent.
CREATE TABLE IF NOT EXISTS SyncWaiting (
  TargetTable TEXT NOT NULL,
  TargetKey TEXT NOT NULL,
  TableName TEXT NOT NULL,
  Key TEXT NOT NULL,
  Field TEXT NOT NULL,
  PRIMARY KEY (TargetTable, TargetKey, TableName, Key, Field)
) STRICT, WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS SyncWaitingFrom ON SyncWaiting (TableName, Key, Field);
-- How far this library has applied each device's changes.
CREATE TABLE IF NOT EXISTS SyncApplied (
  DeviceID TEXT PRIMARY KEY,
  Seq INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
-- This device's changes, numbered, until they're uploaded. A change to a group that
-- changes often (a post's playback position) carries Coalesce ('Posts <key> playback'):
-- a newer one replaces it in place while it's still waiting, so one position goes per
-- sync.
CREATE TABLE IF NOT EXISTS SyncOutbox (
  Seq INTEGER PRIMARY KEY AUTOINCREMENT,
  Change TEXT NOT NULL CHECK (json_valid(Change)),
  Coalesce TEXT
) STRICT;
CREATE INDEX IF NOT EXISTS SyncOutboxCoalesce ON SyncOutbox (Coalesce) WHERE Coalesce IS NOT NULL;
-- This device's id, its clock, its connection status and other sync state.
CREATE TABLE IF NOT EXISTS SyncState (
  Key TEXT PRIMARY KEY,
  Value ANY
) STRICT, WITHOUT ROWID;

PRAGMA user_version = 1;
