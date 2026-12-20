-- Seymour library database, schema version 2: the new direction (decision 11, slice R1).
--
-- One library is one SQLite database file on each device. Version 2 starts fresh: nothing
-- is carried over from version 1 (decided November 11), which slice R2 deleted once the
-- frame moved onto this one. docs/data-model.md explains every table, which
-- of them sync, and the queries the Context panel runs (db/v2/context.js).
--
-- Conventions (as version 1)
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
--     deleting something there for good, removes the row. Nothing else removes anything:
--     read items are kept for good (decided November 11).
--
-- Before running this file the app must, on every connection:
--   PRAGMA foreign_keys = ON;
--   register plain_text(html): turns sanitized HTML into plain text for the search index.

-------------------------------------------------------------------------------- Settings

-- Settings you changed that apply to the whole library, on every device. Defaults, labels
-- and value types live in the app; a setting with no row here uses its default.
CREATE TABLE IF NOT EXISTS Settings (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  SettingKey TEXT NOT NULL UNIQUE,
  SettingValue TEXT NOT NULL CHECK (json_valid(SettingValue)),
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- Settings for this device only: its layouts, cellular rules, storage threshold. "Copy to
-- my other devices" sends them as ordinary Settings rows under a device-layout key.
CREATE TABLE IF NOT EXISTS DeviceSettings (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  SettingKey TEXT NOT NULL UNIQUE,
  SettingValue TEXT NOT NULL CHECK (json_valid(SettingValue)),
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-------------------------------------------------------------------------------- Taxonomy

-- Categories and subcategories in one tree, shared by every section (0.5). Two levels:
-- see CategoryTree below.
CREATE TABLE IF NOT EXISTS Categories (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  ParentID INTEGER REFERENCES Categories (ID) ON DELETE SET NULL, -- empty for a category; a subcategory's category
  Name TEXT NOT NULL,
  Color TEXT,                      -- #rrggbb; empty = a lighter shade of the parent's color
  Position TEXT NOT NULL DEFAULT '', -- sort order among siblings (fractional index); A to Z unless you dragged
  TrashedAt INTEGER,               -- in the Trash since; empty = not deleted
  TrashedWith TEXT,                -- the Key of the category deleted with it, so restoring that one restores this
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS CategoriesParent ON Categories (ParentID, Position);

-- A subcategory sits under a category, never under another subcategory (0.5.4). The app
-- only ever offers that, but two devices can each make a move that's fine on its own and
-- together aren't (one puts a subcategory under B while the other puts B under A), and a
-- merge has to take both. So the rule isn't enforced here, where it would stop the sync;
-- it's how the tree is read, the same on every device: a category shows under its parent
-- only when that parent has no parent of its own; otherwise it shows at the top. A
-- subcategory left without a parent (another device deleted it for good) shows at the top
-- too, and the app offers to re-file it.
CREATE VIEW IF NOT EXISTS CategoryTree AS
  SELECT c.ID, c.Key, CASE WHEN p.ID IS NOT NULL AND p.ParentID IS NULL THEN p.ID END AS ShownParentID
  FROM Categories c LEFT JOIN Categories p ON p.ID = c.ParentID;

-- Tags are shared by items, sources, tasks and moments (0.5.2). Hashtags from posts are
-- not tags: they stay in PostDetails.Hashtags.
CREATE TABLE IF NOT EXISTS Tags (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  Color TEXT,                      -- #rrggbb
  Note TEXT,                       -- the tag page's optional note (3.4.2)
  NoteDate INTEGER,                -- the tag page's optional date (3.4.2)
  ClearAfterDoneDays INTEGER,      -- take the tag off its favorites this many days after Done, keeping them favorites (3.4.2); empty = never
  Position TEXT NOT NULL DEFAULT '',
  TrashedAt INTEGER,               -- in the Trash since; its rows keep it until the Trash is emptied
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-------------------------------------------------------------------------------- Feeds

-- Everything you follow: a blog, a newsletter, a calendar, a forum or one thread, a social
-- account or list, a show, a channel or playlist. One source belongs to one section.
CREATE TABLE IF NOT EXISTS Feeds (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- derived from the address it was first added with (db/keys.js)
  Section TEXT NOT NULL,           -- Articles, Events, Forums, Social, Podcasts, Videos
  SourceKind TEXT NOT NULL,        -- Site, Newsletter, Calendar, Venue, Forum, Board, Thread, Account, List, Custom feed, Show, Channel, Playlist, Releases, Status page (Updates)
  Name TEXT NOT NULL,
  Description TEXT,
  WebsiteURL TEXT,
  FeedURL TEXT NOT NULL,           -- what Seymour reads: a feed, a calendar, an API address, a handle
  PreviousAddresses TEXT CHECK (PreviousAddresses IS NULL OR json_valid(PreviousAddresses)), -- JSON list: moves followed (0.4.6)
  FeedFormat TEXT NOT NULL,        -- RSS, Atom, JSON Feed, iCal, API, Web page
  Platform TEXT,                   -- Mastodon, Bluesky, Discourse, Lemmy, YouTube, PeerTube, Vimeo, Twitch...; empty for plain feeds
  PlatformID TEXT,                 -- that platform's id for it: an account, a channel, a community
  ImageURL TEXT,
  CategoryID INTEGER REFERENCES Categories (ID) ON DELETE SET NULL, -- filing its items inherit (0.5)
  Status TEXT NOT NULL DEFAULT 'Following', -- Following, Paused (checks off), Muted (kept, left out of counts)
  FetchScope TEXT NOT NULL DEFAULT 'Only new', -- Everything (the back catalog), Only new, Latest (0.4.5)
  FetchLatest INTEGER,             -- how many, for Latest
  CheckEveryMinutes INTEGER,       -- empty = the refresh setting (0.4.3)
  Options TEXT CHECK (Options IS NULL OR json_valid(Options)), -- per-source overrides: full text or summary, speed, intro and outro skip, download rule, boosts and replies, quiet threads...
  Rules TEXT CHECK (Rules IS NULL OR json_valid(Rules)), -- per-source rules (0.4.7): mark read on arrival, skip by words, file under, make a task from each new post
  TrashedAt INTEGER,               -- unfollowed: in the Trash since, with its items except favorites (0.9.2)
  TrashedWith TEXT,                -- the Key of the category deleted with it
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  -- This device only:
  Health TEXT NOT NULL DEFAULT 'Fine', -- Fine, Slow, Broken, Paused by its service, Quiet, Moved (0.4.6)
  LastFetchedAt INTEGER,
  LastSuccessAt INTEGER,
  ErrorCount INTEGER NOT NULL DEFAULT 0, -- failures in a row; what failed is in Problems
  NextFetchAt INTEGER,
  HttpETag TEXT,
  HttpLastModified TEXT,
  BackCatalogCursor TEXT           -- where an unfinished back-catalog fetch carries on
) STRICT;
CREATE INDEX IF NOT EXISTS SourcesSection ON Feeds (Section, Name COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS SourcesAddress ON Feeds (FeedURL);
CREATE INDEX IF NOT EXISTS SourcesCategory ON Feeds (CategoryID);
CREATE INDEX IF NOT EXISTS SourcesNext ON Feeds (NextFetchAt) WHERE TrashedAt IS NULL AND Status = 'Following';

-------------------------------------------------------------------------------- Posts

-- Everything a source brings, and everything you add yourself, is an item: an article, an
-- event, a thread, a post, an episode, a video. This row is the part every section shares
-- (the table pattern, counts, favorites, Context); the rest is in PostBodies and the
-- section's detail table.
CREATE TABLE IF NOT EXISTS Posts (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- derived from the source and ExternalID; random for items added by hand
  FeedID INTEGER REFERENCES Feeds (ID) ON DELETE SET NULL, -- empty for items you added by hand and for occasions; emptying the Trash deletes a source's items itself, except favorites (0.9.2)
  Section TEXT NOT NULL,           -- Articles, Events, Forums, Social, Podcasts, Videos
  Kind TEXT NOT NULL,              -- the section's kinds: Post, Newsletter issue, Liveblog, Paywalled; Event, Occasion; Thread; Post, Boost, Reply, Quote, Poll, Photo, Video, Link; Full, Trailer, Bonus; Video, Short, Live, Premiere, Upcoming
  Name TEXT NOT NULL,              -- posts get one made from their text
  AuthorName TEXT,                 -- the byline, the account, the host, the started-by, the channel's name
  PostURL TEXT,                    -- its page
  URLKey TEXT,                     -- PostURL normalized (db/v2/links.js): what other items' links are matched against (Mentions)
  PublishedAt INTEGER NOT NULL,    -- events: when it was announced; their date is in EventDetails
  ChangedAt INTEGER,               -- the source's own updated time, for "updated since you read"
  StoryHash INTEGER,               -- the same story from two sources, or cross-posted, shares this (Also in, 0.11)
  IsSensitive INTEGER NOT NULL DEFAULT 0 CHECK (IsSensitive IN (0, 1)), -- marked sensitive by its author: blurred until tapped
  TrackersRemoved INTEGER NOT NULL DEFAULT 0, -- tracking parameters and pixels stripped (0.18.1)
  AddedBy TEXT NOT NULL DEFAULT 'Source', -- Source, You, Rule, Occasion
  OriginItemID INTEGER REFERENCES Posts (ID) ON DELETE SET NULL, -- occasions: the post, premiere, episode or favorite an event came from (0.13)
  -- Your choices:
  CategoryID INTEGER REFERENCES Categories (ID) ON DELETE SET NULL, -- filed by you or a rule; empty = the source's filing (CategoryShown)
  FiledBy TEXT,                    -- You, Rule; empty when it follows its source
  ReadAt INTEGER,                  -- read, played, watched or seen; empty = not yet
  Progress INTEGER,                -- seconds into an episode or video; tenths of a percent through an article
  ProgressAt INTEGER,              -- when the progress was made, for "offered on the next device" (0.2.5)
  FavoritedAt INTEGER,             -- empty = not a favorite
  DoneAt INTEGER,                  -- a favorite you finished: it leaves the default Favorites filter (0.9.3)
  MutedAt INTEGER,                 -- muted (a thread, a post): kept, folded, left out of counts
  TrashedAt INTEGER,               -- in the Trash since; empty = not deleted
  TrashedWith TEXT,                -- the Key of the source or category deleted with it, so restoring that one restores this
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  -- This device only, kept by the triggers below:
  SourceTrashed INTEGER NOT NULL DEFAULT 0 CHECK (SourceTrashed IN (0, 1)), -- its source is in the Trash
  SourceCategoryID INTEGER,        -- its source's filing. Worked out here, never synced: a device writing it into the synced
                                   -- CategoryID would end different from one that got the changes in another order
  -- Worked out from the columns above:
  CategoryShown INTEGER GENERATED ALWAYS AS (coalesce(CategoryID, SourceCategoryID)) VIRTUAL, -- where it's listed and counted
  AuthorKey TEXT GENERATED ALWAYS AS (lower(trim(AuthorName))) VIRTUAL, -- for People and Also by them
  InTrash INTEGER GENERATED ALWAYS AS (TrashedAt IS NOT NULL OR (SourceTrashed AND FavoritedAt IS NULL)) VIRTUAL, -- favorites outlive an unfollow (0.9.2)
  IsUnread INTEGER GENERATED ALWAYS AS (ReadAt IS NULL AND MutedAt IS NULL AND TrashedAt IS NULL AND NOT (SourceTrashed AND FavoritedAt IS NULL)) VIRTUAL,
  IsFavorite INTEGER GENERATED ALWAYS AS (FavoritedAt IS NOT NULL) VIRTUAL,
  IsOpenFavorite INTEGER GENERATED ALWAYS AS (FavoritedAt IS NOT NULL AND DoneAt IS NULL) VIRTUAL -- the default Favorites filter
) STRICT;
-- Lists leave out what's in the Trash, so most indexes do too. ItemsSource and
-- ItemsCategory hold every item: links need them, and the Trash lists a source's items.
CREATE INDEX IF NOT EXISTS ItemsSectionWhen ON Posts (Section, PublishedAt) WHERE NOT InTrash;
CREATE INDEX IF NOT EXISTS ItemsSectionUnread ON Posts (Section, PublishedAt) WHERE IsUnread;
-- Home's Newest across sections; what arrived and what you read lately (what's new since
-- you last looked, the Stats widget) (Quality step 2).
CREATE INDEX IF NOT EXISTS ItemsWhen ON Posts (PublishedAt) WHERE NOT InTrash;
CREATE INDEX IF NOT EXISTS ItemsArrived ON Posts (CreatedAt);
CREATE INDEX IF NOT EXISTS ItemsReadWhen ON Posts (ReadAt) WHERE ReadAt IS NOT NULL;
CREATE INDEX IF NOT EXISTS ItemsSource ON Posts (FeedID, PublishedAt);
CREATE INDEX IF NOT EXISTS ItemsCategory ON Posts (CategoryShown, Section, PublishedAt);
CREATE INDEX IF NOT EXISTS ItemsFiled ON Posts (CategoryID) WHERE CategoryID IS NOT NULL;
CREATE INDEX IF NOT EXISTS ItemsFavorites ON Posts (Section, FavoritedAt) WHERE IsFavorite;
CREATE INDEX IF NOT EXISTS ItemsTrash ON Posts (TrashedAt) WHERE TrashedAt IS NOT NULL;
CREATE INDEX IF NOT EXISTS ItemsStory ON Posts (StoryHash) WHERE StoryHash IS NOT NULL;
CREATE INDEX IF NOT EXISTS ItemsURL ON Posts (URLKey) WHERE URLKey IS NOT NULL;
CREATE INDEX IF NOT EXISTS ItemsAuthor ON Posts (AuthorKey) WHERE AuthorName IS NOT NULL;
-- Same person? suggestions (people.candidates): each byline's sources and sections without reading the items (review, November 20).
CREATE INDEX IF NOT EXISTS ItemsAuthorPlaces ON Posts (AuthorKey, FeedID, Section) WHERE AuthorName IS NOT NULL AND NOT InTrash;
CREATE INDEX IF NOT EXISTS ItemsOrigin ON Posts (OriginItemID) WHERE OriginItemID IS NOT NULL;
CREATE INDEX IF NOT EXISTS ItemsInProgress ON Posts (ProgressAt) WHERE Progress IS NOT NULL AND ReadAt IS NULL;
-- Movies and shows (R13; Quality step 2): their own few items, without reading the rest.
CREATE INDEX IF NOT EXISTS ItemsScreen ON Posts (Kind, ReadAt) WHERE Kind IN ('Episode', 'Movie', 'Special') AND NOT InTrash;

-- An item knows its source's filing and whether its source is in the Trash: worked out on
-- each device from the synced Feeds row, so every device agrees whatever order changes
-- arrive in. Only items from a filed or trashed source need the update.
CREATE TRIGGER IF NOT EXISTS ItemsFromSourceAdded AFTER INSERT ON Posts
WHEN new.FeedID IS NOT NULL AND EXISTS (SELECT 1 FROM Feeds WHERE ID = new.FeedID AND (CategoryID IS NOT NULL OR TrashedAt IS NOT NULL))
BEGIN
  UPDATE Posts SET SourceCategoryID = (SELECT CategoryID FROM Feeds WHERE ID = new.FeedID),
    SourceTrashed = (SELECT TrashedAt IS NOT NULL FROM Feeds WHERE ID = new.FeedID)
  WHERE ID = new.ID;
END;
-- The same when the link changes: an item that arrived before its source, or whose source
-- was deleted for good.
CREATE TRIGGER IF NOT EXISTS ItemsSourceChanged AFTER UPDATE OF FeedID ON Posts BEGIN
  UPDATE Posts SET SourceCategoryID = (SELECT CategoryID FROM Feeds WHERE ID = new.FeedID),
    SourceTrashed = coalesce((SELECT TrashedAt IS NOT NULL FROM Feeds WHERE ID = new.FeedID), 0)
  WHERE ID = new.ID;
END;
-- Filing a source files its items, except those you or a rule filed (theirs comes first).
CREATE TRIGGER IF NOT EXISTS SourcesFilingToItems AFTER UPDATE OF CategoryID ON Feeds BEGIN
  UPDATE Posts SET SourceCategoryID = new.CategoryID WHERE FeedID = new.ID;
END;
CREATE TRIGGER IF NOT EXISTS SourcesTrashToItems AFTER UPDATE OF TrashedAt ON Feeds
WHEN (old.TrashedAt IS NULL) <> (new.TrashedAt IS NULL) BEGIN
  UPDATE Posts SET SourceTrashed = (new.TrashedAt IS NOT NULL) WHERE FeedID = new.ID;
END;

-- The heavy part of each item, read only when it's opened, searched or kept offline.
CREATE TABLE IF NOT EXISTS PostBodies (
  PostID INTEGER PRIMARY KEY REFERENCES Posts (ID) ON DELETE CASCADE,
  ExternalID TEXT NOT NULL,        -- the item's id at its source (RSS guid, iCal UID, post URI...); the page address for items added by hand
  Summary TEXT,                    -- sanitized HTML
  Content TEXT,                    -- sanitized HTML, as the source sent it
  FullContent TEXT,                -- sanitized HTML of the whole article, when fetched (6.2)
  ImageURL TEXT,                   -- the thumbnail or artwork
  Media TEXT CHECK (Media IS NULL OR json_valid(Media)), -- images and videos it carries: address, size, alt text, caption, sensitive
  Links TEXT CHECK (Links IS NULL OR json_valid(Links)), -- the normalized addresses it links to (db/v2/links.js), for Mentions
  Language TEXT,                   -- BCP 47
  Transcript TEXT,                 -- episodes and videos: the transcript's text, once fetched
  CommentsURL TEXT
) STRICT;
CREATE INDEX IF NOT EXISTS ItemBodiesFull ON PostBodies (PostID) WHERE FullContent IS NOT NULL;
-- The same event from two calendars shows once (7.3.5).
CREATE INDEX IF NOT EXISTS ItemBodiesExternal ON PostBodies (ExternalID);

-- Full-text search over titles, authors, text and transcripts. Accents are ignored. The
-- index holds only the words; the text itself stays in Posts and PostBodies.
CREATE VIRTUAL TABLE IF NOT EXISTS ItemSearch USING fts5 (
  Title, Author, Summary, Content, Transcript,
  content = '', contentless_delete = 1,
  tokenize = 'unicode61 remove_diacritics 2'
);
-- The words ItemSearch holds, for Search's Did you mean (2.3.3; R10): a view over its index,
-- nothing stored twice. Added in R10.
CREATE VIRTUAL TABLE IF NOT EXISTS ItemSearchVocab USING fts5vocab('ItemSearch', 'row');
CREATE TRIGGER IF NOT EXISTS ItemSearchInsert AFTER INSERT ON PostBodies BEGIN
  INSERT INTO ItemSearch (rowid, Title, Author, Summary, Content, Transcript)
    SELECT i.ID, i.Name, i.AuthorName, plain_text(new.Summary), plain_text(coalesce(new.FullContent, new.Content)), new.Transcript
    FROM Posts i WHERE i.ID = new.PostID;
END;
CREATE TRIGGER IF NOT EXISTS ItemSearchUpdateBody AFTER UPDATE OF Summary, Content, FullContent, Transcript ON PostBodies BEGIN
  DELETE FROM ItemSearch WHERE rowid = new.PostID;
  INSERT INTO ItemSearch (rowid, Title, Author, Summary, Content, Transcript)
    SELECT i.ID, i.Name, i.AuthorName, plain_text(new.Summary), plain_text(coalesce(new.FullContent, new.Content)), new.Transcript
    FROM Posts i WHERE i.ID = new.PostID;
END;
CREATE TRIGGER IF NOT EXISTS ItemSearchUpdateTitle AFTER UPDATE OF Name, AuthorName ON Posts BEGIN
  DELETE FROM ItemSearch WHERE rowid = new.ID;
  INSERT INTO ItemSearch (rowid, Title, Author, Summary, Content, Transcript)
    SELECT new.ID, new.Name, new.AuthorName, plain_text(b.Summary), plain_text(coalesce(b.FullContent, b.Content)), b.Transcript
    FROM PostBodies b WHERE b.PostID = new.ID;
END;
CREATE TRIGGER IF NOT EXISTS ItemSearchDelete AFTER DELETE ON PostBodies BEGIN
  DELETE FROM ItemSearch WHERE rowid = old.PostID;
END;

-- What each item links to, one row per address, kept from PostBodies.Links on this device.
-- Joined to Posts.URLKey it gives Mentions both ways (the ItemLinks view below), so an
-- item that arrives after the one linking to it is found without any work on arrival.
CREATE TABLE IF NOT EXISTS ItemOutLinks (
  PostID INTEGER NOT NULL REFERENCES Posts (ID) ON DELETE CASCADE,
  URLKey TEXT NOT NULL,
  PRIMARY KEY (PostID, URLKey)
) STRICT, WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS ItemOutLinksURL ON ItemOutLinks (URLKey, PostID);
CREATE TRIGGER IF NOT EXISTS ItemOutLinksInsert AFTER INSERT ON PostBodies WHEN new.Links IS NOT NULL BEGIN
  INSERT OR IGNORE INTO ItemOutLinks (PostID, URLKey) SELECT new.PostID, value FROM json_each(new.Links) WHERE type = 'text';
END;
CREATE TRIGGER IF NOT EXISTS ItemOutLinksUpdate AFTER UPDATE OF Links ON PostBodies BEGIN
  DELETE FROM ItemOutLinks WHERE PostID = new.PostID;
  INSERT OR IGNORE INTO ItemOutLinks (PostID, URLKey) SELECT new.PostID, value FROM json_each(coalesce(new.Links, '[]')) WHERE type = 'text';
END;
-- One item linking to another in your library: FromID's text links to ToID's page. An
-- item linking to itself isn't a mention.
CREATE VIEW IF NOT EXISTS ItemLinks AS
  SELECT o.PostID AS FromID, i.ID AS ToID
  FROM ItemOutLinks o JOIN Posts i ON i.URLKey = o.URLKey
  WHERE i.ID <> o.PostID;

CREATE TABLE IF NOT EXISTS PostTags (
  PostID INTEGER NOT NULL REFERENCES Posts (ID) ON DELETE CASCADE,
  TagID INTEGER NOT NULL REFERENCES Tags (ID) ON DELETE CASCADE,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  PRIMARY KEY (PostID, TagID)
) STRICT, WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS ItemTagsTag ON PostTags (TagID, PostID);

-- Your order for a tag's favorites, when its page shows them Mixed (3.4.2; R9, docs/r9-plan.md).
-- Added in R9: PostTags' columns can't change once it's on devices.
CREATE TABLE IF NOT EXISTS TagItemOrder (
  TagID INTEGER NOT NULL REFERENCES Tags (ID) ON DELETE CASCADE,
  PostID INTEGER NOT NULL REFERENCES Posts (ID) ON DELETE CASCADE,
  Position TEXT NOT NULL DEFAULT '', -- a fractional index (db/v2/position.js)
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  PRIMARY KEY (TagID, PostID)
) STRICT, WITHOUT ROWID;

-- A source's tags: commons' FeedTags (December 15), with FeedID linking to Feeds (Seymour's
-- feeds). Synced by the source's and tag's keys; Key stays empty.
CREATE TABLE IF NOT EXISTS FeedTags (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  FeedID INTEGER NOT NULL REFERENCES Feeds (ID) ON DELETE CASCADE,
  TagID INTEGER NOT NULL REFERENCES Tags (ID) ON DELETE CASCADE,
  Key TEXT UNIQUE,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UNIQUE (FeedID, TagID)
) STRICT;
CREATE INDEX IF NOT EXISTS FeedTagsTag ON FeedTags (TagID, FeedID);

-------------------------------------------------------------------------------- Section details

-- One table per section, one row per item of that section, belonging to the item: synced
-- with it as one of its parts. What the source sends is fixed (sent again when it
-- changes); what you choose changes on its own.

CREATE TABLE IF NOT EXISTS ArticleDetails (
  PostID INTEGER PRIMARY KEY REFERENCES Posts (ID) ON DELETE CASCADE,
  WordCount INTEGER,               -- read time comes from it
  HasImages INTEGER NOT NULL DEFAULT 0 CHECK (HasImages IN (0, 1)),
  CommentCount INTEGER,
  IsPaywalled INTEGER NOT NULL DEFAULT 0 CHECK (IsPaywalled IN (0, 1)),
  FullTextChoice TEXT              -- yours, for this article: Full text, Summary; empty = the source's choice
) STRICT;

CREATE TABLE IF NOT EXISTS EventDetails (
  PostID INTEGER PRIMARY KEY REFERENCES Posts (ID) ON DELETE CASCADE,
  StartsAt INTEGER NOT NULL,       -- the first start of a repeating event
  EndsAt INTEGER,
  IsAllDay INTEGER NOT NULL DEFAULT 0 CHECK (IsAllDay IN (0, 1)),
  TimeZone TEXT,                   -- IANA
  Place TEXT,                      -- the venue's name
  Address TEXT,
  Latitude REAL,
  Longitude REAL,
  OnlineURL TEXT,                  -- held online, or moved online
  Cost TEXT,                       -- as the source says it: Free, $10, $5 to $20
  IsFree INTEGER GENERATED ALWAYS AS (lower(Cost) = 'free') VIRTUAL,
  Organizer TEXT,
  Status TEXT NOT NULL DEFAULT 'Confirmed', -- Confirmed, Canceled, Rescheduled, Moved online (7.2.4)
  PreviousStartsAt INTEGER,        -- the old time, kept when it moved (7.2.4)
  Recurrence TEXT,                 -- iCalendar repeat rules (RRULE, RDATE, EXDATE lines)
  SeriesKey TEXT,                  -- the series it belongs to, followable on its own (7.2.5)
  -- Yours:
  Going TEXT,                      -- Going, Maybe, No; empty = not answered (7.2.2)
  GoingNote TEXT,
  Ticket TEXT,                     -- Registered, Ticket bought
  Reminders TEXT CHECK (Reminders IS NULL OR json_valid(Reminders)), -- minutes before, leave-by (7.2.3)
  AddedToCalendarAt INTEGER        -- (7.2.1)
) STRICT;
CREATE INDEX IF NOT EXISTS EventDetailsStarts ON EventDetails (StartsAt);
CREATE INDEX IF NOT EXISTS EventDetailsSeries ON EventDetails (SeriesKey) WHERE SeriesKey IS NOT NULL;

-- Every date an event happens on, worked out on each device from its repeat rules for the
-- range Events shows. One row for an event that doesn't repeat.
CREATE TABLE IF NOT EXISTS EventDates (
  PostID INTEGER NOT NULL REFERENCES Posts (ID) ON DELETE CASCADE,
  StartsAt INTEGER NOT NULL,
  EndsAt INTEGER,
  PRIMARY KEY (PostID, StartsAt)
) STRICT, WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS EventDatesStart ON EventDates (StartsAt);

CREATE TABLE IF NOT EXISTS ThreadDetails (
  PostID INTEGER PRIMARY KEY REFERENCES Posts (ID) ON DELETE CASCADE,
  Forum TEXT,                      -- the forum's name, when the source is a board or a thread
  Board TEXT,
  Replies INTEGER NOT NULL DEFAULT 0,
  LastActivityAt INTEGER,
  IsSolved INTEGER NOT NULL DEFAULT 0 CHECK (IsSolved IN (0, 1)),
  AnswerPostID TEXT,               -- the accepted answer's post id at the forum
  -- Yours:
  RepliesRead INTEGER NOT NULL DEFAULT 0, -- replies you'd read: Replies minus this is "7 new" (8.1)
  LastReadPostID TEXT,             -- "New replies start here" (8.2)
  FollowedAt INTEGER,              -- new replies float it up (8.2.1)
  YoureIn INTEGER NOT NULL DEFAULT 0 CHECK (YoureIn IN (0, 1)) -- you posted in it (set by a connected account or by you)
) STRICT;
CREATE INDEX IF NOT EXISTS ThreadDetailsActivity ON ThreadDetails (LastActivityAt);

-- A thread's posts, as fetched on this device: not synced (each device fetches them, and
-- what you'd read syncs as RepliesRead and LastReadPostID).
CREATE TABLE IF NOT EXISTS ThreadPosts (
  PostID INTEGER NOT NULL REFERENCES Posts (ID) ON DELETE CASCADE,
  ForumPostID TEXT NOT NULL,            -- the post's id at the forum
  ParentPostID TEXT,               -- the post it replies to, for the tree (8.2)
  Author TEXT,
  PostedAt INTEGER NOT NULL,
  Body TEXT,                       -- sanitized HTML
  Likes INTEGER,
  IsOriginal INTEGER NOT NULL DEFAULT 0 CHECK (IsOriginal IN (0, 1)),
  Position INTEGER NOT NULL,       -- order in the thread
  PRIMARY KEY (PostID, ForumPostID)
) STRICT, WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS ThreadPostsOrder ON ThreadPosts (PostID, Position);

CREATE TABLE IF NOT EXISTS PostDetails (
  PostID INTEGER PRIMARY KEY REFERENCES Posts (ID) ON DELETE CASCADE,
  Network TEXT NOT NULL,           -- Mastodon, Bluesky, Threads, Tumblr, Pixelfed, Micro.blog...
  Account TEXT NOT NULL,           -- handle@instance, did, or the network's own form
  BoostedBy TEXT,                  -- boosts: the account that boosted it
  Conversation TEXT,               -- the conversation's first post id, for Conversations (9.2.1)
  Boosts INTEGER,
  Likes INTEGER,
  Replies INTEGER,
  ContentWarning TEXT,
  HasAltText INTEGER NOT NULL DEFAULT 0 CHECK (HasAltText IN (0, 1)),
  Hashtags TEXT CHECK (Hashtags IS NULL OR json_valid(Hashtags)), -- JSON list, lowercase, without the #
  MentionsYou INTEGER NOT NULL DEFAULT 0 CHECK (MentionsYou IN (0, 1))
) STRICT;
CREATE INDEX IF NOT EXISTS PostDetailsAccount ON PostDetails (lower(Account));
CREATE INDEX IF NOT EXISTS PostDetailsConversation ON PostDetails (Conversation) WHERE Conversation IS NOT NULL;

CREATE TABLE IF NOT EXISTS EpisodeDetails (
  PostID INTEGER PRIMARY KEY REFERENCES Posts (ID) ON DELETE CASCADE,
  DurationSeconds INTEGER,
  Season INTEGER,
  Number INTEGER,
  AudioURL TEXT NOT NULL,
  AudioType TEXT,                  -- e.g. audio/mpeg
  AudioBytes INTEGER,              -- as the feed states it; offline copies record their real size
  ChaptersURL TEXT,
  TranscriptURL TEXT,
  IsExplicit INTEGER NOT NULL DEFAULT 0 CHECK (IsExplicit IN (0, 1)),
  People TEXT CHECK (People IS NULL OR json_valid(People)) -- the feed's hosts and guests: [{name, role, href}]
) STRICT;

-- An episode's hosts and guests as rows, kept from EpisodeDetails.People on this device, so
-- People and suggestions find a guest without reading every episode.
CREATE TABLE IF NOT EXISTS EpisodePeople (
  PostID INTEGER NOT NULL REFERENCES Posts (ID) ON DELETE CASCADE,
  NameKey TEXT NOT NULL,           -- lowercase and trimmed, as PersonIdentities.Value
  Role TEXT NOT NULL,              -- Guest, Host
  PRIMARY KEY (PostID, NameKey)
) STRICT, WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS EpisodePeopleName ON EpisodePeople (NameKey, PostID);
CREATE TRIGGER IF NOT EXISTS EpisodePeopleInsert AFTER INSERT ON EpisodeDetails WHEN new.People IS NOT NULL BEGIN
  INSERT OR IGNORE INTO EpisodePeople (PostID, NameKey, Role)
    SELECT new.PostID, lower(trim(value ->> 'name')), CASE WHEN lower(value ->> 'role') = 'host' THEN 'Host' ELSE 'Guest' END
    FROM json_each(new.People) WHERE value ->> 'name' IS NOT NULL;
END;
CREATE TRIGGER IF NOT EXISTS EpisodePeopleUpdate AFTER UPDATE OF People ON EpisodeDetails BEGIN
  DELETE FROM EpisodePeople WHERE PostID = new.PostID;
  INSERT OR IGNORE INTO EpisodePeople (PostID, NameKey, Role)
    SELECT new.PostID, lower(trim(value ->> 'name')), CASE WHEN lower(value ->> 'role') = 'host' THEN 'Host' ELSE 'Guest' END
    FROM json_each(coalesce(new.People, '[]')) WHERE value ->> 'name' IS NOT NULL;
END;

CREATE TABLE IF NOT EXISTS VideoDetails (
  PostID INTEGER PRIMARY KEY REFERENCES Posts (ID) ON DELETE CASCADE,
  Platform TEXT NOT NULL,          -- YouTube, PeerTube, Vimeo, Odysee, Twitch, Kick
  VideoID TEXT NOT NULL,           -- the platform's id, for its player
  DurationSeconds INTEGER,
  StartsAt INTEGER,                -- premieres and streams: when it starts (Remind me, 11.2.1)
  Views INTEGER,
  HasCaptions INTEGER NOT NULL DEFAULT 0 CHECK (HasCaptions IN (0, 1)),
  Chapters TEXT CHECK (Chapters IS NULL OR json_valid(Chapters)), -- [{seconds, title}]
  Playlist TEXT,
  CanDownload INTEGER NOT NULL DEFAULT 0 CHECK (CanDownload IN (0, 1)) -- the platform and uploader allow it
) STRICT;
CREATE INDEX IF NOT EXISTS VideoDetailsStarts ON VideoDetails (StartsAt) WHERE StartsAt IS NOT NULL;

-------------------------------------------------------------------------------- People

-- One person across their bylines, handles, accounts, appearances and channels (0.10).
-- Seymour suggests that two of them are the same person and links them only when you say
-- yes (decided November 11): suggestions are worked out on each device (PersonSuggestions
-- below); only your answers are stored, and they sync.
CREATE TABLE IF NOT EXISTS People (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  KnownBy TEXT, -- spec column
  Pronouns TEXT, -- spec column
  WebsiteURL TEXT, -- spec column
  WorkAuthorization TEXT CHECK (WorkAuthorization IS NULL OR WorkAuthorization IN ('US citizen', 'Permanent resident', 'Authorized to work', 'Need sponsorship')), -- spec column
  ClearanceLevel TEXT CHECK (ClearanceLevel IS NULL OR ClearanceLevel IN ('None', 'Public Trust', 'Confidential', 'Secret', 'Top Secret', 'TS/SCI')), -- spec column
  ClearanceStatus TEXT CHECK (ClearanceStatus IS NULL OR ClearanceStatus IN ('Active', 'Current (inactive)', 'Expired')), -- spec column
  VeteranPreference TEXT CHECK (VeteranPreference IS NULL OR VeteranPreference IN ('None', '5-point', '10-point', 'Sole survivor')), -- spec column
  FederalStatus TEXT CHECK (FederalStatus IS NULL OR FederalStatus IN ('Never', 'Current federal employee', 'Former federal employee', 'Reinstatement eligible')), -- spec column
  IsWillingToRelocate INTEGER CHECK (IsWillingToRelocate IS NULL OR IsWillingToRelocate IN (0, 1)), -- spec column
  EarliestStartDate TEXT CHECK (EarliestStartDate IS NULL OR EarliestStartDate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  RowTab TEXT, -- spec column
  Birthdate TEXT CHECK (Birthdate IS NULL OR Birthdate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  Allergies TEXT, -- spec column
  MedicalNotes TEXT, -- spec column
  BloodType TEXT CHECK (BloodType IS NULL OR BloodType IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown')), -- spec column
  ShirtSize TEXT, -- spec column
  ShoeSize TEXT, -- spec column
  Relationship TEXT, -- spec column
  Phone TEXT, -- spec column
  AddressText TEXT, -- spec column
  LivingSituation TEXT CHECK (LivingSituation IS NULL OR LivingSituation IN ('Own home', 'With family', 'Independent living', 'Assisted living', 'Memory care', 'Nursing home', 'Hospital', 'Other')), -- spec column
  Conditions TEXT, -- spec column
  Mobility TEXT CHECK (Mobility IS NULL OR Mobility IN ('Walks alone', 'Cane', 'Walker', 'Wheelchair', 'Bed-bound')), -- spec column
  Diet TEXT, -- spec column
  DecisionMakerPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL, -- spec column
  HasAdvanceDirective INTEGER CHECK (HasAdvanceDirective IS NULL OR HasAdvanceDirective IN (0, 1)), -- spec column
  EmergencyNotes TEXT, -- spec column
  Name TEXT NOT NULL,
  Note TEXT,                       -- yours
  LinkedInSlug TEXT,               -- commons: janedoe from linkedin.com/in/janedoe
  FollowedAt INTEGER,              -- Follow: their new work lands in Home wherever it appears
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS PeopleName ON People (lower(trim(Name))) WHERE TrashedAt IS NULL;

-- Where a person appears, and your answer about it. The Key is derived from Kind, Value
-- and the source (db/v2/people.js), so two devices answering about the same byline write
-- the same row.
CREATE TABLE IF NOT EXISTS PersonIdentities (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE CASCADE,
  Kind TEXT NOT NULL,              -- Byline (Posts.AuthorName), Account (PostDetails.Account), Guest or Host (EpisodeDetails.People), Channel (a source), TMDB (a person's number there)
  Value TEXT NOT NULL,             -- lowercase and trimmed, as Posts.AuthorKey and the others are matched
  FeedID INTEGER REFERENCES Feeds (ID) ON DELETE CASCADE, -- a byline at one source; empty = anywhere
  Answer TEXT NOT NULL,            -- Yes (the same person), No (not them: never suggested again)
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS PersonIdentitiesPerson ON PersonIdentities (PersonID);
CREATE INDEX IF NOT EXISTS PersonIdentitiesValue ON PersonIdentities (Kind, Value);

-- Posts by or with each person, from the identities you confirmed.
CREATE VIEW IF NOT EXISTS ItemPeople AS
  SELECT i.ID AS PostID, p.PersonID, 'Byline' AS Role
    FROM PersonIdentities p JOIN Posts i ON i.AuthorKey = p.Value AND (p.FeedID IS NULL OR p.FeedID = i.FeedID)
    WHERE p.Kind IN ('Byline', 'Channel') AND p.Answer = 'Yes' AND p.PersonID IS NOT NULL
  UNION
  SELECT d.PostID, p.PersonID, 'Account'
    FROM PersonIdentities p JOIN PostDetails d ON lower(d.Account) = p.Value
    WHERE p.Kind = 'Account' AND p.Answer = 'Yes' AND p.PersonID IS NOT NULL
  UNION
  SELECT e.PostID, p.PersonID, p.Kind
    FROM PersonIdentities p JOIN EpisodePeople e ON e.NameKey = p.Value
    WHERE p.Kind IN ('Guest', 'Host') AND p.Answer = 'Yes' AND p.PersonID IS NOT NULL;

-- Suggestions: a byline or guest that matches the name of a person you have, or one of
-- their confirmed identities, in a place you haven't answered about. It starts from the
-- names (a few hundred) and looks each up by index, never reading every item.
CREATE VIEW IF NOT EXISTS PersonSuggestions AS
  WITH names AS (
    SELECT ID AS PersonID, lower(trim(Name)) AS Value FROM People WHERE TrashedAt IS NULL
    UNION SELECT PersonID, Value FROM PersonIdentities WHERE Answer = 'Yes' AND PersonID IS NOT NULL AND Kind IN ('Byline', 'Guest', 'Host', 'Channel')
  ), seen AS (
    SELECT DISTINCT n.PersonID, 'Byline' AS Kind, n.Value, i.FeedID
      FROM names n JOIN Posts i ON i.AuthorKey = n.Value AND i.AuthorName IS NOT NULL WHERE i.TrashedAt IS NULL
    UNION SELECT DISTINCT n.PersonID, 'Guest', n.Value, i.FeedID
      FROM names n JOIN EpisodePeople e ON e.NameKey = n.Value JOIN Posts i ON i.ID = e.PostID
  )
  SELECT PersonID, Kind, Value, FeedID FROM seen s
  WHERE NOT EXISTS (
    SELECT 1 FROM PersonIdentities x
    WHERE x.Kind = s.Kind AND x.Value = s.Value AND (x.FeedID IS NULL OR x.FeedID IS s.FeedID)
  );

-------------------------------------------------------------------------------- Highlights

-- A highlight, a timestamped bookmark, an item note, an event note, an account note or a
-- "Why I saved it": one record, one Notes table, one search, one export (0.9.4). Commons'
-- Highlights (December 15); EntityType and EntityID are worked out from Seymour's own links
-- (PostID, FeedID), which sync and go with what they're on. Kind is Seymour's own; a note
-- may have neither a quote nor a moment.
CREATE TABLE IF NOT EXISTS Highlights (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Kind TEXT NOT NULL,              -- Highlight, Bookmark, Note, Event note, Account note, Why I saved it
  PostID INTEGER REFERENCES Posts (ID) ON DELETE CASCADE, -- what it's on; empty for an account note
  FeedID INTEGER REFERENCES Feeds (ID) ON DELETE CASCADE, -- account notes
  EntityType TEXT GENERATED ALWAYS AS (CASE WHEN PostID IS NOT NULL THEN 'Posts' WHEN FeedID IS NOT NULL THEN 'Feeds' END) VIRTUAL,
  EntityID INTEGER GENERATED ALWAYS AS (coalesce(PostID, FeedID)) VIRTUAL,
  Quote TEXT,                      -- the words highlighted, or the transcript line
  Note TEXT,                       -- yours: plain text with Markdown
  Anchor TEXT CHECK (Anchor IS NULL OR json_valid(Anchor)), -- where in the text: a quote selector with prefix and suffix
  AtSeconds INTEGER,               -- bookmarks in episodes and videos
  Color TEXT,                      -- highlights
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS HighlightsItem ON Highlights (PostID) WHERE PostID IS NOT NULL;
CREATE INDEX IF NOT EXISTS HighlightsSource ON Highlights (FeedID) WHERE FeedID IS NOT NULL;
CREATE INDEX IF NOT EXISTS HighlightsCreated ON Highlights (CreatedAt) WHERE TrashedAt IS NULL;

-- A highlight or note you're remembering (3.5.4; the module research, Knowledge top idea 8,
-- added November 26): when it comes back in Look again (core/recall.js), the gap it was
-- given, how many times you've answered it and forgotten it. Stopped, it's kept with
-- PausedAt, so it stays stopped on every device. No due count is ever shown.
CREATE TABLE IF NOT EXISTS HighlightCards (
  HighlightID INTEGER PRIMARY KEY REFERENCES Highlights (ID) ON DELETE CASCADE,
  GapDays INTEGER NOT NULL DEFAULT 0,
  DueAt INTEGER,                   -- the start of the day it comes back, here
  Reps INTEGER NOT NULL DEFAULT 0,
  Lapses INTEGER NOT NULL DEFAULT 0,
  LastAt INTEGER,
  PausedAt INTEGER,                -- stopped; empty = remembering
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT, WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS HighlightCardsDue ON HighlightCards (DueAt) WHERE PausedAt IS NULL;

CREATE TABLE IF NOT EXISTS HighlightTags (
  HighlightID INTEGER NOT NULL REFERENCES Highlights (ID) ON DELETE CASCADE,
  TagID INTEGER NOT NULL REFERENCES Tags (ID) ON DELETE CASCADE,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  PRIMARY KEY (HighlightID, TagID)
) STRICT, WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS HighlightTagsTag ON HighlightTags (TagID, HighlightID);

CREATE VIRTUAL TABLE IF NOT EXISTS HighlightSearch USING fts5 (
  Quote, Note,
  content = 'Highlights', content_rowid = 'ID',
  tokenize = 'unicode61 remove_diacritics 2'
);
CREATE TRIGGER IF NOT EXISTS HighlightSearchInsert AFTER INSERT ON Highlights BEGIN
  INSERT INTO HighlightSearch (rowid, Quote, Note) VALUES (new.ID, new.Quote, new.Note);
END;
CREATE TRIGGER IF NOT EXISTS HighlightSearchUpdate AFTER UPDATE OF Quote, Note ON Highlights BEGIN
  INSERT INTO HighlightSearch (HighlightSearch, rowid, Quote, Note) VALUES ('delete', old.ID, old.Quote, old.Note);
  INSERT INTO HighlightSearch (rowid, Quote, Note) VALUES (new.ID, new.Quote, new.Note);
END;
CREATE TRIGGER IF NOT EXISTS HighlightSearchDelete AFTER DELETE ON Highlights BEGIN
  INSERT INTO HighlightSearch (HighlightSearch, rowid, Quote, Note) VALUES ('delete', old.ID, old.Quote, old.Note);
END;

-------------------------------------------------------------------------------- Lists and rules


-- The one queue the player plays from; each section's queue view is a slice of it (0.8).
CREATE TABLE IF NOT EXISTS UpNext (
  PostID INTEGER PRIMARY KEY REFERENCES Posts (ID) ON DELETE CASCADE,
  Position TEXT NOT NULL,          -- fractional index
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT, WITHOUT ROWID;

-- A table's filters, sort, columns and layout saved under a name in its Views menu (0.6):
-- commons' SavedViews (December 15). TableName is the list it belongs to (a section, Tasks,
-- Projects, Saved, Search); Filters holds the whole view as Seymour's screens save it
-- (filters, sort, columns, layout, grouping). Position is Seymour's own: a fractional index.
CREATE TABLE IF NOT EXISTS SavedViews (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  TableName TEXT NOT NULL,
  Filters TEXT CHECK (Filters IS NULL OR json_valid(Filters)),
  Sort TEXT,
  Columns TEXT CHECK (Columns IS NULL OR json_valid(Columns)),
  IsDefault INTEGER NOT NULL DEFAULT 0 CHECK (IsDefault IN (0, 1)),
  SortOrder INTEGER,
  Position TEXT NOT NULL DEFAULT '',
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS SavedViewsTable ON SavedViews (TableName, Position);

-- Words that fold matching items to one line, everywhere or in some sections, for good or
-- until a date (0.12).
CREATE TABLE IF NOT EXISTS MutedWords (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Phrase TEXT NOT NULL,
  WholeWord INTEGER NOT NULL DEFAULT 1 CHECK (WholeWord IN (0, 1)),
  Sections TEXT CHECK (Sections IS NULL OR json_valid(Sections)), -- JSON list of sections; empty = everywhere
  ExpiresAt INTEGER,               -- empty = for good
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- My places (December 11; docs/modules/weather.md): commons' SavedPlaces (December 15). Somewhere
-- you care about, found by a city, town or ZIP search or "Use my location", for Weather and,
-- later, Jobs and Events. PlaceKey is its key in commons' places data (locality:gn4155995,
-- postal:US-33901), from the search that found it; a place without one gets it the next time
-- Weather shows it. Coordinates are kept to two decimals (about a kilometer), never closer.
-- Label and Country are Seymour's own. Removing one deletes it. Which is first is the
-- weather.place setting.
CREATE TABLE IF NOT EXISTS SavedPlaces (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PlaceName TEXT, -- spec column
  BestTime TEXT, -- spec column
  SpotKind TEXT CHECK (SpotKind IS NULL OR SpotKind IN ('Landscape', 'Sunrise', 'Sunset', 'Wildlife', 'City', 'Night sky', 'Waterfall', 'Other')), -- spec column
  Notes TEXT, -- spec column
  RowTab TEXT, -- spec column
  Name TEXT NOT NULL,              -- what you call it: Home, Work, Mom's
  PlaceKey TEXT,
  Latitude REAL NOT NULL CHECK (Latitude BETWEEN -90 AND 90),
  Longitude REAL NOT NULL CHECK (Longitude BETWEEN -180 AND 180),
  TimeZone TEXT,                   -- IANA
  Icon TEXT,
  SortOrder INTEGER NOT NULL DEFAULT 0,
  IsDefault INTEGER NOT NULL DEFAULT 0 CHECK (IsDefault IN (0, 1)),
  Label TEXT,                      -- where it is, as the search found it: "Fort Myers, Florida, US"
  Country TEXT,                    -- two letters, upper case, when known: US gets the National Weather Service's warnings
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- Watches (December 11; docs/modules/watches.md): commons' Watches and WatchHits (December 15).
-- "Tell me when": WatchType Weather (warnings for a place: EntityType SavedPlaces, EntityKey
-- the place's key) or Words (new titles with the words in Query); Rule is the whole target
-- as JSON ({"place": key} or {"words": "...", "sections": [...]}). Checked while Seymour is
-- open. Position is Seymour's own. Removing one deletes it, and what it found.
CREATE TABLE IF NOT EXISTS Watches (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  WatchType TEXT NOT NULL CHECK (WatchType IN ('Weather', 'Words')), -- commons also has Recall, Status, Schedule
  EntityType TEXT,
  EntityID INTEGER,
  EntityKey TEXT,
  TargetURL TEXT,
  Query TEXT,
  Rule TEXT CHECK (Rule IS NULL OR json_valid(Rule)),
  CheckIntervalMinutes INTEGER NOT NULL DEFAULT 5,
  LastCheckedAt INTEGER,           -- when any device last checked it
  NextCheckAt INTEGER,
  LastValue TEXT,
  LastError TEXT,
  IsActive INTEGER NOT NULL DEFAULT 1 CHECK (IsActive IN (0, 1)), -- 0: paused, not checked
  Position REAL NOT NULL DEFAULT 0,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
-- What a watch found, each told once on every device: DedupeKey is the thing's own id (an
-- item's key, a warning's id), and Key "<watch key> <DedupeKey>", so two devices that find it
-- make one row.
CREATE TABLE IF NOT EXISTS WatchHits (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  WatchID INTEGER NOT NULL REFERENCES Watches (ID) ON DELETE CASCADE,
  FoundAt INTEGER NOT NULL,
  Summary TEXT NOT NULL,           -- what it found: a title, a warning's name
  URL TEXT,                        -- where it opens in Seymour: /items/..., /weather/...
  Value TEXT,
  DedupeKey TEXT NOT NULL,
  NotifiedAt INTEGER,
  IsDismissed INTEGER NOT NULL DEFAULT 0 CHECK (IsDismissed IN (0, 1)),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UNIQUE (WatchID, DedupeKey)
) STRICT;
CREATE INDEX IF NOT EXISTS WatchHitsFound ON WatchHits (WatchID, FoundAt);

-- Job boards (December 11; docs/modules/jobs.md): the companies whose open jobs you follow,
-- by the public board they publish (Ats: greenhouse, lever or ashby, checked in the app so a
-- new board kind needs no new table) and its name there (Org). Removing one deletes it.
CREATE TABLE IF NOT EXISTS JobBoards (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Company TEXT NOT NULL,
  Ats TEXT NOT NULL,
  Org TEXT NOT NULL,
  Position REAL NOT NULL DEFAULT 0,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- Job searches (December 11): "tell me about new jobs like these" at the companies you
-- follow: the search (Query: {q, where, remote, board}), the jobs already told (Seen, at most
-- 1000 "ats:org:id"), what it found lately (Hits, at most 20), and when it last looked.
CREATE TABLE IF NOT EXISTS JobSearches (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  Query TEXT NOT NULL CHECK (json_valid(Query)),
  PlaceKey TEXT,                   -- where, as a data.adamdemont.com places key (commons 1.16.0)
  Seen TEXT CHECK (Seen IS NULL OR json_valid(Seen)),
  Hits TEXT CHECK (Hits IS NULL OR json_valid(Hits)),
  CheckedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- Job applications (December 11; commons JobApplications since December 16): the jobs you're
-- tracking, from a board or typed in, "Job title, Organization (Location)", and where each one
-- stands (Status, commons' options), every change in ApplicationStatusHistory, the résumé and
-- cover letter you sent, your references (ApplicationReferences), interviews (Interviews), your
-- next step and its date. Seymour's own columns: Location (as the posting says it), BoardJob,
-- StatusAt, ExperienceLevel and Schedule (commons 1.24.0, from Adam's workbook), NextStep, NextAt, Notes.
CREATE TABLE IF NOT EXISTS JobApplications (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE CASCADE, -- empty = you
  OrganizationID INTEGER NOT NULL REFERENCES Organizations (ID) ON DELETE CASCADE,
  JobSearchID INTEGER REFERENCES JobSearches (ID) ON DELETE SET NULL,
  JobTitle TEXT NOT NULL,
  JobDescription TEXT,
  JobURL TEXT,
  EmploymentType TEXT CHECK (EmploymentType IS NULL OR EmploymentType IN ('Full-time', 'Part-time', 'Contract', 'Internship', 'Freelance')),
  WorkArrangement TEXT CHECK (WorkArrangement IS NULL OR WorkArrangement IN ('On-site', 'Hybrid', 'Remote')),
  ExperienceLevel TEXT CHECK (ExperienceLevel IS NULL OR ExperienceLevel IN ('Internship', 'Entry level', 'Associate', 'Mid-Senior level', 'Director', 'Executive')),
  Schedule TEXT CHECK (Schedule IS NULL OR length(Schedule) <= 120), -- commons 1.24.0
  SalaryMin REAL CHECK (SalaryMin IS NULL OR SalaryMin >= 0),
  SalaryMax REAL CHECK (SalaryMax IS NULL OR SalaryMax >= 0),
  SalaryPeriod TEXT CHECK (SalaryPeriod IS NULL OR SalaryPeriod IN ('Hourly', 'Annual')),
  CurrencyCode TEXT,
  Source TEXT CHECK (Source IS NULL OR Source IN ('Job Board', 'Company Website', 'Referral', 'Recruiter', 'Networking', 'Other')),
  SourceOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  ResumeID INTEGER REFERENCES Resumes (ID) ON DELETE SET NULL,
  CoverLetterID INTEGER REFERENCES CoverLetters (ID) ON DELETE SET NULL,
  Priority TEXT NOT NULL DEFAULT 'Medium' CHECK (Priority IN ('Low', 'Medium', 'High')),
  Status TEXT NOT NULL DEFAULT 'Saved' CHECK (Status IN ('Saved', 'Applied', 'Interviewing', 'Offer', 'Accepted', 'Declined', 'Rejected', 'Withdrawn')),
  ApplicationDeadline TEXT CHECK (ApplicationDeadline IS NULL OR ApplicationDeadline GLOB '[0-9][0-9][0-9][0-9]*'),
  AppliedDate TEXT CHECK (AppliedDate IS NULL OR AppliedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  ClosedDate TEXT CHECK (ClosedDate IS NULL OR ClosedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  ClosedReason TEXT CHECK (ClosedReason IS NULL OR ClosedReason IN ('Accepted', 'Declined', 'Rejected', 'Position Filled', 'No Response', 'Withdrew')),
  PlaceKey TEXT,                   -- where, as a data.adamdemont.com places key (commons 1.16.0)
  Location TEXT,                   -- as the posting says it: Tampa, FL or Remote
  BoardJob TEXT,                   -- "ats:org:id" when it came from a followed board, so the board shows it as tracked
  StatusAt INTEGER,                -- when it reached its status
  NextStep TEXT,
  NextAt INTEGER,
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (SalaryMin IS NULL OR SalaryMax IS NULL OR SalaryMax >= SalaryMin)
) STRICT;
CREATE INDEX IF NOT EXISTS JobApplicationsOrganization ON JobApplications (OrganizationID);

-- Each stage a tracked job reached, and when (December 15; commons' ApplicationStatusHistory,
-- docs/commons.md): one row per change, written once, keyed "<application key> <when>" so a
-- copy made on two devices is one row; the job's card reads this table.
CREATE TABLE IF NOT EXISTS ApplicationStatusHistory (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- "<application key> <ChangedAt>"
  JobApplicationID INTEGER REFERENCES JobApplications (ID) ON DELETE CASCADE,
  Status TEXT NOT NULL,            -- as JobApplications.Status: Saved, Applied, Interviewing, Offer, Accepted, Declined, Rejected, Withdrawn
  ChangedAt INTEGER NOT NULL,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS ApplicationStatusHistoryJob ON ApplicationStatusHistory (JobApplicationID, ChangedAt);

-- Products (December 11; docs/modules/products.md): things you might buy, by their page
-- (Url), with what the page last said (title, picture, price, currency, in stock), every
-- price it has said (ProductPrices), the lowest seen, the price to tell
-- you under (TargetPrice), and when it was last checked or why it couldn't be. Removing one deletes it.
CREATE TABLE IF NOT EXISTS Products (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  ProductURL TEXT NOT NULL,
  PurchaseType TEXT NOT NULL DEFAULT 'Regular', -- Regular, One-time
  Status TEXT NOT NULL DEFAULT 'Watching',      -- Watching, Purchased, No Longer Needed
  Notes TEXT,
  Store TEXT,
  ImageURL TEXT,
  Price REAL,
  CurrencyCode TEXT,
  InStock INTEGER,                 -- 1 in stock, 0 out, empty when the page doesn't say
  LowestPrice REAL,
  LowestPriceAt INTEGER,
  TargetPrice REAL,                     -- tell me when it's at or under this
  TargetToldAt INTEGER,            -- when it last told you, so each drop under is told once
  CheckedAt INTEGER,
  Problem TEXT,                    -- why the last check found no price, if it didn't
  Position REAL NOT NULL DEFAULT 0,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- Each price a product's page gave (December 15; commons' ProductPrices, docs/commons.md): one
-- row per price kept, written once, keyed "<product key> <when>" so the same price copied on
-- two devices is one row; lists read this table, which keeps every price.
CREATE TABLE IF NOT EXISTS ProductPrices (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- "<product key> <CreatedAt>"
  ProductID INTEGER REFERENCES Products (ID) ON DELETE CASCADE,
  Price REAL NOT NULL,             -- as Products.Price
  CurrencyCode TEXT,               -- ISO 4217, when the page said
  InStock INTEGER,                 -- as seen then; empty when the page didn't say
  IsOnSale INTEGER NOT NULL DEFAULT 0,
  SourceURL TEXT,
  PriceDate TEXT NOT NULL CHECK (PriceDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'), -- the day, UTC
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) -- when the page gave it
) STRICT;
CREATE INDEX IF NOT EXISTS ProductPricesProduct ON ProductPrices (ProductID, CreatedAt);

-------------------------------------------------------------------------------- Projects and Tasks

CREATE TABLE IF NOT EXISTS Projects (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  Area TEXT,                       -- a grouping of projects (Home, Work...)
  Notes TEXT,
  Status TEXT NOT NULL DEFAULT 'Active', -- Active, On hold, Done, Archived
  DueAt INTEGER,
  Color TEXT,
  ProjectSections TEXT CHECK (ProjectSections IS NULL OR json_valid(ProjectSections)), -- JSON list of its sections' names, in order
  Position TEXT NOT NULL DEFAULT '',
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A task (5.1). Subtasks are tasks with a parent. Every column is one to show, sort, group
-- and filter by.
CREATE TABLE IF NOT EXISTS Tasks (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PaperKind TEXT CHECK (PaperKind IS NULL OR PaperKind IN ('Proof of income', 'Proof of address', 'ID', 'Recertification form', 'Appeal', 'Interview', 'Letter to answer', 'Other')), -- spec column
  SendTo TEXT, -- spec column
  SentDate TEXT CHECK (SentDate IS NULL OR SentDate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  SentHow TEXT CHECK (SentHow IS NULL OR SentHow IN ('Online', 'Mail', 'Fax', 'In person', 'Email')), -- spec column
  RowTab TEXT, -- spec column
  RelatedOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL, -- spec column
  Reference TEXT, -- spec column
  DoneDate TEXT CHECK (DoneDate IS NULL OR DoneDate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  SafetyArea TEXT CHECK (SafetyArea IS NULL OR SafetyArea IN ('Lighting', 'Locks', 'Cameras', 'Neighbors', 'Traffic', 'Walking routes', 'Other')), -- spec column
  OwnerPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL, -- spec column
  Title TEXT NOT NULL,
  Notes TEXT,
  Status TEXT NOT NULL DEFAULT 'Open' CHECK (Status IN ('Open', 'Doing', 'Waiting', 'Done', 'Dropped')),
  WaitingOn TEXT,
  DueAt INTEGER,
  DueHasTime INTEGER NOT NULL DEFAULT 0 CHECK (DueHasTime IN (0, 1)),
  StartAt INTEGER,                 -- hidden until then
  IsSomeday INTEGER NOT NULL DEFAULT 0 CHECK (IsSomeday IN (0, 1)),
  Priority INTEGER NOT NULL DEFAULT 0, -- 0 none to 4 urgent
  EstimateMinutes INTEGER,
  ProjectID INTEGER REFERENCES Projects (ID) ON DELETE SET NULL,
  ProjectSection TEXT,             -- one of the project's sections
  ParentTaskID INTEGER REFERENCES Tasks (ID) ON DELETE CASCADE, -- subtasks
  Position TEXT NOT NULL DEFAULT '',
  RepeatRule TEXT,                 -- an iCalendar RRULE, read back as a sentence (5.3.1)
  Reminders TEXT CHECK (Reminders IS NULL OR json_valid(Reminders)), -- [{at | minutesBefore}] (5.3.2)
  WebLinks TEXT CHECK (WebLinks IS NULL OR json_valid(WebLinks)), -- links and attachments: [{title, url}]
  FromItemID INTEGER REFERENCES Posts (ID) ON DELETE SET NULL, -- the post, event or episode it came from (5.2.1)
  FromHighlightID INTEGER REFERENCES Highlights (ID) ON DELETE SET NULL, -- the highlight, line or timestamp (5.2.4)
  FromSourceID INTEGER REFERENCES Feeds (ID) ON DELETE SET NULL, -- made by a source's rule (5.2.6)
  SnoozedFrom INTEGER,             -- the original due, kept when snoozed (5.3.3)
  CompletedAt INTEGER,
  TrashedAt INTEGER,
  IsFavorite INTEGER NOT NULL DEFAULT 0 CHECK (IsFavorite IN (0, 1)), -- commons' Tasks.IsFavorite: the Favorites list
  FavoritedAt INTEGER,             -- when it was made a favorite: the newest first
  TrashedWith TEXT,                -- the Key of the project or parent task deleted with it
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS TasksDue ON Tasks (DueAt) WHERE TrashedAt IS NULL AND Status NOT IN ('Done', 'Dropped');
CREATE INDEX IF NOT EXISTS TasksProject ON Tasks (ProjectID, Position);
CREATE INDEX IF NOT EXISTS TasksParent ON Tasks (ParentTaskID) WHERE ParentTaskID IS NOT NULL;
CREATE INDEX IF NOT EXISTS TasksFromItem ON Tasks (FromItemID) WHERE FromItemID IS NOT NULL;
CREATE INDEX IF NOT EXISTS TasksCompleted ON Tasks (CompletedAt) WHERE CompletedAt IS NOT NULL;

CREATE TABLE IF NOT EXISTS TaskTags (
  TaskID INTEGER NOT NULL REFERENCES Tasks (ID) ON DELETE CASCADE,
  TagID INTEGER NOT NULL REFERENCES Tags (ID) ON DELETE CASCADE,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  PRIMARY KEY (TaskID, TagID)
) STRICT, WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS TaskTagsTag ON TaskTags (TagID, TaskID);

-- Blocked by (5.1.2), commons' TaskDependencies (December 15): TaskID can't start until
-- BlockedByTaskID is done. Synced by its two tasks' keys; Key stays empty.
CREATE TABLE IF NOT EXISTS TaskDependencies (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  TaskID INTEGER NOT NULL REFERENCES Tasks (ID) ON DELETE CASCADE,
  BlockedByTaskID INTEGER NOT NULL REFERENCES Tasks (ID) ON DELETE CASCADE,
  Key TEXT UNIQUE,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UNIQUE (TaskID, BlockedByTaskID),
  CHECK (TaskID <> BlockedByTaskID)
) STRICT;
CREATE INDEX IF NOT EXISTS TaskDependenciesBy ON TaskDependencies (BlockedByTaskID);

-- What a project holds that Projects doesn't (R8, docs/r8-plan.md; the table's columns can't
-- change once it's on devices): the project it sits inside (4.1), and the defaults its new
-- tasks start with (4.2.4): a priority, an estimate, tags.
CREATE TABLE IF NOT EXISTS ProjectOptions (
  ProjectID INTEGER PRIMARY KEY REFERENCES Projects (ID) ON DELETE CASCADE,
  ParentID INTEGER REFERENCES Projects (ID) ON DELETE SET NULL,
  Defaults TEXT CHECK (Defaults IS NULL OR json_valid(Defaults)), -- {priority, estimate, tags: [tag keys]}
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT, WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS ProjectOptionsParent ON ProjectOptions (ParentID) WHERE ParentID IS NOT NULL;

-- A goal (4.6; the module research, Task Manager top idea 2, added November 26): what your
-- projects add up to: its name, why, an area, by when, and Active, Paused or Done. Its
-- progress is its projects' tasks done; nothing of its own is counted.
CREATE TABLE IF NOT EXISTS Goals (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  Why TEXT,                        -- yours: what it's for
  Area TEXT,                       -- a grouping, as a project's (Home, Work...)
  DueAt INTEGER,                   -- by when, if it has a when
  Status TEXT NOT NULL DEFAULT 'Active' CHECK (Status IN ('Active', 'Paused', 'Done')),
  Position TEXT NOT NULL DEFAULT '',
  -- What a goal counts (Goals module, Round 2, December 16): its projects' tasks, or something
  -- other modules keep (books finished, workouts, miles, journal days, courses completed,
  -- restaurants tried), counted from StartDate (a day, as written) and StartsAt (that day's
  -- start where you are, for rows timed in milliseconds) up to TargetValue.
  MeasureType TEXT NOT NULL DEFAULT 'Tasks' CHECK (MeasureType IN ('Tasks', 'Books', 'Workouts', 'Miles', 'Journal', 'Courses', 'Restaurants', 'Hours', 'Amount', 'Other')),
  TargetValue REAL CHECK (TargetValue IS NULL OR TargetValue > 0),
  StartDate TEXT CHECK (StartDate IS NULL OR StartDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  StartsAt INTEGER,
  CompletedAt INTEGER,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A project that's a trip (4.7; the module research, Travel top idea 1, added November 26):
-- its days, as journal entries' are (YYYY-MM-DD here), and where. Its page then shows the
-- trip day by day: your events, its tasks, what you wrote and how each day went.
CREATE TABLE IF NOT EXISTS ProjectTrips (
  ProjectID INTEGER PRIMARY KEY REFERENCES Projects (ID) ON DELETE CASCADE,
  StartsOn TEXT CHECK (StartsOn GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  EndsOn TEXT CHECK (EndsOn GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  Place TEXT,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT, WITHOUT ROWID;

-- The goal a project is under (4.6), one at most; kept beside Projects, as ProjectOptions
-- is, since a table's columns are never added to.
CREATE TABLE IF NOT EXISTS ProjectGoals (
  ProjectID INTEGER PRIMARY KEY REFERENCES Projects (ID) ON DELETE CASCADE,
  GoalID INTEGER REFERENCES Goals (ID) ON DELETE SET NULL,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT, WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS ProjectGoalsGoal ON ProjectGoals (GoalID) WHERE GoalID IS NOT NULL;

-- A project's template (4.3): its tasks, each a day before or after the day it's used, with
-- {placeholders} asked for when it's used ("Trip to {where}"). Added in R8.
-- A project template (4.3): commons' TaskTemplates and TaskTemplateItems (December 15). Sections
-- is Seymour's own: the project's sections, as a JSON array. Each item is a task, due
-- DueOffsetDays after the day the template is used; Section is the section it goes in.
CREATE TABLE IF NOT EXISTS TaskTemplates (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  Description TEXT,
  IsActive INTEGER NOT NULL DEFAULT 1 CHECK (IsActive IN (0, 1)),
  Sections TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(Sections)),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS TaskTemplateItems (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- "<template key> <n>"
  TaskTemplateID INTEGER NOT NULL REFERENCES TaskTemplates (ID) ON DELETE CASCADE,
  ParentItemID INTEGER REFERENCES TaskTemplateItems (ID) ON DELETE CASCADE,
  Name TEXT NOT NULL,
  Description TEXT,
  Priority TEXT NOT NULL DEFAULT 'None', -- None, Low, Medium, High, Urgent (a task's 0 to 4)
  DueOffsetDays INTEGER,
  SortOrder INTEGER NOT NULL DEFAULT 0,
  Section TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS TaskTemplateItemsTemplate ON TaskTemplateItems (TaskTemplateID, SortOrder);

-- A habit (5.3.6; the module research, Journal and routines top idea 14, added November
-- 26): a task you mean to do so many times a week, not every day. Its days are HabitDays.
CREATE TABLE IF NOT EXISTS TaskHabits (
  TaskID INTEGER PRIMARY KEY REFERENCES Tasks (ID) ON DELETE CASCADE,
  PerWeek INTEGER CHECK (PerWeek BETWEEN 1 AND 7), -- none = not a habit now
  PausedAt INTEGER,                -- on a break: no weeks counted
  ResumedAt INTEGER,               -- back from the last break: weeks count from here
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT, WITHOUT ROWID;

-- A habit's day: Done, Skip (not today, on purpose) or Rest (a planned day off); a skip or
-- a rest lowers that week's target by one (core/habit.js). Keyed by the task and the day,
-- so the same day marked on two devices is one row.
CREATE TABLE IF NOT EXISTS HabitDays (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- "<task key> <YYYY-MM-DD>"
  TaskID INTEGER REFERENCES Tasks (ID) ON DELETE CASCADE,
  Day TEXT NOT NULL CHECK (Day GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  Kind TEXT CHECK (Kind IN ('Done', 'Skip', 'Rest')), -- none = cleared
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS HabitDaysTask ON HabitDays (TaskID, Day);

-- A task's amount (5.3.4; the module research, Money top ideas 1 to 3, added November 26): a
-- bill, a subscription or a renewal is a task with what it costs, in the currency's smallest
-- unit (cents for dollars). Its repeats carry it on, so each one done is a payment logged.
CREATE TABLE IF NOT EXISTS TaskAmounts (
  TaskID INTEGER PRIMARY KEY REFERENCES Tasks (ID) ON DELETE CASCADE,
  Amount INTEGER CHECK (Amount >= 0), -- smallest unit; none = cleared
  Currency TEXT CHECK (Currency GLOB '[A-Z][A-Z][A-Z]'), -- ISO 4217, USD
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT, WITHOUT ROWID;

-- What happened to a task, for its history (5.6) and the Done log: made, done, reopened,
-- dropped, waiting, doing, a repeat completed (its next made), time logged (5.5). Each
-- event is written once and never changed. Added in R8.
CREATE TABLE IF NOT EXISTS TaskEvents (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  TaskID INTEGER REFERENCES Tasks (ID) ON DELETE CASCADE,
  Kind TEXT NOT NULL,              -- Created, Done, Reopened, Dropped, Waiting, Doing, Repeated, Time
  At INTEGER NOT NULL,
  Detail TEXT CHECK (Detail IS NULL OR json_valid(Detail)), -- what it was about: a note, minutes, the next due
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS TaskEventsTask ON TaskEvents (TaskID, At);
CREATE INDEX IF NOT EXISTS TaskEventsDone ON TaskEvents (At) WHERE Kind IN ('Done', 'Repeated');

CREATE VIRTUAL TABLE IF NOT EXISTS TaskSearch USING fts5 (
  Title, Notes,
  content = 'Tasks', content_rowid = 'ID',
  tokenize = 'unicode61 remove_diacritics 2'
);
CREATE TRIGGER IF NOT EXISTS TaskSearchInsert AFTER INSERT ON Tasks BEGIN
  INSERT INTO TaskSearch (rowid, Title, Notes) VALUES (new.ID, new.Title, new.Notes);
END;
CREATE TRIGGER IF NOT EXISTS TaskSearchUpdate AFTER UPDATE OF Title, Notes ON Tasks BEGIN
  INSERT INTO TaskSearch (TaskSearch, rowid, Title, Notes) VALUES ('delete', old.ID, old.Title, old.Notes);
  INSERT INTO TaskSearch (rowid, Title, Notes) VALUES (new.ID, new.Title, new.Notes);
END;
CREATE TRIGGER IF NOT EXISTS TaskSearchDelete AFTER DELETE ON Tasks BEGIN
  INSERT INTO TaskSearch (TaskSearch, rowid, Title, Notes) VALUES ('delete', old.ID, old.Title, old.Notes);
END;

-------------------------------------------------------------------------------- Journal

-- Journal entries (added November 14): what you write, dated by the day it's about, with
-- links to anything in your library so the entry shows in that item's Context. Started
-- from the JournalEntries template (title, text, entry date, Draft or Final).
CREATE TABLE IF NOT EXISTS JournalEntries (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Title TEXT,                      -- optional
  Body TEXT NOT NULL DEFAULT '',   -- yours: plain text with Markdown
  EntryDate TEXT NOT NULL CHECK (EntryDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'), -- the day it's about, in your time zone, as written
  Status TEXT NOT NULL DEFAULT 'Final', -- Draft, Final
  CategoryID INTEGER REFERENCES Categories (ID) ON DELETE SET NULL,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS JournalEntriesDate ON JournalEntries (EntryDate) WHERE TrashedAt IS NULL;
CREATE INDEX IF NOT EXISTS JournalEntriesMonthDay ON JournalEntries (substr(EntryDate, 6)) WHERE TrashedAt IS NULL; -- On this day
CREATE INDEX IF NOT EXISTS JournalEntriesCategory ON JournalEntries (CategoryID) WHERE CategoryID IS NOT NULL;

-- A day's check-in (14.5; the module research, Health top idea 1, added November 26): how the
-- day went and your energy, each 1 to 5, one tap, beside what you wrote. Its key is the day,
-- so a check-in from two devices is one row. A day with none stays blank: no gaps counted.
CREATE TABLE IF NOT EXISTS DayCheckIns (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- the day, as Day
  Day TEXT NOT NULL UNIQUE CHECK (Day GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'), -- in your time zone, as a journal entry's
  Mood INTEGER CHECK (Mood BETWEEN 1 AND 5),     -- 1 rough, 2 low, 3 okay, 4 good, 5 great
  Energy INTEGER CHECK (Energy BETWEEN 1 AND 5), -- 1 drained to 5 full
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

CREATE TABLE IF NOT EXISTS JournalTags (
  EntryID INTEGER NOT NULL REFERENCES JournalEntries (ID) ON DELETE CASCADE,
  TagID INTEGER NOT NULL REFERENCES Tags (ID) ON DELETE CASCADE,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  PRIMARY KEY (EntryID, TagID)
) STRICT, WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS JournalTagsTag ON JournalTags (TagID, EntryID);

-- What an entry links to: an item, a person, a task, a project or a source, by its key, so
-- one table serves them all and a link to something not yet on this device simply waits.
-- Unlinking clears LinkedAt (links come and go; deletes are for good).
CREATE TABLE IF NOT EXISTS JournalLinks (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- "<entry key> <table> <target key>"
  EntryID INTEGER REFERENCES JournalEntries (ID) ON DELETE CASCADE,
  TargetTable TEXT NOT NULL,       -- Posts, People, Tasks, Projects, Feeds
  TargetKey TEXT NOT NULL,
  LinkedAt INTEGER,                -- empty = unlinked
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS JournalLinksTarget ON JournalLinks (TargetTable, TargetKey) WHERE LinkedAt IS NOT NULL;
CREATE INDEX IF NOT EXISTS JournalLinksEntry ON JournalLinks (EntryID);

CREATE VIRTUAL TABLE IF NOT EXISTS JournalSearch USING fts5 (
  Title, Body,
  content = 'JournalEntries', content_rowid = 'ID',
  tokenize = 'unicode61 remove_diacritics 2'
);
CREATE TRIGGER IF NOT EXISTS JournalSearchInsert AFTER INSERT ON JournalEntries BEGIN
  INSERT INTO JournalSearch (rowid, Title, Body) VALUES (new.ID, new.Title, new.Body);
END;
CREATE TRIGGER IF NOT EXISTS JournalSearchUpdate AFTER UPDATE OF Title, Body ON JournalEntries BEGIN
  INSERT INTO JournalSearch (JournalSearch, rowid, Title, Body) VALUES ('delete', old.ID, old.Title, old.Body);
  INSERT INTO JournalSearch (rowid, Title, Body) VALUES (new.ID, new.Title, new.Body);
END;
CREATE TRIGGER IF NOT EXISTS JournalSearchDelete AFTER DELETE ON JournalEntries BEGIN
  INSERT INTO JournalSearch (JournalSearch, rowid, Title, Body) VALUES ('delete', old.ID, old.Title, old.Body);
END;

-------------------------------------------------------------------------------- Changed on two devices (R16)
-- A clash: two devices changed one group of a row (a task's title, an entry's text) before
-- either had seen the other's change (docs/r16-plan.md). The later change is in the row, as
-- the merge always leaves it; this keeps the other, to compare and choose, for 30 days. The
-- two devices that notice it make one row: its key comes from the row, the group and the
-- two changes' stamps. Values are as a change carries them (links as keys), as JSON.
CREATE TABLE IF NOT EXISTS Conflicts (
  ID INTEGER PRIMARY KEY,
  Key TEXT NOT NULL UNIQUE,        -- "<table>:<row key>:<group>:<older stamp>:<newer stamp>"
  TableName TEXT NOT NULL,         -- Tasks, JournalEntries, Categories...
  RowKey TEXT NOT NULL,
  GroupName TEXT NOT NULL,         -- the sync group: title, body, dates...
  KeptStamp TEXT NOT NULL,         -- the later change, in the row now; its device ends the stamp
  KeptValues TEXT NOT NULL CHECK (json_valid(KeptValues)),
  OtherStamp TEXT NOT NULL,        -- the earlier one, kept here
  OtherValues TEXT NOT NULL CHECK (json_valid(OtherValues)),
  FoundAt INTEGER NOT NULL,
  Resolution TEXT,                 -- kept, other, both, edited (changed again); null while open
  ResolvedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS ConflictsOpen ON Conflicts (TableName, RowKey) WHERE ResolvedAt IS NULL;

-------------------------------------------------------------------------------- Offline and storage (this device only)

-- What this device keeps: a favorite's text and images, a thread as read so far, a post's
-- media, audio and allowed video downloads (0.3). The files are in the browser's private
-- file storage, at Path.
CREATE TABLE IF NOT EXISTS OfflineCopies (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PostID INTEGER NOT NULL REFERENCES Posts (ID) ON DELETE CASCADE,
  Kind TEXT NOT NULL,              -- Text, Images, Thread, Media, Audio, Video
  Reason TEXT NOT NULL,            -- Favorite, Download rule, You, Cache
  Status TEXT NOT NULL DEFAULT 'Queued', -- Queued, Downloading, Paused, Done, Failed
  Path TEXT,
  SourceURL TEXT,
  ContentType TEXT,
  Bytes INTEGER NOT NULL DEFAULT 0, -- size on this device, added up by the storage screen
  TotalBytes INTEGER,
  Error TEXT,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CompletedAt INTEGER
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS OfflineCopiesItem ON OfflineCopies (PostID, Kind);
CREATE INDEX IF NOT EXISTS OfflineCopiesWaiting ON OfflineCopies (CreatedAt) WHERE Status <> 'Done';

-------------------------------------------------------------------------------- Logs (this device only)

-- As version 1 (docs/logs.md), with FeedID for FeedID: Needs attention reads Problems.
CREATE TABLE IF NOT EXISTS Problems (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Code TEXT NOT NULL,              -- catalog entry, e.g. source.not-found
  Subject TEXT NOT NULL,           -- what it's about: source:12, item:345, sync, storage, connection:youtube...
  Source TEXT NOT NULL,            -- area
  LogLevel TEXT NOT NULL,          -- Warning (worked around) or Error (needs you); can rise while open
  FeedID INTEGER,
  PostID INTEGER,
  Params TEXT CHECK (Params IS NULL OR json_valid(Params)),
  Detail TEXT,                     -- at most 4 KB
  Trail TEXT CHECK (Trail IS NULL OR json_valid(Trail)),
  Count INTEGER NOT NULL DEFAULT 1,
  FirstSeenAt INTEGER NOT NULL,
  LastSeenAt INTEGER NOT NULL,
  DismissedAt INTEGER,
  ResolvedAt INTEGER,
  ResolvedBy TEXT                  -- Seymour or You
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS ProblemsOpen ON Problems (Code, Subject) WHERE ResolvedAt IS NULL;
CREATE INDEX IF NOT EXISTS ProblemsSource ON Problems (FeedID) WHERE ResolvedAt IS NULL AND FeedID IS NOT NULL;
CREATE INDEX IF NOT EXISTS ProblemsRecent ON Problems (LastSeenAt);

CREATE TABLE IF NOT EXISTS Logs (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Timestamp INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  LastAt INTEGER,
  Count INTEGER NOT NULL DEFAULT 1,
  LogLevel TEXT NOT NULL,          -- Normal, Debug, Warning, Error
  Source TEXT NOT NULL,            -- area: Feeds, Posts, Organize, Offline and storage, Sync, Downloads, Connections, Data, App
  Code TEXT NOT NULL,
  Params TEXT CHECK (Params IS NULL OR json_valid(Params)),
  Detail TEXT,
  DurationMs INTEGER,
  FeedID INTEGER,
  PostID INTEGER,
  ProblemID INTEGER
) STRICT;
CREATE INDEX IF NOT EXISTS LogsTime ON Logs (Timestamp);
CREATE INDEX IF NOT EXISTS LogsSource ON Logs (FeedID, Timestamp) WHERE FeedID IS NOT NULL;
CREATE INDEX IF NOT EXISTS LogsProblem ON Logs (ProblemID) WHERE ProblemID IS NOT NULL;

-- What leaves your device: the last requests, when the requests log is on (0.18.2).
CREATE TABLE IF NOT EXISTS Requests (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Timestamp INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  Purpose TEXT NOT NULL,           -- Source, Back catalog, Page, Full text, Media, Lookup, Sync
  Via TEXT NOT NULL,               -- Relay, Direct
  Host TEXT NOT NULL,
  Path TEXT,                       -- no query string; parts that look like keys or tokens masked
  Status INTEGER,
  Failure TEXT,
  Ms INTEGER NOT NULL,
  Bytes INTEGER,
  FeedID INTEGER,
  PostID INTEGER,
  Note TEXT
) STRICT;
CREATE INDEX IF NOT EXISTS RequestsSource ON Requests (FeedID, ID) WHERE FeedID IS NOT NULL;

-- What the last few undoable actions changed, so Undo puts it back exactly (0.1.2).
CREATE TABLE IF NOT EXISTS UndoRows (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  ActionID INTEGER NOT NULL,
  TableName TEXT NOT NULL,
  RowData TEXT NOT NULL CHECK (json_valid(RowData))
) STRICT;
CREATE INDEX IF NOT EXISTS UndoRowsAction ON UndoRows (ActionID);

-- What each import brought in (R15 step 1, Settings → Import and export → Recent imports):
-- the rows it made, by table, so Undo can put exactly those in the Trash. Kept on this
-- device for 30 days; the rows themselves sync as ever.
CREATE TABLE IF NOT EXISTS Imports (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  App TEXT NOT NULL,               -- which app's export: Todoist, Pocket, an OPML file...
  What TEXT NOT NULL,              -- what it brought, in words, as it was said then
  FileName TEXT,
  MadeAt INTEGER NOT NULL,
  Made TEXT NOT NULL CHECK (json_valid(Made)), -- { "Tasks": ["key", ...], ... }: rows it made
  UndoneAt INTEGER
) STRICT;

-- Each write request the library worker applied, so one sent twice applies once (spike 6).
CREATE TABLE IF NOT EXISTS AppliedRequests (
  RequestID TEXT PRIMARY KEY,
  At INTEGER NOT NULL
) STRICT, WITHOUT ROWID;

-------------------------------------------------------------------------------- Running totals (this device only)

-- The panel's counts, kept exact by the triggers below so nothing counts every item. An
-- item's share: 1 item and its unread, favorite and open-favorite flags, all 0 while it's
-- in the Trash. Each trigger takes the old share off where the item was and adds the new
-- share where it is now, so any mix of changes in one update adds up. FeedID 0 holds
-- items with no source; CategoryID 0 items with no category. Bulk changes put a row in
-- TotalsPaused, then rebuild the totals in the same transaction (db/v2/totals.js).
CREATE TABLE IF NOT EXISTS TotalsPaused (Paused INTEGER) STRICT;
CREATE TABLE IF NOT EXISTS TotalsSection (
  Section TEXT PRIMARY KEY,
  Posts INTEGER NOT NULL DEFAULT 0,
  Unread INTEGER NOT NULL DEFAULT 0,
  Favorites INTEGER NOT NULL DEFAULT 0,
  OpenFavorites INTEGER NOT NULL DEFAULT 0
) STRICT, WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS TotalsSource (
  FeedID INTEGER PRIMARY KEY,
  Posts INTEGER NOT NULL DEFAULT 0,
  Unread INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE TABLE IF NOT EXISTS TotalsCategory (
  CategoryID INTEGER NOT NULL,
  Section TEXT NOT NULL,
  Posts INTEGER NOT NULL DEFAULT 0,
  Unread INTEGER NOT NULL DEFAULT 0,
  Favorites INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (CategoryID, Section)
) STRICT, WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS TotalsTag (
  TagID INTEGER NOT NULL,
  Section TEXT NOT NULL,
  Posts INTEGER NOT NULL DEFAULT 0,
  Unread INTEGER NOT NULL DEFAULT 0,
  Favorites INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (TagID, Section)
) STRICT, WITHOUT ROWID;

CREATE TRIGGER IF NOT EXISTS TotalsItemAdded AFTER INSERT ON Posts WHEN NOT EXISTS (SELECT 1 FROM TotalsPaused) BEGIN
  INSERT INTO TotalsSection (Section, Posts, Unread, Favorites, OpenFavorites)
    VALUES (new.Section, NOT new.InTrash, new.IsUnread, new.IsFavorite AND NOT new.InTrash, new.IsOpenFavorite AND NOT new.InTrash)
    ON CONFLICT DO UPDATE SET Posts = Posts + excluded.Posts, Unread = Unread + excluded.Unread,
      Favorites = Favorites + excluded.Favorites, OpenFavorites = OpenFavorites + excluded.OpenFavorites;
  INSERT INTO TotalsSource (FeedID, Posts, Unread) VALUES (coalesce(new.FeedID, 0), NOT new.InTrash, new.IsUnread)
    ON CONFLICT DO UPDATE SET Posts = Posts + excluded.Posts, Unread = Unread + excluded.Unread;
  INSERT INTO TotalsCategory (CategoryID, Section, Posts, Unread, Favorites)
    VALUES (coalesce(new.CategoryShown, 0), new.Section, NOT new.InTrash, new.IsUnread, new.IsFavorite AND NOT new.InTrash)
    ON CONFLICT DO UPDATE SET Posts = Posts + excluded.Posts, Unread = Unread + excluded.Unread, Favorites = Favorites + excluded.Favorites;
END;

-- Tag totals are taken off before the item goes, while its tags still exist.
CREATE TRIGGER IF NOT EXISTS TotalsItemRemoving BEFORE DELETE ON Posts WHEN NOT EXISTS (SELECT 1 FROM TotalsPaused) BEGIN
  UPDATE TotalsTag SET Posts = Posts - (NOT old.InTrash), Unread = Unread - old.IsUnread, Favorites = Favorites - (old.IsFavorite AND NOT old.InTrash)
    WHERE Section = old.Section AND TagID IN (SELECT TagID FROM PostTags WHERE PostID = old.ID);
END;
CREATE TRIGGER IF NOT EXISTS TotalsItemRemoved AFTER DELETE ON Posts WHEN NOT EXISTS (SELECT 1 FROM TotalsPaused) BEGIN
  UPDATE TotalsSection SET Posts = Posts - (NOT old.InTrash), Unread = Unread - old.IsUnread,
    Favorites = Favorites - (old.IsFavorite AND NOT old.InTrash), OpenFavorites = OpenFavorites - (old.IsOpenFavorite AND NOT old.InTrash)
    WHERE Section = old.Section;
  UPDATE TotalsSource SET Posts = Posts - (NOT old.InTrash), Unread = Unread - old.IsUnread WHERE FeedID = coalesce(old.FeedID, 0);
  UPDATE TotalsCategory SET Posts = Posts - (NOT old.InTrash), Unread = Unread - old.IsUnread, Favorites = Favorites - (old.IsFavorite AND NOT old.InTrash)
    WHERE CategoryID = coalesce(old.CategoryShown, 0) AND Section = old.Section;
END;

CREATE TRIGGER IF NOT EXISTS TotalsItemChanged
AFTER UPDATE OF ReadAt, FavoritedAt, DoneAt, MutedAt, TrashedAt, SourceTrashed, CategoryID, SourceCategoryID, FeedID ON Posts
WHEN NOT EXISTS (SELECT 1 FROM TotalsPaused) BEGIN
  UPDATE TotalsSection SET Posts = Posts - (NOT old.InTrash), Unread = Unread - old.IsUnread,
    Favorites = Favorites - (old.IsFavorite AND NOT old.InTrash), OpenFavorites = OpenFavorites - (old.IsOpenFavorite AND NOT old.InTrash)
    WHERE Section = old.Section;
  INSERT INTO TotalsSection (Section, Posts, Unread, Favorites, OpenFavorites)
    VALUES (new.Section, NOT new.InTrash, new.IsUnread, new.IsFavorite AND NOT new.InTrash, new.IsOpenFavorite AND NOT new.InTrash)
    ON CONFLICT DO UPDATE SET Posts = Posts + excluded.Posts, Unread = Unread + excluded.Unread,
      Favorites = Favorites + excluded.Favorites, OpenFavorites = OpenFavorites + excluded.OpenFavorites;
  UPDATE TotalsSource SET Posts = Posts - (NOT old.InTrash), Unread = Unread - old.IsUnread WHERE FeedID = coalesce(old.FeedID, 0);
  INSERT INTO TotalsSource (FeedID, Posts, Unread) VALUES (coalesce(new.FeedID, 0), NOT new.InTrash, new.IsUnread)
    ON CONFLICT DO UPDATE SET Posts = Posts + excluded.Posts, Unread = Unread + excluded.Unread;
  UPDATE TotalsCategory SET Posts = Posts - (NOT old.InTrash), Unread = Unread - old.IsUnread, Favorites = Favorites - (old.IsFavorite AND NOT old.InTrash)
    WHERE CategoryID = coalesce(old.CategoryShown, 0) AND Section = old.Section;
  INSERT INTO TotalsCategory (CategoryID, Section, Posts, Unread, Favorites)
    VALUES (coalesce(new.CategoryShown, 0), new.Section, NOT new.InTrash, new.IsUnread, new.IsFavorite AND NOT new.InTrash)
    ON CONFLICT DO UPDATE SET Posts = Posts + excluded.Posts, Unread = Unread + excluded.Unread, Favorites = Favorites + excluded.Favorites;
  UPDATE TotalsTag SET Posts = Posts - (NOT old.InTrash), Unread = Unread - old.IsUnread, Favorites = Favorites - (old.IsFavorite AND NOT old.InTrash)
    WHERE Section = old.Section AND TagID IN (SELECT TagID FROM PostTags WHERE PostID = new.ID);
  INSERT INTO TotalsTag (TagID, Section, Posts, Unread, Favorites)
    SELECT TagID, new.Section, NOT new.InTrash, new.IsUnread, new.IsFavorite AND NOT new.InTrash FROM PostTags WHERE PostID = new.ID
    ON CONFLICT DO UPDATE SET Posts = Posts + excluded.Posts, Unread = Unread + excluded.Unread, Favorites = Favorites + excluded.Favorites;
END;

CREATE TRIGGER IF NOT EXISTS TotalsTagAdded AFTER INSERT ON PostTags WHEN NOT EXISTS (SELECT 1 FROM TotalsPaused) BEGIN
  INSERT INTO TotalsTag (TagID, Section, Posts, Unread, Favorites)
    SELECT new.TagID, Section, NOT InTrash, IsUnread, IsFavorite AND NOT InTrash FROM Posts WHERE ID = new.PostID
    ON CONFLICT DO UPDATE SET Posts = Posts + excluded.Posts, Unread = Unread + excluded.Unread, Favorites = Favorites + excluded.Favorites;
END;
CREATE TRIGGER IF NOT EXISTS TotalsTagRemoved AFTER DELETE ON PostTags WHEN NOT EXISTS (SELECT 1 FROM TotalsPaused) BEGIN
  UPDATE TotalsTag SET Posts = Posts - (SELECT NOT InTrash FROM Posts WHERE ID = old.PostID),
    Unread = Unread - (SELECT IsUnread FROM Posts WHERE ID = old.PostID),
    Favorites = Favorites - (SELECT IsFavorite AND NOT InTrash FROM Posts WHERE ID = old.PostID)
    WHERE TagID = old.TagID AND Section = (SELECT Section FROM Posts WHERE ID = old.PostID);
END;

-- Totals for rows that no longer exist are dropped with them.
CREATE TRIGGER IF NOT EXISTS TotalsSourceGone AFTER DELETE ON Feeds BEGIN
  DELETE FROM TotalsSource WHERE FeedID = old.ID;
END;
CREATE TRIGGER IF NOT EXISTS TotalsCategoryGone AFTER DELETE ON Categories BEGIN
  DELETE FROM TotalsCategory WHERE CategoryID = old.ID;
END;
CREATE TRIGGER IF NOT EXISTS TotalsTagGone AFTER DELETE ON Tags BEGIN
  DELETE FROM TotalsTag WHERE TagID = old.ID;
END;

-------------------------------------------------------------------------------- Sync bookkeeping

-- As version 1 (docs/sync.md). SyncClock, SyncHeld, SyncWaiting and SyncApplied travel in
-- snapshots; SyncOutbox and SyncState stay on the device.
CREATE TABLE IF NOT EXISTS SyncClock (
  TableName TEXT NOT NULL,
  Key TEXT NOT NULL,
  Field TEXT NOT NULL,
  Stamp TEXT NOT NULL,             -- hybrid clock: time, counter, device
  Value TEXT,
  PRIMARY KEY (TableName, Key, Field)
) STRICT, WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS SyncHeld (
  TableName TEXT NOT NULL,
  Key TEXT NOT NULL,
  Data TEXT NOT NULL CHECK (json_valid(Data)),
  Reason TEXT NOT NULL,
  PRIMARY KEY (TableName, Key)
) STRICT, WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS SyncWaiting (
  TargetTable TEXT NOT NULL,
  TargetKey TEXT NOT NULL,
  TableName TEXT NOT NULL,
  Key TEXT NOT NULL,
  Field TEXT NOT NULL,
  PRIMARY KEY (TargetTable, TargetKey, TableName, Key, Field)
) STRICT, WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS SyncWaitingFrom ON SyncWaiting (TableName, Key, Field);
CREATE TABLE IF NOT EXISTS SyncApplied (
  DeviceID TEXT PRIMARY KEY,
  Seq INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS SyncOutbox (
  Seq INTEGER PRIMARY KEY AUTOINCREMENT,
  Change TEXT NOT NULL CHECK (json_valid(Change)),
  Coalesce TEXT
) STRICT;
CREATE INDEX IF NOT EXISTS SyncOutboxCoalesce ON SyncOutbox (Coalesce) WHERE Coalesce IS NOT NULL;
-- The newest change this library has applied from each device's log (R16): what this
-- device's own log files say it had seen, so another device can tell a clash from a later
-- decision. Kept in snapshots, with the snapshot's writer's own newest change.
CREATE TABLE IF NOT EXISTS SyncSeen (
  DeviceID TEXT PRIMARY KEY,
  Stamp TEXT NOT NULL
) STRICT, WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS SyncState (
  Key TEXT PRIMARY KEY,
  Value ANY
) STRICT, WITHOUT ROWID;
-- Changes other devices sent to a kind this device keeps to itself (What syncs, as
-- switches, docs/sync.md): kept as they came and merged, oldest first, once it's back on.
-- This device's own wait in SyncOutbox, marked held. Stays on the device.
CREATE TABLE IF NOT EXISTS SyncHeldIn (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Kind TEXT NOT NULL,              -- reading, tasks, journal, settings (sync/kinds.js)
  Stamp TEXT NOT NULL,
  Change TEXT NOT NULL CHECK (json_valid(Change))
) STRICT;
CREATE INDEX IF NOT EXISTS SyncHeldInKind ON SyncHeldIn (Kind, Stamp);

-- Links and topics between any two records (December 15; commons 1.16.0 RecordLinks, RecordTopics,
-- Interests, docs/commons.md). Records are named by their table and Key (EntityKey), as everything
-- in Seymour is; the ID columns stay empty because IDs differ from device to device.
CREATE TABLE IF NOT EXISTS RecordLinks (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- "<from table> <from key> <relation> <to table> <to key>"
  FromEntityType TEXT NOT NULL,    -- a table: Posts, Feeds, JobApplications...
  FromEntityID INTEGER,
  FromEntityKey TEXT,
  ToEntityType TEXT NOT NULL,
  ToEntityID INTEGER,
  ToEntityKey TEXT,
  RelationType TEXT NOT NULL,      -- Related, Part Of, About, From, At Company, Mentions, Same As, Other
  Note TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (((FromEntityID IS NOT NULL) + (FromEntityKey IS NOT NULL)) = 1),
  CHECK (((ToEntityID IS NOT NULL) + (ToEntityKey IS NOT NULL)) = 1)
) STRICT;
CREATE INDEX IF NOT EXISTS RecordLinksFrom ON RecordLinks (FromEntityType, FromEntityKey);
CREATE INDEX IF NOT EXISTS RecordLinksTo ON RecordLinks (ToEntityType, ToEntityKey);
CREATE TABLE IF NOT EXISTS RecordTopics (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- "<table> <record key> <category key>"
  EntityType TEXT NOT NULL,
  EntityID INTEGER,
  EntityKey TEXT,
  CategoryID INTEGER REFERENCES Categories (ID) ON DELETE CASCADE, -- Seymour's categories are its topics (no Topics table yet)
  IsPrimary INTEGER NOT NULL DEFAULT 0 CHECK (IsPrimary IN (0, 1)),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (((EntityID IS NOT NULL) + (EntityKey IS NOT NULL)) = 1)
) STRICT;
CREATE INDEX IF NOT EXISTS RecordTopicsEntity ON RecordTopics (EntityType, EntityKey);
CREATE INDEX IF NOT EXISTS RecordTopicsCategory ON RecordTopics (CategoryID);
CREATE TABLE IF NOT EXISTS Interests (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  ExplainerURL TEXT, -- spec column
  CostEstimateURL TEXT, -- spec column
  MyView TEXT, -- spec column
  Topic TEXT CHECK (Topic IS NULL OR Topic IN ('Economy', 'Taxes', 'Health care', 'Education', 'Environment', 'Energy', 'Housing', 'Immigration', 'Criminal justice', 'Civil rights', 'Foreign policy', 'Veterans', 'Labor', 'Technology', 'Transportation', 'Other')), -- spec column
  RowTab TEXT, -- spec column
  Genre TEXT, -- spec column
  Origin TEXT, -- spec column
  ActiveSince INTEGER, -- spec column
  WebsiteURL TEXT, -- spec column
  Notes TEXT, -- spec column
  Name TEXT NOT NULL,
  CategoryID INTEGER REFERENCES Categories (ID) ON DELETE SET NULL,
  Keywords TEXT,                   -- comma-separated
  IsFollowing INTEGER NOT NULL DEFAULT 1 CHECK (IsFollowing IN (0, 1)),
  SortOrder INTEGER,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- How long a document lasts and how to renew it (commons 1.18.1 DocumentRenewalRules, a
-- standard list): per type, issuer and program, each row from the issuer's own page. The same
-- rows on every device, so it never syncs; row IDs never change, so PersonDocuments.RenewalRuleID
-- means the same rule everywhere. Empty means the source doesn't say: never a guess.
CREATE TABLE IF NOT EXISTS DocumentRenewalRules (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  DocumentType TEXT NOT NULL,
  IssuingPlaceKey TEXT NOT NULL,
  Variant TEXT NOT NULL DEFAULT 'Standard',
  ValidYears INTEGER,
  RenewEarliestMonths INTEGER,
  SuggestedLeadDays INTEGER,
  CanRenewOnline INTEGER CHECK (CanRenewOnline IN (0, 1)),
  RenewalURL TEXT,
  SourceURL TEXT NOT NULL,
  CheckedAt TEXT NOT NULL,
  Notes TEXT,
  Key TEXT UNIQUE,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UNIQUE (DocumentType, IssuingPlaceKey, Variant)
) STRICT;
INSERT OR IGNORE INTO DocumentRenewalRules (ID, DocumentType, IssuingPlaceKey, Variant, ValidYears, RenewEarliestMonths, SuggestedLeadDays, CanRenewOnline, RenewalURL, SourceURL, CheckedAt, Notes) VALUES (1, 'Passport', 'country:US', 'Standard', 10, NULL, 56, 1, 'https://travel.state.gov/content/travel/en/passports/have-passport/renew.html', 'https://travel.state.gov/content/travel/en/passports/have-passport/renew.html', '2026-12-15', 'Adult passports (issued at 16 or older) are valid 10 years. Renew online (routine service) or by mail if issued within the last 15 years. No earliest renewal date is stated. SuggestedLeadDays = routine processing (up to 6 weeks) + mail to the State Department (up to 2 weeks), per travel.state.gov/content/travel/en/passports/how-apply/processing-times.html; it doesn''t include return mail.');
INSERT OR IGNORE INTO DocumentRenewalRules (ID, DocumentType, IssuingPlaceKey, Variant, ValidYears, RenewEarliestMonths, SuggestedLeadDays, CanRenewOnline, RenewalURL, SourceURL, CheckedAt, Notes) VALUES (2, 'Trusted Traveler', 'country:US', 'Global Entry', 5, 12, NULL, 1, 'https://ttp.dhs.gov', 'https://www.cbp.gov/travel/trusted-traveler-programs/frequently-asked-questions', '2026-12-15', 'Five-year membership (CBP). Renew on the Trusted Traveler Programs website. If you renew before it expires, benefits continue while the renewal is processed.');
INSERT OR IGNORE INTO DocumentRenewalRules (ID, DocumentType, IssuingPlaceKey, Variant, ValidYears, RenewEarliestMonths, SuggestedLeadDays, CanRenewOnline, RenewalURL, SourceURL, CheckedAt, Notes) VALUES (3, 'Trusted Traveler', 'country:US', 'NEXUS', 5, 12, NULL, 1, 'https://ttp.dhs.gov', 'https://www.cbp.gov/travel/trusted-traveler-programs/nexus/apply-renew', '2026-12-15', NULL);
INSERT OR IGNORE INTO DocumentRenewalRules (ID, DocumentType, IssuingPlaceKey, Variant, ValidYears, RenewEarliestMonths, SuggestedLeadDays, CanRenewOnline, RenewalURL, SourceURL, CheckedAt, Notes) VALUES (4, 'Trusted Traveler', 'country:US', 'SENTRI', 5, 12, NULL, 1, 'https://ttp.dhs.gov', 'https://www.cbp.gov/travel/trusted-traveler-programs/sentri/sentri-renewal', '2026-12-15', 'Early renewal doesn''t shorten membership: the new period starts the day after the old one ends (CBP).');
INSERT OR IGNORE INTO DocumentRenewalRules (ID, DocumentType, IssuingPlaceKey, Variant, ValidYears, RenewEarliestMonths, SuggestedLeadDays, CanRenewOnline, RenewalURL, SourceURL, CheckedAt, Notes) VALUES (5, 'Trusted Traveler', 'country:US', 'FAST', 5, 12, NULL, 1, 'https://ttp.dhs.gov', 'https://www.cbp.gov/travel/trusted-traveler-programs/fast/fast-driver-program/fast-renewal', '2026-12-15', 'For commercial truck drivers. Early renewal doesn''t shorten membership (CBP).');
INSERT OR IGNORE INTO DocumentRenewalRules (ID, DocumentType, IssuingPlaceKey, Variant, ValidYears, RenewEarliestMonths, SuggestedLeadDays, CanRenewOnline, RenewalURL, SourceURL, CheckedAt, Notes) VALUES (6, 'Trusted Traveler', 'country:US', 'TSA PreCheck', 5, 6, NULL, 1, 'https://www.tsa.gov/precheck/renew', 'https://tsa.gov/travel/frequently-asked-questions/how-do-i-renew-my-tsa-precheckr-membership', '2026-12-15', 'Renew online through an enrollment provider; the new period begins when the current one ends, so renewing early loses nothing (TSA). Global Entry, NEXUS and SENTRI include PreCheck.');
INSERT OR IGNORE INTO DocumentRenewalRules (ID, DocumentType, IssuingPlaceKey, Variant, ValidYears, RenewEarliestMonths, SuggestedLeadDays, CanRenewOnline, RenewalURL, SourceURL, CheckedAt, Notes) VALUES (7, 'Driver''s License', 'state:US-FL', 'Standard', 8, 18, NULL, 1, 'https://www.flhsmv.gov/ddl/replace.html', 'https://www.flhsmv.gov/ddl/replace.html', '2026-12-15', 'Class E. Valid 6 years at age 80 and over (flhsmv.gov). Online renewal (MyDMV Portal) is allowed every other renewal; the next one must be in an office.');
INSERT OR IGNORE INTO DocumentRenewalRules (ID, DocumentType, IssuingPlaceKey, Variant, ValidYears, RenewEarliestMonths, SuggestedLeadDays, CanRenewOnline, RenewalURL, SourceURL, CheckedAt, Notes) VALUES (8, 'State ID', 'state:US-FL', 'Standard', 8, 12, NULL, 1, 'https://www.flhsmv.gov/ddl/replace.html', 'https://www.flhsmv.gov/ddl/replace.html', '2026-12-15', 'ID cards issued after age 14. Online renewal (MyDMV Portal) is allowed every other renewal.');


-- Government-issued documents: IDs, licenses and permits, records (December 15; commons 1.17.0
-- PersonDocuments, docs/commons.md). Never a full number: the last four characters at most.
-- IssuingPlaceKey is a places-API key (state:US-FL, country:US), as Seymour names every place.
CREATE TABLE IF NOT EXISTS PersonDocuments (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE CASCADE, -- empty = you (one library belongs to one person)
  Category TEXT NOT NULL CHECK (Category IN ('ID', 'License or Permit', 'Record')),
  DocumentType TEXT NOT NULL,      -- commons' list: Passport, Driver's License, Fishing License, Birth Certificate...
  Name TEXT,
  IssuingPlaceKey TEXT,
  DocumentLastFour TEXT CHECK (DocumentLastFour IS NULL OR length(DocumentLastFour) <= 4),
  IssueDate TEXT CHECK (IssueDate IS NULL OR IssueDate GLOB '[0-9][0-9][0-9][0-9]*'),
  ExpirationDate TEXT CHECK (ExpirationDate IS NULL OR ExpirationDate GLOB '[0-9][0-9][0-9][0-9]*'),
  RenewalLeadDays INTEGER CHECK (RenewalLeadDays IS NULL OR RenewalLeadDays >= 0),
  RenewalURL TEXT,
  RenewalRuleID INTEGER REFERENCES DocumentRenewalRules (ID), -- the rule it was matched to (commons 1.18.1)
  KeptAt TEXT,                     -- where the paper is (StorageLocations isn't in Seymour)
  Status TEXT CHECK (Status IS NULL OR Status IN ('Active', 'Expired', 'Renewing', 'Lost', 'Replaced', 'Surrendered')),
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS PersonDocumentsExpiring ON PersonDocuments (ExpirationDate) WHERE TrashedAt IS NULL;

-- Lists (redesign, December 15): commons' Lists and ListItems. Any list you keep: a wishlist,
-- packing, picks, a checklist you reuse (copy it). Visibility stays Private: nothing is shared
-- from Seymour yet. An item is plain Text, or points at a row (EntityType + EntityKey, as
-- RecordLinks does) with Text as its label.
CREATE TABLE IF NOT EXISTS Lists (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  Description TEXT,
  ListType TEXT CHECK (ListType IS NULL OR ListType IN ('Favorites', 'Wishlist', 'Watchlist', 'Reading List', 'Checklist', 'Ranking', 'Other')),
  Visibility TEXT NOT NULL DEFAULT 'Private' CHECK (Visibility IN ('Private', 'Shared', 'Public')),
  IsOrdered INTEGER NOT NULL DEFAULT 0 CHECK (IsOrdered IN (0, 1)),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS ListItems (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PriceLevel TEXT CHECK (PriceLevel IS NULL OR PriceLevel IN ('Free', '$', '$$', '$$$')), -- spec column
  Source TEXT, -- spec column
  RowTab TEXT, -- spec column
  ListID INTEGER NOT NULL REFERENCES Lists (ID) ON DELETE CASCADE,
  EntityType TEXT,                 -- empty for a plain item
  EntityID INTEGER,                -- unused in Seymour: rows are matched by key across devices
  EntityKey TEXT,
  Text TEXT,
  SortOrder INTEGER,
  IsChecked INTEGER NOT NULL DEFAULT 0 CHECK (IsChecked IN (0, 1)),
  Notes TEXT,
  TrashedAt INTEGER,               -- commons' column; Seymour removes an item outright (Undo puts it back)
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (((EntityID IS NOT NULL) + (Text IS NOT NULL)) <= 1),
  CHECK (((EntityID IS NOT NULL) + (EntityKey IS NOT NULL)) <= 1)
) STRICT;
CREATE INDEX IF NOT EXISTS ListItemsByList ON ListItems (ListID, SortOrder);

-- Career and education (Résumé and Schools; modules redesign, December 15): commons 1.18.1
-- Organizations, PersonOrganizations, Skills, PersonSkills, Achievements, Certifications,
-- PersonCertifications and PersonEducation. PersonID empty = you, as in PersonDocuments.
-- Organizations and Skills you type get keys from their names ("org:<name>", "skill:<name>"),
-- so two devices adding the same one write the same row.
CREATE TABLE IF NOT EXISTS Organizations (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Phone TEXT, -- spec column
  Email TEXT, -- spec column
  AddressText TEXT, -- spec column
  AccountLastFour TEXT CHECK (AccountLastFour IS NULL OR length(AccountLastFour) <= 4), -- spec column
  CustomerSince INTEGER, -- spec column
  Notes TEXT, -- spec column
  EIN TEXT, -- spec column
  Cause TEXT CHECK (Cause IS NULL OR Cause IN ('Animals', 'Arts and culture', 'Children and youth', 'Civil rights', 'Disaster relief', 'Education', 'Environment', 'Food and hunger', 'Health', 'Housing', 'International', 'Medical research', 'Mental health', 'Seniors', 'Veterans', 'Other')), -- spec column
  WikidataID TEXT,
  IndustryID INTEGER REFERENCES Industries (ID) ON DELETE SET NULL, -- commons; a NAICS industry, made the first time it's picked
  ParentOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  YearFounded INTEGER,
  StockTicker TEXT,
  EmployeeCount INTEGER,
  EmployeeCountYear INTEGER,
  EmployeeCountRange TEXT CHECK (EmployeeCountRange IS NULL OR EmployeeCountRange IN ('1', '2-10', '11-50', '51-200', '201-500', '501-1000', '1001-5000', '5001-10000', '10001+')), -- commons 1.24.0: LinkedIn's size bands
  WikipediaSlug TEXT,
  WebsiteURL TEXT,
  CareersURL TEXT,
  SupportURL TEXT,
  LinkedInSlug TEXT,
  LogoImageURL TEXT,
  OrganizationType TEXT,             -- commons' kinds (no CHECK there): 'Company', 'Studio', 'Production Company', 'TV Network', 'Streaming Service', 'Record Label', 'Band', 'Publisher', 'Sports Team', 'Sports League', 'School', 'University', 'Government Agency', 'Nonprofit', 'Other'
  Slug TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (ParentOrganizationID IS NULL OR ParentOrganizationID <> ID)
) STRICT;
-- A job or role you held (the Experience tab); every job reads "Job title, Organization (Location)"
-- (Adam). Location, PlaceKey and WorkArrangement are commons 1.19.0; remote work keeps PlaceKey empty.
CREATE TABLE IF NOT EXISTS PersonOrganizations (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PlaceName TEXT, -- spec column
  JobTitleID TEXT, -- spec column
  MilitaryBranch TEXT CHECK (MilitaryBranch IS NULL OR MilitaryBranch IN ('Army', 'Navy', 'Air Force', 'Marine Corps', 'Coast Guard', 'Space Force', 'National Guard', 'Reserve')), -- spec column
  MilitaryCode TEXT, -- spec column
  HoursPerWeek INTEGER, -- spec column
  FederalSeries TEXT, -- spec column
  FederalGrade TEXT, -- spec column
  EndingPay REAL, -- spec column
  PayPeriod TEXT CHECK (PayPeriod IS NULL OR PayPeriod IN ('Hourly', 'Annual')), -- spec column
  MayContactSupervisor TEXT CHECK (MayContactSupervisor IS NULL OR MayContactSupervisor IN ('Yes', 'No', 'Ask me first')), -- spec column
  Department TEXT, -- spec column
  EmployeeIDLastFour TEXT CHECK (EmployeeIDLastFour IS NULL OR length(EmployeeIDLastFour) <= 4), -- spec column
  HRPhone TEXT, -- spec column
  PersonID INTEGER REFERENCES People (ID) ON DELETE CASCADE,
  OrganizationID INTEGER NOT NULL REFERENCES Organizations (ID) ON DELETE CASCADE,
  JobTitle TEXT,
  EmploymentType TEXT CHECK (EmploymentType IS NULL OR EmploymentType IN ('Full-time', 'Part-time', 'Contract', 'Internship', 'Freelance', 'Volunteer')),
  Description TEXT,
  StartDate TEXT CHECK (StartDate IS NULL OR StartDate GLOB '[0-9][0-9][0-9][0-9]*'),
  EndDate TEXT CHECK (EndDate IS NULL OR EndDate GLOB '[0-9][0-9][0-9][0-9]*'),
  Location TEXT,                   -- as you'd write it on a résumé: Tampa, FL or Remote
  PlaceKey TEXT,                   -- the same place as a data.adamdemont.com key, when picked; empty for remote work
  WorkArrangement TEXT CHECK (WorkArrangement IS NULL OR WorkArrangement IN ('On-site', 'Hybrid', 'Remote')),
  SupervisorPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL, -- commons 1.24.0 (ON DELETE SET NULL is Seymour's)
  ReasonForLeaving TEXT CHECK (ReasonForLeaving IS NULL OR length(ReasonForLeaving) <= 300), -- commons 1.24.0: asked on job applications
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (SupervisorPersonID IS NULL OR SupervisorPersonID <> PersonID)
) STRICT;
CREATE TABLE IF NOT EXISTS Skills (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  ParentID INTEGER REFERENCES Skills (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  SkillType TEXT CHECK (SkillType IS NULL OR SkillType IN ('Hard', 'Soft')),
  Description TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS PersonSkills (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- "<skill key>": one row per skill
  LastUsedYear INTEGER, -- spec column
  PersonID INTEGER REFERENCES People (ID) ON DELETE CASCADE,
  SkillID INTEGER NOT NULL REFERENCES Skills (ID) ON DELETE CASCADE,
  Proficiency TEXT CHECK (Proficiency IS NULL OR Proficiency IN ('Beginner', 'Intermediate', 'Advanced', 'Expert')),
  YearsOfExperience REAL CHECK (YearsOfExperience IS NULL OR YearsOfExperience >= 0),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UNIQUE (PersonID, SkillID)
) STRICT;
CREATE TABLE IF NOT EXISTS PersonEducation (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  GradeLevel TEXT, -- spec column
  SupportPlan TEXT CHECK (SupportPlan IS NULL OR SupportPlan IN ('None', 'IEP', '504 plan')), -- spec column
  TeacherPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL, -- spec column
  SchoolYear TEXT, -- spec column
  Activity TEXT, -- spec column
  Schedule TEXT, -- spec column
  Cost REAL, -- spec column
  RowTab TEXT, -- spec column
  PersonID INTEGER REFERENCES People (ID) ON DELETE CASCADE,
  OrganizationID INTEGER NOT NULL REFERENCES Organizations (ID) ON DELETE CASCADE,
  Credential TEXT NOT NULL CHECK (Credential IN ('High School Diploma', 'Associate', 'Bachelor''s', 'Master''s', 'Doctorate', 'Certificate', 'Other')),
  StartDate TEXT CHECK (StartDate IS NULL OR StartDate GLOB '[0-9][0-9][0-9][0-9]*'),
  EndDate TEXT CHECK (EndDate IS NULL OR EndDate GLOB '[0-9][0-9][0-9][0-9]*'),
  ExpectedEndDate TEXT CHECK (ExpectedEndDate IS NULL OR ExpectedEndDate GLOB '[0-9][0-9][0-9][0-9]*'),
  GPA REAL,
  GPAScale REAL,
  Honors TEXT,
  Description TEXT,
  Location TEXT,                   -- as on PersonOrganizations (commons 1.19.0)
  PlaceKey TEXT,
  WorkArrangement TEXT CHECK (WorkArrangement IS NULL OR WorkArrangement IN ('On-site', 'Hybrid', 'Remote')),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (GPA IS NULL OR GPAScale IS NOT NULL)
) STRICT;
CREATE TABLE IF NOT EXISTS Achievements (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  RowTab TEXT, -- spec column
  PersonID INTEGER REFERENCES People (ID) ON DELETE CASCADE,
  PersonOrganizationID INTEGER REFERENCES PersonOrganizations (ID) ON DELETE SET NULL,
  PersonEducationID INTEGER REFERENCES PersonEducation (ID) ON DELETE SET NULL,
  AchievementType TEXT NOT NULL CHECK (AchievementType IN ('Accomplishment', 'Award', 'Project', 'Publication', 'Patent')),
  Name TEXT NOT NULL,
  Description TEXT,
  AchievedDate TEXT CHECK (AchievedDate IS NULL OR AchievedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  URL TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS Certifications (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  IssuingOrganizationID INTEGER NOT NULL REFERENCES Organizations (ID) ON DELETE CASCADE,
  Name TEXT NOT NULL,
  Description TEXT,
  ValidityMonths INTEGER,
  CertificationURL TEXT,
  Abbreviation TEXT,
  Level TEXT CHECK (Level IS NULL OR Level IN ('Foundational', 'Associate', 'Professional', 'Expert')),
  Status TEXT NOT NULL DEFAULT 'Active' CHECK (Status IN ('Active', 'Retiring', 'Retired')),
  RetiresOn TEXT CHECK (RetiresOn IS NULL OR RetiresOn GLOB '[0-9][0-9][0-9][0-9]*'),
  ReplacedByCertificationID INTEGER REFERENCES Certifications (ID) ON DELETE SET NULL,
  IsVendorNeutral INTEGER CHECK (IsVendorNeutral IN (0, 1)),
  ExamCount INTEGER,
  Cost REAL,
  CurrencyCode TEXT,
  RenewalPolicy TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UNIQUE (IssuingOrganizationID, Name),
  CHECK (ReplacedByCertificationID IS NULL OR ReplacedByCertificationID <> ID)
) STRICT;
-- A certification you earned or are working on. A renewal is a new row (commons).
CREATE TABLE IF NOT EXISTS PersonCertifications (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  JurisdictionPlaceKey TEXT, -- spec column
  JurisdictionName TEXT, -- spec column
  CEHoursRequired REAL, -- spec column
  RenewalFee REAL, -- spec column
  RowTab TEXT, -- spec column
  PersonID INTEGER REFERENCES People (ID) ON DELETE CASCADE,
  CertificationID INTEGER NOT NULL REFERENCES Certifications (ID) ON DELETE CASCADE,
  Status TEXT NOT NULL DEFAULT 'In Progress' CHECK (Status IN ('In Progress', 'Earned', 'Expired')),
  CredentialID TEXT,
  IssueDate TEXT CHECK (IssueDate IS NULL OR IssueDate GLOB '[0-9][0-9][0-9][0-9]*'),
  ExpirationDate TEXT CHECK (ExpirationDate IS NULL OR ExpirationDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CredentialURL TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- Career, deeper (December 16; commons 1.23.0, Adam's career workbook): interviews and who was
-- in them, a question bank you practice from (AskedBy, commons 1.24.0: questions they ask you,
-- or yours to ask them), the questions an interview asked, your work references and which
-- applications you gave them to, résumé versions and what each includes, cover letters, and
-- people's emails and phones. PersonID empty = you, as everywhere in Seymour. NAICS industries
-- (a commons standard list) are rows made the first time one is picked, keyed industry:<code>.
CREATE TABLE IF NOT EXISTS Industries (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- industry:<NAICS code>
  ParentID INTEGER REFERENCES Industries (ID) ON DELETE SET NULL,
  Code TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  WikipediaSlug TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS Interviews (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  JobApplicationID INTEGER NOT NULL REFERENCES JobApplications (ID) ON DELETE CASCADE,
  InterviewType TEXT CHECK (InterviewType IS NULL OR InterviewType IN ('Phone Screen', 'Video', 'On-site', 'Technical', 'Panel', 'Final')),
  Status TEXT NOT NULL DEFAULT 'Scheduled' CHECK (Status IN ('Scheduled', 'Completed', 'Cancelled', 'Rescheduled')),
  ScheduledAt INTEGER NOT NULL,
  DurationMinutes INTEGER CHECK (DurationMinutes IS NULL OR DurationMinutes BETWEEN 1 AND 1440),
  MeetingURL TEXT,
  ThankYouSentAt INTEGER,
  SelfRating INTEGER CHECK (SelfRating IS NULL OR SelfRating BETWEEN 1 AND 5),
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS InterviewsByApplication ON Interviews (JobApplicationID, ScheduledAt);
CREATE TABLE IF NOT EXISTS InterviewParticipants (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- "<interview key>><person key>"
  InterviewID INTEGER NOT NULL REFERENCES Interviews (ID) ON DELETE CASCADE,
  PersonID INTEGER NOT NULL REFERENCES People (ID) ON DELETE CASCADE,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS InterviewParticipantsByInterview ON InterviewParticipants (InterviewID);
CREATE TABLE IF NOT EXISTS InterviewQuestions (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE CASCADE,
  QuestionType TEXT CHECK (QuestionType IS NULL OR QuestionType IN ('General', 'Behavioral', 'Situational', 'Technical', 'Company-specific')),
  AskedBy TEXT NOT NULL DEFAULT 'Interviewer' CHECK (AskedBy IN ('Interviewer', 'Me')), -- commons 1.24.0 (the CHECK is Seymour's)
  Question TEXT NOT NULL,
  PreparedAnswer TEXT,
  SkillID INTEGER REFERENCES Skills (ID) ON DELETE SET NULL,
  OrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS InterviewQuestionsAsked (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- "<interview key>><question key>"
  InterviewID INTEGER NOT NULL REFERENCES Interviews (ID) ON DELETE CASCADE,
  InterviewQuestionID INTEGER NOT NULL REFERENCES InterviewQuestions (ID) ON DELETE CASCADE,
  AnswerRating INTEGER CHECK (AnswerRating IS NULL OR AnswerRating BETWEEN 1 AND 5),
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS InterviewQuestionsAskedByInterview ON InterviewQuestionsAsked (InterviewID);
CREATE TABLE IF NOT EXISTS WorkReferences (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- "reference:<person key>": one row per person
  PersonID INTEGER REFERENCES People (ID) ON DELETE CASCADE,
  ReferencePersonID INTEGER NOT NULL REFERENCES People (ID) ON DELETE CASCADE,
  PersonOrganizationID INTEGER REFERENCES PersonOrganizations (ID) ON DELETE SET NULL, -- the job you worked together
  Relationship TEXT CHECK (Relationship IS NULL OR Relationship IN ('Manager', 'Coworker', 'Direct Report', 'Client', 'Professor', 'Other')),
  PermissionDate TEXT CHECK (PermissionDate IS NULL OR PermissionDate GLOB '[0-9][0-9][0-9][0-9]*'),
  IsActive INTEGER NOT NULL DEFAULT 1 CHECK (IsActive IN (0, 1)),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS ApplicationReferences (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- "<application key>><reference key>"
  JobApplicationID INTEGER NOT NULL REFERENCES JobApplications (ID) ON DELETE CASCADE,
  WorkReferenceID INTEGER NOT NULL REFERENCES WorkReferences (ID) ON DELETE CASCADE,
  ContactedDate TEXT CHECK (ContactedDate IS NULL OR ContactedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS ApplicationReferencesByApplication ON ApplicationReferences (JobApplicationID);
CREATE TABLE IF NOT EXISTS PersonEmails (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- "<person key>>email"
  PersonID INTEGER NOT NULL REFERENCES People (ID) ON DELETE CASCADE,
  Email TEXT NOT NULL,             -- lowercase
  EmailType TEXT NOT NULL CHECK (EmailType IN ('Personal', 'Work', 'Other')),
  IsPrimary INTEGER NOT NULL DEFAULT 0 CHECK (IsPrimary IN (0, 1)),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS PersonEmailsByPerson ON PersonEmails (PersonID);
CREATE TABLE IF NOT EXISTS PersonPhones (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- "<person key>>phone"
  PersonID INTEGER NOT NULL REFERENCES People (ID) ON DELETE CASCADE,
  Phone TEXT NOT NULL,
  PhoneType TEXT NOT NULL CHECK (PhoneType IN ('Mobile', 'Home', 'Work', 'Other')),
  IsPrimary INTEGER NOT NULL DEFAULT 0 CHECK (IsPrimary IN (0, 1)),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS PersonPhonesByPerson ON PersonPhones (PersonID);
-- A résumé version (Adam keeps five, one per kind of job): its name, summary and which of your
-- entries it includes (ResumeItems, each with its own wording if you want it changed).
CREATE TABLE IF NOT EXISTS Resumes (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  TargetJobTitle TEXT, -- spec column
  Format TEXT CHECK (Format IS NULL OR Format IN ('Chronological', 'Hybrid', 'Federal', 'Academic CV')), -- spec column
  UpdatedDate TEXT CHECK (UpdatedDate IS NULL OR UpdatedDate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  PersonID INTEGER REFERENCES People (ID) ON DELETE CASCADE,
  Name TEXT NOT NULL,
  Summary TEXT,
  PersonEmailID INTEGER REFERENCES PersonEmails (ID) ON DELETE SET NULL,
  PersonPhoneID INTEGER REFERENCES PersonPhones (ID) ON DELETE SET NULL,
  IsDefault INTEGER NOT NULL DEFAULT 0 CHECK (IsDefault IN (0, 1)),
  FileURL TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS ResumeItems (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- "<résumé key>><entry key>"
  ResumeID INTEGER NOT NULL REFERENCES Resumes (ID) ON DELETE CASCADE,
  PersonOrganizationID INTEGER REFERENCES PersonOrganizations (ID) ON DELETE CASCADE,
  PersonEducationID INTEGER REFERENCES PersonEducation (ID) ON DELETE CASCADE,
  PersonCertificationID INTEGER REFERENCES PersonCertifications (ID) ON DELETE CASCADE,
  PersonSkillID INTEGER REFERENCES PersonSkills (ID) ON DELETE CASCADE,
  AchievementID INTEGER REFERENCES Achievements (ID) ON DELETE CASCADE,
  SortOrder INTEGER NOT NULL DEFAULT 0,
  CustomText TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (((PersonOrganizationID IS NOT NULL) + (PersonEducationID IS NOT NULL) + (PersonCertificationID IS NOT NULL) + (PersonSkillID IS NOT NULL) + (AchievementID IS NOT NULL)) = 1)
) STRICT;
CREATE INDEX IF NOT EXISTS ResumeItemsByResume ON ResumeItems (ResumeID);
CREATE TABLE IF NOT EXISTS CoverLetters (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  OrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL, -- spec column
  JobTitle TEXT, -- spec column
  Tone TEXT CHECK (Tone IS NULL OR Tone IN ('Formal', 'Warm', 'Brief')), -- spec column
  SentDate TEXT CHECK (SentDate IS NULL OR SentDate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  PersonID INTEGER REFERENCES People (ID) ON DELETE CASCADE,
  Name TEXT NOT NULL,
  Content TEXT,                    -- may hold {Organization}, {Job title}, {Hiring manager}, {Today}, {My name}
  FileURL TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- Courses (Education; modules redesign, December 15): commons 1.18.1 Courses and PersonCourses.
-- A course belongs to the school or platform that offers it (Organizations), keyed by both
-- names. ProgressPercent and NextStep are commons 1.20.0's.
CREATE TABLE IF NOT EXISTS Courses (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  OrganizationID INTEGER NOT NULL REFERENCES Organizations (ID) ON DELETE CASCADE,
  Name TEXT NOT NULL,
  Description TEXT,
  SubjectID INTEGER REFERENCES Subjects (ID) ON DELETE SET NULL, -- commons 1.24.0; a CIP field of study
  Level TEXT CHECK (Level IS NULL OR Level IN ('Beginner', 'Intermediate', 'Advanced')),
  DurationHours REAL,
  Cost REAL,
  CurrencyCode TEXT,
  CourseURL TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS PersonCourses (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE CASCADE,
  CourseID INTEGER NOT NULL REFERENCES Courses (ID) ON DELETE CASCADE,
  Status TEXT NOT NULL DEFAULT 'Planned' CHECK (Status IN ('Planned', 'In Progress', 'Completed', 'Dropped')),
  StartDate TEXT CHECK (StartDate IS NULL OR StartDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CompletedDate TEXT CHECK (CompletedDate IS NULL OR CompletedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CertificateURL TEXT,
  ProgressPercent INTEGER CHECK (ProgressPercent IS NULL OR ProgressPercent BETWEEN 0 AND 100),
  NextStep TEXT,                   -- what's next: "Module 3: Load balancers"
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- Education, deeper (December 16; commons 1.24.0): fields of study, a school's majors and
-- minors, and certification exams. Subjects is commons' CIP 2020 standard list; a subject's row
-- is made the first time it's picked, keyed subject:<CIP code> (app/subjects.js). A major or
-- minor is keyed "<school entry key>><subject key>>Major". An exam is keyed exam:<org>:<name>
-- (or exam:<code> when it has one); a sitting of it (a retake is a new row) has its own key.
CREATE TABLE IF NOT EXISTS Subjects (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- subject:<CIP code>
  ParentID INTEGER REFERENCES Subjects (ID) ON DELETE SET NULL,
  Code TEXT UNIQUE,
  Name TEXT NOT NULL,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS PersonEducationSubjects (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonEducationID INTEGER NOT NULL REFERENCES PersonEducation (ID) ON DELETE CASCADE,
  SubjectID INTEGER NOT NULL REFERENCES Subjects (ID) ON DELETE CASCADE,
  SubjectType TEXT NOT NULL CHECK (SubjectType IN ('Major', 'Minor', 'Concentration')),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UNIQUE (PersonEducationID, SubjectID, SubjectType)
) STRICT;
CREATE INDEX IF NOT EXISTS PersonEducationSubjectsBySchool ON PersonEducationSubjects (PersonEducationID);
CREATE TABLE IF NOT EXISTS Exams (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  OrganizationID INTEGER NOT NULL REFERENCES Organizations (ID) ON DELETE CASCADE,
  CertificationID INTEGER REFERENCES Certifications (ID) ON DELETE SET NULL,
  Code TEXT,
  Name TEXT NOT NULL,
  MaxScore REAL CHECK (MaxScore IS NULL OR MaxScore > 0),
  PassingScore REAL CHECK (PassingScore IS NULL OR PassingScore >= 0),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UNIQUE (OrganizationID, Name),
  CHECK (PassingScore IS NULL OR MaxScore IS NULL OR PassingScore <= MaxScore)
) STRICT;
CREATE TABLE IF NOT EXISTS PersonExams (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE CASCADE,
  ExamID INTEGER NOT NULL REFERENCES Exams (ID) ON DELETE CASCADE,
  -- commons' Cancelled (its API's spelling), shown as Canceled
  Status TEXT NOT NULL DEFAULT 'Scheduled' CHECK (Status IN ('Scheduled', 'Passed', 'Failed', 'Cancelled')),
  ScheduledAt INTEGER,
  Score REAL CHECK (Score IS NULL OR Score >= 0),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- Contacts (Personal; modules redesign, December 15): commons 1.18.1 Contacts and Interactions.
-- A contact is a People row you keep in touch with; its key is "contact:<person key>", one
-- per person. ReachOutEveryDays (commons 1.20.0) is how often you'd like to be in touch.
-- An interaction's PersonID empty = you.
-- Mentor and Recruiter are Seymour's own Relationship options (Network, Round 2, December 16;
-- asked of commons): the people of Career's Network module.
CREATE TABLE IF NOT EXISTS Contacts (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Circles TEXT CHECK (Circles IS NULL OR Circles IN ('Closest', 'Close friends', 'Friends', 'Acquaintances')), -- spec column
  WhatsNew TEXT, -- spec column
  HowWeMet TEXT, -- spec column
  Birthday TEXT CHECK (Birthday IS NULL OR Birthday GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  Interests TEXT, -- spec column
  PersonID INTEGER NOT NULL REFERENCES People (ID) ON DELETE CASCADE,
  Relationship TEXT NOT NULL CHECK (Relationship IN ('Friend', 'Family', 'Coworker', 'Client', 'Mentor', 'Recruiter', 'Other')),
  ReachOutEveryDays INTEGER CHECK (ReachOutEveryDays IS NULL OR ReachOutEveryDays BETWEEN 1 AND 3650),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS Interactions (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE CASCADE,
  ContactPersonID INTEGER NOT NULL REFERENCES People (ID) ON DELETE CASCADE,
  OrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  JobApplicationID INTEGER REFERENCES JobApplications (ID) ON DELETE SET NULL,
  InteractionType TEXT CHECK (InteractionType IS NULL OR InteractionType IN ('Call', 'Email', 'Message', 'Meeting', 'Coffee', 'Event', 'Other')),
  InteractionDate TEXT NOT NULL CHECK (InteractionDate GLOB '[0-9][0-9][0-9][0-9]*'),
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (PersonID IS NULL OR PersonID <> ContactPersonID)
) STRICT;
CREATE INDEX IF NOT EXISTS InteractionsByContact ON Interactions (ContactPersonID, InteractionDate) WHERE TrashedAt IS NULL;

-- Bills (Finances; modules redesign, December 15): commons 1.20.0 RecurringTransactions, the
-- bills and subscriptions you pay, added by hand (no bank login). Amount is signed as commons
-- has it: money out is negative. RecurringType, Notes, NewAmount/NewAmountDate (a price change
-- you were told about, set together) and Semiannually are commons 1.21.0. Marking one paid moves
-- NextDueDate on; the first payment on or after NewAmountDate takes the new amount.
CREATE TABLE IF NOT EXISTS RecurringTransactions (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PayeeName TEXT NOT NULL,
  PayeeOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  PayeePersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  PersonOrganizationID INTEGER REFERENCES PersonOrganizations (ID) ON DELETE SET NULL,
  CategoryID INTEGER REFERENCES Categories (ID) ON DELETE SET NULL,
  Amount REAL NOT NULL,
  IsVariableAmount INTEGER NOT NULL DEFAULT 0 CHECK (IsVariableAmount IN (0, 1)),
  Frequency TEXT NOT NULL CHECK (Frequency IN ('Weekly', 'Biweekly', 'Monthly', 'Quarterly', 'Semiannually', 'Annually')),
  NextDueDate TEXT NOT NULL CHECK (NextDueDate GLOB '[0-9][0-9][0-9][0-9]*'),
  EndDate TEXT CHECK (EndDate IS NULL OR EndDate GLOB '[0-9][0-9][0-9][0-9]*'),
  IsAutoPay INTEGER NOT NULL DEFAULT 0 CHECK (IsAutoPay IN (0, 1)),
  IsActive INTEGER NOT NULL DEFAULT 1 CHECK (IsActive IN (0, 1)),
  RecurringType TEXT NOT NULL DEFAULT 'Bill' CHECK (RecurringType IN ('Bill', 'Subscription', 'Paycheck')),
  Notes TEXT,
  NewAmount REAL,
  NewAmountDate TEXT CHECK (NewAmountDate IS NULL OR NewAmountDate GLOB '[0-9][0-9][0-9][0-9]*'),
  AccountID INTEGER REFERENCES Accounts (ID) ON DELETE SET NULL,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (((PayeeOrganizationID IS NOT NULL) + (PayeePersonID IS NOT NULL)) <= 1),
  CHECK ((NewAmount IS NULL) = (NewAmountDate IS NULL))
) STRICT;

-- Vehicles (Travel; modules redesign, December 15): commons 1.20.0 VehicleMakes, VehicleModels,
-- Vehicles, OdometerReadings, ServiceRecords, ServiceReminders, FuelLogs and VehicleRegistrations.
-- Makes and models are keyed by name ("make:<name>", "model:<make>:<name>"), so the same model
-- named on two devices is one row. A vehicle's mileage is the highest odometer it has from a
-- reading, a service or a fill-up; a reminder's next time is worked out from when it was last done.
CREATE TABLE IF NOT EXISTS VehicleMakes (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  OrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS VehicleModels (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  VehicleMakeID INTEGER NOT NULL REFERENCES VehicleMakes (ID) ON DELETE CASCADE,
  Name TEXT NOT NULL,
  VehicleType TEXT NOT NULL CHECK (VehicleType IN ('Car', 'SUV', 'Truck', 'Van', 'Motorcycle', 'RV', 'Boat', 'Trailer', 'ATV', 'Other')),
  FirstYear INTEGER,
  LastYear INTEGER,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS Vehicles (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  VehicleModelID INTEGER REFERENCES VehicleModels (ID) ON DELETE SET NULL,
  ModelYear INTEGER CHECK (ModelYear IS NULL OR ModelYear BETWEEN 1885 AND 2100),
  Trim TEXT,
  Nickname TEXT,
  VIN TEXT,
  Color TEXT,
  LicensePlate TEXT,
  FuelType TEXT CHECK (FuelType IS NULL OR FuelType IN ('Gasoline', 'Diesel', 'Hybrid', 'Plug-in Hybrid', 'Electric', 'Hydrogen', 'Other')),
  PurchaseDate TEXT CHECK (PurchaseDate IS NULL OR PurchaseDate GLOB '[0-9][0-9][0-9][0-9]*'),
  PurchaseMileage INTEGER CHECK (PurchaseMileage IS NULL OR PurchaseMileage >= 0),
  Status TEXT NOT NULL DEFAULT 'Active' CHECK (Status IN ('Active', 'Sold', 'Totaled', 'Stored')),
  AssetID INTEGER REFERENCES Assets (ID) ON DELETE SET NULL, -- its place in net worth and insurance
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS OdometerReadings (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  VehicleID INTEGER NOT NULL REFERENCES Vehicles (ID) ON DELETE CASCADE,
  ReadingDate TEXT NOT NULL CHECK (ReadingDate GLOB '[0-9][0-9][0-9][0-9]*'),
  Odometer INTEGER NOT NULL CHECK (Odometer >= 0),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS ServiceRecords (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  VehicleID INTEGER NOT NULL REFERENCES Vehicles (ID) ON DELETE CASCADE,
  ServiceDate TEXT NOT NULL CHECK (ServiceDate GLOB '[0-9][0-9][0-9][0-9]*'),
  Odometer INTEGER CHECK (Odometer IS NULL OR Odometer >= 0),
  ServiceType TEXT NOT NULL CHECK (ServiceType IN ('Oil Change', 'Tire Rotation', 'Tires', 'Brakes', 'Battery', 'Inspection', 'Alignment', 'Fluids', 'Filter', 'Repair', 'Recall Repair', 'Detailing', 'Other')),
  Description TEXT,
  Cost REAL CHECK (Cost IS NULL OR Cost >= 0),
  CurrencyCode TEXT,
  NextDueMileage INTEGER,
  NextDueDate TEXT CHECK (NextDueDate IS NULL OR NextDueDate GLOB '[0-9][0-9][0-9][0-9]*'),
  ReceiptURL TEXT,
  TransactionID INTEGER REFERENCES Transactions (ID) ON DELETE SET NULL,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS ServiceReminders (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  VehicleID INTEGER NOT NULL REFERENCES Vehicles (ID) ON DELETE CASCADE,
  ServiceType TEXT NOT NULL,
  IntervalMiles INTEGER CHECK (IntervalMiles IS NULL OR IntervalMiles > 0),
  IntervalMonths INTEGER CHECK (IntervalMonths IS NULL OR IntervalMonths > 0),
  LastDoneDate TEXT CHECK (LastDoneDate IS NULL OR LastDoneDate GLOB '[0-9][0-9][0-9][0-9]*'),
  LastDoneOdometer INTEGER,
  IsActive INTEGER NOT NULL DEFAULT 1 CHECK (IsActive IN (0, 1)),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS FuelLogs (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  VehicleID INTEGER NOT NULL REFERENCES Vehicles (ID) ON DELETE CASCADE,
  FilledAt INTEGER NOT NULL,
  Odometer INTEGER CHECK (Odometer IS NULL OR Odometer >= 0),
  Gallons REAL CHECK (Gallons IS NULL OR Gallons > 0),
  EnergyKWh REAL CHECK (EnergyKWh IS NULL OR EnergyKWh > 0),
  PricePerUnit REAL,
  TotalCost REAL CHECK (TotalCost IS NULL OR TotalCost >= 0),
  IsFullTank INTEGER NOT NULL DEFAULT 1 CHECK (IsFullTank IN (0, 1)),
  TransactionID INTEGER REFERENCES Transactions (ID) ON DELETE SET NULL,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS VehicleRegistrations (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  VehicleID INTEGER NOT NULL REFERENCES Vehicles (ID) ON DELETE CASCADE,
  RegistrationType TEXT NOT NULL DEFAULT 'Registration' CHECK (RegistrationType IN ('Registration', 'Inspection', 'Emissions', 'Permit', 'Title')),
  IssueDate TEXT CHECK (IssueDate IS NULL OR IssueDate GLOB '[0-9][0-9][0-9][0-9]*'),
  ExpirationDate TEXT CHECK (ExpirationDate IS NULL OR ExpirationDate GLOB '[0-9][0-9][0-9][0-9]*'),
  Cost REAL CHECK (Cost IS NULL OR Cost >= 0),
  DocumentURL TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS OdometerByVehicle ON OdometerReadings (VehicleID, Odometer);
CREATE INDEX IF NOT EXISTS ServiceByVehicle ON ServiceRecords (VehicleID, ServiceDate);
CREATE INDEX IF NOT EXISTS FuelByVehicle ON FuelLogs (VehicleID, FilledAt);

-- Maintenance (Home; modules redesign, December 15): commons 1.21.0 Homes, Appliances,
-- MaintenanceSchedules and MaintenanceLogs (PlaceKey, DueMonth and DueDay from 1.22.0). A job's
-- NextDueDate is set when you do it (done date + IntervalDays, or the next DueMonth/DueDay) or when
-- you pick one; empty means not started. A pro is an Organization.
CREATE TABLE IF NOT EXISTS Homes (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PlaceName TEXT, -- spec column
  LandlordPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL, -- spec column
  PurchasePrice REAL, -- spec column
  ParcelNumber TEXT, -- spec column
  Name TEXT NOT NULL,
  HomeType TEXT CHECK (HomeType IS NULL OR HomeType IN ('House', 'Apartment', 'Condo', 'Townhouse', 'Mobile Home', 'Other')),
  Ownership TEXT CHECK (Ownership IS NULL OR Ownership IN ('Own', 'Rent', 'Other')),
  YearBuilt INTEGER CHECK (YearBuilt IS NULL OR YearBuilt BETWEEN 1600 AND 2100),
  SquareFeet INTEGER CHECK (SquareFeet IS NULL OR SquareFeet > 0),
  Bedrooms REAL,
  Bathrooms REAL,
  MoveInDate TEXT CHECK (MoveInDate IS NULL OR MoveInDate GLOB '[0-9][0-9][0-9][0-9]*'),
  MoveOutDate TEXT CHECK (MoveOutDate IS NULL OR MoveOutDate GLOB '[0-9][0-9][0-9][0-9]*'),
  PlaceKey TEXT,                   -- commons 1.22.0: the town or county as a places key, never the street address
  AssetID INTEGER REFERENCES Assets (ID) ON DELETE SET NULL,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS Appliances (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  SerialLastFour TEXT CHECK (SerialLastFour IS NULL OR length(SerialLastFour) <= 4), -- spec column
  RoomID INTEGER REFERENCES Rooms (ID) ON DELETE SET NULL, -- spec column
  PurchasePrice REAL, -- spec column
  WarrantyEndDate TEXT CHECK (WarrantyEndDate IS NULL OR WarrantyEndDate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  ExpectedLifeYears INTEGER, -- spec column
  HomeID INTEGER NOT NULL REFERENCES Homes (ID) ON DELETE CASCADE,
  ApplianceType TEXT NOT NULL CHECK (ApplianceType IN ('Refrigerator', 'Dishwasher', 'Washer', 'Dryer', 'Oven', 'Microwave', 'HVAC', 'Furnace', 'Water Heater', 'Water Softener', 'Garage Door Opener', 'Generator', 'Pool Equipment', 'Other')),
  BrandID INTEGER REFERENCES Brands (ID),          -- commons 1.22.1 link (Recalls, December 16): who made it, so it can be checked for recalls
  BelongingID INTEGER REFERENCES Belongings (ID),  -- commons 1.22.1 link; unused so far
  ModelNumber TEXT,
  SerialNumber TEXT,
  InstalledDate TEXT CHECK (InstalledDate IS NULL OR InstalledDate GLOB '[0-9][0-9][0-9][0-9]*'),
  ManualURL TEXT,
  FilterSize TEXT,
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS MaintenanceSchedules (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Season TEXT CHECK (Season IS NULL OR Season IN ('Spring', 'Summer', 'Fall', 'Winter', 'Any')), -- spec column
  DoneBy TEXT CHECK (DoneBy IS NULL OR DoneBy IN ('Me', 'Someone in the house', 'A pro')), -- spec column
  EstimatedCost REAL, -- spec column
  HomeID INTEGER NOT NULL REFERENCES Homes (ID) ON DELETE CASCADE,
  ApplianceID INTEGER REFERENCES Appliances (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  IntervalDays INTEGER NOT NULL CHECK (IntervalDays BETWEEN 1 AND 3650),
  LastDoneDate TEXT CHECK (LastDoneDate IS NULL OR LastDoneDate GLOB '[0-9][0-9][0-9][0-9]*'),
  NextDueDate TEXT CHECK (NextDueDate IS NULL OR NextDueDate GLOB '[0-9][0-9][0-9][0-9]*'),
  Instructions TEXT,
  IsActive INTEGER NOT NULL DEFAULT 1 CHECK (IsActive IN (0, 1)),
  DueMonth INTEGER CHECK (DueMonth IS NULL OR DueMonth BETWEEN 1 AND 12), -- commons 1.22.0: pinned to a time of year
  DueDay INTEGER CHECK (DueDay IS NULL OR DueDay BETWEEN 1 AND 31),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (DueDay IS NULL OR DueMonth IS NOT NULL)
) STRICT;
CREATE TABLE IF NOT EXISTS MaintenanceLogs (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Kind TEXT CHECK (Kind IS NULL OR Kind IN ('Routine', 'Repair', 'Replacement', 'Inspection', 'Cleaning', 'Upgrade')), -- spec column
  WarrantyUntil TEXT CHECK (WarrantyUntil IS NULL OR WarrantyUntil GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  ReceiptURL TEXT, -- spec column
  HomeID INTEGER NOT NULL REFERENCES Homes (ID) ON DELETE CASCADE,
  ApplianceID INTEGER REFERENCES Appliances (ID) ON DELETE SET NULL,
  MaintenanceScheduleID INTEGER REFERENCES MaintenanceSchedules (ID) ON DELETE SET NULL,
  Description TEXT NOT NULL,
  DoneDate TEXT NOT NULL CHECK (DoneDate GLOB '[0-9][0-9][0-9][0-9]*'),
  ProviderOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  Cost REAL CHECK (Cost IS NULL OR Cost >= 0),
  CurrencyCode TEXT,
  Notes TEXT,
  TransactionID INTEGER REFERENCES Transactions (ID) ON DELETE SET NULL,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS MaintenanceLogsByDate ON MaintenanceLogs (DoneDate);

-------------------------------------------------------------------------------- Watchlist (commons 1.22.1)

-- Watchlist (Entertainment; modules redesign, December 15): movies and television on commons'
-- Works tables. Television comes from TVmaze and movies from Wikidata, through the relay
-- (relay/src/titles.js); Adam chose no TMDB. A work's Key is its source and id, so the same show
-- added on two devices is one row: tvmaze:<show>, tvmaze-season:<show>:<n>, tvmaze-ep:<episode>,
-- wikidata:<Q id>. Seasons and episodes are kept only as far as you've watched (a show's whole
-- episode list stays in WorkCache on each device); WorkParts tie series to season to episode,
-- with Position the season's or episode's number. PersonWorks is what you're watching: Status
-- (Want To, In Progress, On Hold, Completed, Dropped), Rating 1-10 (shown as five stars), and
-- for a show ProgressWorkID, the last episode you watched. PersonID empty means you. Where you
-- watch it is a WorkAvailability row you note yourself (a service, as an Organization).
-- A movie's release dates are WorkReleases from Wikidata (Source, SourceURL), by country when
-- Wikidata says; IsPrimary marks the one shown. Detail tables share their work's Key.
CREATE TABLE IF NOT EXISTS Works (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  CreativeStatus TEXT CHECK (CreativeStatus IS NULL OR CreativeStatus IN ('Idea', 'Drafting', 'Revising', 'Finished', 'Published')), -- spec column
  WordCount INTEGER, -- spec column
  FileURL TEXT, -- spec column
  Genre TEXT, -- spec column
  StartedDate TEXT CHECK (StartedDate IS NULL OR StartedDate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  TargetWordCount INTEGER, -- spec column
  Notes TEXT, -- spec column
  RowTab TEXT, -- spec column
  WikidataID TEXT,
  WorkType TEXT NOT NULL CHECK (WorkType IN ('Movie', 'TV Series', 'TV Season', 'TV Episode', 'Book', 'Book Series', 'Comic Series', 'Comic Issue', 'Magazine', 'Magazine Issue', 'Album', 'Song', 'Podcast Series', 'Podcast Episode', 'Video Game', 'Tabletop Game', 'Poem', 'Poetry Collection', 'Stand-up Special', 'Play', 'Musical')),
  Name TEXT NOT NULL,
  OriginalName TEXT,
  ReleaseDate TEXT CHECK (ReleaseDate IS NULL OR ReleaseDate GLOB '[0-9][0-9][0-9][0-9]*'),
  ReleaseYear INTEGER,
  Description TEXT,
  LanguageCode TEXT,
  ImageURL TEXT,
  WebsiteURL TEXT,
  WikipediaSlug TEXT,
  IMDbSlug TEXT,
  Slug TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS WorksByType ON Works (WorkType);

CREATE TABLE IF NOT EXISTS WorkParts (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  ParentWorkID INTEGER NOT NULL REFERENCES Works (ID),
  ChildWorkID INTEGER NOT NULL REFERENCES Works (ID),
  Position INTEGER,
  DiscNumber INTEGER,
  IsBonus INTEGER NOT NULL DEFAULT 0 CHECK (IsBonus IN (0, 1)),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UNIQUE (ParentWorkID, ChildWorkID),
  CHECK (ParentWorkID <> ChildWorkID)
) STRICT;
CREATE INDEX IF NOT EXISTS WorkPartsByChild ON WorkParts (ChildWorkID);

CREATE TABLE IF NOT EXISTS PersonWorks (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Format TEXT CHECK (Format IS NULL OR Format IN ('Streaming', 'Vinyl', 'CD', 'Cassette', 'Digital download', 'Other')), -- spec column
  Label TEXT, -- spec column
  PersonID INTEGER REFERENCES People (ID),
  WorkID INTEGER NOT NULL REFERENCES Works (ID),
  Status TEXT NOT NULL DEFAULT 'Want To' CHECK (Status IN ('Want To', 'In Progress', 'On Hold', 'Completed', 'Dropped')),
  Rating INTEGER CHECK (Rating IS NULL OR Rating BETWEEN 1 AND 10),
  ProgressWorkID INTEGER REFERENCES Works (ID),
  ProgressValue REAL,
  StartedDate TEXT CHECK (StartedDate IS NULL OR StartedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  FinishedDate TEXT CHECK (FinishedDate IS NULL OR FinishedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  TimesCompleted INTEGER NOT NULL DEFAULT 0 CHECK (TimesCompleted >= 0),
  IsFavorite INTEGER NOT NULL DEFAULT 0 CHECK (IsFavorite IN (0, 1)),
  OwnedFormat TEXT CHECK (OwnedFormat IS NULL OR OwnedFormat IN ('Physical', 'Digital')),
  Platform TEXT CHECK (Platform IS NULL OR length(Platform) <= 60), -- where you play a game (PC, Nintendo Switch)
  Review TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UNIQUE (PersonID, WorkID)
) STRICT;
CREATE INDEX IF NOT EXISTS PersonWorksByWork ON PersonWorks (WorkID);

CREATE TABLE IF NOT EXISTS MovieDetails (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  WorkID INTEGER NOT NULL UNIQUE REFERENCES Works (ID),
  RuntimeMinutes INTEGER,
  ContentRating TEXT CHECK (ContentRating IS NULL OR ContentRating IN ('G', 'PG', 'PG-13', 'R', 'NC-17', 'NR')),
  Budget REAL,
  BoxOffice REAL,
  CurrencyCode TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

CREATE TABLE IF NOT EXISTS TVSeriesDetails (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  WorkID INTEGER NOT NULL UNIQUE REFERENCES Works (ID),
  Status TEXT CHECK (Status IS NULL OR Status IN ('In Production', 'Returning', 'Ended', 'Cancelled')),
  FirstAirDate TEXT CHECK (FirstAirDate IS NULL OR FirstAirDate GLOB '[0-9][0-9][0-9][0-9]*'),
  LastAirDate TEXT CHECK (LastAirDate IS NULL OR LastAirDate GLOB '[0-9][0-9][0-9][0-9]*'),
  ContentRating TEXT CHECK (ContentRating IS NULL OR ContentRating IN ('TV-Y', 'TV-Y7', 'TV-G', 'TV-PG', 'TV-14', 'TV-MA')),
  EpisodeRuntimeMinutes INTEGER,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

CREATE TABLE IF NOT EXISTS TVEpisodeDetails (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  WorkID INTEGER NOT NULL UNIQUE REFERENCES Works (ID),
  AbsoluteEpisodeNumber INTEGER,
  AirDate TEXT CHECK (AirDate IS NULL OR AirDate GLOB '[0-9][0-9][0-9][0-9]*'),
  RuntimeMinutes INTEGER,
  ProductionCode TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

CREATE TABLE IF NOT EXISTS WorkReleases (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  WorkID INTEGER NOT NULL REFERENCES Works (ID),
  ReleaseType TEXT NOT NULL CHECK (ReleaseType IN ('Release', 'Theatrical', 'Limited Theatrical', 'Premiere', 'Festival', 'Streaming', 'Digital', 'Physical', 'TV Premiere', 'TV Finale', 'Season Premiere', 'Season Finale', 'Re-release', 'Other')),
  ReleaseDate TEXT NOT NULL CHECK (ReleaseDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CountryCode TEXT,
  OrganizationID INTEGER REFERENCES Organizations (ID),
  Place TEXT,
  Note TEXT,
  Source TEXT,
  SourceURL TEXT,
  IsPrimary INTEGER NOT NULL DEFAULT 0 CHECK (IsPrimary IN (0, 1)),
  SortOrder INTEGER,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS WorkReleasesByWork ON WorkReleases (WorkID);
CREATE INDEX IF NOT EXISTS WorkReleasesByDate ON WorkReleases (ReleaseDate);

CREATE TABLE IF NOT EXISTS WorkAvailability (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  WorkID INTEGER NOT NULL REFERENCES Works (ID),
  OrganizationID INTEGER NOT NULL REFERENCES Organizations (ID),
  AvailabilityType TEXT NOT NULL CHECK (AvailabilityType IN ('Subscription', 'Free', 'Free with Ads', 'Rent', 'Buy', 'Library', 'Theatrical', 'Broadcast')),
  Price REAL,
  CurrencyCode TEXT,
  URL TEXT,
  StartDate TEXT,
  EndDate TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS WorkAvailabilityByWork ON WorkAvailability (WorkID);

-- Books and Games (December 16): who wrote a book (commons WorkCredits; the name as the book
-- gives it, CreditedAs, with no People row, so authors never mix with your contacts) and the
-- copy you have (BookEditions: its format and pages). Games are Works too; where you play one
-- is PersonWorks.Platform, Seymour's own column until commons has one.
CREATE TABLE IF NOT EXISTS WorkCredits (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  WorkID INTEGER NOT NULL REFERENCES Works (ID) ON DELETE CASCADE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  OrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  CreditRole TEXT NOT NULL CHECK (CreditRole IN ('Actor', 'Voice Actor', 'Director', 'Writer', 'Producer', 'Executive Producer', 'Creator', 'Showrunner', 'Cinematographer', 'Editor', 'Composer', 'Author', 'Illustrator', 'Translator', 'Narrator', 'Primary Artist', 'Featured Artist', 'Songwriter', 'Music Producer', 'Host', 'Guest', 'Comedian', 'Poet', 'Game Designer', 'Other')),
  BillingOrder INTEGER,
  CreditedAs TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (PersonID IS NULL OR OrganizationID IS NULL),
  CHECK (PersonID IS NOT NULL OR OrganizationID IS NOT NULL OR CreditedAs IS NOT NULL)
) STRICT;
CREATE INDEX IF NOT EXISTS WorkCreditsByWork ON WorkCredits (WorkID);
CREATE INDEX IF NOT EXISTS WorkCreditsByPerson ON WorkCredits (PersonID);
CREATE INDEX IF NOT EXISTS WorkCreditsByOrganization ON WorkCredits (OrganizationID);
CREATE TABLE IF NOT EXISTS BookEditions (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  WorkID INTEGER NOT NULL REFERENCES Works (ID) ON DELETE CASCADE,
  Format TEXT NOT NULL CHECK (Format IN ('Hardcover', 'Paperback', 'Mass Market', 'Ebook', 'Audiobook')),
  ISBN13 TEXT,
  PublisherOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  PublicationDate TEXT CHECK (PublicationDate IS NULL OR PublicationDate GLOB '[0-9][0-9][0-9][0-9]*'),
  Edition TEXT,
  LanguageCode TEXT,
  TranslatorPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  NarratorPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  PageCount INTEGER,
  AudioDurationMinutes INTEGER,
  ImageURL TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS BookEditionsByWork ON BookEditions (WorkID);
CREATE INDEX IF NOT EXISTS BookEditionsByPublisherOrganization ON BookEditions (PublisherOrganizationID);
CREATE INDEX IF NOT EXISTS BookEditionsByTranslatorPerson ON BookEditions (TranslatorPersonID);
CREATE INDEX IF NOT EXISTS BookEditionsByNarratorPerson ON BookEditions (NarratorPersonID);
-- Textbooks (Education, Round 2, December 16; Seymour's own until commons has one): a book a
-- course asks for, whether it's required, whether you have it yet, what it cost, and when a
-- rented one goes back. The book itself is a Works row (as in Books), keyed by its Open Library
-- id when looked up; only the ISBN printed on it is kept here, never a price from a store.
CREATE TABLE IF NOT EXISTS CourseBooks (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- <course key>><book key>
  CourseID INTEGER NOT NULL REFERENCES Courses (ID) ON DELETE CASCADE,
  WorkID INTEGER NOT NULL REFERENCES Works (ID) ON DELETE CASCADE,
  Requirement TEXT NOT NULL DEFAULT 'Required' CHECK (Requirement IN ('Required', 'Recommended', 'Optional')),
  HaveStatus TEXT NOT NULL DEFAULT 'Need' CHECK (HaveStatus IN ('Need', 'Ordered', 'Have', 'Rented', 'Returned', 'Sold')),
  ISBN13 TEXT CHECK (ISBN13 IS NULL OR (length(ISBN13) IN (10, 13) AND ISBN13 GLOB '[0-9]*')),
  Price REAL CHECK (Price IS NULL OR Price >= 0),
  ReturnBy TEXT CHECK (ReturnBy IS NULL OR ReturnBy GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UNIQUE (CourseID, WorkID)
) STRICT;
CREATE INDEX IF NOT EXISTS CourseBooksByWork ON CourseBooks (WorkID);

-- What TVmaze and Wikidata sent about a show or a movie (this device only, never synced): a
-- show's whole episode list for Upcoming and "next episode", fetched again when a day old.
CREATE TABLE IF NOT EXISTS WorkCache (
  Source TEXT NOT NULL,            -- tvmaze, wikidata
  ExternalID TEXT NOT NULL,        -- TVmaze's show number, or a Wikidata Q id
  Body TEXT NOT NULL CHECK (json_valid(Body)),
  FetchedAt INTEGER NOT NULL,
  PRIMARY KEY (Source, ExternalID)
) STRICT, WITHOUT ROWID;

-- Recalls (Government; modules redesign, December 16): commons 1.22.1 Belongings, Brands and
-- Recalls. Things you own (a brand and model number to check), your vehicles, and the recalls
-- that match: NHTSA's for a vehicle by make, model and year, found for you; CPSC's for a thing,
-- offered when its brand and model match and kept only once you say it's yours (or that it
-- isn't, so it's never offered again). A brand belongs to an Organization of the same name.
CREATE TABLE IF NOT EXISTS Brands (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,                        -- brand:<name, lowercased>
  WikidataID TEXT,
  OrganizationID INTEGER NOT NULL REFERENCES Organizations (ID),
  Name TEXT NOT NULL,
  WebsiteURL TEXT,
  LogoImageURL TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS Belongings (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  AidKind TEXT CHECK (AidKind IS NULL OR AidKind IN ('Glasses', 'Sunglasses', 'Contacts', 'Reading glasses', 'Magnifier', 'Low vision device', 'Other')), -- spec column
  StoreName TEXT, -- spec column
  RowTab TEXT, -- spec column
  EquipmentKind TEXT CHECK (EquipmentKind IS NULL OR EquipmentKind IN ('Wheelchair', 'Walker', 'Cane', 'Scooter', 'Hearing aid', 'CPAP', 'Oxygen', 'Hospital bed', 'Grab bars', 'Ramp', 'Communication device', 'Other')), -- spec column
  SupplierName TEXT, -- spec column
  CoveredBy TEXT, -- spec column
  ServiceDue TEXT CHECK (ServiceDue IS NULL OR ServiceDue GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  GearKind TEXT CHECK (GearKind IS NULL OR GearKind IN ('Camera body', 'Lens', 'Flash', 'Tripod', 'Bag', 'Memory card', 'Battery', 'Filter', 'Drone', 'Other')), -- spec column
  RoomID INTEGER REFERENCES Rooms (ID) ON DELETE SET NULL, -- spec column
  Condition TEXT CHECK (Condition IS NULL OR Condition IN ('New', 'Like new', 'Good', 'Fair', 'Poor')), -- spec column
  ClothingType TEXT CHECK (ClothingType IS NULL OR ClothingType IN ('Top', 'Bottom', 'Dress', 'Outerwear', 'Shoes', 'Accessory', 'Activewear', 'Sleepwear', 'Formal', 'Other')), -- spec column
  Seasons TEXT, -- spec column
  Color TEXT, -- spec column
  Size TEXT, -- spec column
  LastWornDate TEXT CHECK (LastWornDate IS NULL OR LastWornDate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  Material TEXT, -- spec column
  CareInstructions TEXT CHECK (CareInstructions IS NULL OR CareInstructions IN ('Machine wash', 'Hand wash', 'Dry clean', 'Spot clean')), -- spec column
  Occasion TEXT, -- spec column
  OutdoorGearKind TEXT CHECK (OutdoorGearKind IS NULL OR OutdoorGearKind IN ('Shelter', 'Sleep', 'Pack', 'Clothing', 'Footwear', 'Cooking', 'Water', 'Navigation', 'Safety', 'Other')), -- spec column
  WeightOunces REAL, -- spec column
  LastTestedDate TEXT CHECK (LastTestedDate IS NULL OR LastTestedDate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  ManufacturedDate TEXT CHECK (ManufacturedDate IS NULL OR ManufacturedDate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  AlarmKind TEXT CHECK (AlarmKind IS NULL OR AlarmKind IN ('Smoke', 'Carbon monoxide', 'Combination', 'Fire extinguisher', 'Radon', 'Water leak')), -- spec column
  BatteryChangedDate TEXT CHECK (BatteryChangedDate IS NULL OR BatteryChangedDate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  HomeID INTEGER REFERENCES Homes (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  Category TEXT CHECK (Category IS NULL OR Category IN ('Furniture', 'Electronics', 'Appliance', 'Jewelry', 'Clothing', 'Kitchenware', 'Tools', 'Art', 'Sports', 'Other')),
  BrandID INTEGER REFERENCES Brands (ID),
  ModelNumber TEXT,
  SerialNumber TEXT,
  PurchaseDate TEXT CHECK (PurchaseDate IS NULL OR PurchaseDate GLOB '[0-9][0-9][0-9][0-9]*'),
  PurchasePrice REAL,
  EstimatedValue REAL,
  CurrencyCode TEXT,
  WarrantyEndDate TEXT CHECK (WarrantyEndDate IS NULL OR WarrantyEndDate GLOB '[0-9][0-9][0-9][0-9]*'),
  PhotoURL TEXT,
  ReceiptURL TEXT,
  Notes TEXT,
  AssetID INTEGER REFERENCES Assets (ID) ON DELETE SET NULL,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS Recalls (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,                        -- recall:<source>:<campaign>:<the vehicle's or thing's key>
  VehicleModelID INTEGER REFERENCES VehicleModels (ID),
  VehicleID INTEGER REFERENCES Vehicles (ID) ON DELETE CASCADE,
  CampaignNumber TEXT,
  Component TEXT,
  Summary TEXT,
  IssuedDate TEXT CHECK (IssuedDate IS NULL OR IssuedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  Status TEXT NOT NULL DEFAULT 'Open' CHECK (Status IN ('Open', 'Scheduled', 'Repaired', 'Not Applicable')),
  RepairedDate TEXT CHECK (RepairedDate IS NULL OR RepairedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  BelongingID INTEGER REFERENCES Belongings (ID) ON DELETE CASCADE,
  ProductID INTEGER REFERENCES Products (ID),
  Source TEXT CHECK (Source IS NULL OR Source IN ('NHTSA', 'CPSC', 'FDA', 'USDA', 'Other')),
  URL TEXT,
  Hazard TEXT,
  Remedy TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS RecallsByVehicle ON Recalls (VehicleID);
CREATE INDEX IF NOT EXISTS RecallsByBelonging ON Recalls (BelongingID);

-------------------------------------------------------------------------------- Pets (Home)

-- Pets (December 16): your pets, their vaccines and their vet visits (commons 1.22.1 Pets,
-- Vaccinations, Appointments). Vaccinations and Appointments are shared with Medical: a row is
-- a pet's when PetID is set, a person's when PersonID is, and yours when neither is (commons
-- asks for exactly one; Seymour's one person has no People row of their own).
CREATE TABLE IF NOT EXISTS Pets (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Color TEXT, -- spec column
  WeightLb REAL, -- spec column
  VetName TEXT, -- spec column
  VetPhone TEXT, -- spec column
  LicenseTag TEXT, -- spec column
  Diet TEXT, -- spec column
  Allergies TEXT, -- spec column
  Name TEXT NOT NULL,
  Species TEXT NOT NULL CHECK (Species IN ('Dog', 'Cat', 'Bird', 'Fish', 'Rabbit', 'Reptile', 'Horse', 'Other')),
  Breed TEXT,
  Sex TEXT CHECK (Sex IS NULL OR Sex IN ('Male', 'Female', 'Unknown')),
  IsSpayedNeutered INTEGER CHECK (IsSpayedNeutered IS NULL OR IsSpayedNeutered IN (0, 1)),
  Birthdate TEXT CHECK (Birthdate IS NULL OR Birthdate GLOB '[0-9][0-9][0-9][0-9]*'),
  BirthYear INTEGER,
  DeathDate TEXT CHECK (DeathDate IS NULL OR DeathDate GLOB '[0-9][0-9][0-9][0-9]*'),
  MicrochipID TEXT,
  PhotoImageURL TEXT,
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS Appointments (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  VisitAge TEXT, -- spec column
  WeightLb REAL, -- spec column
  HeightInches REAL, -- spec column
  RowTab TEXT, -- spec column
  IsRxCopyReceived INTEGER CHECK (IsRxCopyReceived IS NULL OR IsRxCopyReceived IN (0, 1)), -- spec column
  Copay REAL, -- spec column
  Result TEXT, -- spec column
  NextDue TEXT CHECK (NextDue IS NULL OR NextDue GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  PetID INTEGER REFERENCES Pets (ID) ON DELETE CASCADE,
  AppointmentType TEXT NOT NULL CHECK (AppointmentType IN ('Checkup', 'Dental Cleaning', 'Eye Exam', 'Specialist', 'Urgent Care', 'Emergency', 'Telehealth', 'Therapy', 'Lab Work', 'Vaccination', 'Vet Visit', 'Grooming', 'Other')),
  Status TEXT NOT NULL DEFAULT 'Scheduled' CHECK (Status IN ('Scheduled', 'Completed', 'Cancelled', 'Rescheduled', 'No-show')),
  ScheduledAt INTEGER NOT NULL,    -- UTC milliseconds
  DurationMinutes INTEGER,
  Reason TEXT,
  Notes TEXT,
  TransactionID INTEGER REFERENCES Transactions (ID) ON DELETE SET NULL,
  DoctorID INTEGER REFERENCES Doctors (ID) ON DELETE SET NULL,             -- Round 2: who you're seeing
  EstablishmentID INTEGER REFERENCES Establishments (ID) ON DELETE SET NULL, -- where; empty for telehealth
  InsurancePolicyID INTEGER REFERENCES InsurancePolicies (ID) ON DELETE SET NULL,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (PersonID IS NULL OR PetID IS NULL)
) STRICT;
CREATE INDEX IF NOT EXISTS AppointmentsByPet ON Appointments (PetID);
CREATE INDEX IF NOT EXISTS AppointmentsByDoctor ON Appointments (DoctorID);
CREATE TABLE IF NOT EXISTS Vaccinations (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  EstablishmentID INTEGER REFERENCES Establishments (ID) ON DELETE SET NULL, -- spec column
  Manufacturer TEXT, -- spec column
  Site TEXT CHECK (Site IS NULL OR Site IN ('Left arm', 'Right arm', 'Left thigh', 'Right thigh', 'Oral', 'Nasal', 'Other')), -- spec column
  ProofURL TEXT, -- spec column
  ClinicName TEXT, -- spec column
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  PetID INTEGER REFERENCES Pets (ID) ON DELETE CASCADE,
  VaccineName TEXT NOT NULL,
  DoseNumber INTEGER,
  DateGiven TEXT NOT NULL CHECK (DateGiven GLOB '[0-9][0-9][0-9][0-9]*'),
  NextDueDate TEXT CHECK (NextDueDate IS NULL OR NextDueDate GLOB '[0-9][0-9][0-9][0-9]*'),
  AppointmentID INTEGER REFERENCES Appointments (ID) ON DELETE SET NULL,
  LotNumber TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (PersonID IS NULL OR PetID IS NULL)
) STRICT;
CREATE INDEX IF NOT EXISTS VaccinationsByPet ON Vaccinations (PetID);

-------------------------------------------------------------------------------- Collections and Garden (Home)

-- Collections (December 16): what you collect, item by item (commons 1.22.1 Collections and
-- CollectibleItems). A collection named in an item's form is made then, keyed by its name.
CREATE TABLE IF NOT EXISTS Collections (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- collection:<name>
  StartedYear INTEGER, -- spec column
  StorageLocation TEXT, -- spec column
  InsuredValue REAL, -- spec column
  Goal TEXT, -- spec column
  Name TEXT NOT NULL,
  CollectionType TEXT CHECK (CollectionType IS NULL OR CollectionType IN ('Trading Cards', 'Coins', 'Stamps', 'Comics', 'Records', 'Books', 'Toys', 'Antiques', 'Art', 'Memorabilia', 'Other')),
  Description TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS CollectibleItems (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PurchaseDate TEXT CHECK (PurchaseDate IS NULL OR PurchaseDate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  PurchasePrice REAL, -- spec column
  EstimatedValue REAL, -- spec column
  AcquiredFrom TEXT, -- spec column
  CollectionID INTEGER REFERENCES Collections (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  Category TEXT,
  BrandID INTEGER REFERENCES Brands (ID) ON DELETE SET NULL,
  Year INTEGER,
  Edition TEXT,
  Identifier TEXT,                 -- a catalog, set or serial number
  Condition TEXT CHECK (Condition IS NULL OR Condition IN ('New', 'Like New', 'Very Good', 'Good', 'Fair', 'Poor', 'For Parts')),
  Grade TEXT,
  GradingCompany TEXT,
  Quantity INTEGER NOT NULL DEFAULT 1,
  StorageLocation TEXT,
  Status TEXT NOT NULL DEFAULT 'Keeping' CHECK (Status IN ('Keeping', 'For Sale', 'Listed', 'Sold', 'Gifted', 'Lost', 'Wanted')),
  PhotoURL TEXT,
  Notes TEXT,
  AssetID INTEGER REFERENCES Assets (ID) ON DELETE SET NULL,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS CollectibleItemsByCollection ON CollectibleItems (CollectionID);

-- Garden (December 16): your gardens, what grows in them, the care each plant needs and what was
-- done (commons 1.22.1 Gardens, PlantSpecies, Plantings, PlantCareSchedules, PlantCareLogs). A
-- garden or a plant species named in a plant's form is made then, keyed by its name.
CREATE TABLE IF NOT EXISTS Gardens (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- garden:<name>
  SizeSqFt INTEGER, -- spec column
  Sunlight TEXT CHECK (Sunlight IS NULL OR Sunlight IN ('Full sun', 'Part sun', 'Part shade', 'Full shade')), -- spec column
  SoilType TEXT CHECK (SoilType IS NULL OR SoilType IN ('Loam', 'Clay', 'Sand', 'Silt', 'Potting mix', 'Raised bed mix', 'Unknown')), -- spec column
  Irrigation TEXT CHECK (Irrigation IS NULL OR Irrigation IN ('By hand', 'Hose', 'Drip', 'Sprinkler', 'Rain only')), -- spec column
  LastFrostDate TEXT CHECK (LastFrostDate IS NULL OR LastFrostDate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  Name TEXT NOT NULL,
  GardenType TEXT CHECK (GardenType IS NULL OR GardenType IN ('In-Ground', 'Raised Beds', 'Container', 'Greenhouse', 'Indoor', 'Community Plot')),
  HardinessZone TEXT,
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS PlantSpecies (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- species:<common name>
  CommonName TEXT NOT NULL,
  ScientificName TEXT,
  PlantType TEXT CHECK (PlantType IS NULL OR PlantType IN ('Vegetable', 'Fruit', 'Herb', 'Flower', 'Tree', 'Shrub', 'Succulent', 'Houseplant', 'Grass', 'Other')),
  Sunlight TEXT CHECK (Sunlight IS NULL OR Sunlight IN ('Full Sun', 'Part Sun', 'Part Shade', 'Full Shade')),
  WaterNeeds TEXT CHECK (WaterNeeds IS NULL OR WaterNeeds IN ('Low', 'Medium', 'High')),
  HardinessZones TEXT,
  DaysToMaturity INTEGER,
  IsPerennial INTEGER CHECK (IsPerennial IS NULL OR IsPerennial IN (0, 1)),
  IsToxicToPets INTEGER CHECK (IsToxicToPets IS NULL OR IsToxicToPets IN (0, 1)),
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS Plantings (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  GardenID INTEGER NOT NULL REFERENCES Gardens (ID) ON DELETE CASCADE,
  PlantSpeciesID INTEGER NOT NULL REFERENCES PlantSpecies (ID) ON DELETE CASCADE,
  Variety TEXT,
  Quantity INTEGER NOT NULL DEFAULT 1,
  StartMethod TEXT CHECK (StartMethod IS NULL OR StartMethod IN ('Seed', 'Seedling', 'Cutting', 'Transplant', 'Bulb')),
  PlantedDate TEXT CHECK (PlantedDate IS NULL OR PlantedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  ExpectedHarvestDate TEXT CHECK (ExpectedHarvestDate IS NULL OR ExpectedHarvestDate GLOB '[0-9][0-9][0-9][0-9]*'),
  Status TEXT NOT NULL DEFAULT 'Growing' CHECK (Status IN ('Planned', 'Germinating', 'Growing', 'Harvesting', 'Done', 'Died')),
  Nickname TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS PlantingsByGarden ON Plantings (GardenID);
CREATE INDEX IF NOT EXISTS PlantingsBySpecies ON Plantings (PlantSpeciesID);
CREATE TABLE IF NOT EXISTS PlantCareSchedules (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Amount TEXT, -- spec column
  Notes TEXT, -- spec column
  PlantingID INTEGER NOT NULL REFERENCES Plantings (ID) ON DELETE CASCADE,
  CareType TEXT NOT NULL CHECK (CareType IN ('Water', 'Fertilize', 'Prune', 'Repot', 'Mist', 'Rotate', 'Spray')),
  IntervalDays INTEGER NOT NULL,
  NextDueDate TEXT CHECK (NextDueDate IS NULL OR NextDueDate GLOB '[0-9][0-9][0-9][0-9]*'),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS PlantCareSchedulesByPlanting ON PlantCareSchedules (PlantingID);
CREATE TABLE IF NOT EXISTS PlantCareLogs (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Amount TEXT, -- spec column
  Product TEXT, -- spec column
  PlantingID INTEGER NOT NULL REFERENCES Plantings (ID) ON DELETE CASCADE,
  CareType TEXT NOT NULL CHECK (CareType IN ('Water', 'Fertilize', 'Prune', 'Repot', 'Mist', 'Rotate', 'Spray', 'Observation')),
  DoneAt INTEGER NOT NULL,         -- UTC milliseconds
  Notes TEXT,
  PhotoURL TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS PlantCareLogsByPlanting ON PlantCareLogs (PlantingID, DoneAt);

-------------------------------------------------------------------------------- Medical and Fitness (Health)

-- Medical (December 16): your medicines, conditions and allergies, measurements, and (in
-- Appointments, above) your own appointments, with no PetID (commons 1.22.1 Medications,
-- PersonMedications, MedicationDoses, MedicalConditions, HealthMeasurements). Rows with no
-- PersonID and no PetID are yours: Seymour's one person has no People row. A medicine named in
-- a form is made then, keyed by its name. NextRefillDate is Seymour's own until commons has it.
CREATE TABLE IF NOT EXISTS Medications (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- medicine:<name>
  Name TEXT NOT NULL,
  GenericName TEXT,
  MedicationType TEXT NOT NULL DEFAULT 'Prescription' CHECK (MedicationType IN ('Prescription', 'Over-the-counter', 'Supplement')),
  Form TEXT CHECK (Form IS NULL OR Form IN ('Tablet', 'Capsule', 'Liquid', 'Injection', 'Topical', 'Inhaler', 'Drops', 'Other')),
  Strength TEXT,
  OrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  Description TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS PersonMedications (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Strength TEXT, -- spec column
  Form TEXT CHECK (Form IS NULL OR Form IN ('Tablet', 'Capsule', 'Liquid', 'Injection', 'Inhaler', 'Cream', 'Patch', 'Drops', 'Spray', 'Other')), -- spec column
  Route TEXT CHECK (Route IS NULL OR Route IN ('By mouth', 'Under the tongue', 'On the skin', 'Inhaled', 'Injected', 'In the eye', 'In the ear', 'Nasal', 'Other')), -- spec column
  Reason TEXT, -- spec column
  RxLastFour TEXT CHECK (RxLastFour IS NULL OR length(RxLastFour) <= 4), -- spec column
  Quantity INTEGER, -- spec column
  MethodKind TEXT CHECK (MethodKind IS NULL OR MethodKind IN ('Pill', 'Patch', 'Ring', 'Shot', 'IUD', 'Implant', 'Condoms', 'Other')), -- spec column
  ReplaceBy TEXT CHECK (ReplaceBy IS NULL OR ReplaceBy GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  RowTab TEXT, -- spec column
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  PetID INTEGER REFERENCES Pets (ID) ON DELETE SET NULL,
  MedicationID INTEGER NOT NULL REFERENCES Medications (ID) ON DELETE CASCADE,
  Dosage TEXT,
  Frequency TEXT CHECK (Frequency IS NULL OR Frequency IN ('As Needed', 'Daily', 'Twice Daily', 'Three Times Daily', 'Weekly', 'Monthly', 'Other')),
  Instructions TEXT,
  StartDate TEXT CHECK (StartDate IS NULL OR StartDate GLOB '[0-9][0-9][0-9][0-9]*'),
  EndDate TEXT CHECK (EndDate IS NULL OR EndDate GLOB '[0-9][0-9][0-9][0-9]*'),
  RefillsRemaining INTEGER,
  Status TEXT NOT NULL DEFAULT 'Active' CHECK (Status IN ('Active', 'Paused', 'Stopped')),
  LastFilledDate TEXT CHECK (LastFilledDate IS NULL OR LastFilledDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  DaysSupply INTEGER CHECK (DaysSupply IS NULL OR DaysSupply BETWEEN 1 AND 1000),
  NextRefillDate TEXT CHECK (NextRefillDate IS NULL OR NextRefillDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  PrescribedByDoctorID INTEGER REFERENCES Doctors (ID) ON DELETE SET NULL,          -- Round 2
  PharmacyEstablishmentID INTEGER REFERENCES Establishments (ID) ON DELETE SET NULL, -- Round 2: where it's filled
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS PersonMedicationsByMedication ON PersonMedications (MedicationID);
CREATE TABLE IF NOT EXISTS MedicationDoses (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonMedicationID INTEGER NOT NULL REFERENCES PersonMedications (ID) ON DELETE CASCADE,
  ScheduledAt INTEGER,             -- UTC milliseconds
  TakenAt INTEGER,                 -- UTC milliseconds
  Status TEXT NOT NULL DEFAULT 'Taken' CHECK (Status IN ('Taken', 'Missed', 'Skipped')),
  Amount TEXT,
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS MedicationDosesByPersonMedication ON MedicationDoses (PersonMedicationID, TakenAt);
CREATE TABLE IF NOT EXISTS MedicalConditions (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  IsServiceConnected INTEGER CHECK (IsServiceConnected IS NULL OR IsServiceConnected IN (0, 1)), -- spec column
  TreatingDoctorID INTEGER REFERENCES Doctors (ID) ON DELETE SET NULL, -- spec column
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  PetID INTEGER REFERENCES Pets (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  ConditionType TEXT NOT NULL CHECK (ConditionType IN ('Chronic', 'Acute', 'Allergy', 'Injury', 'Mental Health', 'Other')),
  MedicationID INTEGER REFERENCES Medications (ID) ON DELETE SET NULL,
  Status TEXT NOT NULL DEFAULT 'Active' CHECK (Status IN ('Active', 'Managed', 'Resolved')),
  Severity TEXT CHECK (Severity IS NULL OR Severity IN ('Mild', 'Moderate', 'Severe')),
  Reaction TEXT,
  DiagnosedDate TEXT CHECK (DiagnosedDate IS NULL OR DiagnosedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  ResolvedDate TEXT CHECK (ResolvedDate IS NULL OR ResolvedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  Notes TEXT,
  DiagnosedByDoctorID INTEGER REFERENCES Doctors (ID) ON DELETE SET NULL, -- Round 2
  FoodID INTEGER REFERENCES Foods (ID) ON DELETE SET NULL, -- a food allergy's food
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- Doctors and places of care (Health, Round 2, December 16): commons 1.24.0 Establishments,
-- Doctors and MedicalFacilities. A doctor is a People row's profile (key "doctor:<person key>",
-- one per person); an establishment is a place you go (key "place:<slug>" from its name, or
-- "npi:<number>" when it came from the national provider registry), run by an organization
-- (made from its name when it's new). Address is Seymour's own column, the street address as
-- written, since Seymour reads places from the places API instead of copying Addresses (asked of
-- commons). NPI numbers are public registry identifiers, not secrets.
CREATE TABLE IF NOT EXISTS Establishments (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PriceLevel TEXT CHECK (PriceLevel IS NULL OR PriceLevel IN ('$', '$$', '$$$', '$$$$')), -- spec column
  Hours TEXT, -- spec column
  Reservations TEXT CHECK (Reservations IS NULL OR Reservations IN ('Not needed', 'Recommended', 'Required')), -- spec column
  DietOptions TEXT, -- spec column
  Notes TEXT, -- spec column
  WikidataID TEXT,
  OrganizationID INTEGER NOT NULL REFERENCES Organizations (ID) ON DELETE CASCADE,
  BrandID INTEGER REFERENCES Brands (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL CHECK (length(Name) <= 200),
  EstablishmentType TEXT NOT NULL CHECK (EstablishmentType IN ('Office', 'Store', 'Restaurant', 'Warehouse', 'Factory', 'Medical Facility', 'Gym', 'Government Office', 'Venue', 'Lodging', 'Airport', 'School', 'Other', 'Cinema', 'Drive-in', 'Comedy Club', 'Theater', 'Concert Hall', 'Amphitheater', 'Arena', 'Stadium', 'Bar or Club', 'Museum', 'Art Museum', 'History Museum', 'Science Center', 'Natural History Museum', 'Children''s Museum', 'Historic Site', 'Zoo or Aquarium', 'Botanical Garden', 'Planetarium', 'Park', 'State Park', 'National Park', 'Beach', 'Trail', 'Theme Park', 'Landmark', 'Library', 'Community Center', 'Digital store', 'Free e-books', 'Free audiobooks', 'Online', 'Café', 'Fast food', 'Food truck', 'Bakery', 'Bar', 'Brewery', 'Farmers market', 'Food hall', 'Supermarket', 'Discount grocer', 'Ethnic market', 'Co-op', 'Convenience', 'Food pantry', 'Winery', 'Distillery', 'Cidery', 'Coffee roaster', 'Tea shop', 'Metro park', 'Garden', 'Dark-sky place')),
  IsHeadquarters INTEGER NOT NULL DEFAULT 0 CHECK (IsHeadquarters IN (0, 1)),
  Phone TEXT,
  WebsiteURL TEXT,
  PlaceKey TEXT,
  AddressText TEXT CHECK (AddressText IS NULL OR length(AddressText) <= 300), -- commons 1.25.0 (was Seymour's own Address)
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS EstablishmentsByOrganization ON Establishments (OrganizationID);
CREATE TABLE IF NOT EXISTS Doctors (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER NOT NULL UNIQUE REFERENCES People (ID) ON DELETE CASCADE,
  Specialty TEXT NOT NULL CHECK (Specialty IN ('Primary Care', 'Pediatrics', 'Dentist', 'Orthodontist', 'Optometrist', 'Ophthalmologist', 'Dermatologist', 'Cardiologist', 'Orthopedist', 'Psychiatrist', 'Therapist', 'Physical Therapist', 'Veterinarian', 'Other')),
  NPI TEXT CHECK (NPI IS NULL OR NPI GLOB '[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'),
  EstablishmentID INTEGER REFERENCES Establishments (ID) ON DELETE SET NULL,
  AcceptingNewPatients INTEGER CHECK (AcceptingNewPatients IS NULL OR AcceptingNewPatients IN (0, 1)),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS DoctorsNPI ON Doctors (NPI) WHERE NPI IS NOT NULL;
CREATE INDEX IF NOT EXISTS DoctorsByEstablishment ON Doctors (EstablishmentID);
CREATE TABLE IF NOT EXISTS MedicalFacilities (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  EstablishmentID INTEGER NOT NULL UNIQUE REFERENCES Establishments (ID) ON DELETE CASCADE,
  FacilityType TEXT NOT NULL CHECK (FacilityType IN ('Clinic', 'Hospital', 'Urgent Care', 'Pharmacy', 'Laboratory', 'Imaging Center', 'Dental Office', 'Eye Care', 'Veterinary Clinic', 'Other')),
  AcceptsWalkIns INTEGER CHECK (AcceptsWalkIns IS NULL OR AcceptsWalkIns IN (0, 1)),
  HasEmergencyServices INTEGER CHECK (HasEmergencyServices IS NULL OR HasEmergencyServices IN (0, 1)),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
-- A blood pressure reading is two rows: the systolic one, and the diastolic one keyed
-- <systolic key>:dia, measured at the same moment.
CREATE TABLE IF NOT EXISTS HealthMeasurements (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  PetID INTEGER REFERENCES Pets (ID) ON DELETE SET NULL,
  MeasurementType TEXT NOT NULL CHECK (MeasurementType IN ('Weight', 'Height', 'Body Fat', 'Blood Pressure Systolic', 'Blood Pressure Diastolic', 'Heart Rate', 'Temperature', 'Blood Glucose', 'Cholesterol', 'Oxygen Saturation', 'Other')),
  Name TEXT,                       -- for Other
  Value REAL NOT NULL,
  Unit TEXT NOT NULL,
  ReferenceLow REAL,
  ReferenceHigh REAL,
  MeasuredAt INTEGER NOT NULL,     -- UTC milliseconds
  AppointmentID INTEGER REFERENCES Appointments (ID) ON DELETE SET NULL,
  ReadingGroupKey TEXT,            -- readings taken together (a blood pressure's two numbers) share one
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS HealthMeasurementsByType ON HealthMeasurements (MeasurementType, MeasuredAt);

-- Fitness (December 16): workouts and sleep (commons 1.22.1 Workouts and SleepLog). Commons
-- wants a PersonID; with none, the row is yours, as above.
CREATE TABLE IF NOT EXISTS Workouts (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE CASCADE,
  Name TEXT,
  WorkoutType TEXT NOT NULL CHECK (WorkoutType IN ('Running', 'Walking', 'Cycling', 'Swimming', 'Strength', 'Yoga', 'HIIT', 'Sports', 'Other')),
  StartedAt INTEGER NOT NULL,      -- UTC milliseconds
  DurationMinutes INTEGER,
  DistanceMiles REAL,
  CaloriesBurned INTEGER,
  AvgHeartRate INTEGER,
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS WorkoutsByStart ON Workouts (StartedAt);
CREATE TABLE IF NOT EXISTS SleepLog (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Awakenings INTEGER, -- spec column
  FeltRested TEXT CHECK (FeltRested IS NULL OR FeltRested IN ('Yes', 'Somewhat', 'No')), -- spec column
  Caffeine INTEGER CHECK (Caffeine IS NULL OR Caffeine IN (0, 1)), -- spec column
  Screens INTEGER CHECK (Screens IS NULL OR Screens IN (0, 1)), -- spec column
  PersonID INTEGER REFERENCES People (ID) ON DELETE CASCADE,
  SleepStart INTEGER,              -- UTC milliseconds
  SleepEnd INTEGER NOT NULL,       -- UTC milliseconds
  Quality INTEGER CHECK (Quality IS NULL OR Quality BETWEEN 1 AND 5),
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS SleepLogByEnd ON SleepLog (SleepEnd);

-------------------------------------------------------------------------------- Recipes, Groceries and Meals (Food)

-- Recipes, Groceries and Meals (December 16): recipes with their ingredients (one row a line, as
-- written), meals planned by day, what's on hand, one shopping list, and what you ate (commons
-- 1.22.1 Recipes, RecipeIngredients, MealPlans, PlannedMeals, PantryItems, ShoppingLists,
-- ShoppingListItems, FoodLog). Planned meals sit in a plan for their year, made as needed. A
-- recipe named in a form is made then, keyed by its name. FoodLog rows with no PersonID are yours.
CREATE TABLE IF NOT EXISTS Recipes (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- recipe:<name>
  Name TEXT NOT NULL,
  Description TEXT,
  MealType TEXT CHECK (MealType IS NULL OR MealType IN ('Breakfast', 'Lunch', 'Dinner', 'Snack', 'Side', 'Dessert', 'Beverage')),
  Servings REAL,
  PrepMinutes INTEGER,
  CookMinutes INTEGER,
  Instructions TEXT,
  SourceURL TEXT,
  ImageURL TEXT,
  CuisineID INTEGER REFERENCES Cuisines (ID) ON DELETE SET NULL,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS RecipeIngredients (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- <recipe key>#<line>
  RecipeID INTEGER NOT NULL REFERENCES Recipes (ID) ON DELETE CASCADE,
  Name TEXT NOT NULL,
  Quantity REAL,
  Unit TEXT,
  Notes TEXT,
  SortOrder INTEGER NOT NULL,
  FoodID INTEGER REFERENCES Foods (ID) ON DELETE SET NULL,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS MealPlans (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- mealplan:<year>
  Name TEXT NOT NULL,
  StartDate TEXT NOT NULL CHECK (StartDate GLOB '[0-9][0-9][0-9][0-9]*'),
  EndDate TEXT NOT NULL CHECK (EndDate GLOB '[0-9][0-9][0-9][0-9]*'),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS PlannedMeals (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  MealPlanID INTEGER NOT NULL REFERENCES MealPlans (ID) ON DELETE CASCADE,
  MealDate TEXT NOT NULL CHECK (MealDate GLOB '[0-9][0-9][0-9][0-9]*'),
  MealType TEXT NOT NULL CHECK (MealType IN ('Breakfast', 'Lunch', 'Dinner', 'Snack')),
  RecipeID INTEGER REFERENCES Recipes (ID) ON DELETE SET NULL,
  Name TEXT,
  Servings REAL,
  Notes TEXT,
  FoodID INTEGER REFERENCES Foods (ID) ON DELETE SET NULL,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS PantryItems (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  KitName TEXT CHECK (KitName IS NULL OR KitName IN ('Home', 'Car', 'Go-bag', 'Work', 'Pet')), -- spec column
  Category TEXT CHECK (Category IS NULL OR Category IN ('Water', 'Food', 'First aid', 'Light and power', 'Tools', 'Documents', 'Medicine', 'Pet', 'Baby', 'Clothing', 'Other')), -- spec column
  RowTab TEXT, -- spec column
  KeptAt TEXT, -- spec column
  ForHazards TEXT, -- spec column
  IsReady INTEGER CHECK (IsReady IS NULL OR IsReady IN (0, 1)), -- spec column
  Name TEXT NOT NULL,
  Quantity REAL,
  Unit TEXT,
  Location TEXT CHECK (Location IS NULL OR Location IN ('Pantry', 'Fridge', 'Freezer', 'Spice Rack', 'Other')),
  PurchasedDate TEXT CHECK (PurchasedDate IS NULL OR PurchasedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  ExpirationDate TEXT CHECK (ExpirationDate IS NULL OR ExpirationDate GLOB '[0-9][0-9][0-9][0-9]*'),
  LowStockThreshold REAL,
  FoodID INTEGER REFERENCES Foods (ID) ON DELETE SET NULL, -- the product, when looked up
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS ShoppingLists (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- shopping:list, the one list
  Name TEXT NOT NULL,
  MealPlanID INTEGER REFERENCES MealPlans (ID) ON DELETE SET NULL,
  Status TEXT NOT NULL DEFAULT 'Active' CHECK (Status IN ('Active', 'Completed', 'Archived')),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS ShoppingListItems (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  StoreName TEXT, -- spec column
  Notes TEXT, -- spec column
  ShoppingListID INTEGER NOT NULL REFERENCES ShoppingLists (ID) ON DELETE CASCADE,
  Name TEXT NOT NULL,
  Quantity REAL,
  Unit TEXT,
  Aisle TEXT,
  IsChecked INTEGER NOT NULL DEFAULT 0 CHECK (IsChecked IN (0, 1)),
  EstimatedPrice REAL,
  SortOrder INTEGER,
  FoodID INTEGER REFERENCES Foods (ID) ON DELETE SET NULL,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS FoodLog (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE CASCADE,
  RecipeID INTEGER REFERENCES Recipes (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  MealType TEXT CHECK (MealType IS NULL OR MealType IN ('Breakfast', 'Lunch', 'Dinner', 'Snack')),
  EatenAt INTEGER NOT NULL,        -- UTC milliseconds
  Servings REAL NOT NULL DEFAULT 1,
  Calories INTEGER,
  Notes TEXT,
  FoodID INTEGER REFERENCES Foods (ID) ON DELETE SET NULL,
  -- What it gave you, for Nutrition (Round 3, December 17; a commons gap): grams, and sodium in mg.
  ProteinGrams REAL CHECK (ProteinGrams IS NULL OR ProteinGrams BETWEEN 0 AND 2000),
  CarbGrams REAL CHECK (CarbGrams IS NULL OR CarbGrams BETWEEN 0 AND 2000),
  FatGrams REAL CHECK (FatGrams IS NULL OR FatGrams BETWEEN 0 AND 2000),
  FiberGrams REAL CHECK (FiberGrams IS NULL OR FiberGrams BETWEEN 0 AND 500),
  SugarGrams REAL CHECK (SugarGrams IS NULL OR SugarGrams BETWEEN 0 AND 2000),
  SodiumMg REAL CHECK (SodiumMg IS NULL OR SodiumMg BETWEEN 0 AND 100000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS RecipeIngredientsByRecipe ON RecipeIngredients (RecipeID, SortOrder);
CREATE INDEX IF NOT EXISTS PlannedMealsByDate ON PlannedMeals (MealDate);
CREATE INDEX IF NOT EXISTS ShoppingListItemsByList ON ShoppingListItems (ShoppingListID);
CREATE INDEX IF NOT EXISTS FoodLogByEaten ON FoodLog (EatenAt);

-- Foods, cuisines and restaurants (Round 2, December 16; commons 1.24.0 Foods, Cuisines,
-- EstablishmentCuisines, Reviews). A food is a product looked up by barcode or name on Open
-- Food Facts (keyed food:<barcode>), or typed (food:<name>); pantry, list, log, meal-plan and
-- recipe rows point to it. A restaurant is an Establishments row of type Restaurant (shared with
-- Medical's places and Jobs' offices) with its cuisines; each visit is a Reviews row about it
-- (EntityType 'Establishments', EntityKey its key) with a 1-5 rating and what you had.
CREATE TABLE IF NOT EXISTS Foods (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  FoodType TEXT NOT NULL DEFAULT 'Food' CHECK (FoodType IN ('Food', 'Beverage')),
  BrandID INTEGER REFERENCES Brands (ID) ON DELETE SET NULL,
  ServingSize REAL CHECK (ServingSize IS NULL OR ServingSize > 0),
  ServingUnit TEXT,
  ServingDescription TEXT,
  UPC TEXT CHECK (UPC IS NULL OR UPC GLOB '[0-9]*'),
  ImageURL TEXT,
  Description TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS FoodsUPC ON Foods (UPC) WHERE UPC IS NOT NULL;
CREATE TABLE IF NOT EXISTS Cuisines (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- cuisine:<name>
  ParentID INTEGER REFERENCES Cuisines (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS EstablishmentCuisines (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- <place key>><cuisine key>
  EstablishmentID INTEGER NOT NULL REFERENCES Establishments (ID) ON DELETE CASCADE,
  CuisineID INTEGER NOT NULL REFERENCES Cuisines (ID) ON DELETE CASCADE,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UNIQUE (EstablishmentID, CuisineID)
) STRICT;
CREATE INDEX IF NOT EXISTS EstablishmentCuisinesByCuisine ON EstablishmentCuisines (CuisineID);
CREATE TABLE IF NOT EXISTS Reviews (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PartySize INTEGER, -- spec column
  Spent REAL, -- spec column
  Ordered TEXT, -- spec column
  WouldReturn INTEGER CHECK (WouldReturn IS NULL OR WouldReturn IN (0, 1)), -- spec column
  EntityType TEXT NOT NULL,
  EntityID INTEGER,
  EntityKey TEXT,
  Rating INTEGER NOT NULL CHECK (Rating BETWEEN 1 AND 5),
  Title TEXT,
  Body TEXT,
  ReviewedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  IsVerified INTEGER NOT NULL DEFAULT 0 CHECK (IsVerified IN (0, 1)),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (((EntityID IS NOT NULL) + (EntityKey IS NOT NULL)) = 1)
) STRICT;
CREATE INDEX IF NOT EXISTS ReviewsByEntity ON Reviews (EntityType, EntityKey, ReviewedAt);

-------------------------------------------------------------------------------- Budget and Taxes (Finances)

-- Budget and Taxes (December 16): your accounts (last four only, never a full number), what
-- came in and went out (typed, or from a bank's CSV file: Seymour never signs in to a bank), a
-- monthly plan by spending line, and each tax year's documents and returns (commons 1.22.1
-- Accounts, Transactions, Budgets, BudgetLines, TaxReturns, TaxDocuments). Spending is negative,
-- like a bank shows it, in Transactions and BudgetLines both. One budget, budget:monthly, repeats
-- every month. Seymour's own Transactions.BudgetLineID files a transaction under a spending line:
-- Seymour's Categories file what you follow, so spending can't share them. Tax rows with no
-- PersonID are yours.
CREATE TABLE IF NOT EXISTS Accounts (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- acct:<name>
  RetirementPlanType TEXT CHECK (RetirementPlanType IS NULL OR RetirementPlanType IN ('401(k)', '403(b)', '457(b)', 'TSP', 'Traditional IRA', 'Roth IRA', 'SEP or Solo 401(k)', 'Pension', 'Social Security', 'HSA', 'Other')), -- spec column
  ContributionPercent REAL, -- spec column
  EmployerMatch TEXT, -- spec column
  VestedDate TEXT CHECK (VestedDate IS NULL OR VestedDate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  MonthlyBenefitEstimate REAL, -- spec column
  Beneficiaries TEXT, -- spec column
  BeneficiariesCheckedDate TEXT CHECK (BeneficiariesCheckedDate IS NULL OR BeneficiariesCheckedDate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  Balance REAL, -- spec column
  BalanceDate TEXT CHECK (BalanceDate IS NULL OR BalanceDate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  ContributionType TEXT CHECK (ContributionType IS NULL OR ContributionType IN ('Pre-tax', 'Roth', 'After-tax', 'Mixed')), -- spec column
  YearToDate REAL, -- spec column
  InvestedIn TEXT, -- spec column
  ExpenseRatio REAL, -- spec column
  AccountLastFour TEXT CHECK (AccountLastFour IS NULL OR length(AccountLastFour) <= 4), -- spec column
  OrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  AccountType TEXT NOT NULL CHECK (AccountType IN ('Checking', 'Savings', 'Credit Card', 'Loan', 'Mortgage', 'Investment', 'Retirement', 'Cash', 'Crypto Wallet', 'Other')),
  LastFour TEXT CHECK (LastFour IS NULL OR length(LastFour) <= 4), -- never the whole number
  CurrencyCode TEXT NOT NULL DEFAULT 'USD',
  OpeningBalance REAL NOT NULL DEFAULT 0,
  OpeningDate TEXT CHECK (OpeningDate IS NULL OR OpeningDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CreditLimit REAL,
  InterestRate REAL,
  IsClosed INTEGER NOT NULL DEFAULT 0 CHECK (IsClosed IN (0, 1)),
  ClosedDate TEXT CHECK (ClosedDate IS NULL OR ClosedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS Budgets (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- budget:monthly
  Name TEXT NOT NULL,
  PeriodType TEXT NOT NULL DEFAULT 'Monthly' CHECK (PeriodType IN ('Weekly', 'Monthly', 'Quarterly', 'Annually', 'Custom')),
  StartDate TEXT NOT NULL CHECK (StartDate GLOB '[0-9][0-9][0-9][0-9]*'),
  EndDate TEXT CHECK (EndDate IS NULL OR EndDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CurrencyCode TEXT NOT NULL DEFAULT 'USD',
  IsActive INTEGER NOT NULL DEFAULT 1 CHECK (IsActive IN (0, 1)),
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (EndDate IS NULL OR EndDate >= StartDate)
) STRICT;
CREATE TABLE IF NOT EXISTS BudgetLines (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- line:<name>
  Kind TEXT CHECK (Kind IS NULL OR Kind IN ('Needs', 'Wants', 'Savings', 'Debt', 'Giving', 'Income')), -- spec column
  Notes TEXT, -- spec column
  BudgetID INTEGER NOT NULL REFERENCES Budgets (ID) ON DELETE CASCADE,
  CategoryID INTEGER REFERENCES Categories (ID) ON DELETE SET NULL,
  AccountID INTEGER REFERENCES Accounts (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  PlannedAmount REAL NOT NULL,     -- a month's plan; spending is negative
  RollsOver INTEGER NOT NULL DEFAULT 0 CHECK (RollsOver IN (0, 1)),
  AlertPercent REAL,
  SortOrder INTEGER,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS Transactions (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- tx:<account>:<date>:<cents>:<payee>:<n> from a bank file; tx:<random> typed
  ScheduleCLine TEXT CHECK (ScheduleCLine IS NULL OR ScheduleCLine IN ('Advertising', 'Car and truck', 'Contract labor', 'Insurance', 'Office', 'Supplies', 'Software', 'Travel', 'Meals', 'Utilities', 'Other')), -- spec column
  Category TEXT, -- spec column
  PaymentMethod TEXT CHECK (PaymentMethod IS NULL OR PaymentMethod IN ('Card', 'Bank transfer', 'Cash', 'Check', 'PayPal', 'Other')), -- spec column
  BusinessPercent REAL, -- spec column
  RowTab TEXT, -- spec column
  AccountID INTEGER NOT NULL REFERENCES Accounts (ID) ON DELETE CASCADE,
  TransactionDate TEXT NOT NULL CHECK (TransactionDate GLOB '[0-9][0-9][0-9][0-9]*'),
  PostedDate TEXT CHECK (PostedDate IS NULL OR PostedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  Amount REAL NOT NULL,            -- spending is negative
  PayeeName TEXT,
  PayeeOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  PayeePersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  CategoryID INTEGER REFERENCES Categories (ID) ON DELETE SET NULL,
  BudgetLineID INTEGER REFERENCES BudgetLines (ID) ON DELETE SET NULL, -- Seymour's own: the spending line it's filed under
  PersonOrganizationID INTEGER REFERENCES PersonOrganizations (ID) ON DELETE SET NULL,
  RecurringTransactionID INTEGER REFERENCES RecurringTransactions (ID) ON DELETE SET NULL,
  TransferTransactionID INTEGER REFERENCES Transactions (ID) ON DELETE SET NULL,
  Quantity REAL,
  UnitPrice REAL,
  Status TEXT NOT NULL DEFAULT 'Pending' CHECK (Status IN ('Pending', 'Cleared', 'Reconciled')),
  ExternalID TEXT,
  IsTaxDeductible INTEGER NOT NULL DEFAULT 0 CHECK (IsTaxDeductible IN (0, 1)),
  ReceiptURL TEXT,
  Notes TEXT,
  InvestmentID INTEGER REFERENCES Investments (ID) ON DELETE SET NULL,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (((PayeeOrganizationID IS NOT NULL) + (PayeePersonID IS NOT NULL)) <= 1)
) STRICT;
CREATE TABLE IF NOT EXISTS TaxReturns (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- taxreturn:<year>:<jurisdiction>
  PersonID INTEGER REFERENCES People (ID) ON DELETE CASCADE,
  SpousePersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  TaxYear INTEGER NOT NULL,
  Jurisdiction TEXT NOT NULL DEFAULT 'Federal' CHECK (Jurisdiction IN ('Federal', 'State', 'Local')),
  FilingStatus TEXT CHECK (FilingStatus IS NULL OR FilingStatus IN ('Single', 'Married Filing Jointly', 'Married Filing Separately', 'Head of Household', 'Qualifying Surviving Spouse')),
  Status TEXT NOT NULL DEFAULT 'Not Started' CHECK (Status IN ('Not Started', 'In Progress', 'Filed', 'Accepted', 'Rejected')),
  FiledDate TEXT CHECK (FiledDate IS NULL OR FiledDate GLOB '[0-9][0-9][0-9][0-9]*'),
  RefundOrAmountOwed REAL,         -- positive = refund
  FileURL TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS TaxDocuments (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE CASCADE,
  TaxReturnID INTEGER REFERENCES TaxReturns (ID) ON DELETE SET NULL,
  TaxYear INTEGER NOT NULL,
  DocumentType TEXT NOT NULL CHECK (DocumentType IN ('W-2', '1099-NEC', '1099-MISC', '1099-INT', '1099-DIV', '1099-B', '1098', '1095', 'Other')),
  IssuerOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  Amount REAL,
  ReceivedDate TEXT CHECK (ReceivedDate IS NULL OR ReceivedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  FileURL TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS TransactionsByAccount ON Transactions (AccountID, TransactionDate);
CREATE INDEX IF NOT EXISTS TransactionsByDate ON Transactions (TransactionDate);
CREATE INDEX IF NOT EXISTS TransactionsByBudgetLine ON Transactions (BudgetLineID, TransactionDate);
CREATE INDEX IF NOT EXISTS BudgetLinesByBudget ON BudgetLines (BudgetID);
CREATE INDEX IF NOT EXISTS TaxDocumentsByYear ON TaxDocuments (TaxYear);


-------------------------------------------------------------------------------- Insurance and Investments (Finances)

-- Insurance, Investments and Net worth (Round 2, December 16; commons 1.24.0 InsurancePolicies,
-- InsuredPeople, InsuredAssets, InsuredPets, Assets, AssetValuations, Investments,
-- AccountBalances, SavingsGoals). A policy keeps only its number's last four characters. What a
-- policy covers is a row per person, pet or asset. Assets are what you own that's worth something
-- (a home, a vehicle, valuables): Vehicles, Homes, Belongings and CollectibleItems point to theirs
-- (AssetID), so a car is one asset whether Vehicles, Insurance or Net worth shows it. An asset's
-- value is its newest valuation, else what it cost. A holding's price is typed, read from a
-- brokerage's positions file, or, for crypto, Coinbase's public rates; nothing signs in to a
-- brokerage. Balances are statement balances, for net worth over time.
CREATE TABLE IF NOT EXISTS InsurancePolicies (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- policy:<random>
  InsurerOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL, -- spec column
  PolicyLastFour TEXT CHECK (PolicyLastFour IS NULL OR length(PolicyLastFour) <= 4), -- spec column
  BillingFrequency TEXT CHECK (BillingFrequency IS NULL OR BillingFrequency IN ('Monthly', 'Quarterly', 'Twice a year', 'Yearly')), -- spec column
  AgentPhone TEXT, -- spec column
  RowTab TEXT, -- spec column
  ProviderOrganizationID INTEGER NOT NULL REFERENCES Organizations (ID),
  PolicyType TEXT NOT NULL CHECK (PolicyType IN ('Health', 'Dental', 'Vision', 'Auto', 'Renters', 'Homeowners', 'Life', 'Disability', 'Pet', 'Travel', 'Other')),
  Name TEXT,
  LastFour TEXT CHECK (LastFour IS NULL OR length(LastFour) <= 4), -- never the whole policy number
  Status TEXT NOT NULL DEFAULT 'Active' CHECK (Status IN ('Pending', 'Active', 'Lapsed', 'Cancelled')), -- (its API's spelling)
  Premium REAL CHECK (Premium IS NULL OR Premium >= 0),
  PremiumFrequency TEXT CHECK (PremiumFrequency IS NULL OR PremiumFrequency IN ('Monthly', 'Quarterly', 'Semiannually', 'Annually')),
  Deductible REAL CHECK (Deductible IS NULL OR Deductible >= 0),
  OutOfPocketMax REAL CHECK (OutOfPocketMax IS NULL OR OutOfPocketMax >= 0),
  CoverageAmount REAL CHECK (CoverageAmount IS NULL OR CoverageAmount >= 0),
  CurrencyCode TEXT,
  StartDate TEXT CHECK (StartDate IS NULL OR StartDate GLOB '[0-9][0-9][0-9][0-9]*'),
  RenewalDate TEXT CHECK (RenewalDate IS NULL OR RenewalDate GLOB '[0-9][0-9][0-9][0-9]*'),
  EndDate TEXT CHECK (EndDate IS NULL OR EndDate GLOB '[0-9][0-9][0-9][0-9]*'),
  DocumentURL TEXT,
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS InsurancePoliciesByProvider ON InsurancePolicies (ProviderOrganizationID);
CREATE TABLE IF NOT EXISTS InsuredPeople (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- <policy key>>person:<person key>
  PolicyID INTEGER NOT NULL REFERENCES InsurancePolicies (ID) ON DELETE CASCADE,
  PersonID INTEGER NOT NULL REFERENCES People (ID) ON DELETE CASCADE,
  Role TEXT NOT NULL CHECK (Role IN ('Policyholder', 'Insured', 'Dependent', 'Beneficiary')),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UNIQUE (PolicyID, PersonID, Role)
) STRICT;
CREATE INDEX IF NOT EXISTS InsuredPeopleByPerson ON InsuredPeople (PersonID);
CREATE TABLE IF NOT EXISTS Assets (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- asset:<name>, or asset:<vehicle, home or item key>
  Name TEXT NOT NULL,
  AssetType TEXT NOT NULL CHECK (AssetType IN ('Real Estate', 'Vehicle', 'Electronics', 'Jewelry', 'Collectible', 'Furniture', 'Other')),
  Identifier TEXT,                 -- a serial number or VIN, never a secret
  LoanAccountID INTEGER REFERENCES Accounts (ID) ON DELETE SET NULL,
  PurchaseDate TEXT CHECK (PurchaseDate IS NULL OR PurchaseDate GLOB '[0-9][0-9][0-9][0-9]*'),
  PurchasePrice REAL CHECK (PurchasePrice IS NULL OR PurchasePrice >= 0),
  CurrencyCode TEXT,
  IsSold INTEGER NOT NULL DEFAULT 0 CHECK (IsSold IN (0, 1)),
  SoldDate TEXT CHECK (SoldDate IS NULL OR SoldDate GLOB '[0-9][0-9][0-9][0-9]*'),
  SalePrice REAL CHECK (SalePrice IS NULL OR SalePrice >= 0),
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS AssetsByLoan ON Assets (LoanAccountID);
CREATE TABLE IF NOT EXISTS InsuredAssets (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- <policy key>><asset key>
  PolicyID INTEGER NOT NULL REFERENCES InsurancePolicies (ID) ON DELETE CASCADE,
  AssetID INTEGER NOT NULL REFERENCES Assets (ID) ON DELETE CASCADE,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UNIQUE (PolicyID, AssetID)
) STRICT;
CREATE INDEX IF NOT EXISTS InsuredAssetsByAsset ON InsuredAssets (AssetID);
CREATE TABLE IF NOT EXISTS InsuredPets (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- <policy key>><pet key>
  PolicyID INTEGER NOT NULL REFERENCES InsurancePolicies (ID) ON DELETE CASCADE,
  PetID INTEGER NOT NULL REFERENCES Pets (ID) ON DELETE CASCADE,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UNIQUE (PolicyID, PetID)
) STRICT;
CREATE INDEX IF NOT EXISTS InsuredPetsByPet ON InsuredPets (PetID);
CREATE TABLE IF NOT EXISTS AssetValuations (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- <asset key>@<date>
  AssetID INTEGER NOT NULL REFERENCES Assets (ID) ON DELETE CASCADE,
  ValuationDate TEXT NOT NULL CHECK (ValuationDate GLOB '[0-9][0-9][0-9][0-9]*'),
  Value REAL NOT NULL CHECK (Value >= 0),
  Source TEXT CHECK (Source IS NULL OR Source IN ('Purchase', 'Appraisal', 'Estimate', 'Market')),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS AssetValuationsByAsset ON AssetValuations (AssetID, ValuationDate);
CREATE TABLE IF NOT EXISTS Investments (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- <account key>><symbol>, or <account key>>holding:<name>
  PurchaseDate TEXT CHECK (PurchaseDate IS NULL OR PurchaseDate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  Notes TEXT, -- spec column
  AccountID INTEGER NOT NULL REFERENCES Accounts (ID) ON DELETE CASCADE,
  InvestmentType TEXT NOT NULL CHECK (InvestmentType IN ('Stock', 'ETF', 'Mutual Fund', 'Bond', 'Crypto', 'CD', 'Other')),
  Symbol TEXT,
  Name TEXT NOT NULL,
  OrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  Quantity REAL NOT NULL DEFAULT 0 CHECK (Quantity >= 0),
  CostBasis REAL,
  CurrentPrice REAL CHECK (CurrentPrice IS NULL OR CurrentPrice >= 0),
  PriceAsOf INTEGER,               -- UTC milliseconds
  CurrencyCode TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS InvestmentsAccountSymbol ON Investments (AccountID, Symbol) WHERE Symbol IS NOT NULL;
CREATE TABLE IF NOT EXISTS AccountBalances (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- <account key>@<date>
  Contributions REAL, -- spec column
  Notes TEXT, -- spec column
  AccountID INTEGER NOT NULL REFERENCES Accounts (ID) ON DELETE CASCADE,
  BalanceDate TEXT NOT NULL CHECK (BalanceDate GLOB '[0-9][0-9][0-9][0-9]*'),
  Balance REAL NOT NULL,           -- what you owe is negative, as a statement shows it
  Source TEXT CHECK (Source IS NULL OR Source IN ('Statement', 'Manual', 'Import')),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UNIQUE (AccountID, BalanceDate)
) STRICT;
CREATE TABLE IF NOT EXISTS SavingsGoals (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- goal:<random>
  Name TEXT NOT NULL,
  AccountID INTEGER REFERENCES Accounts (ID) ON DELETE SET NULL,
  TargetAmount REAL NOT NULL CHECK (TargetAmount > 0),
  CurrencyCode TEXT NOT NULL DEFAULT 'USD',
  TargetDate TEXT CHECK (TargetDate IS NULL OR TargetDate GLOB '[0-9][0-9][0-9][0-9]*'),
  StartingAmount REAL NOT NULL DEFAULT 0,
  Status TEXT NOT NULL DEFAULT 'Active' CHECK (Status IN ('Active', 'Reached', 'Paused', 'Cancelled')), -- (its API's spelling)
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS SavingsGoalsByAccount ON SavingsGoals (AccountID);
-- Devices and Websites (Technology; modules redesign, December 16): commons 1.22.1
-- HardwareCategories, HardwareModels, HardwareItems, OnlineAccounts, Domains and Websites.
-- HardwareCategories is a short standard list: the same rows on every device, so it never syncs
-- and HardwareModels.HardwareCategoryID means the same kind everywhere. A model is keyed by its
-- maker and name ("model:<maker>:<model>"), so two devices typing the same phone share one row,
-- and its EndOfSupportDate (when updates stop) is said once for every device of that model.
-- OnlineAccounts never hold a password: only the name of the password manager's entry.
CREATE TABLE IF NOT EXISTS HardwareCategories (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  ParentID INTEGER REFERENCES HardwareCategories (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  Description TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
INSERT OR IGNORE INTO HardwareCategories (ID, Key, Name) VALUES (1, 'hwkind:laptop', 'Laptop');
INSERT OR IGNORE INTO HardwareCategories (ID, Key, Name) VALUES (2, 'hwkind:desktop', 'Desktop');
INSERT OR IGNORE INTO HardwareCategories (ID, Key, Name) VALUES (3, 'hwkind:phone', 'Phone');
INSERT OR IGNORE INTO HardwareCategories (ID, Key, Name) VALUES (4, 'hwkind:tablet', 'Tablet');
INSERT OR IGNORE INTO HardwareCategories (ID, Key, Name) VALUES (5, 'hwkind:watch', 'Watch');
INSERT OR IGNORE INTO HardwareCategories (ID, Key, Name) VALUES (6, 'hwkind:headphones', 'Headphones');
INSERT OR IGNORE INTO HardwareCategories (ID, Key, Name) VALUES (7, 'hwkind:speaker', 'Speaker');
INSERT OR IGNORE INTO HardwareCategories (ID, Key, Name) VALUES (8, 'hwkind:router', 'Router');
INSERT OR IGNORE INTO HardwareCategories (ID, Key, Name) VALUES (9, 'hwkind:smart-home', 'Smart home');
INSERT OR IGNORE INTO HardwareCategories (ID, Key, Name) VALUES (10, 'hwkind:tv', 'TV');
INSERT OR IGNORE INTO HardwareCategories (ID, Key, Name) VALUES (11, 'hwkind:streaming-device', 'Streaming device');
INSERT OR IGNORE INTO HardwareCategories (ID, Key, Name) VALUES (12, 'hwkind:game-console', 'Game console');
INSERT OR IGNORE INTO HardwareCategories (ID, Key, Name) VALUES (13, 'hwkind:printer', 'Printer');
INSERT OR IGNORE INTO HardwareCategories (ID, Key, Name) VALUES (14, 'hwkind:camera', 'Camera');
INSERT OR IGNORE INTO HardwareCategories (ID, Key, Name) VALUES (15, 'hwkind:storage', 'Storage');
INSERT OR IGNORE INTO HardwareCategories (ID, Key, Name) VALUES (16, 'hwkind:other', 'Other');
CREATE TABLE IF NOT EXISTS HardwareModels (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  ManufacturerOrganizationID INTEGER NOT NULL REFERENCES Organizations (ID) ON DELETE CASCADE,
  BrandID INTEGER REFERENCES Brands (ID) ON DELETE SET NULL,
  HardwareCategoryID INTEGER NOT NULL REFERENCES HardwareCategories (ID),
  Name TEXT NOT NULL,
  ModelNumber TEXT,
  ReleaseDate TEXT CHECK (ReleaseDate IS NULL OR ReleaseDate GLOB '[0-9][0-9][0-9][0-9]*'),
  EndOfSupportDate TEXT CHECK (EndOfSupportDate IS NULL OR EndOfSupportDate GLOB '[0-9][0-9][0-9][0-9]*'),
  ProductURL TEXT,
  ManualURL TEXT,
  ImageURL TEXT,
  Description TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS HardwareModelsByMaker ON HardwareModels (ManufacturerOrganizationID);
CREATE TABLE IF NOT EXISTS HardwareItems (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  HardwareModelID INTEGER NOT NULL REFERENCES HardwareModels (ID) ON DELETE CASCADE,
  ParentItemID INTEGER REFERENCES HardwareItems (ID) ON DELETE SET NULL,
  Name TEXT,
  SerialNumber TEXT,
  AssetTag TEXT,
  Status TEXT NOT NULL DEFAULT 'In Use' CHECK (Status IN ('In Use', 'In Storage', 'In Repair', 'Retired', 'Lost', 'Sold')),
  AssignedPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  PurchaseDate TEXT CHECK (PurchaseDate IS NULL OR PurchaseDate GLOB '[0-9][0-9][0-9][0-9]*'),
  PurchasePrice REAL,
  CurrencyCode TEXT,
  VendorOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  WarrantyEndDate TEXT CHECK (WarrantyEndDate IS NULL OR WarrantyEndDate GLOB '[0-9][0-9][0-9][0-9]*'),
  Hostname TEXT,
  IPAddress TEXT,
  MACAddress TEXT,
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS HardwareItemsByModel ON HardwareItems (HardwareModelID);
CREATE TABLE IF NOT EXISTS OnlineAccounts (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  LegacySetting TEXT CHECK (LegacySetting IS NULL OR LegacySetting IN ('Set', 'Not set', 'Not offered')), -- spec column
  LegacyWish TEXT CHECK (LegacyWish IS NULL OR LegacyWish IN ('Memorialize', 'Delete', 'Download for family', 'Transfer')), -- spec column
  LegacyPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL, -- spec column
  AccountType TEXT CHECK (AccountType IS NULL OR AccountType IN ('Email', 'Bank', 'Shopping', 'Social', 'Work', 'Government', 'Health', 'Utility', 'Streaming', 'Other')), -- spec column
  HasPasskey INTEGER CHECK (HasPasskey IS NULL OR HasPasskey IN (0, 1)), -- spec column
  RecoveryPhoneLastFour TEXT CHECK (RecoveryPhoneLastFour IS NULL OR length(RecoveryPhoneLastFour) <= 4), -- spec column
  PrivacyCheckedDate TEXT CHECK (PrivacyCheckedDate IS NULL OR PrivacyCheckedDate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  ProfileURL TEXT, -- spec column
  Visibility TEXT CHECK (Visibility IS NULL OR Visibility IN ('Public', 'Friends', 'Private')), -- spec column
  LastPostDate TEXT CHECK (LastPostDate IS NULL OR LastPostDate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  RowTab TEXT, -- spec column
  OrganizationID INTEGER NOT NULL REFERENCES Organizations (ID) ON DELETE CASCADE,
  Username TEXT,
  LoginEmail TEXT,
  MFAEnabled INTEGER NOT NULL DEFAULT 0 CHECK (MFAEnabled IN (0, 1)),
  MFAMethod TEXT CHECK (MFAMethod IS NULL OR MFAMethod IN ('App', 'SMS', 'Email', 'Security Key', 'Passkey')),
  PasswordManagerEntry TEXT,       -- the entry's name in a password manager, never the password
  RecoveryEmail TEXT,
  LastPasswordChangeDate TEXT CHECK (LastPasswordChangeDate IS NULL OR LastPasswordChangeDate GLOB '[0-9][0-9][0-9][0-9]*'),
  Status TEXT NOT NULL DEFAULT 'Active' CHECK (Status IN ('Active', 'Closed')),
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS OnlineAccountsByOrganization ON OnlineAccounts (OrganizationID);
CREATE TABLE IF NOT EXISTS Domains (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,        -- "domain:<name>"
  Name TEXT NOT NULL,              -- lowercase
  RegistrarOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  DNSProviderOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  RegisteredDate TEXT CHECK (RegisteredDate IS NULL OR RegisteredDate GLOB '[0-9][0-9][0-9][0-9]*'),
  ExpirationDate TEXT CHECK (ExpirationDate IS NULL OR ExpirationDate GLOB '[0-9][0-9][0-9][0-9]*'),
  IsAutoRenew INTEGER NOT NULL DEFAULT 1 CHECK (IsAutoRenew IN (0, 1)),
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS Websites (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  URL TEXT NOT NULL,
  DomainID INTEGER REFERENCES Domains (ID) ON DELETE SET NULL,
  Status TEXT NOT NULL DEFAULT 'In Development' CHECK (Status IN ('Planned', 'In Development', 'Live', 'Paused', 'Retired')),
  LaunchedDate TEXT CHECK (LaunchedDate IS NULL OR LaunchedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS WebsitesByDomain ON Websites (DomainID);

-- Gifts and Notebook (Personal and Planning; modules redesign, December 16): commons 1.22.1
-- Occasions, GiftIdeas, Gifts and Notes. A yearly occasion keeps its MonthDay (MM-DD); the next
-- date is worked out, never stored. A note may be about one record (EntityType and EntityKey: a
-- table and its row's Key), or about nothing.
CREATE TABLE IF NOT EXISTS Occasions (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  OccasionType TEXT NOT NULL CHECK (OccasionType IN ('Birthday', 'Anniversary', 'Holiday', 'Graduation', 'Wedding', 'Baby', 'Memorial', 'Other')),
  OccasionDate TEXT CHECK (OccasionDate IS NULL OR OccasionDate GLOB '[0-9][0-9][0-9][0-9]*'),
  MonthDay TEXT CHECK (MonthDay IS NULL OR MonthDay GLOB '[01][0-9]-[0-3][0-9]'),
  RemindDaysBefore INTEGER CHECK (RemindDaysBefore IS NULL OR RemindDaysBefore BETWEEN 0 AND 365),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS OccasionsByPerson ON Occasions (PersonID);
CREATE TABLE IF NOT EXISTS GiftIdeas (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  ForPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  URL TEXT,
  EstimatedPrice REAL,
  CurrencyCode TEXT,
  Priority TEXT CHECK (Priority IS NULL OR Priority IN ('Low', 'Medium', 'High')),
  Status TEXT NOT NULL DEFAULT 'Idea' CHECK (Status IN ('Idea', 'Purchased', 'Given', 'Dropped')),
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS GiftIdeasByPerson ON GiftIdeas (ForPersonID);
CREATE TABLE IF NOT EXISTS Gifts (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  StoreName TEXT, -- spec column
  ThankYouSent INTEGER CHECK (ThankYouSent IS NULL OR ThankYouSent IN (0, 1)), -- spec column
  Notes TEXT, -- spec column
  Direction TEXT NOT NULL CHECK (Direction IN ('Given', 'Received')),
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  OccasionID INTEGER REFERENCES Occasions (ID) ON DELETE SET NULL,
  GiftIdeaID INTEGER REFERENCES GiftIdeas (ID) ON DELETE SET NULL,
  Description TEXT NOT NULL,
  GiftDate TEXT CHECK (GiftDate IS NULL OR GiftDate GLOB '[0-9][0-9][0-9][0-9]*'),
  Cost REAL,
  CurrencyCode TEXT,
  ThankYouSentAt INTEGER,          -- UTC milliseconds
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS GiftsByPerson ON Gifts (PersonID);
CREATE INDEX IF NOT EXISTS GiftsByDate ON Gifts (GiftDate);
CREATE TABLE IF NOT EXISTS Notes (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  MeetingDate TEXT CHECK (MeetingDate IS NULL OR MeetingDate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  WithPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL, -- spec column
  ActionItems TEXT, -- spec column
  NextMeetingDate TEXT CHECK (NextMeetingDate IS NULL OR NextMeetingDate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  RowTab TEXT, -- spec column
  Tags TEXT, -- spec column
  SourceURL TEXT, -- spec column
  EntityType TEXT,                 -- a table, when the note is about one of its rows
  EntityID INTEGER,
  EntityKey TEXT,                  -- that row's Key
  Name TEXT,
  Content TEXT NOT NULL,
  Format TEXT NOT NULL DEFAULT 'Plain Text' CHECK (Format IN ('Plain Text', 'Markdown', 'HTML')),
  IsPinned INTEGER NOT NULL DEFAULT 0 CHECK (IsPinned IN (0, 1)),
  IsArchived INTEGER NOT NULL DEFAULT 0 CHECK (IsArchived IN (0, 1)),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS NotesByEntity ON Notes (EntityType, EntityKey) WHERE EntityKey IS NOT NULL;

-- Trips and Flights (Travel, December 16): commons Trips, Reservations, ItineraryItems,
-- PackingItems, Airports and FlightSegments. A trip's dates are whole days; a booking or a
-- plan's times are UTC milliseconds. A flight is a Reservation (type Flight) with one
-- FlightSegment per leg; its times are the airports' own, kept as UTC milliseconds with the
-- airport's IANA time zone on Airports. Airports aren't loaded as a list: a row is made the
-- first time a flight uses its code, from the static airports file (commons' airportsdata
-- list), keyed airport:<IATA code>, and syncs like any other row. A confirmation code keeps
-- its last four characters only.
CREATE TABLE IF NOT EXISTS Trips (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  EmergencyPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL, -- spec column
  TripKind TEXT CHECK (TripKind IS NULL OR TripKind IN ('Day hike', 'Backpacking', 'Camping', 'Paddling', 'Climbing', 'Skiing', 'Other')), -- spec column
  TrailheadName TEXT, -- spec column
  ReturnBy INTEGER, -- spec column
  PermitNumber TEXT, -- spec column
  RowTab TEXT, -- spec column
  Name TEXT NOT NULL,
  Description TEXT,
  Purpose TEXT CHECK (Purpose IS NULL OR Purpose IN ('Leisure', 'Business', 'Family', 'Event', 'Other')),
  Status TEXT NOT NULL DEFAULT 'Planning' CHECK (Status IN ('Planning', 'Booked', 'In Progress', 'Completed', 'Cancelled')),
  StartDate TEXT CHECK (StartDate IS NULL OR StartDate GLOB '[0-9][0-9][0-9][0-9]*'),
  EndDate TEXT CHECK (EndDate IS NULL OR EndDate GLOB '[0-9][0-9][0-9][0-9]*'),
  EstimatedCost REAL CHECK (EstimatedCost IS NULL OR EstimatedCost >= 0),
  CurrencyCode TEXT,
  CoverImageURL TEXT,
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS Reservations (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  TripID INTEGER REFERENCES Trips (ID) ON DELETE SET NULL,
  ReservationType TEXT NOT NULL CHECK (ReservationType IN ('Flight', 'Lodging', 'Car Rental', 'Train', 'Bus', 'Ferry', 'Cruise', 'Tour', 'Restaurant', 'Event', 'Other')),
  Name TEXT NOT NULL,
  ProviderOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  BookedViaOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  ConfirmationCode TEXT CHECK (ConfirmationCode IS NULL OR length(ConfirmationCode) <= 4),
  Status TEXT NOT NULL DEFAULT 'Confirmed' CHECK (Status IN ('Pending', 'Confirmed', 'Cancelled', 'Completed')),
  StartAt INTEGER,
  StartTimeZone TEXT,
  EndAt INTEGER,
  EndTimeZone TEXT,
  PartySize INTEGER CHECK (PartySize IS NULL OR PartySize > 0),
  Details TEXT,
  Cost REAL CHECK (Cost IS NULL OR Cost >= 0),
  CurrencyCode TEXT,
  IsPaid INTEGER NOT NULL DEFAULT 0 CHECK (IsPaid IN (0, 1)),
  CancellationDeadline INTEGER,
  BookingURL TEXT,
  DocumentURL TEXT,
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS ReservationsByTrip ON Reservations (TripID);
CREATE INDEX IF NOT EXISTS ReservationsByProvider ON Reservations (ProviderOrganizationID);
CREATE INDEX IF NOT EXISTS ReservationsByBookedVia ON Reservations (BookedViaOrganizationID);
CREATE TABLE IF NOT EXISTS ItineraryItems (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  TripID INTEGER NOT NULL REFERENCES Trips (ID) ON DELETE CASCADE,
  ReservationID INTEGER REFERENCES Reservations (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  ItemType TEXT CHECK (ItemType IS NULL OR ItemType IN ('Activity', 'Sightseeing', 'Meal', 'Transport', 'Meeting', 'Free Time', 'Other')),
  StartAt INTEGER,
  EndAt INTEGER,
  TimeZone TEXT,
  Cost REAL CHECK (Cost IS NULL OR Cost >= 0),
  CurrencyCode TEXT,
  URL TEXT,
  SortOrder INTEGER,
  Notes TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS ItineraryItemsByTrip ON ItineraryItems (TripID);
CREATE INDEX IF NOT EXISTS ItineraryItemsByReservation ON ItineraryItems (ReservationID);
CREATE TABLE IF NOT EXISTS PackingItems (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  ForPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL, -- spec column
  BagName TEXT, -- spec column
  IsCarryOn INTEGER CHECK (IsCarryOn IS NULL OR IsCarryOn IN (0, 1)), -- spec column
  TripID INTEGER NOT NULL REFERENCES Trips (ID) ON DELETE CASCADE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  Category TEXT CHECK (Category IS NULL OR Category IN ('Clothing', 'Toiletries', 'Electronics', 'Documents', 'Medication', 'Other')),
  Quantity INTEGER NOT NULL DEFAULT 1 CHECK (Quantity > 0),
  IsPacked INTEGER NOT NULL DEFAULT 0 CHECK (IsPacked IN (0, 1)),
  SortOrder INTEGER,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS PackingItemsByTrip ON PackingItems (TripID);
CREATE INDEX IF NOT EXISTS PackingItemsByPerson ON PackingItems (PersonID);
CREATE TABLE IF NOT EXISTS Airports (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Code TEXT NOT NULL UNIQUE,
  ICAOCode TEXT UNIQUE,
  Name TEXT NOT NULL,
  TimeZone TEXT NOT NULL,
  Latitude REAL,
  Longitude REAL,
  CountryCode TEXT,
  Region TEXT,
  City TEXT,
  ElevationFeet INTEGER,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS FlightSegments (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  ReservationID INTEGER NOT NULL REFERENCES Reservations (ID) ON DELETE CASCADE,
  SortOrder INTEGER NOT NULL DEFAULT 0,
  AirlineOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  FlightNumber TEXT,
  DepartureAirportID INTEGER NOT NULL REFERENCES Airports (ID),
  ArrivalAirportID INTEGER NOT NULL REFERENCES Airports (ID),
  DepartureAt INTEGER NOT NULL,
  ArrivalAt INTEGER NOT NULL,
  DepartureTerminal TEXT,
  CabinClass TEXT CHECK (CabinClass IS NULL OR CabinClass IN ('Economy', 'Premium Economy', 'Business', 'First')),
  Seats TEXT,
  Status TEXT CHECK (Status IS NULL OR Status IN ('Scheduled', 'Delayed', 'Departed', 'Arrived', 'Cancelled')),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS FlightSegmentsByReservation ON FlightSegments (ReservationID);
CREATE INDEX IF NOT EXISTS FlightSegmentsByAirline ON FlightSegments (AirlineOrganizationID);
CREATE INDEX IF NOT EXISTS FlightSegmentsByDeparture ON FlightSegments (DepartureAirportID);
CREATE INDEX IF NOT EXISTS FlightSegmentsByArrival ON FlightSegments (ArrivalAirportID);
CREATE INDEX IF NOT EXISTS FlightSegmentsByDepartureAt ON FlightSegments (DepartureAt);


-- A credit score you saw: the score, its model and bureau, where and when (Seymour’s own until
-- commons has one).
CREATE TABLE IF NOT EXISTS CreditScores (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Notes TEXT, -- spec column
  Score INTEGER NOT NULL CHECK (Score BETWEEN 250 AND 900),
  Model TEXT CHECK (Model IS NULL OR Model IN ('FICO 8', 'FICO 9', 'FICO 10', 'FICO Bankcard', 'FICO Auto', 'VantageScore 3', 'VantageScore 4', 'Other', 'FICO 10T')),
  Bureau TEXT CHECK (Bureau IS NULL OR Bureau IN ('Equifax', 'Experian', 'TransUnion')),
  Source TEXT CHECK (Source IS NULL OR length(Source) <= 120),
  ScoredDate TEXT NOT NULL CHECK (ScoredDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A credit report you pulled: the bureau, when, where from, and what was wrong (Seymour’s own
-- until commons has one).
CREATE TABLE IF NOT EXISTS CreditReports (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Accounts INTEGER, -- spec column
  HardInquiries INTEGER, -- spec column
  FileURL TEXT, -- spec column
  Bureau TEXT NOT NULL DEFAULT 'Equifax' CHECK (Bureau IN ('Equifax', 'Experian', 'TransUnion', 'ChexSystems', 'NCTUE', 'Innovis', 'Tenant screening', 'Employment screening')),
  PulledDate TEXT NOT NULL CHECK (PulledDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  Source TEXT CHECK (Source IS NULL OR length(Source) <= 120),
  IssuesFound TEXT CHECK (IssuesFound IS NULL OR length(IssuesFound) <= 2000),
  NextFreeDate TEXT CHECK (NextFreeDate IS NULL OR NextFreeDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A credit freeze at one bureau: frozen, thawed (until when) or not; never its PIN (Seymour’s own
-- until commons has one).
CREATE TABLE IF NOT EXISTS CreditFreezes (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Method TEXT CHECK (Method IS NULL OR Method IN ('Online', 'Phone', 'Mail')), -- spec column
  ConfirmationLastFour TEXT CHECK (ConfirmationLastFour IS NULL OR length(ConfirmationLastFour) <= 4), -- spec column
  Bureau TEXT NOT NULL DEFAULT 'Equifax' CHECK (Bureau IN ('Equifax', 'Experian', 'TransUnion', 'ChexSystems', 'NCTUE', 'Innovis')),
  Status TEXT NOT NULL DEFAULT 'Frozen' CHECK (Status IN ('Frozen', 'Thawed', 'Not Frozen', 'Fraud alert')),
  ChangedDate TEXT CHECK (ChangedDate IS NULL OR ChangedDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  ThawUntil TEXT CHECK (ThawUntil IS NULL OR ThawUntil GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 1000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A dispute you sent a bureau: what, when, when its answer is due, and how it ended (Seymour’s own
-- until commons has one).
CREATE TABLE IF NOT EXISTS CreditDisputes (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Creditor TEXT, -- spec column
  Method TEXT CHECK (Method IS NULL OR Method IN ('Online', 'Mail (certified)', 'Phone')), -- spec column
  TrackingNumber TEXT, -- spec column
  Item TEXT NOT NULL CHECK (length(Item) <= 200),
  Bureau TEXT CHECK (Bureau IS NULL OR Bureau IN ('Equifax', 'Experian', 'TransUnion', 'ChexSystems', 'NCTUE', 'Innovis')),
  SentDate TEXT NOT NULL CHECK (SentDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  ResponseDueDate TEXT CHECK (ResponseDueDate IS NULL OR ResponseDueDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  Outcome TEXT NOT NULL DEFAULT 'Waiting' CHECK (Outcome IN ('Waiting', 'Fixed', 'Verified', 'Removed', 'Escalated')),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 2000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- Something free you could get: money owed to you, a settlement, a help program, a giveaway,
-- sweepstakes, contest, sample, rebate or birthday freebie, with its link, worth, how often you
-- can enter, deadline and who can (Seymour’s own until commons has one).
CREATE TABLE IF NOT EXISTS FreeOpportunities (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL CHECK (length(Name) <= 200),
  OpportunityType TEXT NOT NULL DEFAULT 'Giveaway' CHECK (OpportunityType IN ('Money Owed', 'Settlement', 'Program', 'Giveaway', 'Sweepstakes', 'Contest', 'Sample', 'Rebate', 'Birthday', 'Other', 'Refund', 'Savings bond', 'Old retirement account', 'Free day')),
  URL TEXT CHECK (URL IS NULL OR URL GLOB 'https://*'),
  EstimatedValue REAL CHECK (EstimatedValue IS NULL OR EstimatedValue >= 0),
  EntryFrequency TEXT CHECK (EntryFrequency IS NULL OR EntryFrequency IN ('Once', 'Daily', 'Weekly', 'Monthly')),
  EndDate TEXT CHECK (EndDate IS NULL OR EndDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  Eligibility TEXT CHECK (Eligibility IS NULL OR length(Eligibility) <= 300),
  Status TEXT NOT NULL DEFAULT 'Found' CHECK (Status IN ('Found', 'Entering', 'Claimed', 'Won', 'Ended')),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 2000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- Something you won or got free: when, its worth, and the tax form to expect (Seymour’s own until
-- commons has one).
CREATE TABLE IF NOT EXISTS FreeWins (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Notes TEXT, -- spec column
  Prize TEXT NOT NULL CHECK (length(Prize) <= 200),
  FreeOpportunityID INTEGER REFERENCES FreeOpportunities (ID) ON DELETE SET NULL,
  WonDate TEXT NOT NULL CHECK (WonDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  Value REAL CHECK (Value IS NULL OR Value >= 0),
  TaxFormExpected TEXT CHECK (TaxFormExpected IS NULL OR TaxFormExpected IN ('None', '1099-MISC', 'W-2G')),
  ReceivedDate TEXT CHECK (ReceivedDate IS NULL OR ReceivedDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS FreeWinsByFreeOpportunity ON FreeWins (FreeOpportunityID);

-- Where money comes from: a job, gig, benefits, pension, rent or interest, with its usual amount,
-- how often, and its tax form (Seymour’s own until commons has one).
CREATE TABLE IF NOT EXISTS IncomeSources (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  ClaimAge REAL, -- spec column
  AmountAt62 REAL, -- spec column
  AmountAtFRA REAL, -- spec column
  AmountAt70 REAL, -- spec column
  StatementDate TEXT CHECK (StatementDate IS NULL OR StatementDate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  PayerOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL, -- spec column
  PensionType TEXT CHECK (PensionType IS NULL OR PensionType IN ('Monthly for life', 'Lump sum', 'Either')), -- spec column
  SurvivorPercent REAL, -- spec column
  HasCOLA INTEGER CHECK (HasCOLA IS NULL OR HasCOLA IN (0, 1)), -- spec column
  Phone TEXT, -- spec column
  Name TEXT NOT NULL CHECK (length(Name) <= 200),
  IncomeType TEXT NOT NULL DEFAULT 'Job' CHECK (IncomeType IN ('Job', 'Self-employment', 'Gig', 'Benefits', 'Pension', 'Rental', 'Interest', 'Dividends', 'Child Support', 'Other', 'Alimony')),
  ExpectedAmount REAL CHECK (ExpectedAmount IS NULL OR ExpectedAmount >= 0),
  Frequency TEXT CHECK (Frequency IS NULL OR Frequency IN ('Weekly', 'Biweekly', 'Semimonthly', 'Monthly', 'Quarterly', 'Annually', 'Irregular')),
  StartDate TEXT CHECK (StartDate IS NULL OR StartDate GLOB '[0-9][0-9][0-9][0-9]*'),
  EndDate TEXT CHECK (EndDate IS NULL OR EndDate GLOB '[0-9][0-9][0-9][0-9]*'),
  TaxForm TEXT CHECK (TaxForm IS NULL OR TaxForm IN ('W-2', '1099-NEC', '1099-K', '1099-INT', '1099-DIV', 'SSA-1099', '1099-R', 'None', '1099-MISC')),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 2000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A pay stub: gross, taxes and deductions withheld, and take-home (Seymour’s own until commons has
-- one).
CREATE TABLE IF NOT EXISTS PayStubs (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  IncomeSourceID INTEGER NOT NULL REFERENCES IncomeSources (ID) ON DELETE CASCADE,
  PayDate TEXT NOT NULL CHECK (PayDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  PeriodStart TEXT CHECK (PeriodStart IS NULL OR PeriodStart GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'), -- commons, December 19
  PeriodEnd TEXT CHECK (PeriodEnd IS NULL OR PeriodEnd GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'), -- commons, December 19
  Gross REAL NOT NULL CHECK (Gross >= 0),
  FederalIncomeTax REAL CHECK (FederalIncomeTax IS NULL OR FederalIncomeTax >= 0),
  StateIncomeTax REAL CHECK (StateIncomeTax IS NULL OR StateIncomeTax >= 0),
  LocalIncomeTax REAL CHECK (LocalIncomeTax IS NULL OR LocalIncomeTax >= 0), -- commons, December 19
  SocialSecurityTax REAL CHECK (SocialSecurityTax IS NULL OR SocialSecurityTax >= 0),
  MedicareTax REAL CHECK (MedicareTax IS NULL OR MedicareTax >= 0),
  RetirementContribution REAL CHECK (RetirementContribution IS NULL OR RetirementContribution >= 0),
  HealthInsurance REAL CHECK (HealthInsurance IS NULL OR HealthInsurance >= 0), -- commons, December 19
  OtherDeductions REAL CHECK (OtherDeductions IS NULL OR OtherDeductions >= 0),
  Net REAL NOT NULL CHECK (Net >= 0),
  Hours REAL CHECK (Hours IS NULL OR Hours BETWEEN 0 AND 400),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS PayStubsByIncomeSource ON PayStubs (IncomeSourceID);

-- What a debt costs: its kind, balance and when, minimum payment and due day, what was borrowed
-- over what term, and the servicer (Seymour’s own until commons has one; the account itself is
-- Accounts).
CREATE TABLE IF NOT EXISTS LoanDetails (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  AccountID INTEGER NOT NULL REFERENCES Accounts (ID) ON DELETE CASCADE,
  LoanType TEXT NOT NULL DEFAULT 'Credit Card' CHECK (LoanType IN ('Mortgage', 'Auto', 'Student', 'Personal', 'Medical', 'Credit Card', 'Buy Now Pay Later', 'Home Equity', 'Other')),
  StatementBalance REAL NOT NULL CHECK (StatementBalance >= 0),
  StatementDate TEXT CHECK (StatementDate IS NULL OR StatementDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  MinimumPayment REAL CHECK (MinimumPayment IS NULL OR MinimumPayment >= 0),
  PaymentDueDay INTEGER CHECK (PaymentDueDay IS NULL OR PaymentDueDay BETWEEN 1 AND 31),
  OriginalAmount REAL CHECK (OriginalAmount IS NULL OR OriginalAmount >= 0),
  TermMonths INTEGER CHECK (TermMonths IS NULL OR TermMonths BETWEEN 1 AND 480),
  StartDate TEXT CHECK (StartDate IS NULL OR StartDate GLOB '[0-9][0-9][0-9][0-9]*'),
  PayoffDate TEXT CHECK (PayoffDate IS NULL OR PayoffDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'), -- commons, December 19
  Servicer TEXT CHECK (Servicer IS NULL OR length(Servicer) <= 120),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 2000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS LoanDetailsByAccount ON LoanDetails (AccountID);

-- A daily nutrition target: which nutrient, at least, at most or about, and how much (Seymour’s
-- own until commons has one).
CREATE TABLE IF NOT EXISTS NutritionTargets (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Unit TEXT, -- spec column
  Reason TEXT, -- spec column
  Nutrient TEXT NOT NULL DEFAULT 'Calories' CHECK (Nutrient IN ('Calories', 'Protein', 'Carbohydrates', 'Fat', 'Fiber', 'Sugar', 'Sodium')),
  Direction TEXT NOT NULL DEFAULT 'About' CHECK (Direction IN ('At least', 'At most', 'About')),
  Amount REAL NOT NULL CHECK (Amount BETWEEN 0 AND 100000),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 1000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A dental treatment planned or done: which, the tooth, status, dates, cost and what insurance
-- pays (Seymour’s own until commons has one).
CREATE TABLE IF NOT EXISTS DentalTreatments (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Procedure TEXT NOT NULL DEFAULT 'Filling' CHECK (Procedure IN ('Cleaning', 'Filling', 'Crown', 'Root Canal', 'Extraction', 'Implant', 'Bridge', 'Dentures', 'Braces', 'Aligners', 'Night Guard', 'Whitening', 'X-rays', 'Deep Cleaning', 'Other')),
  Tooth TEXT CHECK (Tooth IS NULL OR length(Tooth) <= 60),
  Status TEXT NOT NULL DEFAULT 'Planned' CHECK (Status IN ('Planned', 'Scheduled', 'Done', 'Declined')),
  PlannedDate TEXT CHECK (PlannedDate IS NULL OR PlannedDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  DoneDate TEXT CHECK (DoneDate IS NULL OR DoneDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  Cost REAL CHECK (Cost IS NULL OR Cost >= 0),
  InsurancePays REAL CHECK (InsurancePays IS NULL OR InsurancePays >= 0),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 2000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A personal care routine (skin, hair, teeth, nails, shaving): when, its steps, and when you last
-- did it (Seymour’s own until commons has one).
CREATE TABLE IF NOT EXISTS CareRoutines (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  TimeOfDay TEXT CHECK (TimeOfDay IS NULL OR TimeOfDay IN ('Morning', 'Evening', 'Any time')), -- spec column
  Minutes INTEGER, -- spec column
  Name TEXT NOT NULL CHECK (length(Name) <= 200),
  Schedule TEXT NOT NULL DEFAULT 'Morning' CHECK (Schedule IN ('Morning', 'Evening', 'Daily', 'Weekly', 'Monthly', 'As Needed')),
  Steps TEXT CHECK (Steps IS NULL OR length(Steps) <= 2000),
  LastDoneDate TEXT CHECK (LastDoneDate IS NULL OR LastDoneDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 1000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A personal care product you use: kind, brand, when opened, when to replace it, price and where
-- you buy it (Seymour’s own until commons has one).
CREATE TABLE IF NOT EXISTS CareProducts (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL CHECK (length(Name) <= 200),
  ProductType TEXT NOT NULL DEFAULT 'Skin Care' CHECK (ProductType IN ('Toothpaste', 'Toothbrush', 'Floss', 'Mouthwash', 'Shampoo', 'Conditioner', 'Soap', 'Body Wash', 'Deodorant', 'Lotion', 'Sunscreen', 'Skin Care', 'Razor', 'Hair Care', 'Nail Care', 'Makeup', 'Other')),
  BrandName TEXT CHECK (BrandName IS NULL OR length(BrandName) <= 120),
  OpenedDate TEXT CHECK (OpenedDate IS NULL OR OpenedDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  ReplaceDate TEXT CHECK (ReplaceDate IS NULL OR ReplaceDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  Price REAL CHECK (Price IS NULL OR Price >= 0),
  StoreName TEXT CHECK (StoreName IS NULL OR length(StoreName) <= 120),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 1000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A grooming visit: haircut, barber, nails and more, where, when, cost and tip, and how often
-- (Seymour’s own until commons has one).
CREATE TABLE IF NOT EXISTS GroomingVisits (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  VisitType TEXT NOT NULL DEFAULT 'Haircut' CHECK (VisitType IN ('Haircut', 'Barber', 'Color', 'Nails', 'Brows', 'Waxing', 'Massage', 'Facial', 'Other')),
  PlaceName TEXT CHECK (PlaceName IS NULL OR length(PlaceName) <= 200),
  VisitAt INTEGER NOT NULL,
  Cost REAL CHECK (Cost IS NULL OR Cost >= 0),
  Tip REAL CHECK (Tip IS NULL OR Tip >= 0),
  RepeatEveryWeeks INTEGER CHECK (RepeatEveryWeeks IS NULL OR RepeatEveryWeeks BETWEEN 1 AND 52),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 1000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- Something that helps you through a hard time, in a personal coping and safety plan: warning
-- signs, calming steps, people and lines to reach (Seymour’s own until commons has one).
CREATE TABLE IF NOT EXISTS CopingTools (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  WhenToUse TEXT, -- spec column
  Minutes INTEGER, -- spec column
  SourceURL TEXT, -- spec column
  Name TEXT NOT NULL CHECK (length(Name) <= 200),
  ToolType TEXT NOT NULL DEFAULT 'Calming' CHECK (ToolType IN ('Warning Sign', 'Calming', 'Movement', 'Distraction', 'Grounding', 'Reach Out', 'Professional', 'Safe Place', 'Other', 'Reason to Live')),
  Steps TEXT CHECK (Steps IS NULL OR length(Steps) <= 2000),
  HelpfulRating INTEGER CHECK (HelpfulRating IS NULL OR HelpfulRating BETWEEN 1 AND 5),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A government body (legislature, department, agency, court or commission): its branch, level,
-- where, website and what it does for you. Commons’ GovernmentBodies, with a place’s name where
-- commons links Countries, States, Counties and Localities (Seymour’s own shape until it uses the
-- places tables).
CREATE TABLE IF NOT EXISTS GovernmentBodies (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  OrganizationID INTEGER NOT NULL REFERENCES Organizations (ID) ON DELETE CASCADE,
  BodyType TEXT NOT NULL DEFAULT 'Agency' CHECK (BodyType IN ('Legislature', 'Legislative Chamber', 'Executive Office', 'Executive Department', 'Agency', 'Court', 'Commission', 'Military Branch', 'Other')),
  Branch TEXT NOT NULL DEFAULT 'Executive' CHECK (Branch IN ('Executive', 'Legislative', 'Judicial', 'Independent')),
  JurisdictionLevel TEXT NOT NULL DEFAULT 'National' CHECK (JurisdictionLevel IN ('International', 'National', 'State', 'County', 'Local')),
  PlaceName TEXT CHECK (PlaceName IS NULL OR length(PlaceName) <= 200),
  WebsiteURL TEXT CHECK (WebsiteURL IS NULL OR WebsiteURL GLOB 'https://*'),
  Phone TEXT CHECK (Phone IS NULL OR length(Phone) <= 40),
  Services TEXT CHECK (Services IS NULL OR length(Services) <= 2000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS GovernmentBodiesByOrganization ON GovernmentBodies (OrganizationID);

-- A law, bill, regulation, order or ballot measure you follow: its number, where, status and
-- dates, a plain summary and the full text. Commons’ Laws, with the body’s name where commons
-- links GovernmentBodies.
CREATE TABLE IF NOT EXISTS Laws (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL CHECK (length(Name) <= 300),
  LawType TEXT NOT NULL DEFAULT 'Bill' CHECK (LawType IN ('Constitution', 'Article', 'Section', 'Amendment', 'Bill', 'Statute', 'Resolution', 'Executive Order', 'Regulation', 'Treaty', 'Ordinance', 'Ballot Measure')),
  Citation TEXT CHECK (Citation IS NULL OR length(Citation) <= 120),
  Body TEXT CHECK (Body IS NULL OR length(Body) <= 200),
  Status TEXT NOT NULL DEFAULT 'Introduced' CHECK (Status IN ('Introduced', 'In Committee', 'Passed Chamber', 'Enacted', 'In Force', 'Vetoed', 'Failed', 'Repealed', 'Struck Down')),
  IntroducedDate TEXT CHECK (IntroducedDate IS NULL OR IntroducedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  EnactedDate TEXT CHECK (EnactedDate IS NULL OR EnactedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  Summary TEXT CHECK (Summary IS NULL OR length(Summary) <= 4000),
  FullTextURL TEXT CHECK (FullTextURL IS NULL OR FullTextURL GLOB 'https://*'),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A right you have, in plain words: what it’s about, where it applies and its source (Seymour’s
-- own; a commons gap).
CREATE TABLE IF NOT EXISTS Rights (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PlaceKey TEXT, -- spec column
  WhereToComplainURL TEXT, -- spec column
  CheckedDate TEXT CHECK (CheckedDate IS NULL OR CheckedDate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  Name TEXT NOT NULL CHECK (length(Name) <= 200),
  Topic TEXT NOT NULL DEFAULT 'Consumer' CHECK (Topic IN ('Tenant', 'Worker', 'Consumer', 'Voting', 'Disability', 'Privacy', 'Police', 'Health Care', 'Education', 'Immigration', 'Other', 'Work', 'Housing', 'Veterans', 'Health', 'Speech')),
  PlaceName TEXT CHECK (PlaceName IS NULL OR length(PlaceName) <= 120),
  Summary TEXT CHECK (Summary IS NULL OR length(Summary) <= 4000),
  SourceURL TEXT CHECK (SourceURL IS NULL OR SourceURL GLOB 'https://*'),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A court case you follow: the court, docket and citation, status, dates, outcome and opinion.
-- Commons’ CourtCases, with the court’s name where commons links GovernmentBodies.
CREATE TABLE IF NOT EXISTS CourtCases (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL CHECK (length(Name) <= 300),
  Court TEXT CHECK (Court IS NULL OR length(Court) <= 200),
  DocketNumber TEXT CHECK (DocketNumber IS NULL OR length(DocketNumber) <= 80),
  Citation TEXT CHECK (Citation IS NULL OR length(Citation) <= 120),
  Status TEXT NOT NULL DEFAULT 'Pending' CHECK (Status IN ('Pending', 'Decided', 'Dismissed', 'Settled', 'Appealed')),
  FiledDate TEXT CHECK (FiledDate IS NULL OR FiledDate GLOB '[0-9][0-9][0-9][0-9]*'),
  DecidedDate TEXT CHECK (DecidedDate IS NULL OR DecidedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  Outcome TEXT CHECK (Outcome IS NULL OR length(Outcome) <= 2000),
  OpinionURL TEXT CHECK (OpinionURL IS NULL OR OpinionURL GLOB 'https://*'),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- An election where you vote: its day, level and place, and the deadlines to register, ask for a
-- mail ballot and vote early. Commons’ Elections, with a place’s name where commons links
-- Countries, States, Counties and Localities.
CREATE TABLE IF NOT EXISTS Elections (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL CHECK (length(Name) <= 200),
  ElectionType TEXT NOT NULL DEFAULT 'General' CHECK (ElectionType IN ('General', 'Primary', 'Special', 'Runoff', 'Referendum')),
  ElectionDate TEXT NOT NULL CHECK (ElectionDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  JurisdictionLevel TEXT NOT NULL DEFAULT 'State' CHECK (JurisdictionLevel IN ('National', 'State', 'County', 'Local')),
  PlaceName TEXT CHECK (PlaceName IS NULL OR length(PlaceName) <= 200),
  RegistrationDeadline TEXT CHECK (RegistrationDeadline IS NULL OR RegistrationDeadline GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  MailBallotRequestDeadline TEXT CHECK (MailBallotRequestDeadline IS NULL OR MailBallotRequestDeadline GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  EarlyVotingStart TEXT CHECK (EarlyVotingStart IS NULL OR EarlyVotingStart GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  EarlyVotingEnd TEXT CHECK (EarlyVotingEnd IS NULL OR EarlyVotingEnd GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  InfoURL TEXT CHECK (InfoURL IS NULL OR InfoURL GLOB 'https://*'),
  ResultsURL TEXT CHECK (ResultsURL IS NULL OR ResultsURL GLOB 'https://*'),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A candidate you follow: the election, office, party, whether they hold it now, and the outcome
-- (Seymour’s own until it uses commons’ Candidacies with People and Offices).
CREATE TABLE IF NOT EXISTS Candidates (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL CHECK (length(Name) <= 200),
  ElectionID INTEGER REFERENCES Elections (ID) ON DELETE SET NULL,
  Office TEXT CHECK (Office IS NULL OR length(Office) <= 200),
  Party TEXT CHECK (Party IS NULL OR length(Party) <= 120),
  IsIncumbent INTEGER NOT NULL DEFAULT 0 CHECK (IsIncumbent IN (0, 1)),
  Outcome TEXT NOT NULL DEFAULT 'Pending' CHECK (Outcome IN ('Pending', 'Won', 'Lost', 'Runoff', 'Withdrew')),
  WebsiteURL TEXT CHECK (WebsiteURL IS NULL OR WebsiteURL GLOB 'https://*'),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 2000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS CandidatesByElection ON Candidates (ElectionID);

-- A museum, park, landmark or other place to visit: its kind, where, cost and free days, whether
-- you’ve been, and its website (Seymour’s own; commons’ Establishments has no museum, park or
-- attraction kinds yet).
CREATE TABLE IF NOT EXISTS Attractions (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL CHECK (length(Name) <= 200),
  AttractionType TEXT NOT NULL DEFAULT 'Museum' CHECK (AttractionType IN ('Museum', 'Art Museum', 'History Museum', 'Science Center', 'Natural History Museum', 'Children’s Museum', 'Historic Site', 'Zoo or Aquarium', 'Botanical Garden', 'Planetarium', 'Park', 'State Park', 'National Park', 'Beach', 'Trail', 'Theme Park', 'Venue', 'Landmark', 'Other')),
  PlaceName TEXT CHECK (PlaceName IS NULL OR length(PlaceName) <= 200),
  Address TEXT CHECK (Address IS NULL OR length(Address) <= 300),
  Cost TEXT CHECK (Cost IS NULL OR Cost IN ('Free', 'Pay what you wish', 'Discounts', 'Paid')),
  FreeDays TEXT CHECK (FreeDays IS NULL OR length(FreeDays) <= 300),
  Status TEXT NOT NULL DEFAULT 'Want to go' CHECK (Status IN ('Want to go', 'Been', 'Favorite')),
  VisitedDate TEXT CHECK (VisitedDate IS NULL OR VisitedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  WebsiteURL TEXT CHECK (WebsiteURL IS NULL OR WebsiteURL GLOB 'https://*'),
  Phone TEXT CHECK (Phone IS NULL OR length(Phone) <= 40),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 2000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A library card: the library, the card’s last four only, where, when it expires, what the library
-- lends free, and its site and catalog (Seymour’s own; commons’ Memberships is shaped for paid
-- plans).
CREATE TABLE IF NOT EXISTS LibraryCards (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL CHECK (length(Name) <= 200),
  CardLastFour TEXT CHECK (CardLastFour IS NULL OR length(CardLastFour) <= 4 AND CardLastFour GLOB '[0-9A-Za-z]*'),
  PlaceName TEXT CHECK (PlaceName IS NULL OR length(PlaceName) <= 200),
  ExpiresDate TEXT CHECK (ExpiresDate IS NULL OR ExpiresDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  Lends TEXT CHECK (Lends IS NULL OR length(Lends) <= 2000),
  WebsiteURL TEXT CHECK (WebsiteURL IS NULL OR WebsiteURL GLOB 'https://*'),
  CatalogURL TEXT CHECK (CatalogURL IS NULL OR CatalogURL GLOB 'https://*'),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 1000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- Something borrowed from a library, or on hold: title, library, format, status, borrowed and due
-- dates and renewals (Seymour’s own until commons has one).
CREATE TABLE IF NOT EXISTS LibraryLoans (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Title TEXT NOT NULL CHECK (length(Title) <= 300),
  LibraryCardID INTEGER REFERENCES LibraryCards (ID) ON DELETE SET NULL,
  Format TEXT NOT NULL DEFAULT 'Book' CHECK (Format IN ('Book', 'E-book', 'Audiobook', 'Movie', 'Music', 'Magazine', 'Museum Pass', 'Wi-Fi Hotspot', 'Tool', 'Other', 'Laptop')),
  Status TEXT NOT NULL DEFAULT 'Checked Out' CHECK (Status IN ('On Hold', 'Ready for Pickup', 'Checked Out', 'Returned')),
  BorrowedDate TEXT CHECK (BorrowedDate IS NULL OR BorrowedDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  DueDate TEXT CHECK (DueDate IS NULL OR DueDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  ReturnedDate TEXT CHECK (ReturnedDate IS NULL OR ReturnedDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'), -- commons, December 19
  Renewals INTEGER CHECK (Renewals IS NULL OR Renewals BETWEEN 0 AND 20),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 1000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS LibraryLoansByLibraryCard ON LibraryLoans (LibraryCardID);

-- A public dataset you use or follow: who publishes it, topic, format, how often it’s updated, its
-- license, page, and when you last looked (Seymour’s own until commons has one).
CREATE TABLE IF NOT EXISTS Datasets (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL CHECK (length(Name) <= 300),
  PublisherName TEXT CHECK (PublisherName IS NULL OR length(PublisherName) <= 200),
  Topic TEXT NOT NULL DEFAULT 'Population' CHECK (Topic IN ('Money', 'Jobs', 'Health', 'Education', 'Housing', 'Transportation', 'Environment', 'Weather and Climate', 'Government', 'Public Safety', 'Population', 'Science', 'Other')),
  Format TEXT CHECK (Format IS NULL OR Format IN ('Spreadsheet', 'CSV', 'JSON', 'API', 'Map', 'Dashboard', 'PDF', 'Other')),
  UpdateFrequency TEXT CHECK (UpdateFrequency IS NULL OR UpdateFrequency IN ('Daily', 'Weekly', 'Monthly', 'Quarterly', 'Annually', 'Every Few Years', 'Once')),
  License TEXT CHECK (License IS NULL OR length(License) <= 120),
  DataURL TEXT CHECK (DataURL IS NULL OR DataURL GLOB 'https://*'),
  LastCheckedDate TEXT CHECK (LastCheckedDate IS NULL OR LastCheckedDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 2000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A place for shows: a cinema, comedy club, theater, concert hall or arena, where it is, its site
-- and what’s-on page (Seymour’s own; commons’ Establishments has no cinema or comedy club kinds).
CREATE TABLE IF NOT EXISTS Venues (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL CHECK (length(Name) <= 200),
  VenueType TEXT NOT NULL DEFAULT 'Cinema' CHECK (VenueType IN ('Cinema', 'Drive-in', 'Comedy club', 'Theater', 'Concert hall', 'Amphitheater', 'Arena', 'Stadium', 'Club or bar', 'Other')),
  PlaceName TEXT CHECK (PlaceName IS NULL OR length(PlaceName) <= 200),
  Address TEXT CHECK (Address IS NULL OR length(Address) <= 300),
  Phone TEXT CHECK (Phone IS NULL OR length(Phone) <= 40),
  WebsiteURL TEXT CHECK (WebsiteURL IS NULL OR WebsiteURL GLOB 'https://*'),
  CalendarURL TEXT CHECK (CalendarURL IS NULL OR CalendarURL GLOB 'https://*'),
  IsFavorite INTEGER NOT NULL DEFAULT 0 CHECK (IsFavorite IN (0, 1)),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 1000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A person or company behind what you watch and hear that you follow: an actor, director,
-- comedian, host, playwright, studio, network or theater company (Seymour’s own; commons credits
-- them on Works through WorkCredits).
CREATE TABLE IF NOT EXISTS Creators (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Birthdate TEXT CHECK (Birthdate IS NULL OR Birthdate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  Hometown TEXT, -- spec column
  SocialURL TEXT, -- spec column
  WikipediaURL TEXT, -- spec column
  IsFavorite INTEGER CHECK (IsFavorite IS NULL OR IsFavorite IN (0, 1)), -- spec column
  Name TEXT NOT NULL CHECK (length(Name) <= 200),
  Role TEXT NOT NULL DEFAULT 'Actor' CHECK (Role IN ('Actor', 'Director', 'Writer', 'Composer', 'Studio', 'Network', 'Comedian', 'Host', 'Playwright', 'Theater company', 'Musician', 'Other')),
  KnownFor TEXT CHECK (KnownFor IS NULL OR length(KnownFor) <= 300),
  WebsiteURL TEXT CHECK (WebsiteURL IS NULL OR WebsiteURL GLOB 'https://*'),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 1000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A radio station you listen to, on air or online: call letters, band and frequency, where, what
-- it plays, and its stream and site (Seymour’s own; a commons gap).
CREATE TABLE IF NOT EXISTS RadioStations (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL CHECK (length(Name) <= 200),
  CallSign TEXT CHECK (CallSign IS NULL OR length(CallSign) <= 12),
  Band TEXT NOT NULL DEFAULT 'FM' CHECK (Band IN ('FM', 'AM', 'HD Radio', 'Online', 'Satellite', 'NOAA Weather Radio', 'Shortwave')),
  Frequency TEXT CHECK (Frequency IS NULL OR length(Frequency) <= 20),
  PlaceName TEXT CHECK (PlaceName IS NULL OR length(PlaceName) <= 200),
  Genre TEXT CHECK (Genre IS NULL OR length(Genre) <= 80),
  StreamURL TEXT CHECK (StreamURL IS NULL OR StreamURL GLOB 'https://*'),
  WebsiteURL TEXT CHECK (WebsiteURL IS NULL OR WebsiteURL GLOB 'https://*'),
  IsFavorite INTEGER NOT NULL DEFAULT 0 CHECK (IsFavorite IN (0, 1)),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 1000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A live show you want to see or have tickets for: a comedy show, play, musical, opera or dance,
-- who’s in it, the venue, when, the run’s end, status, price and seats (Seymour’s own; commons’
-- Events with an EventType).
CREATE TABLE IF NOT EXISTS Shows (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL CHECK (length(Name) <= 300),
  ShowType TEXT NOT NULL DEFAULT 'Play' CHECK (ShowType IN ('Comedy show', 'Open mic', 'Play', 'Musical', 'Opera', 'Dance', 'Concert', 'Festival', 'Film screening', 'Other')),
  Performer TEXT CHECK (Performer IS NULL OR length(Performer) <= 200),
  VenueID INTEGER REFERENCES Venues (ID) ON DELETE SET NULL,
  StartsAt INTEGER,
  EndsOn TEXT CHECK (EndsOn IS NULL OR EndsOn GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  Status TEXT NOT NULL DEFAULT 'Want to go' CHECK (Status IN ('Want to go', 'Have tickets', 'Went', 'Skipped')),
  TicketPrice REAL CHECK (TicketPrice IS NULL OR TicketPrice >= 0),
  Seats TEXT CHECK (Seats IS NULL OR length(Seats) <= 80),
  TicketURL TEXT CHECK (TicketURL IS NULL OR TicketURL GLOB 'https://*'),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 1000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS ShowsByVenue ON Shows (VenueID);

-- A stand-up special to watch or that you’ve watched: the comic, year, where to watch, your stars
-- (Seymour’s own until it uses commons’ Works of the kind Stand-up Special).
CREATE TABLE IF NOT EXISTS Specials (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL CHECK (length(Name) <= 300),
  ComedianName TEXT CHECK (ComedianName IS NULL OR length(ComedianName) <= 200),
  ReleaseYear INTEGER CHECK (ReleaseYear IS NULL OR ReleaseYear BETWEEN 1900 AND 2100),
  WhereToWatch TEXT CHECK (WhereToWatch IS NULL OR length(WhereToWatch) <= 120),
  WatchURL TEXT CHECK (WatchURL IS NULL OR WatchURL GLOB 'https://*'),
  Status TEXT NOT NULL DEFAULT 'Want to watch' CHECK (Status IN ('Want to watch', 'Watched')),
  Rating INTEGER CHECK (Rating IS NULL OR Rating BETWEEN 1 AND 5),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 1000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A local rule to remember: what it’s about, whose rule (HOA, city, county, state, landlord),
-- where, what it says, the penalty and its source (Seymour’s own; a commons gap).
CREATE TABLE IF NOT EXISTS LocalRules (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL CHECK (length(Name) <= 300),
  Topic TEXT NOT NULL DEFAULT 'Trash and Recycling' CHECK (Topic IN ('Trash and Recycling', 'Water Use', 'Burning', 'Parking', 'Noise', 'Pets', 'Yard and Trees', 'Zoning', 'Building', 'Storms', 'Renting', 'Business', 'Other', 'Yard and fences', 'Short-term rentals', 'Fishing and hunting', 'Drones', 'Fireworks', 'Snow removal')),
  Level TEXT NOT NULL DEFAULT 'City' CHECK (Level IN ('HOA', 'City', 'County', 'State', 'Landlord', 'Other', 'Lease')),
  PlaceName TEXT CHECK (PlaceName IS NULL OR length(PlaceName) <= 200),
  Summary TEXT CHECK (Summary IS NULL OR length(Summary) <= 2000),
  Penalty TEXT CHECK (Penalty IS NULL OR length(Penalty) <= 200),
  SourceURL TEXT CHECK (SourceURL IS NULL OR SourceURL GLOB 'https://*'),
  CheckedDate TEXT CHECK (CheckedDate IS NULL OR CheckedDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A permit or license you need or have: what for, kind, who issues it, its number, status, dates
-- and fee (Seymour’s own; a commons gap).
CREATE TABLE IF NOT EXISTS Permits (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL CHECK (length(Name) <= 200),
  PermitType TEXT NOT NULL DEFAULT 'Building' CHECK (PermitType IN ('Building', 'Electrical', 'Plumbing', 'Fence', 'Tree Removal', 'Pool', 'Roof', 'Business License', 'Home Business', 'Parking', 'Burn', 'Event', 'Pet License', 'Fishing or hunting', 'Other', 'Mechanical', 'Fishing', 'Hunting', 'Business', 'Professional', 'Park pass', 'Firearm')),
  Issuer TEXT CHECK (Issuer IS NULL OR length(Issuer) <= 200),
  PermitNumber TEXT CHECK (PermitNumber IS NULL OR length(PermitNumber) <= 60),
  Status TEXT NOT NULL DEFAULT 'Need to Apply' CHECK (Status IN ('Need to Apply', 'Applied', 'Approved', 'Expired', 'Denied', 'Closed')),
  AppliedDate TEXT CHECK (AppliedDate IS NULL OR AppliedDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  IssuedDate TEXT CHECK (IssuedDate IS NULL OR IssuedDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'), -- commons, December 19
  ExpiresDate TEXT CHECK (ExpiresDate IS NULL OR ExpiresDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  Fee REAL CHECK (Fee IS NULL OR Fee >= 0),
  InfoURL TEXT CHECK (InfoURL IS NULL OR InfoURL GLOB 'https://*'),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 1000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A local business or person you rely on: plumber, mechanic, sitter and more, who to ask for,
-- phone, when you last used them, your stars and whether you checked their license (Seymour’s own;
-- commons’ Establishments with Reviews).
CREATE TABLE IF NOT EXISTS LocalServices (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  USDOTNumber TEXT, -- spec column
  QuoteAmount REAL, -- spec column
  QuoteType TEXT CHECK (QuoteType IS NULL OR QuoteType IN ('Binding', 'Non-binding', 'Binding not to exceed')), -- spec column
  MCNumber TEXT, -- spec column
  Email TEXT, -- spec column
  MoveDate TEXT CHECK (MoveDate IS NULL OR MoveDate GLOB '[0-9][0-9][0-9][0-9]*'), -- spec column
  Deposit REAL, -- spec column
  InventoryURL TEXT, -- spec column
  RowTab TEXT, -- spec column
  Name TEXT NOT NULL CHECK (length(Name) <= 200),
  ServiceType TEXT NOT NULL DEFAULT 'Plumber' CHECK (ServiceType IN ('Plumber', 'Electrician', 'Heating and Air', 'Handyman', 'Mechanic', 'Lawn and Garden', 'Pest Control', 'Cleaner', 'Roofer', 'Locksmith', 'Appliance Repair', 'Barber or Salon', 'Pet Sitter', 'Babysitter', 'Tutor', 'Mover', 'Other', 'HVAC', 'Lawn and snow', 'Tailor', 'Computer help')),
  ContactName TEXT CHECK (ContactName IS NULL OR length(ContactName) <= 120),
  Phone TEXT CHECK (Phone IS NULL OR length(Phone) <= 40),
  WebsiteURL TEXT CHECK (WebsiteURL IS NULL OR WebsiteURL GLOB 'https://*'),
  PlaceName TEXT CHECK (PlaceName IS NULL OR length(PlaceName) <= 200),
  LastUsedDate TEXT CHECK (LastUsedDate IS NULL OR LastUsedDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  Rating INTEGER CHECK (Rating IS NULL OR Rating BETWEEN 1 AND 5),
  LicenseChecked INTEGER NOT NULL DEFAULT 0 CHECK (LicenseChecked IN (0, 1)),
  LicenseNumber TEXT CHECK (LicenseNumber IS NULL OR length(LicenseNumber) <= 60), -- commons, December 19
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 1000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A community group near you: neighborhood association, food bank, mutual aid, club, volunteer or
-- support group, when it meets, how to reach it and whether you’re part of it (Seymour’s own;
-- commons’ Organizations).
CREATE TABLE IF NOT EXISTS CommunityGroups (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Format TEXT CHECK (Format IS NULL OR Format IN ('In person', 'Online', 'Phone', 'Hybrid')), -- spec column
  MeetingURL TEXT, -- spec column
  Program TEXT CHECK (Program IS NULL OR Program IN ('SMART Recovery', 'LifeRing', 'Secular AA', 'Refuge Recovery', 'Recovery Dharma', 'Women for Sobriety', 'Peer support', 'Other')), -- spec column
  Name TEXT NOT NULL CHECK (length(Name) <= 200),
  GroupType TEXT NOT NULL DEFAULT 'Volunteer Group' CHECK (GroupType IN ('Neighborhood Association', 'Food bank or pantry', 'Mutual Aid', 'Club', 'Volunteer Group', 'Support Group', 'Community Center', 'Library', 'Other', 'Food Bank', 'League', 'Neighborhood', 'Veterans', 'Hobby')),
  PlaceName TEXT CHECK (PlaceName IS NULL OR length(PlaceName) <= 200),
  MeetingSchedule TEXT CHECK (MeetingSchedule IS NULL OR length(MeetingSchedule) <= 200),
  Phone TEXT CHECK (Phone IS NULL OR length(Phone) <= 40),
  WebsiteURL TEXT CHECK (WebsiteURL IS NULL OR WebsiteURL GLOB 'https://*'),
  IsMember INTEGER NOT NULL DEFAULT 0 CHECK (IsMember IN (0, 1)),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 1000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A historic place near you or that you’ve been to: its kind, where, when it’s from, its National
-- Register number, whether you’ve visited, a page about it and its story (Seymour’s own; a commons
-- gap).
CREATE TABLE IF NOT EXISTS HistoricPlaces (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL CHECK (length(Name) <= 300),
  SiteType TEXT NOT NULL DEFAULT 'Historic Site' CHECK (SiteType IN ('Historic Site', 'Historic Home', 'Historic District', 'Landmark', 'Monument', 'Battlefield', 'Cemetery', 'Archaeological Site', 'Historical Marker', 'Other', 'Building', 'Structure', 'Object')),
  PlaceName TEXT CHECK (PlaceName IS NULL OR length(PlaceName) <= 200),
  Period TEXT CHECK (Period IS NULL OR length(Period) <= 80),
  NRHPReferenceNumber TEXT CHECK (NRHPReferenceNumber IS NULL OR length(NRHPReferenceNumber) <= 20),
  Status TEXT NOT NULL DEFAULT 'Want to Visit' CHECK (Status IN ('Want to Visit', 'Visited')),
  VisitedDate TEXT CHECK (VisitedDate IS NULL OR VisitedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  WebsiteURL TEXT CHECK (WebsiteURL IS NULL OR WebsiteURL GLOB 'https://*'),
  Story TEXT CHECK (Story IS NULL OR length(Story) <= 4000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A piece of local history you found or were told: where, when, the story and its source
-- (Seymour’s own until commons has one).
CREATE TABLE IF NOT EXISTS HistoryNotes (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Year INTEGER, -- spec column
  PeopleNamed TEXT, -- spec column
  Title TEXT NOT NULL CHECK (length(Title) <= 300),
  PlaceName TEXT CHECK (PlaceName IS NULL OR length(PlaceName) <= 200),
  Period TEXT CHECK (Period IS NULL OR length(Period) <= 80),
  Story TEXT CHECK (Story IS NULL OR length(Story) <= 8000),
  SourceName TEXT CHECK (SourceName IS NULL OR length(SourceName) <= 200),
  SourceURL TEXT CHECK (SourceURL IS NULL OR SourceURL GLOB 'https://*'),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A local event you might go to: a festival, market, parade, meeting or class, where and when,
-- cost, and whether you’re going (Seymour’s own; commons’ Events with a place).
CREATE TABLE IF NOT EXISTS LocalEvents (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL CHECK (length(Name) <= 300),
  EventType TEXT NOT NULL DEFAULT 'Festival' CHECK (EventType IN ('Festival', 'Fair', 'Market', 'Parade', 'Concert', 'Sports', 'Community meeting', 'Class', 'Volunteering', 'Holiday', 'Other')),
  PlaceName TEXT CHECK (PlaceName IS NULL OR length(PlaceName) <= 200),
  StartsAt INTEGER NOT NULL,
  EndsOn TEXT CHECK (EndsOn IS NULL OR EndsOn GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  Cost TEXT CHECK (Cost IS NULL OR Cost IN ('Free', 'Paid')),
  Price REAL CHECK (Price IS NULL OR Price >= 0),
  Status TEXT NOT NULL DEFAULT 'Interested' CHECK (Status IN ('Interested', 'Going', 'Went', 'Skipped')),
  InfoURL TEXT CHECK (InfoURL IS NULL OR InfoURL GLOB 'https://*'),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 1000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- A species you follow, have seen or want to: common and scientific names, kingdom and group,
-- whether it’s native or invasive where you are, its conservation status, any danger, your list,
-- and its iNaturalist number and page (Seymour’s own; a commons gap).
CREATE TABLE IF NOT EXISTS Species (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  CommonName TEXT NOT NULL CHECK (length(CommonName) <= 200),
  ScientificName TEXT CHECK (ScientificName IS NULL OR length(ScientificName) <= 200),
  Kingdom TEXT NOT NULL DEFAULT 'Animalia' CHECK (Kingdom IN ('Animalia', 'Plantae', 'Fungi', 'Protozoa', 'Chromista', 'Bacteria')),
  TaxonGroup TEXT CHECK (TaxonGroup IS NULL OR length(TaxonGroup) <= 80),
  NativeStatus TEXT CHECK (NativeStatus IS NULL OR NativeStatus IN ('Native', 'Introduced', 'Invasive')),
  ConservationStatus TEXT CHECK (ConservationStatus IS NULL OR ConservationStatus IN ('Least Concern', 'Near Threatened', 'Vulnerable', 'Endangered', 'Critically Endangered', 'Extinct in the Wild')),
  Hazard TEXT CHECK (Hazard IS NULL OR Hazard IN ('Venomous', 'Stings or Bites', 'Poisonous to Eat', 'Poisonous to Touch', 'Toxic to Pets', 'Allergen', 'Harmful Bloom')),
  ListStatus TEXT NOT NULL DEFAULT 'Want to See' CHECK (ListStatus IN ('Want to See', 'Seen')),
  INaturalistTaxonID TEXT CHECK (INaturalistTaxonID IS NULL OR length(INaturalistTaxonID) <= 20),
  InfoURL TEXT CHECK (InfoURL IS NULL OR InfoURL GLOB 'https://*'),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 2000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- Something living you saw: which species, when, where, how many, your notes and a link to your
-- iNaturalist or eBird record (Seymour’s own; a commons gap).
CREATE TABLE IF NOT EXISTS Sightings (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Weather TEXT, -- spec column
  Habitat TEXT, -- spec column
  Behavior TEXT, -- spec column
  PhotoURL TEXT, -- spec column
  IsConfident INTEGER CHECK (IsConfident IS NULL OR IsConfident IN (0, 1)), -- spec column
  SpeciesID INTEGER NOT NULL REFERENCES Species (ID) ON DELETE CASCADE,
  SeenAt INTEGER NOT NULL,
  PlaceName TEXT CHECK (PlaceName IS NULL OR length(PlaceName) <= 200),
  Count INTEGER CHECK (Count IS NULL OR Count BETWEEN 1 AND 100000),
  ObservationURL TEXT CHECK (ObservationURL IS NULL OR ObservationURL GLOB 'https://*'),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 2000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS SightingsBySpecies ON Sightings (SpeciesID);

-- A site or page you keep, with or without a feed: its name, address, what it’s for, whether it’s
-- a favorite or read, and your notes (commons Bookmarks, without the user, organization, author,
-- post and image links Seymour doesn’t use yet).
CREATE TABLE IF NOT EXISTS Bookmarks (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Tags TEXT, -- spec column
  Author TEXT, -- spec column
  Name TEXT NOT NULL CHECK (length(Name) <= 200),
  URL TEXT CHECK (URL IS NULL OR URL GLOB 'https://*'),
  Description TEXT CHECK (Description IS NULL OR length(Description) <= 1000),
  IsFavorite INTEGER NOT NULL DEFAULT 0 CHECK (IsFavorite IN (0, 1)),
  IsRead INTEGER NOT NULL DEFAULT 0 CHECK (IsRead IN (0, 1)),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 2000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- An operating system, app or other software you use or are looking at: its name, kind, who makes
-- it, what it costs, its license, website and source code, and what you use it for (commons
-- SoftwareProducts, without its image).
CREATE TABLE IF NOT EXISTS SoftwareProducts (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL CHECK (length(Name) <= 200),
  SoftwareType TEXT NOT NULL DEFAULT 'Application' CHECK (SoftwareType IN ('Operating System', 'Application', 'Browser Extension', 'Driver', 'Firmware', 'Library/Framework', 'Programming Language', 'Database', 'Other')),
  DeveloperOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  LicenseModel TEXT CHECK (LicenseModel IS NULL OR LicenseModel IN ('Open Source', 'Freeware', 'Freemium', 'Subscription', 'Proprietary')),
  OpenSourceLicense TEXT CHECK (OpenSourceLicense IS NULL OR length(OpenSourceLicense) <= 40),
  WebsiteURL TEXT CHECK (WebsiteURL IS NULL OR WebsiteURL GLOB 'https://*'),
  RepositoryURL TEXT CHECK (RepositoryURL IS NULL OR RepositoryURL GLOB 'https://*'),
  Description TEXT CHECK (Description IS NULL OR length(Description) <= 1000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS SoftwareProductsByDeveloperOrganization ON SoftwareProducts (DeveloperOrganizationID);

-- A license or subscription for an app: which app, its kind, the last four characters of its key
-- (never the whole key), seats, when it was bought and renews or ends, what it costs and how
-- often, and notes (commons SoftwareLicenses, without the user and vendor).
CREATE TABLE IF NOT EXISTS SoftwareLicenses (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  SoftwareProductID INTEGER NOT NULL REFERENCES SoftwareProducts (ID) ON DELETE CASCADE,
  LicenseType TEXT NOT NULL DEFAULT 'Subscription' CHECK (LicenseType IN ('Subscription', 'Perpetual', 'Free', 'Trial', 'Volume')),
  LicenseKeyLastFour TEXT CHECK (LicenseKeyLastFour IS NULL OR length(LicenseKeyLastFour) <= 4 AND LicenseKeyLastFour GLOB '[0-9A-Za-z]*'),
  Seats INTEGER CHECK (Seats IS NULL OR Seats BETWEEN 1 AND 100000),
  PurchaseDate TEXT CHECK (PurchaseDate IS NULL OR PurchaseDate GLOB '[0-9][0-9][0-9][0-9]*'),
  ExpirationDate TEXT CHECK (ExpirationDate IS NULL OR ExpirationDate GLOB '[0-9][0-9][0-9][0-9]*'),
  Cost REAL CHECK (Cost IS NULL OR Cost >= 0),
  BillingFrequency TEXT CHECK (BillingFrequency IS NULL OR BillingFrequency IN ('One-time', 'Monthly', 'Annually')),
  Notes TEXT CHECK (Notes IS NULL OR length(Notes) <= 2000),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS SoftwareLicensesBySoftwareProduct ON SoftwareLicenses (SoftwareProductID);

-- A version of an operating system: which system, its version, channel, when it came out and when
-- its security updates end (from endoflife.date when looked up), whether it is long-term support,
-- and its release notes (commons SoftwareVersions).
CREATE TABLE IF NOT EXISTS SoftwareVersions (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  SoftwareProductID INTEGER NOT NULL REFERENCES SoftwareProducts (ID) ON DELETE CASCADE,
  VersionNumber TEXT NOT NULL CHECK (length(VersionNumber) <= 60),
  ReleaseChannel TEXT NOT NULL DEFAULT 'Stable' CHECK (ReleaseChannel IN ('Stable', 'Beta', 'Preview')),
  ReleaseDate TEXT CHECK (ReleaseDate IS NULL OR ReleaseDate GLOB '[0-9][0-9][0-9][0-9]*'),
  EndOfSupportDate TEXT CHECK (EndOfSupportDate IS NULL OR EndOfSupportDate GLOB '[0-9][0-9][0-9][0-9]*'),
  IsLTS INTEGER NOT NULL DEFAULT 0 CHECK (IsLTS IN (0, 1)),
  ReleaseNotesURL TEXT CHECK (ReleaseNotesURL IS NULL OR ReleaseNotesURL GLOB 'https://*'),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS SoftwareVersionsBySoftwareProduct ON SoftwareVersions (SoftwareProductID);

-- Which device runs which system version: the device, the version, when it was put on, and whether
-- it updates itself (commons SoftwareInstallations, without its license).
CREATE TABLE IF NOT EXISTS SoftwareInstallations (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  LicenseLastFour TEXT CHECK (LicenseLastFour IS NULL OR length(LicenseLastFour) <= 4), -- spec column
  Notes TEXT, -- spec column
  HardwareItemID INTEGER NOT NULL REFERENCES HardwareItems (ID) ON DELETE CASCADE,
  SoftwareVersionID INTEGER NOT NULL REFERENCES SoftwareVersions (ID) ON DELETE CASCADE,
  InstalledDate TEXT CHECK (InstalledDate IS NULL OR InstalledDate GLOB '[0-9][0-9][0-9][0-9]*'),
  IsAutoUpdate INTEGER NOT NULL DEFAULT 0 CHECK (IsAutoUpdate IN (0, 1)),
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE INDEX IF NOT EXISTS SoftwareInstallationsByHardwareItem ON SoftwareInstallations (HardwareItemID);
CREATE INDEX IF NOT EXISTS SoftwareInstallationsBySoftwareVersion ON SoftwareInstallations (SoftwareVersionID);
-- BEGIN spec tables (scripts/spec-app.mjs: the in-depth design's new tables; do not edit by hand)
-- Each is one kind of row of the in-depth design (December 18-19), keyed like every records table:
-- Key is the row's own key on every device; TrashedAt is the Trash; times are UTC milliseconds.
CREATE TABLE IF NOT EXISTS AccessNeeds (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  Area TEXT,
  Accommodation TEXT NOT NULL,
  AppliesTo TEXT,
  Notes TEXT,
  DocumentedDate TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (Area IS NULL OR Area IN ('Mobility', 'Vision', 'Hearing', 'Cognitive', 'Communication', 'Mental health', 'Chronic illness', 'Other')),
  CHECK (DocumentedDate IS NULL OR DocumentedDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS AllowanceLedger (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  EntryDate TEXT NOT NULL,
  Amount REAL NOT NULL,
  CurrencyCode TEXT,
  Jar TEXT,
  Reason TEXT,
  EntryType TEXT,
  Notes TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (EntryDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (Jar IS NULL OR Jar IN ('Spend', 'Save', 'Give')),
  CHECK (EntryType IS NULL OR EntryType IN ('Allowance', 'Chore pay', 'Gift', 'Spent', 'Saved', 'Given', 'Interest'))
) STRICT;
CREATE TABLE IF NOT EXISTS Attachments (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  EntityType TEXT,
  EntityID INTEGER,
  EntityKey TEXT,
  FileName TEXT NOT NULL,
  FileURL TEXT,
  MediaType TEXT,
  SizeBytes INTEGER,
  Checksum TEXT,
  Description TEXT,
  DocumentType TEXT,
  DocumentDate TEXT,
  OriginalLocation TEXT,
  KeepUntilDate TEXT,
  IssuerName TEXT,
  ExpirationDate TEXT,
  TagsText TEXT,
  Notes TEXT,
  StoryDate TEXT,
  PlaceName TEXT,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (DocumentType IS NULL OR DocumentType IN ('ID', 'Record', 'Receipt', 'Statement', 'Tax form', 'Policy', 'Contract', 'Medical', 'School', 'Manual', 'Photo', 'Letter', 'Other')),
  CHECK (DocumentDate IS NULL OR DocumentDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (KeepUntilDate IS NULL OR KeepUntilDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (ExpirationDate IS NULL OR ExpirationDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (StoryDate IS NULL OR StoryDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS Beneficiaries (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  AccountID INTEGER REFERENCES Accounts (ID) ON DELETE SET NULL,
  InsurancePolicyID INTEGER REFERENCES InsurancePolicies (ID) ON DELETE SET NULL,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  BeneficiaryType TEXT DEFAULT 'Primary',
  SharePercent REAL,
  CheckedDate TEXT,
  Relationship TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (BeneficiaryType IS NULL OR BeneficiaryType IN ('Primary', 'Contingent')),
  CHECK (CheckedDate IS NULL OR CheckedDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS BenefitCases (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  Program TEXT NOT NULL,
  CaseNumberLastFour TEXT,
  OfficeOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  CaseworkerPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  Amount REAL,
  CurrencyCode TEXT,
  RenewalDate TEXT,
  Status TEXT NOT NULL,
  CaseworkerName TEXT,
  CaseworkerPhone TEXT,
  AppliedDate TEXT,
  ApprovedDate TEXT,
  PayFrequency TEXT,
  PortalURL TEXT,
  Notes TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (Program IN ('SNAP', 'Medicaid', 'CHIP', 'WIC', 'TANF', 'SSI', 'SSDI', 'Unemployment', 'Housing voucher', 'LIHEAP', 'Lifeline', 'Child care', 'Other')),
  CHECK (CaseNumberLastFour IS NULL OR length(CaseNumberLastFour) <= 4),
  CHECK (RenewalDate IS NULL OR RenewalDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (Status IN ('Applying', 'Active', 'Renewing', 'Denied', 'Appealing', 'Ended')),
  CHECK (AppliedDate IS NULL OR AppliedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (ApprovedDate IS NULL OR ApprovedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (PayFrequency IS NULL OR PayFrequency IN ('Monthly', 'Twice a month', 'Every two weeks', 'Weekly', 'Once'))
) STRICT;
CREATE TABLE IF NOT EXISTS Clients (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  OrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  BillingEmail TEXT,
  BillingAddressID TEXT,
  CurrencyCode TEXT DEFAULT 'USD',
  PaymentTermsDays INTEGER DEFAULT 30,
  TaxExempt INTEGER DEFAULT 0,
  Status TEXT DEFAULT 'Active',
  Notes TEXT,
  TaxIDLastFour TEXT,
  BillingPhone TEXT,
  BillingAddress TEXT,
  PaymentMethod TEXT,
  DefaultRate REAL,
  ClientSinceDate TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (TaxExempt IS NULL OR TaxExempt IN (0, 1)),
  CHECK (Status IS NULL OR Status IN ('Active', 'Inactive')),
  CHECK (TaxIDLastFour IS NULL OR length(TaxIDLastFour) <= 4),
  CHECK (PaymentMethod IS NULL OR PaymentMethod IN ('Bank transfer (ACH)', 'Check', 'Card', 'PayPal', 'Venmo', 'Zelle', 'Cash', 'Other')),
  CHECK (ClientSinceDate IS NULL OR ClientSinceDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS ServiceRates (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  RateType TEXT,
  Amount REAL NOT NULL,
  CurrencyCode TEXT DEFAULT 'USD',
  Unit TEXT,
  IsTaxable INTEGER DEFAULT 0,
  IsActive INTEGER DEFAULT 1,
  Description TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (RateType IS NULL OR RateType IN ('Hourly', 'Flat', 'Per Unit')),
  CHECK (Unit IS NULL OR Unit IN ('hour', 'day', 'project', 'item', 'word', 'page', 'month')),
  CHECK (IsTaxable IS NULL OR IsTaxable IN (0, 1)),
  CHECK (IsActive IS NULL OR IsActive IN (0, 1))
) STRICT;
CREATE TABLE IF NOT EXISTS BillableTime (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  ClientID INTEGER REFERENCES Clients (ID) ON DELETE SET NULL,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  ServiceRateID INTEGER REFERENCES ServiceRates (ID) ON DELETE SET NULL,
  WorkDate TEXT NOT NULL,
  StartAt INTEGER,
  EndAt INTEGER,
  Hours REAL NOT NULL,
  Description TEXT NOT NULL,
  IsBillable INTEGER DEFAULT 1,
  InvoiceLineID INTEGER,
  Task TEXT,
  Rate REAL,
  IsInvoiced INTEGER DEFAULT 0,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (WorkDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (IsBillable IS NULL OR IsBillable IN (0, 1)),
  CHECK (IsInvoiced IS NULL OR IsInvoiced IN (0, 1))
) STRICT;
CREATE TABLE IF NOT EXISTS BusinessRegistrations (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  OrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  RegistrationType TEXT NOT NULL,
  IssuerOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  RegistrationNumberLastFour TEXT,
  IssuedDate TEXT,
  RenewalDate TEXT,
  InfoURL TEXT,
  Notes TEXT,
  StatePlaceKey TEXT,
  Fee REAL,
  StatePlaceName TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (RegistrationType IN ('Trade name (DBA)', 'LLC', 'Corporation', 'EIN', 'Sales tax permit', 'Local business license', 'Professional license', 'Other')),
  CHECK (RegistrationNumberLastFour IS NULL OR length(RegistrationNumberLastFour) <= 4),
  CHECK (IssuedDate IS NULL OR IssuedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (RenewalDate IS NULL OR RenewalDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS CalendarEvents (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Title TEXT NOT NULL,
  Description TEXT,
  StartAt INTEGER NOT NULL,
  EndAt INTEGER,
  TimeZone TEXT,
  IsAllDay INTEGER DEFAULT 0,
  LocationText TEXT,
  AddressID TEXT,
  MeetingURL TEXT,
  RecurrenceRule TEXT,
  Status TEXT DEFAULT 'Confirmed',
  ExternalID TEXT,
  TravelMinutes INTEGER,
  CoveredByPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  WithPeople TEXT,
  PrepTasks TEXT,
  ShootType TEXT,
  Notes TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (IsAllDay IS NULL OR IsAllDay IN (0, 1)),
  CHECK (Status IS NULL OR Status IN ('Tentative', 'Confirmed', 'Cancelled')),
  CHECK (ShootType IS NULL OR ShootType IN ('Landscape', 'Portrait', 'Event', 'Wildlife', 'Street', 'Astro', 'Sports', 'Product', 'Other'))
) STRICT;
CREATE TABLE IF NOT EXISTS CareLogs (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  LoggedAt INTEGER NOT NULL,
  EntryType TEXT,
  Notes TEXT,
  ByPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  Mood TEXT,
  Ate TEXT,
  BloodPressure TEXT,
  Minutes INTEGER,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (EntryType IS NULL OR EntryType IN ('Visit', 'Call', 'Symptom', 'Medication', 'Appointment', 'Fall', 'Other')),
  CHECK (Mood IS NULL OR Mood IN ('Good', 'Okay', 'Low', 'Agitated', 'Confused')),
  CHECK (Ate IS NULL OR Ate IN ('All', 'Most', 'Some', 'Little', 'Nothing'))
) STRICT;
CREATE TABLE IF NOT EXISTS ChildCareProviders (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  OrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  CareType TEXT,
  LicenseURL TEXT,
  WeeklyCost REAL,
  CurrencyCode TEXT,
  Schedule TEXT,
  ApprovedPickup TEXT,
  Notes TEXT,
  Phone TEXT,
  ContactPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  StartDate TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (CareType IS NULL OR CareType IN ('Center', 'Family home', 'Preschool', 'Head Start', 'Nanny', 'Sitter', 'After school', 'Camp')),
  CHECK (StartDate IS NULL OR StartDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS ChildMilestones (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  Milestone TEXT NOT NULL,
  Area TEXT,
  ReachedDate TEXT,
  Notes TEXT,
  AgeMonths INTEGER,
  PhotoURL TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (Area IS NULL OR Area IN ('Social', 'Language', 'Thinking', 'Movement', 'First')),
  CHECK (ReachedDate IS NULL OR ReachedDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS Rooms (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  HomeID INTEGER REFERENCES Homes (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  Floor TEXT,
  SquareFeet INTEGER,
  PaintColor TEXT,
  Notes TEXT,
  WidthFeet REAL,
  LengthFeet REAL,
  FlooringType TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (FlooringType IS NULL OR FlooringType IN ('Carpet', 'Hardwood', 'Laminate', 'Tile', 'Vinyl', 'Concrete', 'Other'))
) STRICT;
CREATE TABLE IF NOT EXISTS Chores (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  HomeID INTEGER REFERENCES Homes (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  RoomID INTEGER REFERENCES Rooms (ID) ON DELETE SET NULL,
  AssignedPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  Frequency TEXT,
  LastDoneAt INTEGER,
  NextDueDate TEXT,
  Points INTEGER,
  IsActive INTEGER DEFAULT 1,
  DueTime TEXT,
  Instructions TEXT,
  RewardAmount REAL,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (Frequency IS NULL OR Frequency IN ('Daily', 'Weekly', 'Biweekly', 'Monthly', 'Quarterly', 'Annually')),
  CHECK (NextDueDate IS NULL OR NextDueDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (IsActive IS NULL OR IsActive IN (0, 1)),
  CHECK (DueTime IS NULL OR DueTime GLOB '[0-2][0-9]:[0-5][0-9]')
) STRICT;
CREATE TABLE IF NOT EXISTS Contracts (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  ContractType TEXT,
  Status TEXT DEFAULT 'Draft',
  EffectiveDate TEXT,
  ExpirationDate TEXT,
  AutoRenews INTEGER DEFAULT 0,
  RenewalNoticeDays INTEGER,
  Value REAL,
  CurrencyCode TEXT,
  GoverningLaw TEXT,
  DocumentURL TEXT,
  Summary TEXT,
  OtherPartyOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  SignedDate TEXT,
  CancelHow TEXT,
  Notes TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (ContractType IS NULL OR ContractType IN ('Service Agreement', 'NDA', 'Employment', 'Lease', 'Purchase', 'License', 'Partnership', 'Vendor', 'Terms of Service', 'Other')),
  CHECK (Status IS NULL OR Status IN ('Draft', 'In Review', 'Out for Signature', 'Active', 'Expired', 'Terminated')),
  CHECK (EffectiveDate IS NULL OR EffectiveDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (ExpirationDate IS NULL OR ExpirationDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (AutoRenews IS NULL OR AutoRenews IN (0, 1)),
  CHECK (SignedDate IS NULL OR SignedDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS ContractObligations (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  ContractID INTEGER REFERENCES Contracts (ID) ON DELETE SET NULL,
  Description TEXT NOT NULL,
  ResponsibleParty TEXT,
  DueDate TEXT,
  Status TEXT DEFAULT 'Open',
  Amount REAL,
  Notes TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (DueDate IS NULL OR DueDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (Status IS NULL OR Status IN ('Open', 'Done', 'Waived'))
) STRICT;
CREATE TABLE IF NOT EXISTS CraftProjects (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  Craft TEXT,
  Status TEXT NOT NULL,
  PatternURL TEXT,
  ForPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  StartedDate TEXT,
  FinishedDate TEXT,
  PhotoURL TEXT,
  Notes TEXT,
  Designer TEXT,
  Size TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (Craft IS NULL OR Craft IN ('Knitting', 'Crochet', 'Sewing', 'Quilting', 'Woodworking', '3D printing', 'Painting', 'Jewelry', 'Paper', 'Electronics', 'Other')),
  CHECK (Status IN ('Idea', 'Ready', 'In progress', 'Finished', 'Frogged')),
  CHECK (StartedDate IS NULL OR StartedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (FinishedDate IS NULL OR FinishedDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS CreativeSubmissions (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  WorkID INTEGER REFERENCES Works (ID) ON DELETE SET NULL,
  OrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  SubmittedDate TEXT,
  Fee REAL,
  CurrencyCode TEXT,
  Status TEXT NOT NULL,
  ResponseDate TEXT,
  PaymentAmount REAL,
  SubmissionURL TEXT,
  Notes TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (SubmittedDate IS NULL OR SubmittedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (Status IN ('Planned', 'Sent', 'Accepted', 'Declined', 'Withdrawn')),
  CHECK (ResponseDate IS NULL OR ResponseDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS CycleLog (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  LogDate TEXT NOT NULL,
  Flow TEXT,
  Symptoms TEXT,
  Notes TEXT,
  TemperatureF REAL,
  Mood TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (LogDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (Flow IS NULL OR Flow IN ('None', 'Spotting', 'Light', 'Medium', 'Heavy')),
  CHECK (Mood IS NULL OR Mood IN ('Good', 'Okay', 'Low', 'Irritable', 'Anxious'))
) STRICT;
CREATE TABLE IF NOT EXISTS DNATests (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  Company TEXT,
  KitLastFour TEXT,
  TestDate TEXT,
  Name TEXT NOT NULL,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (Company IS NULL OR Company IN ('AncestryDNA', '23andMe', 'MyHeritage', 'FamilyTreeDNA', 'LivingDNA', 'Other')),
  CHECK (KitLastFour IS NULL OR length(KitLastFour) <= 4),
  CHECK (TestDate IS NULL OR TestDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS DNAMatches (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  DNATestID INTEGER REFERENCES DNATests (ID) ON DELETE SET NULL,
  MatchName TEXT NOT NULL,
  MatchPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  SharedCentimorgans REAL,
  SharedSegments INTEGER,
  PredictedRelationship TEXT,
  Notes TEXT,
  LongestSegmentCM REAL,
  Side TEXT,
  ContactedDate TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (Side IS NULL OR Side IN ('Mother''s side', 'Father''s side', 'Both', 'Unknown')),
  CHECK (ContactedDate IS NULL OR ContactedDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS DataExports (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Platform TEXT NOT NULL,
  OnlineAccountID INTEGER REFERENCES OnlineAccounts (ID) ON DELETE SET NULL,
  LastExportDate TEXT,
  StoredWhere TEXT,
  HowToURL TEXT,
  ExportFormat TEXT,
  SizeGB REAL,
  NextExportDate TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (LastExportDate IS NULL OR LastExportDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (ExportFormat IS NULL OR ExportFormat IN ('ZIP', 'JSON', 'CSV', 'HTML', 'Other')),
  CHECK (NextExportDate IS NULL OR NextExportDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS Dates (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonName TEXT NOT NULL,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  MetVia TEXT,
  StartAt INTEGER NOT NULL,
  PlaceName TEXT,
  CheckInPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  Notes TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (MetVia IS NULL OR MetVia IN ('App', 'Friends', 'Work', 'Event', 'Other'))
) STRICT;
CREATE TABLE IF NOT EXISTS Donations (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  DonorPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  DonorOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  IsAnonymous INTEGER DEFAULT 0,
  Amount REAL NOT NULL,
  CurrencyCode TEXT DEFAULT 'USD',
  DonationDate TEXT NOT NULL,
  Method TEXT,
  InKindDescription TEXT,
  IsTaxDeductible INTEGER DEFAULT 1,
  ReceiptSentAt INTEGER,
  InHonorOf TEXT,
  ReceiptURL TEXT,
  Purpose TEXT,
  IsRecurring INTEGER DEFAULT 0,
  FairMarketValue REAL,
  TaxYear INTEGER,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (IsAnonymous IS NULL OR IsAnonymous IN (0, 1)),
  CHECK (DonationDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (Method IS NULL OR Method IN ('Card', 'Bank Transfer', 'Cash', 'Check', 'Stock', 'In-Kind', 'Other')),
  CHECK (IsTaxDeductible IS NULL OR IsTaxDeductible IN (0, 1)),
  CHECK (IsRecurring IS NULL OR IsRecurring IN (0, 1))
) STRICT;
CREATE TABLE IF NOT EXISTS EmergencyPlans (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  HomeID INTEGER REFERENCES Homes (ID) ON DELETE SET NULL,
  MeetNearby TEXT,
  MeetOutsideArea TEXT,
  OutOfAreaContactPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  EvacuationRoute TEXT,
  PetsPlan TEXT,
  LastPracticedDate TEXT,
  LocalContactPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  ShutoffNotes TEXT,
  RadioStationName TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (LastPracticedDate IS NULL OR LastPracticedDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS EstateDocuments (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  DocumentType TEXT NOT NULL,
  Status TEXT NOT NULL,
  WhereKept TEXT,
  AgentPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  SignedDate TEXT,
  ReviewDate TEXT,
  AttorneyPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  BackupAgentPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  StatePlaceKey TEXT,
  Notes TEXT,
  StatePlaceName TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (DocumentType IN ('Will', 'Living trust', 'Financial power of attorney', 'Health care proxy', 'Advance directive (living will)', 'HIPAA release', 'Guardian for children', 'Guardian for pets', 'Funeral wishes', 'Letter of instruction')),
  CHECK (Status IN ('Need', 'Drafting', 'Signed', 'Review')),
  CHECK (SignedDate IS NULL OR SignedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (ReviewDate IS NULL OR ReviewDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS Estimates (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  ClientID INTEGER REFERENCES Clients (ID) ON DELETE SET NULL,
  EstimateNumber TEXT NOT NULL,
  IssueDate TEXT,
  ExpiresOn TEXT,
  Status TEXT DEFAULT 'Draft',
  CurrencyCode TEXT DEFAULT 'USD',
  Subtotal REAL DEFAULT 0,
  TaxTotal REAL DEFAULT 0,
  Total REAL DEFAULT 0,
  Notes TEXT,
  Terms TEXT,
  Scope TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (IssueDate IS NULL OR IssueDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (ExpiresOn IS NULL OR ExpiresOn GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (Status IS NULL OR Status IN ('Draft', 'Sent', 'Accepted', 'Declined', 'Expired', 'Invoiced'))
) STRICT;
CREATE TABLE IF NOT EXISTS Events (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  WikidataID TEXT,
  ParentEventID INTEGER REFERENCES Events (ID) ON DELETE SET NULL,
  EventType TEXT,
  Name TEXT NOT NULL,
  EstablishmentID INTEGER REFERENCES Establishments (ID) ON DELETE SET NULL,
  StartTime INTEGER NOT NULL,
  EndTime INTEGER,
  Status TEXT DEFAULT 'Scheduled',
  TicketURL TEXT,
  Description TEXT,
  PlaceKey TEXT,
  PlaceName TEXT,
  PerformerName TEXT,
  IsFree INTEGER,
  InfoURL TEXT,
  ParticipantNames TEXT,
  TranscriptURL TEXT,
  HostName TEXT,
  Budget REAL,
  BroadcastNetwork TEXT,
  Notes TEXT,
  GuestCount INTEGER,
  Theme TEXT,
  ElectionID INTEGER REFERENCES Elections (ID) ON DELETE SET NULL,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (EventType IS NULL OR EventType IN ('Concert', 'Festival', 'Stand-up Show', 'Open Mic', 'Theater Performance', 'Play', 'Musical', 'Opera', 'Dance', 'Film Screening', 'Premiere', 'Convention', 'Book Signing', 'Sports Match', 'Award Ceremony', 'Fair', 'Market', 'Parade', 'Community Meeting', 'Class', 'Volunteering', 'Holiday', 'Debate', 'Job fair', 'Meetup', 'Conference', 'Workshop', 'Networking', 'Hiring event', 'Webinar', 'Dinner', 'Birthday', 'Shower', 'Wedding', 'Graduation', 'Reunion', 'Memorial', 'Game Night', 'Other')),
  CHECK (Status IS NULL OR Status IN ('Scheduled', 'Completed', 'Postponed', 'Cancelled')),
  CHECK (IsFree IS NULL OR IsFree IN (0, 1))
) STRICT;
CREATE TABLE IF NOT EXISTS FamilyTrees (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  RootPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  Description TEXT,
  Visibility TEXT DEFAULT 'Private',
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (Visibility IS NULL OR Visibility IN ('Private', 'Shared', 'Public'))
) STRICT;
CREATE TABLE IF NOT EXISTS GatheringGuests (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  EventID INTEGER REFERENCES Events (ID) ON DELETE SET NULL,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  RSVP TEXT DEFAULT 'Invited',
  PlusOnes INTEGER DEFAULT 0,
  Bringing TEXT,
  AccessNeeds TEXT,
  Phone TEXT,
  Notes TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (RSVP IS NULL OR RSVP IN ('Invited', 'Yes', 'No', 'Maybe'))
) STRICT;
CREATE TABLE IF NOT EXISTS GenealogySources (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Title TEXT NOT NULL,
  SourceType TEXT,
  Repository TEXT,
  URL TEXT,
  FileURL TEXT,
  RecordDate TEXT,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  Citation TEXT,
  PlaceName TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (SourceType IS NULL OR SourceType IN ('Vital Record', 'Census', 'Military Record', 'Immigration Record', 'Newspaper', 'Obituary', 'Gravestone', 'Photo', 'Letter', 'DNA', 'Book', 'Website', 'Other')),
  CHECK (RecordDate IS NULL OR RecordDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS Habits (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  Description TEXT,
  HabitType TEXT DEFAULT 'Build',
  Frequency TEXT DEFAULT 'Daily',
  TargetPerPeriod INTEGER DEFAULT 1,
  Unit TEXT,
  ReminderTime TEXT,
  CategoryID INTEGER REFERENCES Categories (ID) ON DELETE SET NULL,
  Color TEXT,
  Icon TEXT,
  StartDate TEXT NOT NULL,
  IsArchived INTEGER DEFAULT 0,
  SavedPerDay REAL,
  ShowStreak INTEGER DEFAULT 0,
  Why TEXT,
  SponsorName TEXT,
  Cue TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (HabitType IS NULL OR HabitType IN ('Build', 'Break')),
  CHECK (Frequency IS NULL OR Frequency IN ('Daily', 'Weekdays', 'Weekly', 'Monthly', 'Custom')),
  CHECK (ReminderTime IS NULL OR ReminderTime GLOB '[0-2][0-9]:[0-5][0-9]'),
  CHECK (StartDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (IsArchived IS NULL OR IsArchived IN (0, 1)),
  CHECK (ShowStreak IS NULL OR ShowStreak IN (0, 1))
) STRICT;
CREATE TABLE IF NOT EXISTS HabitChallenges (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  HabitID INTEGER REFERENCES Habits (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  StartDate TEXT,
  EndDate TEXT,
  TargetCheckIns INTEGER,
  Status TEXT DEFAULT 'Active',
  Reward TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (StartDate IS NULL OR StartDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (EndDate IS NULL OR EndDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (Status IS NULL OR Status IN ('Active', 'Completed', 'Failed', 'Abandoned'))
) STRICT;
CREATE TABLE IF NOT EXISTS HabitCheckIns (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  HabitID INTEGER REFERENCES Habits (ID) ON DELETE SET NULL,
  CheckInDate TEXT NOT NULL,
  Amount REAL DEFAULT 1,
  Status TEXT DEFAULT 'Done',
  Notes TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (CheckInDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (Status IS NULL OR Status IN ('Done', 'Skipped', 'Missed'))
) STRICT;
CREATE TABLE IF NOT EXISTS HomeProjects (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  HomeID INTEGER REFERENCES Homes (ID) ON DELETE SET NULL,
  RoomID INTEGER REFERENCES Rooms (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  Description TEXT,
  Status TEXT NOT NULL,
  Budget REAL,
  ActualCost REAL,
  CurrencyCode TEXT,
  ContractorOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  StartDate TEXT,
  EndDate TEXT,
  PermitNumber TEXT,
  IsPermitRequired INTEGER,
  Notes TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (Status IN ('Idea', 'Planned', 'In Progress', 'Done', 'Cancelled')),
  CHECK (StartDate IS NULL OR StartDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (EndDate IS NULL OR EndDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (IsPermitRequired IS NULL OR IsPermitRequired IN (0, 1))
) STRICT;
CREATE TABLE IF NOT EXISTS HomeSearches (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  ListingType TEXT NOT NULL,
  PlaceKeys TEXT,
  MaxPrice REAL,
  CurrencyCode TEXT,
  MinBedrooms REAL,
  MinBathrooms REAL,
  MustHaves TEXT,
  IsActive INTEGER DEFAULT 1,
  MaxMonthlyPayment REAL,
  MoveByDate TEXT,
  MaxCommuteMinutes INTEGER,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (ListingType IN ('For Rent', 'For Sale')),
  CHECK (IsActive IS NULL OR IsActive IN (0, 1)),
  CHECK (MoveByDate IS NULL OR MoveByDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS ITServices (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  ProviderOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  ServiceType TEXT,
  SoftwareProductID INTEGER REFERENCES SoftwareProducts (ID) ON DELETE SET NULL,
  Description TEXT,
  URL TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (ServiceType IS NULL OR ServiceType IN ('Internet', 'Mobile', 'Cloud Hosting', 'Cloud Storage', 'Email', 'Domain Registration', 'DNS', 'VPN', 'Backup', 'Security', 'SaaS', 'Managed IT', 'Support', 'Other'))
) STRICT;
CREATE TABLE IF NOT EXISTS Ideologies (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  ParentID INTEGER REFERENCES Ideologies (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  Description TEXT,
  WikipediaSlug TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS ImmigrationCases (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  FormType TEXT NOT NULL,
  ReceiptNumber TEXT,
  PriorityDate TEXT,
  Status TEXT NOT NULL,
  NextStep TEXT,
  FiledDate TEXT,
  ServiceCenter TEXT,
  AttorneyPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  BiometricsAt INTEGER,
  InterviewAt INTEGER,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (PriorityDate IS NULL OR PriorityDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (Status IN ('Preparing', 'Filed', 'Biometrics', 'Interview', 'RFE', 'Approved', 'Denied', 'Withdrawn')),
  CHECK (FiledDate IS NULL OR FiledDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS InventoryItems (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  SKU TEXT NOT NULL,
  Name TEXT NOT NULL,
  Description TEXT,
  BrandID INTEGER REFERENCES Brands (ID) ON DELETE SET NULL,
  Unit TEXT DEFAULT 'each',
  UPC TEXT,
  ReorderPoint REAL,
  ReorderQuantity REAL,
  UnitCost REAL,
  CurrencyCode TEXT DEFAULT 'USD',
  IsActive INTEGER DEFAULT 1,
  Category TEXT,
  Price REAL,
  QuantityOnHand REAL,
  SupplierOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  StorageLocation TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (IsActive IS NULL OR IsActive IN (0, 1))
) STRICT;
CREATE TABLE IF NOT EXISTS Invoices (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  ClientID INTEGER REFERENCES Clients (ID) ON DELETE SET NULL,
  EstimateID INTEGER REFERENCES Estimates (ID) ON DELETE SET NULL,
  InvoiceNumber TEXT NOT NULL,
  IssueDate TEXT,
  DueDate TEXT,
  Status TEXT NOT NULL,
  CurrencyCode TEXT DEFAULT 'USD',
  Subtotal REAL DEFAULT 0,
  DiscountTotal REAL DEFAULT 0,
  TaxTotal REAL DEFAULT 0,
  Total REAL DEFAULT 0,
  AmountPaid REAL DEFAULT 0,
  SentAt INTEGER,
  PaidAt INTEGER,
  Notes TEXT,
  Terms TEXT,
  PaymentURL TEXT,
  Discount REAL,
  PONumber TEXT,
  SentDate TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (IssueDate IS NULL OR IssueDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (DueDate IS NULL OR DueDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (Status IN ('Draft', 'Sent', 'Viewed', 'Partially Paid', 'Paid', 'Overdue', 'Void')),
  CHECK (Terms IS NULL OR Terms IN ('Due on receipt', 'Net 7', 'Net 15', 'Net 30', 'Net 45', 'Net 60')),
  CHECK (SentDate IS NULL OR SentDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS InvoicePayments (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  InvoiceID INTEGER REFERENCES Invoices (ID) ON DELETE SET NULL,
  PaymentDate TEXT NOT NULL,
  Amount REAL NOT NULL,
  Method TEXT,
  Reference TEXT,
  Notes TEXT,
  Fee REAL,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (PaymentDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (Method IS NULL OR Method IN ('Cash', 'Check', 'Card', 'Bank Transfer', 'PayPal', 'Zelle', 'Venmo', 'Other'))
) STRICT;
CREATE TABLE IF NOT EXISTS ItemSales (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  CollectibleItemID INTEGER REFERENCES CollectibleItems (ID) ON DELETE SET NULL,
  BuyerName TEXT,
  SaleDate TEXT NOT NULL,
  SalePrice REAL NOT NULL,
  MarketplaceFees REAL,
  ShippingCharged REAL,
  ShippingCost REAL,
  CurrencyCode TEXT DEFAULT 'USD',
  TransactionID INTEGER REFERENCES Transactions (ID) ON DELETE SET NULL,
  Quantity REAL,
  OrderNumber TEXT,
  Marketplace TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (SaleDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (Marketplace IS NULL OR Marketplace IN ('Etsy', 'eBay', 'Shopify', 'Amazon', 'Facebook Marketplace', 'Craft fair', 'In person', 'Website', 'Other'))
) STRICT;
CREATE TABLE IF NOT EXISTS Leases (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  StartDate TEXT NOT NULL,
  EndDate TEXT,
  MonthlyRent REAL,
  CurrencyCode TEXT DEFAULT 'USD',
  SecurityDeposit REAL,
  RentDueDay INTEGER DEFAULT 1,
  LateFee REAL,
  Status TEXT DEFAULT 'Active',
  DocumentURL TEXT,
  MoveInPhotosURL TEXT,
  LandlordName TEXT,
  LeaseType TEXT,
  LandlordPhone TEXT,
  LandlordEmail TEXT,
  GraceDays INTEGER,
  PaymentMethod TEXT,
  UtilitiesIncluded TEXT,
  PetDeposit REAL,
  PetRent REAL,
  Parking TEXT,
  IsRentersInsuranceRequired INTEGER,
  NoticeDays INTEGER,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (StartDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (EndDate IS NULL OR EndDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (Status IS NULL OR Status IN ('Draft', 'Active', 'Month-to-Month', 'Ended', 'Terminated')),
  CHECK (LeaseType IS NULL OR LeaseType IN ('Fixed term', 'Month to month', 'HOA', 'Sublease', 'Room rental')),
  CHECK (PaymentMethod IS NULL OR PaymentMethod IN ('Online portal', 'Bank transfer', 'Check', 'Money order', 'Autopay', 'Cash', 'Other')),
  CHECK (IsRentersInsuranceRequired IS NULL OR IsRentersInsuranceRequired IN (0, 1))
) STRICT;
CREATE TABLE IF NOT EXISTS LegalMatters (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  MatterType TEXT,
  Status TEXT NOT NULL,
  OpenedDate TEXT,
  ClosedDate TEXT,
  AttorneyPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  LawFirmOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  CourtCaseNumber TEXT,
  Description TEXT,
  CourtName TEXT,
  OtherParty TEXT,
  MyRole TEXT,
  FeeArrangement TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (MatterType IS NULL OR MatterType IN ('Dispute', 'Litigation', 'Claim', 'Compliance', 'Trademark', 'Patent', 'Copyright', 'Estate', 'Traffic', 'Small Claims', 'Eviction', 'Family', 'Other')),
  CHECK (Status IN ('Open', 'On Hold', 'Closed')),
  CHECK (OpenedDate IS NULL OR OpenedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (ClosedDate IS NULL OR ClosedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (MyRole IS NULL OR MyRole IN ('Plaintiff', 'Defendant', 'Petitioner', 'Respondent', 'Witness', 'Claimant', 'Other')),
  CHECK (FeeArrangement IS NULL OR FeeArrangement IN ('Free (legal aid)', 'Hourly', 'Flat fee', 'Contingency', 'Self-represented'))
) STRICT;
CREATE TABLE IF NOT EXISTS LegalMatterDocuments (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  LegalMatterID INTEGER REFERENCES LegalMatters (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  DocumentType TEXT,
  DocumentDate TEXT,
  FileURL TEXT NOT NULL,
  FiledDate TEXT,
  FiledBy TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (DocumentType IS NULL OR DocumentType IN ('Filing', 'Correspondence', 'Evidence', 'Agreement', 'Other')),
  CHECK (DocumentDate IS NULL OR DocumentDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (FiledDate IS NULL OR FiledDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (FiledBy IS NULL OR FiledBy IN ('Me', 'My lawyer', 'Other side', 'Court'))
) STRICT;
CREATE TABLE IF NOT EXISTS MailItems (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Direction TEXT,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  OrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  MailType TEXT,
  Description TEXT NOT NULL,
  Carrier TEXT,
  TrackingNumber TEXT,
  PostageCost REAL,
  SentDate TEXT,
  DeliveredDate TEXT,
  Status TEXT NOT NULL,
  GiftID INTEGER REFERENCES Gifts (ID) ON DELETE SET NULL,
  ReplyToMailItemID INTEGER REFERENCES MailItems (ID) ON DELETE SET NULL,
  Notes TEXT,
  RespondByDate TEXT,
  ExpectedDate TEXT,
  FromName TEXT,
  OrderNumber TEXT,
  LetterType TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (Direction IS NULL OR Direction IN ('Sent', 'Received')),
  CHECK (MailType IS NULL OR MailType IN ('Letter', 'Card', 'Postcard', 'Package', 'Flat', 'Other')),
  CHECK (Carrier IS NULL OR Carrier IN ('USPS', 'UPS', 'FedEx', 'DHL', 'Other')),
  CHECK (SentDate IS NULL OR SentDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (DeliveredDate IS NULL OR DeliveredDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (Status IN ('Draft', 'Sent', 'In Transit', 'Delivered', 'Returned', 'Lost')),
  CHECK (RespondByDate IS NULL OR RespondByDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (ExpectedDate IS NULL OR ExpectedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (LetterType IS NULL OR LetterType IN ('Bill', 'Statement', 'Notice', 'Tax form', 'Check', 'Legal', 'Medical', 'Personal', 'Other'))
) STRICT;
CREATE TABLE IF NOT EXISTS MatterDeadlines (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  LegalMatterID INTEGER REFERENCES LegalMatters (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  DueAt INTEGER NOT NULL,
  DeadlineType TEXT,
  Location TEXT,
  Status TEXT DEFAULT 'Upcoming',
  Notes TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (DeadlineType IS NULL OR DeadlineType IN ('Answer', 'Hearing', 'Filing', 'Appeal', 'Payment', 'Mediation', 'Other')),
  CHECK (Status IS NULL OR Status IN ('Upcoming', 'Done', 'Missed', 'Moved'))
) STRICT;
CREATE TABLE IF NOT EXISTS MediaFiles (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  WorkID INTEGER REFERENCES Works (ID) ON DELETE SET NULL,
  FileName TEXT NOT NULL,
  FilePath TEXT,
  MediaType TEXT,
  MimeType TEXT,
  SizeBytes INTEGER,
  DurationSeconds INTEGER,
  Width INTEGER,
  Height INTEGER,
  VideoCodec TEXT,
  AudioCodec TEXT,
  Resolution TEXT,
  Checksum TEXT,
  CapturedAt INTEGER,
  Latitude REAL,
  Longitude REAL,
  CameraMake TEXT,
  CameraModel TEXT,
  Source TEXT,
  AddedAt INTEGER,
  Caption TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (MediaType IS NULL OR MediaType IN ('Photo', 'Video', 'Audio')),
  CHECK (Source IS NULL OR Source IN ('Camera', 'Phone', 'Disc Rip', 'Download', 'Recording', 'Scan', 'Other'))
) STRICT;
CREATE TABLE IF NOT EXISTS MediaAlbums (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  Description TEXT,
  CoverMediaFileID INTEGER REFERENCES MediaFiles (ID) ON DELETE SET NULL,
  IsShared INTEGER DEFAULT 0,
  StartDate TEXT,
  EndDate TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (IsShared IS NULL OR IsShared IN (0, 1)),
  CHECK (StartDate IS NULL OR StartDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (EndDate IS NULL OR EndDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS UtilityAccounts (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  HomeID INTEGER REFERENCES Homes (ID) ON DELETE SET NULL,
  UtilityType TEXT NOT NULL,
  ProviderOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  AccountLastFour TEXT,
  RecurringTransactionID INTEGER REFERENCES RecurringTransactions (ID) ON DELETE SET NULL,
  IsActive INTEGER DEFAULT 1,
  OutageURL TEXT,
  Phone TEXT,
  PlanName TEXT,
  HasBudgetBilling INTEGER,
  HasAutoPay INTEGER,
  StartDate TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (UtilityType IN ('Electric', 'Gas', 'Water', 'Sewer', 'Trash', 'Internet', 'Phone', 'TV', 'Solar', 'Propane', 'Other')),
  CHECK (AccountLastFour IS NULL OR length(AccountLastFour) <= 4),
  CHECK (IsActive IS NULL OR IsActive IN (0, 1)),
  CHECK (HasBudgetBilling IS NULL OR HasBudgetBilling IN (0, 1)),
  CHECK (HasAutoPay IS NULL OR HasAutoPay IN (0, 1)),
  CHECK (StartDate IS NULL OR StartDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS MeterReadings (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  UtilityAccountID INTEGER REFERENCES UtilityAccounts (ID) ON DELETE SET NULL,
  ReadingDate TEXT NOT NULL,
  Reading REAL NOT NULL,
  Unit TEXT,
  Cost REAL,
  Notes TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (ReadingDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (Unit IS NULL OR Unit IN ('kWh', 'therms', 'CCF', 'gallons', 'GB'))
) STRICT;
CREATE TABLE IF NOT EXISTS MilitaryService (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  Branch TEXT NOT NULL,
  StartDate TEXT,
  EndDate TEXT,
  JobCode TEXT,
  FinalRank TEXT,
  DischargeType TEXT,
  DD214Location TEXT,
  Component TEXT,
  Deployments TEXT,
  HasVAHealthCare INTEGER,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (Branch IN ('Army', 'Navy', 'Air Force', 'Marine Corps', 'Coast Guard', 'Space Force', 'National Guard', 'Reserve')),
  CHECK (StartDate IS NULL OR StartDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (EndDate IS NULL OR EndDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (DischargeType IS NULL OR DischargeType IN ('Honorable', 'General', 'Other than honorable', 'Bad conduct', 'Dishonorable', 'Still serving')),
  CHECK (Component IS NULL OR Component IN ('Active duty', 'Reserve', 'National Guard')),
  CHECK (HasVAHealthCare IS NULL OR HasVAHealthCare IN (0, 1))
) STRICT;
CREATE TABLE IF NOT EXISTS MoodLog (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  LoggedAt INTEGER NOT NULL,
  Mood INTEGER,
  Energy INTEGER,
  Notes TEXT,
  Feelings TEXT,
  Intensity INTEGER,
  Trigger TEXT,
  WhatHelped TEXT,
  Situation TEXT,
  Outcome TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (Feelings IS NULL OR Feelings IN ('Stressed', 'Bored', 'Lonely', 'Angry', 'Sad', 'Tired', 'Happy', 'Anxious', 'Other')),
  CHECK (Situation IS NULL OR Situation IN ('Alone', 'With others', 'At work', 'At home', 'Out', 'Online', 'Other')),
  CHECK (Outcome IS NULL OR Outcome IN ('Rode it out', 'Called someone', 'Used a coping skill', 'Slipped'))
) STRICT;
CREATE TABLE IF NOT EXISTS MovingBoxes (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  HomeID INTEGER REFERENCES Homes (ID) ON DELETE SET NULL,
  BoxNumber INTEGER NOT NULL,
  RoomID INTEGER REFERENCES Rooms (ID) ON DELETE SET NULL,
  ToRoomName TEXT,
  Contents TEXT,
  IsFragile INTEGER DEFAULT 0,
  IsOpenFirst INTEGER DEFAULT 0,
  WeightPounds REAL,
  PackedDate TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (IsFragile IS NULL OR IsFragile IN (0, 1)),
  CHECK (IsOpenFirst IS NULL OR IsOpenFirst IN (0, 1)),
  CHECK (PackedDate IS NULL OR PackedDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS OptOuts (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  OptOutType TEXT,
  Status TEXT NOT NULL,
  DoneDate TEXT,
  RenewDate TEXT,
  URL TEXT,
  Notes TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (OptOutType IS NULL OR OptOutType IN ('Junk mail', 'Credit offers', 'Phone calls', 'Catalogs', 'Data broker', 'Email', 'Other')),
  CHECK (Status IN ('To do', 'Done', 'Renew')),
  CHECK (DoneDate IS NULL OR DoneDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (RenewDate IS NULL OR RenewDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS Outfits (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  Items TEXT,
  Occasion TEXT,
  PhotoURL TEXT,
  Seasons TEXT,
  LastWornDate TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (Occasion IS NULL OR Occasion IN ('Work', 'Interview', 'Casual', 'Formal', 'Workout', 'Other')),
  CHECK (LastWornDate IS NULL OR LastWornDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS Outings (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  OutingType TEXT,
  OutingDate TEXT NOT NULL,
  EstablishmentID INTEGER REFERENCES Establishments (ID) ON DELETE SET NULL,
  PlaceKey TEXT,
  Miles REAL,
  Companions TEXT,
  Notes TEXT,
  DurationMinutes INTEGER,
  ElevationGainFeet INTEGER,
  Difficulty TEXT,
  Weather TEXT,
  Rating INTEGER,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (OutingType IS NULL OR OutingType IN ('Hike', 'Camp', 'Paddle', 'Bike', 'Fish', 'Hunt', 'Climb', 'Ski', 'Other')),
  CHECK (OutingDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (Difficulty IS NULL OR Difficulty IN ('Easy', 'Moderate', 'Hard', 'Very hard'))
) STRICT;
CREATE TABLE IF NOT EXISTS PersonEstablishments (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  EstablishmentID INTEGER REFERENCES Establishments (ID) ON DELETE SET NULL,
  Status TEXT DEFAULT 'Want To Go',
  IsFavorite INTEGER DEFAULT 0,
  LastVisitedDate TEXT,
  VisitCount INTEGER,
  Notes TEXT,
  DiscountDays TEXT,
  Loyalty TEXT,
  Accessibility TEXT,
  SeatNotes TEXT,
  GettingThere TEXT,
  OpenMicNight TEXT,
  DietOptions TEXT,
  HeardFrom TEXT,
  AisleOrder TEXT,
  IsMailOrder INTEGER,
  Phone TEXT,
  Hours TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (Status IS NULL OR Status IN ('Want To Go', 'Been')),
  CHECK (IsFavorite IS NULL OR IsFavorite IN (0, 1)),
  CHECK (LastVisitedDate IS NULL OR LastVisitedDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (IsMailOrder IS NULL OR IsMailOrder IN (0, 1))
) STRICT;
CREATE TABLE IF NOT EXISTS PersonLanguages (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  LanguageID TEXT NOT NULL,
  Proficiency TEXT NOT NULL,
  ILRLevel TEXT,
  TestedWith TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (Proficiency IN ('Basic', 'Conversational', 'Fluent', 'Native')),
  CHECK (ILRLevel IS NULL OR ILRLevel IN ('0', '1', '2', '3', '4', '5'))
) STRICT;
CREATE TABLE IF NOT EXISTS PersonOccupations (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  OccupationID TEXT,
  IsPrimary INTEGER DEFAULT 0,
  StartYear INTEGER,
  EndYear INTEGER,
  SortOrder INTEGER,
  OccupationRole TEXT NOT NULL,
  Headline TEXT,
  JobTitleID TEXT NOT NULL,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (IsPrimary IS NULL OR IsPrimary IN (0, 1)),
  CHECK (OccupationRole IN ('Current', 'Target', 'Past'))
) STRICT;
CREATE TABLE IF NOT EXISTS PersonRelationships (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  RelatedPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  RelationshipType TEXT,
  StartDate TEXT,
  EndDate TEXT,
  Notes TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (RelationshipType IS NULL OR RelationshipType IN ('Spouse', 'Partner', 'Parent', 'Sibling', 'Child', 'Friend', 'Coworker', 'Manager', 'Grandparent', 'Grandchild', 'Aunt or uncle', 'Cousin', 'Step-parent', 'Guardian', 'Other')),
  CHECK (StartDate IS NULL OR StartDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (EndDate IS NULL OR EndDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS PersonSizes (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  SizeType TEXT NOT NULL,
  Size TEXT NOT NULL,
  BrandNote TEXT,
  MeasuredDate TEXT,
  Measurement TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (SizeType IN ('Shirt', 'Pants', 'Dress', 'Shoe', 'Ring', 'Hat', 'Glove', 'Bra', 'Kids', 'Other')),
  CHECK (MeasuredDate IS NULL OR MeasuredDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS PoliticalParties (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  OrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  Abbreviation TEXT,
  CountryID TEXT,
  StateID TEXT,
  Color TEXT,
  DissolvedYear INTEGER,
  PlatformURL TEXT,
  Phone TEXT,
  WebsiteURL TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS PracticeSessions (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PracticeDate TEXT NOT NULL,
  Skill TEXT NOT NULL,
  Minutes INTEGER NOT NULL,
  Notes TEXT,
  Rating INTEGER,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (PracticeDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS Pregnancies (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  DueDate TEXT NOT NULL,
  DoctorID INTEGER REFERENCES Doctors (ID) ON DELETE SET NULL,
  BirthPlaceEstablishmentID INTEGER REFERENCES Establishments (ID) ON DELETE SET NULL,
  BirthPlaceName TEXT,
  Notes TEXT,
  ConceptionDate TEXT,
  BirthPlan TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (DueDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (ConceptionDate IS NULL OR ConceptionDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS PropertyListings (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  ListingType TEXT,
  Price REAL,
  CurrencyCode TEXT DEFAULT 'USD',
  AvailableDate TEXT,
  Description TEXT,
  ListingURL TEXT NOT NULL,
  Status TEXT DEFAULT 'Active',
  PetsAllowed INTEGER,
  AddressText TEXT,
  Bedrooms REAL,
  Bathrooms REAL,
  SquareFeet INTEGER,
  HOAFee REAL,
  TourAt INTEGER,
  AgentName TEXT,
  AgentPhone TEXT,
  Rating INTEGER,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (ListingType IS NULL OR ListingType IN ('For Rent', 'For Sale')),
  CHECK (AvailableDate IS NULL OR AvailableDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (Status IS NULL OR Status IN ('Draft', 'Active', 'Pending', 'Closed')),
  CHECK (PetsAllowed IS NULL OR PetsAllowed IN (0, 1))
) STRICT;
CREATE TABLE IF NOT EXISTS SavedRoutes (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  FromPlaceKey TEXT,
  FromName TEXT,
  ToPlaceKey TEXT,
  ToName TEXT,
  Modes TEXT,
  Minutes INTEGER,
  Notes TEXT,
  DepartTime TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (DepartTime IS NULL OR DepartTime GLOB '[0-2][0-9]:[0-5][0-9]')
) STRICT;
CREATE TABLE IF NOT EXISTS ScamChecks (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  ReceivedAt INTEGER,
  Channel TEXT,
  Summary TEXT NOT NULL,
  WarningSigns TEXT,
  Verdict TEXT,
  SenderName TEXT,
  SenderContact TEXT,
  AmountLost REAL,
  ReportedTo TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (Channel IS NULL OR Channel IN ('Call', 'Text', 'Email', 'Social media', 'Letter', 'In person', 'Website')),
  CHECK (Verdict IS NULL OR Verdict IN ('Likely scam', 'Unsure', 'Likely real'))
) STRICT;
CREATE TABLE IF NOT EXISTS ScreenTime (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  WeekStartDate TEXT NOT NULL,
  Hours REAL NOT NULL,
  TopApp TEXT,
  TargetHours REAL,
  Device TEXT,
  Pickups INTEGER,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (WeekStartDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS ServiceSubscriptions (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  ITServiceID INTEGER REFERENCES ITServices (ID) ON DELETE SET NULL,
  PlanName TEXT,
  Status TEXT DEFAULT 'Active',
  AccountLastFour TEXT,
  StartDate TEXT,
  RenewalDate TEXT,
  EndDate TEXT,
  Cost REAL,
  CurrencyCode TEXT,
  BillingFrequency TEXT,
  IsAutoRenew INTEGER DEFAULT 1,
  Notes TEXT,
  SpeedPaidMbps REAL,
  SpeedMeasuredMbps REAL,
  CancelURL TEXT,
  ProviderPhone TEXT,
  ContractEndDate TEXT,
  DataCapGB INTEGER,
  EquipmentFee REAL,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (Status IS NULL OR Status IN ('Trial', 'Active', 'Paused', 'Cancelled')),
  CHECK (StartDate IS NULL OR StartDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (RenewalDate IS NULL OR RenewalDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (EndDate IS NULL OR EndDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (BillingFrequency IS NULL OR BillingFrequency IN ('One-time', 'Monthly', 'Annually')),
  CHECK (IsAutoRenew IS NULL OR IsAutoRenew IN (0, 1)),
  CHECK (ContractEndDate IS NULL OR ContractEndDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS SmartDevices (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  HomeID INTEGER REFERENCES Homes (ID) ON DELETE SET NULL,
  RoomID INTEGER REFERENCES Rooms (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  DeviceType TEXT,
  BrandID INTEGER REFERENCES Brands (ID) ON DELETE SET NULL,
  Platform TEXT,
  IPAddress TEXT,
  MACAddress TEXT,
  FirmwareVersion TEXT,
  Notes TEXT,
  ModelNumber TEXT,
  InstalledDate TEXT,
  AppName TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (DeviceType IS NULL OR DeviceType IN ('Thermostat', 'Camera', 'Doorbell', 'Lock', 'Light', 'Plug', 'Switch', 'Sensor', 'Speaker', 'Hub', 'TV', 'Appliance', 'Other')),
  CHECK (InstalledDate IS NULL OR InstalledDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS SupplyStash (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  SupplyType TEXT,
  Quantity REAL,
  Unit TEXT,
  Color TEXT,
  StorageLocation TEXT,
  Brand TEXT,
  YarnWeight TEXT,
  Fiber TEXT,
  DyeLot TEXT,
  Cost REAL,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (SupplyType IS NULL OR SupplyType IN ('Yarn', 'Fabric', 'Wood', 'Filament', 'Paint', 'Beads', 'Hardware', 'Other')),
  CHECK (YarnWeight IS NULL OR YarnWeight IN ('Lace', 'Fingering', 'Sport', 'DK', 'Worsted', 'Aran', 'Bulky', 'Super bulky', 'Not yarn'))
) STRICT;
CREATE TABLE IF NOT EXISTS TransactionItems (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  TransactionID INTEGER REFERENCES Transactions (ID) ON DELETE SET NULL,
  ProductID INTEGER REFERENCES Products (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  Quantity REAL DEFAULT 1,
  UnitPrice REAL,
  ReturnByDate TEXT,
  WarrantyEndDate TEXT,
  ReceiptURL TEXT,
  ReturnStatus TEXT,
  StoreName TEXT,
  Amount REAL,
  ReturnReason TEXT,
  TrackingNumber TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (ReturnByDate IS NULL OR ReturnByDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (WarrantyEndDate IS NULL OR WarrantyEndDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (ReturnStatus IS NULL OR ReturnStatus IN ('Keeping', 'Returning', 'Returned', 'Refunded'))
) STRICT;
CREATE TABLE IF NOT EXISTS TransitPasses (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  PassType TEXT,
  OrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  Balance REAL,
  CurrencyCode TEXT,
  RenewalDate TEXT,
  CardLastFour TEXT,
  HasAutoReload INTEGER,
  Fare REAL,
  IsReducedFare INTEGER,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (PassType IS NULL OR PassType IN ('Transit', 'Bike share', 'Toll tag', 'Parking permit', 'Rideshare', 'Other')),
  CHECK (RenewalDate IS NULL OR RenewalDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (CardLastFour IS NULL OR length(CardLastFour) <= 4),
  CHECK (HasAutoReload IS NULL OR HasAutoReload IN (0, 1)),
  CHECK (IsReducedFare IS NULL OR IsReducedFare IN (0, 1))
) STRICT;
CREATE TABLE IF NOT EXISTS TravelDocuments (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  DocumentType TEXT,
  IssuingCountryID TEXT,
  DocumentLastFour TEXT,
  IssueDate TEXT,
  ExpirationDate TEXT,
  TripID INTEGER REFERENCES Trips (ID) ON DELETE SET NULL,
  Notes TEXT,
  Category TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (DocumentType IS NULL OR DocumentType IN ('Passport', 'Visa', 'National ID', 'Driver''s License', 'Trusted Traveler', 'Vaccination Certificate', 'Other')),
  CHECK (DocumentLastFour IS NULL OR length(DocumentLastFour) <= 4),
  CHECK (IssueDate IS NULL OR IssueDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (ExpirationDate IS NULL OR ExpirationDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS VAClaims (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  ClaimType TEXT NOT NULL,
  Condition TEXT,
  RatingPercent INTEGER,
  Status TEXT NOT NULL,
  FiledDate TEXT,
  DecisionDate TEXT,
  ClaimNumberLastFour TEXT,
  RepresentativeOrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  NextStep TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (ClaimType IN ('Disability', 'Education (GI Bill)', 'Home loan', 'Health care', 'Pension', 'Other')),
  CHECK (Status IN ('Gathering', 'Filed', 'Under review', 'Decision', 'Appeal')),
  CHECK (FiledDate IS NULL OR FiledDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (DecisionDate IS NULL OR DecisionDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (ClaimNumberLastFour IS NULL OR length(ClaimNumberLastFour) <= 4)
) STRICT;
CREATE TABLE IF NOT EXISTS VisionPrescriptions (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  PrescriptionType TEXT NOT NULL,
  DoctorID INTEGER REFERENCES Doctors (ID) ON DELETE SET NULL,
  ExamDate TEXT,
  RightEye TEXT,
  LeftEye TEXT,
  PupillaryDistanceMm REAL,
  ExpirationDate TEXT,
  RightSphere REAL,
  RightCylinder REAL,
  RightAxis INTEGER,
  LeftSphere REAL,
  LeftCylinder REAL,
  LeftAxis INTEGER,
  AddPower REAL,
  IssuedDate TEXT,
  ContactBrand TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (PrescriptionType IN ('Glasses', 'Contacts')),
  CHECK (ExamDate IS NULL OR ExamDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (ExpirationDate IS NULL OR ExpirationDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (IssuedDate IS NULL OR IssuedDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS VolunteerOpportunities (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  OrganizationID INTEGER REFERENCES Organizations (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  Description TEXT,
  EstablishmentID INTEGER REFERENCES Establishments (ID) ON DELETE SET NULL,
  StartAt INTEGER,
  EndAt INTEGER,
  VolunteersNeeded INTEGER,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;
CREATE TABLE IF NOT EXISTS VolunteerShifts (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  VolunteerOpportunityID INTEGER REFERENCES VolunteerOpportunities (ID) ON DELETE SET NULL,
  Status TEXT DEFAULT 'Signed Up',
  Hours REAL,
  ShiftDate TEXT,
  StartTime TEXT,
  EndTime TEXT,
  Role TEXT,
  MilesDriven REAL,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (Status IS NULL OR Status IN ('Signed Up', 'Attended', 'No-show', 'Cancelled')),
  CHECK (ShiftDate IS NULL OR ShiftDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (StartTime IS NULL OR StartTime GLOB '[0-2][0-9]:[0-5][0-9]'),
  CHECK (EndTime IS NULL OR EndTime GLOB '[0-2][0-9]:[0-5][0-9]')
) STRICT;
CREATE TABLE IF NOT EXISTS WorkBenefits (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonOrganizationID INTEGER REFERENCES PersonOrganizations (ID) ON DELETE SET NULL,
  Name TEXT NOT NULL,
  BenefitType TEXT,
  Election TEXT,
  EmployeeCostPerYear REAL,
  EmployerValuePerYear REAL,
  CurrencyCode TEXT,
  Notes TEXT,
  ProviderName TEXT,
  CoverageLevel TEXT,
  CostPeriod TEXT,
  EnrollByDate TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (BenefitType IS NULL OR BenefitType IN ('Health', 'Dental', 'Vision', 'Retirement', 'HSA', 'FSA', 'Life', 'Disability', 'Tuition', 'EAP', 'Commuter', 'Other')),
  CHECK (CoverageLevel IS NULL OR CoverageLevel IN ('Just me', 'Me and spouse', 'Me and children', 'Family')),
  CHECK (CostPeriod IS NULL OR CostPeriod IN ('Per paycheck', 'Monthly', 'Yearly')),
  CHECK (EnrollByDate IS NULL OR EnrollByDate GLOB '[0-9][0-9][0-9][0-9]*')
) STRICT;
CREATE TABLE IF NOT EXISTS WorkReviews (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonOrganizationID INTEGER REFERENCES PersonOrganizations (ID) ON DELETE SET NULL,
  ReviewDate TEXT NOT NULL,
  Rating TEXT,
  RaisePercent REAL,
  NewPay REAL,
  PayPeriod TEXT,
  CurrencyCode TEXT,
  Feedback TEXT,
  Goals TEXT,
  ReviewerPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  ReviewPeriod TEXT,
  Strengths TEXT,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (ReviewDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (PayPeriod IS NULL OR PayPeriod IN ('Hourly', 'Annual'))
) STRICT;
CREATE TABLE IF NOT EXISTS WorkTimeOff (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT NOT NULL UNIQUE,
  PersonOrganizationID INTEGER REFERENCES PersonOrganizations (ID) ON DELETE SET NULL,
  TimeOffType TEXT NOT NULL,
  StartDate TEXT NOT NULL,
  EndDate TEXT,
  Hours REAL,
  Status TEXT DEFAULT 'Planned',
  BalanceAfterHours REAL,
  Notes TEXT,
  ApprovedByPersonID INTEGER REFERENCES People (ID) ON DELETE SET NULL,
  RowTab TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  CHECK (TimeOffType IN ('Vacation', 'Sick', 'Personal', 'Holiday', 'Parental', 'Bereavement', 'Jury duty', 'Unpaid')),
  CHECK (StartDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (EndDate IS NULL OR EndDate GLOB '[0-9][0-9][0-9][0-9]*'),
  CHECK (Status IS NULL OR Status IN ('Planned', 'Requested', 'Approved', 'Taken', 'Denied'))
) STRICT;
-- END spec tables
PRAGMA user_version = 51;
