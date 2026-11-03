-- Seymour library database, schema version 1.
--
-- One library is one SQLite database file on each device. docs/data-model.md explains
-- every table and column, which of them sync between devices, and why the design differs
-- from the Core, Taxonomy, Feeds and Entertainment templates it started from.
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
--   * Deleting something moves it to the Trash (TrashedAt). Only emptying the Trash, or
--     deleting something there for good, removes the row.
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
-- column widths, which settings sections it keeps to itself...). Never synced.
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
-- translated and always name the feed or item as it's called now. FeedID and ItemID are
-- plain numbers rather than links, so the log outlives what it mentions.

CREATE TABLE IF NOT EXISTS Problems (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Code TEXT NOT NULL,              -- catalog entry, e.g. feed.not-found
  Subject TEXT NOT NULL,           -- what it's about: feed:12, item:345, sync, storage, connection:youtube...
  Source TEXT NOT NULL,            -- area
  LogLevel TEXT NOT NULL,          -- Warning (worked around) or Error (needs you); can rise while open
  FeedID INTEGER,
  ItemID INTEGER,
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
  Source TEXT NOT NULL,            -- area: Feeds, Items, Organize, Offline and storage, Sync, Downloads, Connections, Data, App
  Code TEXT NOT NULL,              -- catalog entry: message, tip and fix button
  Params TEXT CHECK (Params IS NULL OR json_valid(Params)), -- values for the message: names, counts, statuses
  Detail TEXT,                     -- technical detail, at most 4 KB
  DurationMs INTEGER,              -- how long the action took
  FeedID INTEGER,
  ItemID INTEGER,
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
  Purpose TEXT NOT NULL,           -- Feed, Older items, Page, Full text, Media, Lookup, Sync
  Via TEXT NOT NULL,               -- Relay, Direct
  Host TEXT NOT NULL,
  Path TEXT,                       -- no query string; parts that look like keys or tokens masked
  Status INTEGER,                  -- HTTP status; empty if there was no answer
  Failure TEXT,                    -- why there was no usable answer: Timeout, Network, Refused, Too big...
  Ms INTEGER NOT NULL,
  Bytes INTEGER,
  FeedID INTEGER,
  ItemID INTEGER,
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
  TrashedAt INTEGER,               -- in the Trash since; empty = not deleted
  TrashedWith TEXT,                -- the Key of the category deleted with it, so restoring that one restores this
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
  TrashedAt INTEGER,               -- in the Trash since; its items keep it until the Trash is emptied
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-------------------------------------------------------------------------------- Feeds

CREATE TABLE IF NOT EXISTS Feeds (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- derived from the address it was first added with
  FeedType TEXT NOT NULL,          -- Blogs, Social, Forums, Images, Books, Podcasts, Video, Calendars, Alerts, Software, Status, Papers, Collections, Recipes
  ItemType TEXT GENERATED ALWAYS AS (CASE FeedType
    WHEN 'Blogs' THEN 'Article' WHEN 'Social' THEN 'Post' WHEN 'Forums' THEN 'Discussion' WHEN 'Images' THEN 'Image'
    WHEN 'Books' THEN 'Book' WHEN 'Podcasts' THEN 'Episode' WHEN 'Video' THEN 'Video' WHEN 'Calendars' THEN 'Event'
    WHEN 'Alerts' THEN 'Alert' WHEN 'Software' THEN 'Release' WHEN 'Status' THEN 'Alert' WHEN 'Papers' THEN 'Paper'
    WHEN 'Collections' THEN 'Object' WHEN 'Recipes' THEN 'Recipe' END) VIRTUAL, -- the type its items take
  TypeSource TEXT NOT NULL DEFAULT 'Detected', -- Detected, You (a type you pick stops re-detection)
  TypeReason TEXT,                 -- why the type was detected, in plain words
  Name TEXT NOT NULL,
  Description TEXT,
  WebsiteURL TEXT,
  FeedURL TEXT NOT NULL,
  PreviousFeedURLs TEXT CHECK (PreviousFeedURLs IS NULL OR json_valid(PreviousFeedURLs)), -- JSON list
  FeedFormat TEXT NOT NULL,        -- RSS, Atom, JSON Feed, iCal, CAP, OPDS, Web page, API
  Platform TEXT,                   -- where its history comes from: GitHub, npm, PyPI, YouTube, Discourse, Lemmy, Hacker News, arXiv...
  PlatformID TEXT,                 -- that platform's id: a channel, repository, package or community
  ImageURL TEXT,
  CategoryID INTEGER REFERENCES Categories (ID) ON DELETE SET NULL, -- filing for its new items
  Status TEXT NOT NULL DEFAULT 'Active', -- Active, Paused (checks off), Unsubscribed (items kept)
  IsFavorite INTEGER NOT NULL DEFAULT 0 CHECK (IsFavorite IN (0, 1)),
  Notes TEXT,                      -- sanitized HTML
  FullText TEXT NOT NULL DEFAULT 'Follow setting', -- Follow setting, Always, Never
  CheckEveryMinutes INTEGER,       -- empty = the Updates setting
  SendNotices INTEGER CHECK (SendNotices IN (0, 1)), -- empty = the "Feeds that send notices" setting
  PlaybackOptions TEXT CHECK (PlaybackOptions IS NULL OR json_valid(PlaybackOptions)), -- podcasts: speed, seconds skipped at the start and end, play the next one; empty = the Playback settings
  OlderItemsFetchedAt INTEGER,     -- when fetching its older items last finished
  ForgiveDeletesBefore TEXT,       -- sync stamp: items deleted before it may come back when fetched (resubscribing with deleted items restored)
  TrashedAt INTEGER,               -- in the Trash since, with all its items
  TrashedWith TEXT,                -- the Key of the category deleted with it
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
  OlderItemsCursor TEXT            -- where an unfinished older-items fetch should carry on
) STRICT;
CREATE INDEX IF NOT EXISTS FeedsURL ON Feeds (FeedURL);
CREATE INDEX IF NOT EXISTS FeedsCategory ON Feeds (CategoryID);
CREATE INDEX IF NOT EXISTS FeedsName ON Feeds (Name COLLATE NOCASE);

-------------------------------------------------------------------------------- Items

-- The list part of each item: small rows, many to a page.
CREATE TABLE IF NOT EXISTS Items (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- derived from the feed and ExternalID; random for items added by hand
  FeedID INTEGER REFERENCES Feeds (ID) ON DELETE SET NULL, -- empty for items added by hand
  ItemType TEXT NOT NULL DEFAULT 'Article', -- worked out on each device (triggers below): TypeOverride, else ContentType, else the feed's
  TypeOverride TEXT,               -- a type you gave this item yourself; empty = the usual one
  ContentType TEXT,                -- from what it holds, when that differs from its feed's type: Episode (audio), Video, Event (a start time)
  Name TEXT NOT NULL,              -- the title; social posts get one made from their text
  AuthorName TEXT,
  PublishedAt INTEGER NOT NULL,
  StartTime INTEGER,               -- events: the first date of a repeating event; alerts: when it began
  EndTime INTEGER,                 -- events: when it ends; alerts: when it expires or was resolved
  IsAllDay INTEGER NOT NULL DEFAULT 0 CHECK (IsAllDay IN (0, 1)),
  DurationSeconds INTEGER,         -- episodes and videos
  WordCount INTEGER,               -- for reading time and the length rule
  IsPrerelease INTEGER NOT NULL DEFAULT 0 CHECK (IsPrerelease IN (0, 1)),
  Severity TEXT,                   -- alerts: Extreme, Severe, Moderate, Minor, Unknown
  VideoKind TEXT,                  -- videos: Short, Live, Premiere; empty = an ordinary video
  IsSensitive INTEGER NOT NULL DEFAULT 0 CHECK (IsSensitive IN (0, 1)), -- marked sensitive by its author: blurred until tapped
  ThreadExternalID TEXT,           -- discussions and posts: the conversation's first message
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
  TrashedAt INTEGER,               -- in the Trash since; empty = not deleted
  TrashedWith TEXT,                -- the Key of the feed or category deleted with it, so restoring that one restores this
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  -- This device only, kept by the triggers below:
  FeedTrashed INTEGER NOT NULL DEFAULT 0 CHECK (FeedTrashed IN (0, 1)), -- its feed is in the Trash
  -- Worked out from the columns above:
  InTrash INTEGER GENERATED ALWAYS AS (TrashedAt IS NOT NULL OR FeedTrashed) VIRTUAL,
  IsRead INTEGER GENERATED ALWAYS AS (ReadAt IS NOT NULL) VIRTUAL,
  IsFavorite INTEGER GENERATED ALWAYS AS (FavoritedAt IS NOT NULL) VIRTUAL,
  IsSaved INTEGER GENERATED ALWAYS AS (SavedAt IS NOT NULL) VIRTUAL,
  IsUnread INTEGER GENERATED ALWAYS AS (ReadAt IS NULL AND Mark IS NOT 'Muted' AND NOT InTrash) VIRTUAL -- what unread counts count
) STRICT;
-- Lists leave out what's in the Trash, so most indexes do too. ItemsFeed and
-- ItemsCategory hold every item: links need them, and the Trash lists a feed's items.
CREATE INDEX IF NOT EXISTS ItemsUnread ON Items (PublishedAt) WHERE IsUnread;
CREATE INDEX IF NOT EXISTS ItemsPublished ON Items (PublishedAt) WHERE NOT InTrash;
CREATE INDEX IF NOT EXISTS ItemsFeed ON Items (FeedID, PublishedAt);
CREATE INDEX IF NOT EXISTS ItemsFeedUnread ON Items (FeedID, PublishedAt) WHERE IsUnread;
CREATE INDEX IF NOT EXISTS ItemsCategory ON Items (CategoryID, PublishedAt);
CREATE INDEX IF NOT EXISTS ItemsCategoryUnread ON Items (CategoryID, PublishedAt) WHERE IsUnread;
CREATE INDEX IF NOT EXISTS ItemsType ON Items (ItemType, PublishedAt) WHERE NOT InTrash;
CREATE INDEX IF NOT EXISTS ItemsTypeUnread ON Items (ItemType, PublishedAt) WHERE IsUnread;
CREATE INDEX IF NOT EXISTS ItemsFavorites ON Items (PublishedAt) WHERE FavoritedAt IS NOT NULL AND NOT InTrash;
CREATE INDEX IF NOT EXISTS ItemsSaved ON Items (PublishedAt) WHERE SavedAt IS NOT NULL AND NOT InTrash;
CREATE INDEX IF NOT EXISTS ItemsHalfFinished ON Items (PublishedAt) WHERE PlaybackPosition > 0 AND NOT InTrash;
CREATE INDEX IF NOT EXISTS ItemsReadAt ON Items (ReadAt) WHERE ReadAt IS NOT NULL;
CREATE INDEX IF NOT EXISTS ItemsTrash ON Items (TrashedAt) WHERE TrashedAt IS NOT NULL;
CREATE INDEX IF NOT EXISTS ItemsStory ON Items (StoryHash) WHERE StoryHash IS NOT NULL;
CREATE INDEX IF NOT EXISTS ItemsThread ON Items (FeedID, ThreadExternalID) WHERE ThreadExternalID IS NOT NULL;
-- The filter panel's other sort orders (0.7.10): title, author and length each read in
-- order from an index, so sorting 100,000 items costs what sorting 200 does (40 ms
-- instead of 7 here). Feeds in name order serve sorting by feed.
CREATE INDEX IF NOT EXISTS ItemsName ON Items (Name COLLATE NOCASE, PublishedAt DESC) WHERE NOT InTrash;
CREATE INDEX IF NOT EXISTS ItemsAuthor ON Items (AuthorName COLLATE NOCASE, PublishedAt DESC) WHERE NOT InTrash;
CREATE INDEX IF NOT EXISTS ItemsLength ON Items (WordCount, PublishedAt) WHERE NOT InTrash;
-- The Dashboard (0.9): every widget but the authors reads only this index over its range,
-- never the items themselves. It names stored columns, as the Dashboard's queries do:
-- SQLite counts a generated column as needing the whole row.
CREATE INDEX IF NOT EXISTS ItemsDashboard ON Items (PublishedAt, CategoryID, FeedID, ItemType, ReadAt, Mark, FavoritedAt, SavedAt, TrashedAt, FeedTrashed)
  WHERE TrashedAt IS NULL AND FeedTrashed = 0;
-- What arrived today, and the latest favorites, for the Dashboard.
CREATE INDEX IF NOT EXISTS ItemsCreated ON Items (CreatedAt) WHERE TrashedAt IS NULL AND FeedTrashed = 0;
CREATE INDEX IF NOT EXISTS ItemsFavorited ON Items (FavoritedAt) WHERE FavoritedAt IS NOT NULL AND NOT InTrash;

-- An item's type and whether its feed is in the Trash are worked out on every device, so
-- they never need to sync: set when the item arrives, and moved along when the feed's
-- type, the feed's place in the Trash, or the item's own type changes.
CREATE TRIGGER IF NOT EXISTS ItemsFromFeedAdded AFTER INSERT ON Items
WHEN new.ItemType IS NOT coalesce(new.TypeOverride, new.ContentType, (SELECT ItemType FROM Feeds WHERE ID = new.FeedID), 'Article')
  OR new.FeedTrashed IS NOT coalesce((SELECT TrashedAt IS NOT NULL FROM Feeds WHERE ID = new.FeedID), 0)
BEGIN
  UPDATE Items SET
    ItemType = coalesce(new.TypeOverride, new.ContentType, (SELECT ItemType FROM Feeds WHERE ID = new.FeedID), 'Article'),
    FeedTrashed = coalesce((SELECT TrashedAt IS NOT NULL FROM Feeds WHERE ID = new.FeedID), 0)
  WHERE ID = new.ID;
END;
CREATE TRIGGER IF NOT EXISTS ItemsFromFeedChanged AFTER UPDATE OF FeedID, TypeOverride, ContentType ON Items
WHEN new.ItemType IS NOT coalesce(new.TypeOverride, new.ContentType, (SELECT ItemType FROM Feeds WHERE ID = new.FeedID), 'Article')
  OR new.FeedTrashed IS NOT coalesce((SELECT TrashedAt IS NOT NULL FROM Feeds WHERE ID = new.FeedID), 0)
BEGIN
  UPDATE Items SET
    ItemType = coalesce(new.TypeOverride, new.ContentType, (SELECT ItemType FROM Feeds WHERE ID = new.FeedID), 'Article'),
    FeedTrashed = coalesce((SELECT TrashedAt IS NOT NULL FROM Feeds WHERE ID = new.FeedID), 0)
  WHERE ID = new.ID;
END;
CREATE TRIGGER IF NOT EXISTS FeedsTypeToItems AFTER UPDATE OF FeedType ON Feeds
WHEN old.ItemType IS NOT new.ItemType
BEGIN
  UPDATE Items SET ItemType = coalesce(new.ItemType, 'Article')
    WHERE FeedID = new.ID AND TypeOverride IS NULL AND ContentType IS NULL;
END;
CREATE TRIGGER IF NOT EXISTS FeedsTrashToItems AFTER UPDATE OF TrashedAt ON Feeds
WHEN (old.TrashedAt IS NULL) <> (new.TrashedAt IS NULL)
BEGIN
  UPDATE Items SET FeedTrashed = new.TrashedAt IS NOT NULL WHERE FeedID = new.ID;
END;

-- The heavy part of each item, read only when it's opened, searched or downloaded.
-- Belongs to its item: same Key, synced with it.
CREATE TABLE IF NOT EXISTS ItemBodies (
  ItemID INTEGER PRIMARY KEY REFERENCES Items (ID) ON DELETE CASCADE,
  ExternalID TEXT NOT NULL,        -- the item's id in its feed (RSS guid, iCal UID...); the page address for items added by hand
  ItemURL TEXT,
  Summary TEXT,                    -- sanitized HTML
  Content TEXT,                    -- sanitized HTML, as the feed sent it
  FullContent TEXT,                -- sanitized HTML of the whole article, when fetched
  ImageURL TEXT,                   -- the thumbnail
  Media TEXT CHECK (Media IS NULL OR json_valid(Media)), -- images and videos it carries: address, size, alt text, caption, sensitive
  MediaURL TEXT,                   -- the enclosure: an episode's audio, a book's EPUB
  MediaType TEXT,                  -- e.g. audio/mpeg
  MediaBytes INTEGER,              -- as the feed states it; offline files record their real size
  ChaptersURL TEXT,
  TranscriptURL TEXT,              -- episodes: the transcript the feed offers
  Transcript TEXT,                 -- episodes: the transcript's text, once fetched
  Version TEXT,                    -- releases
  LocationText TEXT,               -- events
  EventTimeZone TEXT,              -- events: IANA time zone
  Recurrence TEXT,                 -- events: the iCalendar repeat rules (RRULE, RDATE, EXDATE lines)
  AreaText TEXT,                   -- alerts: the area or service affected
  RepostOf TEXT CHECK (RepostOf IS NULL OR json_valid(RepostOf)), -- posts: the post it boosts or quotes (author, address, when)
  ParentExternalID TEXT,           -- discussions and posts: the message this one replies to
  CommentsURL TEXT,
  Details TEXT CHECK (Details IS NULL OR json_valid(Details)), -- what only one type has: a paper's authors, DOI and PDF; a recipe's ingredients, steps and times; a book's or object's creator, date and rights
  Notes TEXT                       -- yours: sanitized HTML
) STRICT;
CREATE INDEX IF NOT EXISTS ItemBodiesNotes ON ItemBodies (ItemID) WHERE Notes IS NOT NULL;
-- Counting whole articles kept (Storage) without reading every item's body.
CREATE INDEX IF NOT EXISTS ItemBodiesFull ON ItemBodies (ItemID) WHERE FullContent IS NOT NULL;

-- Full-text search over titles, summaries, text and transcripts. Accents are ignored. The
-- index holds only the words; the text itself stays in Items and ItemBodies.
CREATE VIRTUAL TABLE IF NOT EXISTS ItemSearch USING fts5 (
  Name, Summary, Content, Transcript,
  content = '', contentless_delete = 1,
  tokenize = 'unicode61 remove_diacritics 2'
);
CREATE TRIGGER IF NOT EXISTS ItemSearchInsert AFTER INSERT ON ItemBodies BEGIN
  INSERT INTO ItemSearch (rowid, Name, Summary, Content, Transcript)
    SELECT i.ID, i.Name, plain_text(new.Summary), plain_text(coalesce(new.FullContent, new.Content)), new.Transcript
    FROM Items i WHERE i.ID = new.ItemID;
END;
CREATE TRIGGER IF NOT EXISTS ItemSearchUpdateBody AFTER UPDATE OF Summary, Content, FullContent, Transcript ON ItemBodies BEGIN
  DELETE FROM ItemSearch WHERE rowid = new.ItemID;
  INSERT INTO ItemSearch (rowid, Name, Summary, Content, Transcript)
    SELECT i.ID, i.Name, plain_text(new.Summary), plain_text(coalesce(new.FullContent, new.Content)), new.Transcript
    FROM Items i WHERE i.ID = new.ItemID;
END;
CREATE TRIGGER IF NOT EXISTS ItemSearchUpdateName AFTER UPDATE OF Name ON Items BEGIN
  DELETE FROM ItemSearch WHERE rowid = new.ID;
  INSERT INTO ItemSearch (rowid, Name, Summary, Content, Transcript)
    SELECT new.ID, new.Name, plain_text(b.Summary), plain_text(coalesce(b.FullContent, b.Content)), b.Transcript
    FROM ItemBodies b WHERE b.ItemID = new.ID;
END;
CREATE TRIGGER IF NOT EXISTS ItemSearchDelete AFTER DELETE ON ItemBodies BEGIN
  DELETE FROM ItemSearch WHERE rowid = old.ItemID;
END;

-- Every date an event happens on, worked out on each device from its repeat rules for the
-- range the Calendars settings show. One row for an event that doesn't repeat.
CREATE TABLE IF NOT EXISTS EventDates (
  ItemID INTEGER NOT NULL REFERENCES Items (ID) ON DELETE CASCADE,
  StartTime INTEGER NOT NULL,
  EndTime INTEGER,
  PRIMARY KEY (ItemID, StartTime)
) STRICT, WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS EventDatesStart ON EventDates (StartTime);

CREATE TABLE IF NOT EXISTS ItemTags (
  ItemID INTEGER NOT NULL REFERENCES Items (ID) ON DELETE CASCADE,
  TagID INTEGER NOT NULL REFERENCES Tags (ID) ON DELETE CASCADE,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  PRIMARY KEY (ItemID, TagID)
) STRICT, WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS ItemTagsTag ON ItemTags (TagID, ItemID);

CREATE TABLE IF NOT EXISTS FeedTags (
  FeedID INTEGER NOT NULL REFERENCES Feeds (ID) ON DELETE CASCADE,
  TagID INTEGER NOT NULL REFERENCES Tags (ID) ON DELETE CASCADE,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  PRIMARY KEY (FeedID, TagID)
) STRICT, WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS FeedTagsTag ON FeedTags (TagID, FeedID);

-------------------------------------------------------------------------------- Entertainment

-- Books, games, movies, music, podcasts, sports teams, stand-up and TV you track in the
-- Entertainment tab. Details come from the source it was found in (TMDB, Open Library,
-- MusicBrainz, IGDB...) and are refreshed from it; your status, rating and notes are yours.
CREATE TABLE IF NOT EXISTS Titles (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- derived from Source and SourceID; random for titles added by hand
  Section TEXT NOT NULL,           -- Books, Games, Movies, Music, Podcasts, Sports, Stand-up, TV
  TitleKind TEXT NOT NULL,         -- Book, Audiobook, Game, Movie, Artist, Album, Song, Podcast, Team, League, Comedian, Special, Show
  Name TEXT NOT NULL,
  Creator TEXT,                    -- author, director, artist, developer, host or comedian, as the source names them
  ReleaseDate TEXT,                -- YYYY, YYYY-MM or YYYY-MM-DD: sources often know only the year
  Description TEXT,
  ImageURL TEXT,                   -- cover, poster, album art or logo
  Source TEXT,                     -- TMDB, Open Library, MusicBrainz, IGDB, TheSportsDB, Podcast Index...; empty for titles added by hand
  SourceID TEXT,                   -- its id in that source
  ExternalIDs TEXT CHECK (ExternalIDs IS NULL OR json_valid(ExternalIDs)), -- its ids elsewhere: IMDb, ISBN, Wikidata...
  Details TEXT CHECK (Details IS NULL OR json_valid(Details)), -- what only some sections have: runtime, seasons, page count, platforms, genres, league...
  RefreshedAt INTEGER,             -- when the details above were last refreshed from the source
  -- Your choices:
  Status TEXT,                     -- Want to, In progress, On hold, Done, Dropped (worded for each section: Want to Watch...); empty = not on a list
  StatusAt INTEGER,                -- when the status last changed
  StartedAt INTEGER,
  FinishedAt INTEGER,
  TimesFinished INTEGER NOT NULL DEFAULT 0,
  Progress TEXT CHECK (Progress IS NULL OR json_valid(Progress)), -- how far along: season and episode, page, track
  Rating INTEGER CHECK (Rating BETWEEN 1 AND 10), -- shown as five stars, in halves
  FavoritedAt INTEGER,
  CategoryID INTEGER REFERENCES Categories (ID) ON DELETE SET NULL,
  Notes TEXT,                      -- sanitized HTML
  FeedID INTEGER REFERENCES Feeds (ID) ON DELETE SET NULL, -- following it: the feed of its new episodes, releases, specials or games
  TrashedAt INTEGER,
  TrashedWith TEXT,                -- the Key of the category deleted with it
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS TitlesSection ON Titles (Section, Status) WHERE TrashedAt IS NULL;
CREATE INDEX IF NOT EXISTS TitlesCategory ON Titles (CategoryID);
CREATE INDEX IF NOT EXISTS TitlesFeed ON Titles (FeedID) WHERE FeedID IS NOT NULL;
CREATE INDEX IF NOT EXISTS TitlesTrash ON Titles (TrashedAt) WHERE TrashedAt IS NOT NULL;

CREATE TABLE IF NOT EXISTS TitleTags (
  TitleID INTEGER NOT NULL REFERENCES Titles (ID) ON DELETE CASCADE,
  TagID INTEGER NOT NULL REFERENCES Tags (ID) ON DELETE CASCADE,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  PRIMARY KEY (TitleID, TagID)
) STRICT, WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS TitleTagsTag ON TitleTags (TagID, TitleID);

-- Finding a title you track by its name, creator or description, ignoring accents.
CREATE VIRTUAL TABLE IF NOT EXISTS TitleSearch USING fts5 (
  Name, Creator, Description,
  content = '', contentless_delete = 1,
  tokenize = 'unicode61 remove_diacritics 2'
);
CREATE TRIGGER IF NOT EXISTS TitleSearchInsert AFTER INSERT ON Titles BEGIN
  INSERT INTO TitleSearch (rowid, Name, Creator, Description) VALUES (new.ID, new.Name, new.Creator, new.Description);
END;
CREATE TRIGGER IF NOT EXISTS TitleSearchUpdate AFTER UPDATE OF Name, Creator, Description ON Titles BEGIN
  DELETE FROM TitleSearch WHERE rowid = new.ID;
  INSERT INTO TitleSearch (rowid, Name, Creator, Description) VALUES (new.ID, new.Name, new.Creator, new.Description);
END;
CREATE TRIGGER IF NOT EXISTS TitleSearchDelete AFTER DELETE ON Titles BEGIN
  DELETE FROM TitleSearch WHERE rowid = old.ID;
END;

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
  TrashedAt INTEGER,               -- in the Trash since; a rule there doesn't run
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
  ItemID INTEGER PRIMARY KEY REFERENCES Items (ID) ON DELETE CASCADE,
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
  ItemID INTEGER NOT NULL REFERENCES Items (ID) ON DELETE CASCADE,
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
  TrashedAt INTEGER,               -- in the Trash since: the file stays until the Trash is emptied
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CompletedAt INTEGER
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS OfflineItemsItem ON OfflineItems (ItemID, Kind, coalesce(Format, ''));
CREATE INDEX IF NOT EXISTS OfflineItemsWaiting ON OfflineItems (CreatedAt) WHERE Status <> 'Done';
CREATE INDEX IF NOT EXISTS OfflineItemsTrash ON OfflineItems (TrashedAt) WHERE TrashedAt IS NOT NULL;

-- What the last few undoable actions changed, so Undo can put it back without holding
-- thousands of items in memory. Cleared when the action can no longer be undone.
CREATE TABLE IF NOT EXISTS UndoRows (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  ActionID INTEGER NOT NULL,
  TableName TEXT NOT NULL,
  RowData TEXT NOT NULL CHECK (json_valid(RowData))
) STRICT;
CREATE INDEX IF NOT EXISTS UndoRowsAction ON UndoRows (ActionID);

-- Each write request the library worker applied, by the id the page gave it: a request
-- sent twice (to the old tab in charge and again to the new one) applies once (spike 6).
-- Rows older than a day are removed when the library opens.
CREATE TABLE IF NOT EXISTS AppliedRequests (
  RequestID TEXT PRIMARY KEY,
  At INTEGER NOT NULL
) STRICT, WITHOUT ROWID;

-------------------------------------------------------------------------------- Running totals (this device only)

-- Counts for the sidebar and dashboard, kept exact by the triggers below so nothing has
-- to count every item. Items in the Trash aren't counted. FeedID 0 holds items added by
-- hand; CategoryID 0 holds items with no category. Bulk changes put a row in
-- TotalsPaused, adjust the totals in one step, then remove it, all in one transaction
-- (spike 1: 15 times faster).
--
-- Each trigger takes an item's old share off the total it was in and adds its new share
-- to the total it's in now, so any mix of changes in one update adds up. An item's share
-- is 1 item (0 in the Trash), IsUnread unread, and its trackers (0 in the Trash).
--
-- SQLite runs a table's triggers newest first, so TotalsItemAdded counts a new item
-- before ItemsFromFeedAdded (above) settles its type, and the type change then moves it
-- like any other. The schema tests add items with a stale type to check this.
CREATE TABLE IF NOT EXISTS TotalsPaused (Paused INTEGER) STRICT;
CREATE TABLE IF NOT EXISTS TotalsFeed (
  FeedID INTEGER PRIMARY KEY,
  Items INTEGER NOT NULL DEFAULT 0,
  Unread INTEGER NOT NULL DEFAULT 0,
  TrackersRemoved INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE TABLE IF NOT EXISTS TotalsCategory (
  CategoryID INTEGER PRIMARY KEY,  -- the item's own CategoryID; the app adds up each branch
  Items INTEGER NOT NULL DEFAULT 0,
  Unread INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE TABLE IF NOT EXISTS TotalsType (
  ItemType TEXT PRIMARY KEY,
  Items INTEGER NOT NULL DEFAULT 0,
  Unread INTEGER NOT NULL DEFAULT 0
) STRICT, WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS TotalsTag (
  TagID INTEGER PRIMARY KEY,
  Items INTEGER NOT NULL DEFAULT 0,
  Unread INTEGER NOT NULL DEFAULT 0
) STRICT;
-- Months in the device's time zone; counted again when the library opens in another
-- zone (LibraryOps.localTotals).
CREATE TABLE IF NOT EXISTS TotalsMonth (
  Month TEXT PRIMARY KEY,          -- YYYY-MM
  Items INTEGER NOT NULL DEFAULT 0
) STRICT, WITHOUT ROWID;
-- Days and hours of the week in the device's time zone, for the Dashboard over all time
-- (0.9.1): activity, progress, the heatmap and charts by weekday or month. Counted again
-- with the months.
CREATE TABLE IF NOT EXISTS TotalsDay (
  Day INTEGER PRIMARY KEY,         -- local days since 1 January 1970
  Items INTEGER NOT NULL DEFAULT 0,
  Unread INTEGER NOT NULL DEFAULT 0,
  Read INTEGER NOT NULL DEFAULT 0,
  Favorites INTEGER NOT NULL DEFAULT 0,
  Saved INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE TABLE IF NOT EXISTS TotalsHour (
  WeekHour INTEGER PRIMARY KEY,    -- 0 to 167: Sunday midnight to Saturday 11 PM
  Items INTEGER NOT NULL DEFAULT 0
) STRICT;
-- Items by author, for the Dashboard's authors over all time; '' holds items without one.
CREATE TABLE IF NOT EXISTS TotalsAuthor (
  Author TEXT PRIMARY KEY COLLATE NOCASE,
  Items INTEGER NOT NULL DEFAULT 0
) STRICT, WITHOUT ROWID;

CREATE TRIGGER IF NOT EXISTS TotalsItemAdded AFTER INSERT ON Items
WHEN NOT EXISTS (SELECT 1 FROM TotalsPaused)
BEGIN
  INSERT INTO TotalsFeed (FeedID, Items, Unread, TrackersRemoved)
    VALUES (coalesce(new.FeedID, 0), (1 - new.InTrash), new.IsUnread, new.TrackersRemoved * (1 - new.InTrash))
    ON CONFLICT (FeedID) DO UPDATE SET Items = Items + excluded.Items, Unread = Unread + excluded.Unread,
      TrackersRemoved = TrackersRemoved + excluded.TrackersRemoved;
  INSERT INTO TotalsCategory (CategoryID, Items, Unread) VALUES (coalesce(new.CategoryID, 0), (1 - new.InTrash), new.IsUnread)
    ON CONFLICT (CategoryID) DO UPDATE SET Items = Items + excluded.Items, Unread = Unread + excluded.Unread;
  INSERT INTO TotalsType (ItemType, Items, Unread) VALUES (new.ItemType, (1 - new.InTrash), new.IsUnread)
    ON CONFLICT (ItemType) DO UPDATE SET Items = Items + excluded.Items, Unread = Unread + excluded.Unread;
  INSERT INTO TotalsMonth (Month, Items)
    VALUES (strftime('%Y-%m', new.PublishedAt / 1000, 'unixepoch', 'localtime'), (1 - new.InTrash))
    ON CONFLICT (Month) DO UPDATE SET Items = Items + excluded.Items;
  INSERT INTO TotalsDay (Day, Items, Unread, Read, Favorites, Saved)
    VALUES (CAST(strftime('%s', new.PublishedAt / 1000, 'unixepoch', 'localtime') AS INTEGER) / 86400, (1 - new.InTrash), new.IsUnread, (new.ReadAt IS NOT NULL) * (1 - new.InTrash), (new.FavoritedAt IS NOT NULL) * (1 - new.InTrash), (new.SavedAt IS NOT NULL) * (1 - new.InTrash))
    ON CONFLICT (Day) DO UPDATE SET Items = Items + excluded.Items, Unread = Unread + excluded.Unread, Read = Read + excluded.Read,
      Favorites = Favorites + excluded.Favorites, Saved = Saved + excluded.Saved;
  INSERT INTO TotalsHour (WeekHour, Items) VALUES ((CAST(strftime('%s', new.PublishedAt / 1000, 'unixepoch', 'localtime') AS INTEGER) / 3600 + 96) % 168, (1 - new.InTrash))
    ON CONFLICT (WeekHour) DO UPDATE SET Items = Items + excluded.Items;
  INSERT INTO TotalsAuthor (Author, Items) VALUES (coalesce(new.AuthorName, ''), (1 - new.InTrash))
    ON CONFLICT (Author) DO UPDATE SET Items = Items + excluded.Items;
END;

-- Tag totals are taken off here, while the item's tags still exist; the tag rows deleted
-- with the item then leave the totals alone.
CREATE TRIGGER IF NOT EXISTS TotalsItemRemovingTags BEFORE DELETE ON Items
WHEN NOT EXISTS (SELECT 1 FROM TotalsPaused)
BEGIN
  UPDATE TotalsTag SET Items = Items - (1 - old.InTrash), Unread = Unread - old.IsUnread
    WHERE TagID IN (SELECT TagID FROM ItemTags WHERE ItemID = old.ID);
END;
CREATE TRIGGER IF NOT EXISTS TotalsItemRemoved AFTER DELETE ON Items
WHEN NOT EXISTS (SELECT 1 FROM TotalsPaused)
BEGIN
  UPDATE TotalsFeed SET Items = Items - (1 - old.InTrash), Unread = Unread - old.IsUnread,
    TrackersRemoved = TrackersRemoved - old.TrackersRemoved * (1 - old.InTrash) WHERE FeedID = coalesce(old.FeedID, 0);
  UPDATE TotalsCategory SET Items = Items - (1 - old.InTrash), Unread = Unread - old.IsUnread
    WHERE CategoryID = coalesce(old.CategoryID, 0);
  UPDATE TotalsType SET Items = Items - (1 - old.InTrash), Unread = Unread - old.IsUnread WHERE ItemType = old.ItemType;
  UPDATE TotalsMonth SET Items = Items - (1 - old.InTrash)
    WHERE Month = strftime('%Y-%m', old.PublishedAt / 1000, 'unixepoch', 'localtime');
  UPDATE TotalsDay SET Items = Items - (1 - old.InTrash), Unread = Unread - old.IsUnread, Read = Read - (old.ReadAt IS NOT NULL) * (1 - old.InTrash),
    Favorites = Favorites - (old.FavoritedAt IS NOT NULL) * (1 - old.InTrash), Saved = Saved - (old.SavedAt IS NOT NULL) * (1 - old.InTrash) WHERE Day = CAST(strftime('%s', old.PublishedAt / 1000, 'unixepoch', 'localtime') AS INTEGER) / 86400;
  UPDATE TotalsHour SET Items = Items - (1 - old.InTrash) WHERE WeekHour = (CAST(strftime('%s', old.PublishedAt / 1000, 'unixepoch', 'localtime') AS INTEGER) / 3600 + 96) % 168;
  UPDATE TotalsAuthor SET Items = Items - (1 - old.InTrash) WHERE Author = coalesce(old.AuthorName, '');
END;

-- Feed totals: the share changed in place (read, muted, trashed...), or the item moved.
CREATE TRIGGER IF NOT EXISTS TotalsItemFeedChanged AFTER UPDATE OF ReadAt, Mark, TrashedAt, FeedTrashed, TrackersRemoved ON Items
WHEN old.FeedID IS new.FeedID AND NOT EXISTS (SELECT 1 FROM TotalsPaused)
  AND (old.InTrash <> new.InTrash OR old.IsUnread <> new.IsUnread OR old.TrackersRemoved <> new.TrackersRemoved)
BEGIN
  INSERT INTO TotalsFeed (FeedID, Items, Unread, TrackersRemoved)
    VALUES (coalesce(new.FeedID, 0), old.InTrash - new.InTrash, new.IsUnread - old.IsUnread,
      new.TrackersRemoved * (1 - new.InTrash) - old.TrackersRemoved * (1 - old.InTrash))
    ON CONFLICT (FeedID) DO UPDATE SET Items = Items + excluded.Items, Unread = Unread + excluded.Unread,
      TrackersRemoved = TrackersRemoved + excluded.TrackersRemoved;
END;
CREATE TRIGGER IF NOT EXISTS TotalsItemFeedMoved AFTER UPDATE OF FeedID ON Items
WHEN old.FeedID IS NOT new.FeedID AND NOT EXISTS (SELECT 1 FROM TotalsPaused)
BEGIN
  UPDATE TotalsFeed SET Items = Items - (1 - old.InTrash), Unread = Unread - old.IsUnread,
    TrackersRemoved = TrackersRemoved - old.TrackersRemoved * (1 - old.InTrash) WHERE FeedID = coalesce(old.FeedID, 0);
  INSERT INTO TotalsFeed (FeedID, Items, Unread, TrackersRemoved)
    VALUES (coalesce(new.FeedID, 0), (1 - new.InTrash), new.IsUnread, new.TrackersRemoved * (1 - new.InTrash))
    ON CONFLICT (FeedID) DO UPDATE SET Items = Items + excluded.Items, Unread = Unread + excluded.Unread,
      TrackersRemoved = TrackersRemoved + excluded.TrackersRemoved;
END;

-- Category totals, the same way.
CREATE TRIGGER IF NOT EXISTS TotalsItemCategoryChanged AFTER UPDATE OF ReadAt, Mark, TrashedAt, FeedTrashed ON Items
WHEN old.CategoryID IS new.CategoryID AND NOT EXISTS (SELECT 1 FROM TotalsPaused)
  AND (old.InTrash <> new.InTrash OR old.IsUnread <> new.IsUnread)
BEGIN
  INSERT INTO TotalsCategory (CategoryID, Items, Unread)
    VALUES (coalesce(new.CategoryID, 0), old.InTrash - new.InTrash, new.IsUnread - old.IsUnread)
    ON CONFLICT (CategoryID) DO UPDATE SET Items = Items + excluded.Items, Unread = Unread + excluded.Unread;
END;
CREATE TRIGGER IF NOT EXISTS TotalsItemCategoryMoved AFTER UPDATE OF CategoryID ON Items
WHEN old.CategoryID IS NOT new.CategoryID AND NOT EXISTS (SELECT 1 FROM TotalsPaused)
BEGIN
  UPDATE TotalsCategory SET Items = Items - (1 - old.InTrash), Unread = Unread - old.IsUnread
    WHERE CategoryID = coalesce(old.CategoryID, 0);
  INSERT INTO TotalsCategory (CategoryID, Items, Unread) VALUES (coalesce(new.CategoryID, 0), (1 - new.InTrash), new.IsUnread)
    ON CONFLICT (CategoryID) DO UPDATE SET Items = Items + excluded.Items, Unread = Unread + excluded.Unread;
END;

-- Type totals, the same way.
CREATE TRIGGER IF NOT EXISTS TotalsItemTypeChanged AFTER UPDATE OF ReadAt, Mark, TrashedAt, FeedTrashed ON Items
WHEN old.ItemType IS new.ItemType AND NOT EXISTS (SELECT 1 FROM TotalsPaused)
  AND (old.InTrash <> new.InTrash OR old.IsUnread <> new.IsUnread)
BEGIN
  INSERT INTO TotalsType (ItemType, Items, Unread)
    VALUES (new.ItemType, old.InTrash - new.InTrash, new.IsUnread - old.IsUnread)
    ON CONFLICT (ItemType) DO UPDATE SET Items = Items + excluded.Items, Unread = Unread + excluded.Unread;
END;
CREATE TRIGGER IF NOT EXISTS TotalsItemTypeMoved AFTER UPDATE OF ItemType ON Items
WHEN old.ItemType IS NOT new.ItemType AND NOT EXISTS (SELECT 1 FROM TotalsPaused)
BEGIN
  UPDATE TotalsType SET Items = Items - (1 - old.InTrash), Unread = Unread - old.IsUnread WHERE ItemType = old.ItemType;
  INSERT INTO TotalsType (ItemType, Items, Unread) VALUES (new.ItemType, (1 - new.InTrash), new.IsUnread)
    ON CONFLICT (ItemType) DO UPDATE SET Items = Items + excluded.Items, Unread = Unread + excluded.Unread;
END;

-- Tag totals: an item's tags don't move, so only its share changes. (A tag whose items
-- are all in the Trash may have no row yet, hence the insert.)
CREATE TRIGGER IF NOT EXISTS TotalsItemTagsChanged AFTER UPDATE OF ReadAt, Mark, TrashedAt, FeedTrashed ON Items
WHEN (old.InTrash <> new.InTrash OR old.IsUnread <> new.IsUnread) AND NOT EXISTS (SELECT 1 FROM TotalsPaused)
BEGIN
  INSERT INTO TotalsTag (TagID, Items, Unread)
    SELECT TagID, old.InTrash - new.InTrash, new.IsUnread - old.IsUnread FROM ItemTags WHERE ItemID = new.ID
    ON CONFLICT (TagID) DO UPDATE SET Items = Items + excluded.Items, Unread = Unread + excluded.Unread;
END;

-- Month totals: a corrected date, or in and out of the Trash.
CREATE TRIGGER IF NOT EXISTS TotalsItemMonthChanged AFTER UPDATE OF PublishedAt, TrashedAt, FeedTrashed ON Items
WHEN (old.PublishedAt IS NOT new.PublishedAt OR old.InTrash <> new.InTrash) AND NOT EXISTS (SELECT 1 FROM TotalsPaused)
BEGIN
  UPDATE TotalsMonth SET Items = Items - (1 - old.InTrash)
    WHERE Month = strftime('%Y-%m', old.PublishedAt / 1000, 'unixepoch', 'localtime');
  INSERT INTO TotalsMonth (Month, Items)
    VALUES (strftime('%Y-%m', new.PublishedAt / 1000, 'unixepoch', 'localtime'), (1 - new.InTrash))
    ON CONFLICT (Month) DO UPDATE SET Items = Items + excluded.Items;
END;

-- Day totals: what an item counts towards changed on its day (read, starred, trashed...),
-- worked out once; or its date was corrected, so it moves. Hours: the date, or the Trash.
CREATE TRIGGER IF NOT EXISTS TotalsItemDayChanged AFTER UPDATE OF ReadAt, Mark, TrashedAt, FeedTrashed, FavoritedAt, SavedAt ON Items
WHEN old.PublishedAt IS new.PublishedAt AND NOT EXISTS (SELECT 1 FROM TotalsPaused)
  AND (old.InTrash <> new.InTrash OR old.IsUnread <> new.IsUnread OR (old.ReadAt IS NULL) <> (new.ReadAt IS NULL)
    OR (old.FavoritedAt IS NULL) <> (new.FavoritedAt IS NULL) OR (old.SavedAt IS NULL) <> (new.SavedAt IS NULL))
BEGIN
  INSERT INTO TotalsDay (Day, Items, Unread, Read, Favorites, Saved)
    VALUES (CAST(strftime('%s', new.PublishedAt / 1000, 'unixepoch', 'localtime') AS INTEGER) / 86400, (1 - new.InTrash) - (1 - old.InTrash), new.IsUnread - old.IsUnread,
      (new.ReadAt IS NOT NULL) * (1 - new.InTrash) - (old.ReadAt IS NOT NULL) * (1 - old.InTrash), (new.FavoritedAt IS NOT NULL) * (1 - new.InTrash) - (old.FavoritedAt IS NOT NULL) * (1 - old.InTrash), (new.SavedAt IS NOT NULL) * (1 - new.InTrash) - (old.SavedAt IS NOT NULL) * (1 - old.InTrash))
    ON CONFLICT (Day) DO UPDATE SET Items = Items + excluded.Items, Unread = Unread + excluded.Unread, Read = Read + excluded.Read,
      Favorites = Favorites + excluded.Favorites, Saved = Saved + excluded.Saved;
END;
CREATE TRIGGER IF NOT EXISTS TotalsItemDayMoved AFTER UPDATE OF PublishedAt ON Items
WHEN old.PublishedAt IS NOT new.PublishedAt AND NOT EXISTS (SELECT 1 FROM TotalsPaused)
BEGIN
  UPDATE TotalsDay SET Items = Items - (1 - old.InTrash), Unread = Unread - old.IsUnread, Read = Read - (old.ReadAt IS NOT NULL) * (1 - old.InTrash),
    Favorites = Favorites - (old.FavoritedAt IS NOT NULL) * (1 - old.InTrash), Saved = Saved - (old.SavedAt IS NOT NULL) * (1 - old.InTrash) WHERE Day = CAST(strftime('%s', old.PublishedAt / 1000, 'unixepoch', 'localtime') AS INTEGER) / 86400;
  INSERT INTO TotalsDay (Day, Items, Unread, Read, Favorites, Saved)
    VALUES (CAST(strftime('%s', new.PublishedAt / 1000, 'unixepoch', 'localtime') AS INTEGER) / 86400, (1 - new.InTrash), new.IsUnread, (new.ReadAt IS NOT NULL) * (1 - new.InTrash), (new.FavoritedAt IS NOT NULL) * (1 - new.InTrash), (new.SavedAt IS NOT NULL) * (1 - new.InTrash))
    ON CONFLICT (Day) DO UPDATE SET Items = Items + excluded.Items, Unread = Unread + excluded.Unread, Read = Read + excluded.Read,
      Favorites = Favorites + excluded.Favorites, Saved = Saved + excluded.Saved;
END;
CREATE TRIGGER IF NOT EXISTS TotalsItemHourChanged AFTER UPDATE OF PublishedAt, TrashedAt, FeedTrashed ON Items
WHEN (old.PublishedAt IS NOT new.PublishedAt OR old.InTrash <> new.InTrash) AND NOT EXISTS (SELECT 1 FROM TotalsPaused)
BEGIN
  UPDATE TotalsHour SET Items = Items - (1 - old.InTrash) WHERE WeekHour = (CAST(strftime('%s', old.PublishedAt / 1000, 'unixepoch', 'localtime') AS INTEGER) / 3600 + 96) % 168;
  INSERT INTO TotalsHour (WeekHour, Items) VALUES ((CAST(strftime('%s', new.PublishedAt / 1000, 'unixepoch', 'localtime') AS INTEGER) / 3600 + 96) % 168, (1 - new.InTrash))
    ON CONFLICT (WeekHour) DO UPDATE SET Items = Items + excluded.Items;
END;

-- Author totals: a changed author (not just its letter case), or in and out of the Trash.
CREATE TRIGGER IF NOT EXISTS TotalsItemAuthorChanged AFTER UPDATE OF AuthorName, TrashedAt, FeedTrashed ON Items
WHEN (coalesce(old.AuthorName, '') <> coalesce(new.AuthorName, '') COLLATE NOCASE OR old.InTrash <> new.InTrash) AND NOT EXISTS (SELECT 1 FROM TotalsPaused)
BEGIN
  UPDATE TotalsAuthor SET Items = Items - (1 - old.InTrash) WHERE Author = coalesce(old.AuthorName, '');
  INSERT INTO TotalsAuthor (Author, Items) VALUES (coalesce(new.AuthorName, ''), (1 - new.InTrash))
    ON CONFLICT (Author) DO UPDATE SET Items = Items + excluded.Items;
END;

CREATE TRIGGER IF NOT EXISTS TotalsTagAdded AFTER INSERT ON ItemTags
WHEN NOT EXISTS (SELECT 1 FROM TotalsPaused)
BEGIN
  INSERT INTO TotalsTag (TagID, Items, Unread)
    SELECT new.TagID, 1 - InTrash, IsUnread FROM Items WHERE ID = new.ItemID
    ON CONFLICT (TagID) DO UPDATE SET Items = Items + excluded.Items, Unread = Unread + excluded.Unread;
END;
CREATE TRIGGER IF NOT EXISTS TotalsTagRemoved AFTER DELETE ON ItemTags
WHEN EXISTS (SELECT 1 FROM Items WHERE ID = old.ItemID) AND NOT EXISTS (SELECT 1 FROM TotalsPaused)
BEGIN
  UPDATE TotalsTag SET Items = Items - (SELECT 1 - InTrash FROM Items WHERE ID = old.ItemID),
    Unread = Unread - (SELECT IsUnread FROM Items WHERE ID = old.ItemID)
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
-- changes often (an episode's playback position) carries Coalesce ('Items <key> playback'):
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
