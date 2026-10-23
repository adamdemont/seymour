# Seymour data model

How a Seymour library is stored: every table, what each column holds, what syncs between
devices, and why it differs from the Core, Taxonomy and Feeds templates it started from.
Written in Phase 1 (October 2026); Phase 3 builds the app on it.

| File | What it is |
| --- | --- |
| [`db/schema.sql`](../db/schema.sql) | The schema itself, version 1, with a comment on every column |
| [`db/default-taxonomy.json`](../db/default-taxonomy.json) | The 9 categories, 70 subcategories and 5 tags offered in setup |
| [`db/keys.js`](../db/keys.js) | How rows get the key they share across devices |
| [`db/plain-text.js`](../db/plain-text.js) | Turns post HTML into words for the search index |
| [`db/schema.test.js`](../db/schema.test.js) | Checks the rules below (`npm test`) |
| [`db/measure.js`](../db/measure.js) | Times it at 100,000 posts (`npm run measure:db`) |
| [`docs/logs.md`](logs.md) | The design of the Logs tab and the three log tables |
| [`docs/sync.md`](sync.md) | How the library syncs between devices |
| [`docs/security.md`](security.md) | Security and privacy, including the device's encrypted store |

## At a glance

- **One library is one SQLite database file** on each device, in the browser's private
  file storage. Several libraries ("Personal", "Work") are several files. Which libraries
  a device has, which one is open, and anything secret (cloud sign-in tokens, your own API
  keys) live outside the library, in the device's own
  [encrypted store](security.md#secrets-on-the-device).
- **Most of it syncs.** Feeds, posts, filing, settings and the rest are the same on every
  device. What only makes sense on one device stays there: offline files, logs, fetch
  status, running totals and sync bookkeeping.
- **Posts are split in two,** as spike 1 proved: a small `Posts` row for lists and counts,
  and a `PostBodies` row for the text. In spike 1, marking 500 posts read took 1.4 seconds
  with them combined and 18 ms split, on the Pixel 3a.
- **Counts come from running totals** kept by triggers, so the sidebar never counts
  100,000 posts.

```mermaid
erDiagram
  Categories ||--o{ Categories : "contains"
  Categories ||--o{ Feeds : "files"
  Categories ||--o{ Posts : "files"
  Feeds ||--o{ Posts : "publishes"
  Posts ||--|| PostBodies : "has text"
  Posts ||--o{ PostTags : "tagged"
  Tags ||--o{ PostTags : "tags"
  Feeds ||--o{ FeedTags : "tagged"
  Tags ||--o{ FeedTags : "tags"
  Posts ||--o{ EventDates : "happens on"
  Posts ||--o{ OfflineItems : "saved as"
  Posts ||--o| UpNext : "queued"
```

Not drawn: `Rules`, `SavedSearches`, `DashboardWidgets` and `CustomThemes` stand alone
(rules and saved searches name feeds, categories and tags by key inside their JSON), and
the device-only tables at the end.

## Built from your templates

The templates were the starting point and are unchanged; everything below is Seymour's
own adaptation.

### Tables

| Template | In Seymour | Why |
| --- | --- | --- |
| Core: Logs | `Problems`, `Logs` and `Requests` | Split three ways so the log stays small and answers "what's wrong and how do I fix it" ([logs design](logs.md)): one row per problem however often it happens, a timeline of what happened, and request details kept for a week. Entries store a code and values instead of a sentence; the words, tip and fix button come from the app's catalog. Seymour's levels (Normal, Debug, Warning, Error) and areas. No Action column: problems carry a fix instead, and end on their own when fixed. Kept on the device. |
| Core: Settings | `Settings` and `DeviceSettings` | Only settings you changed are stored. Labels, descriptions, types and defaults live in the app, so they can be translated, "reset to defaults" just removes your changes, and sync carries only what you changed. |
| Core: Users, UserSettings | Not used | One person per library; the template lets single-user apps skip them. |
| Core: Notifications | Not used | Seymour has no notification inbox. The new-posts notice is momentary, and problems go to `Problems`. |
| Taxonomy: Categories | `Categories` | Adds a sync key, a color and a sort position. IsEnabled is dropped: setup only creates the defaults you tick. |
| Taxonomy: Tags | `Tags` | Adds a sync key, a color and a sort position. |
| Taxonomy: UserCategories, UserTags | Not used | Multi-user only. |
| Feeds: Feeds | `Feeds` | Seymour's six types, plus the platform its history comes from and your per-feed choices. Fetch status is kept per device. OrganizationID, PersonID and LocalityID are dropped because Seymour has no Business, People or Geography tables; FetchIntervalMinutes is dropped because v1 checks every feed on one schedule. |
| Feeds: Posts | `Posts` and `PostBodies` | Split for speed (spike 1). Read, saved and favorite are times, not yes/no, because the dashboard charts reading activity and recent favorites. Columns for retired types (Price, Salary, LocalityID, OrganizationID) are dropped; columns for events, messages, releases and playback are added. |
| Feeds: FeedCategories, PostCategories | `Feeds.CategoryID` and `Posts.CategoryID` | Seymour files each feed and post in exactly one place (one Category > Subcategory > Topic choice), so a column replaces the link tables. |
| Feeds: PostTags | `PostTags` | Keyed by the post and tag themselves; no UserID. |
| (new) | `FeedTags` | The Feeds sidebar lists tags. |
| Feeds: UserFeeds, UserPosts | Not used | Multi-user only. |
| Feeds: Bookmarks, BookmarkCategories, BookmarkTags | Posts added by hand | A link you save is a post with no feed, so it gets every post feature: filing, tags, notes, offline, search. |

### Conventions

| Template convention | In Seymour | Why |
| --- | --- | --- |
| ID: integer, auto-increment | Kept, never reused. Synced tables add a `Key` | ID is this device's own number for a row and what other rows link to; the key is the same on every device. |
| DATETIME in UTC | UTC, as whole milliseconds (INTEGER) | Smaller and faster to compare, and the same form the sync clock and JavaScript use. |
| Option lists as TEXT | Kept, checked by the app | Devices may run different versions for a while. A new value from a newer version must not stop an older one from syncing. |
| A linked row can't be deleted | Links use ON DELETE SET NULL, or CASCADE for a row's own parts | A delete merged from another device must never fail. The app still asks before any delete that affects other items ("Changes ask before they spread"). |
| Uniqueness rules | Only `Key` is unique in the database; names and addresses are checked by the app | Two devices can create the same thing at once. Keys derived from natural identity (a feed's address, a category's parent and name) make most of those merge on their own. |
| Self-links can't loop | Categories nest exactly three levels, enforced by triggers | Topic under Subcategory under Category. |
| No secrets | Kept | Sign-in tokens and your own API keys are stored outside the library, encrypted. |
| BOOLEAN | INTEGER 0 or 1 | SQLite has no Boolean type; every table is STRICT, so a wrong type is refused. |

## Keys and syncing

### Keys

Every synced row has a `Key`: 22 characters that identify it on every device
([`db/keys.js`](../db/keys.js)). Where a row has a natural identity, its key is derived
from it, so two devices that add the same thing get the same key and their copies merge.

| Rows | Key made from |
| --- | --- |
| Feeds | The address it was first added with. It stays the same if the address changes later; a feed added again after being deleted gets a random key. |
| Posts from a feed | The feed's key and the item's id in that feed (RSS guid, iCal UID, video id) |
| Posts added by hand | Random |
| Categories, subcategories and topics | The parent's key and the name, ignoring case and spaces, so two devices that make "Networking" under the same subcategory make one. Random if that key was deleted or a renamed row already has it. |
| Tags | The name, the same way |
| Built-in dashboard widgets | Their type |
| Settings | `Settings.SettingKey` |
| Post tags, feed tags, Up Next | The keys of the rows they connect |
| Everything else | Random |

### What syncs

Each column of a synced table is one of three kinds. The tables below mark each column
with one of these labels.

- **added**: stored when the row is added, from the feed or page or as you created it. A
  later fetch may refresh a feed's values, but never brings back something deleted and
  never overrides a change.
- **changes**: set in Seymour, by you, a rule or the app, starting from the feed's value
  where there is one. Syncs to every device, and the most recent change wins. The [sync
  design](sync.md#what-a-change-says) puts these columns in groups that always change
  together, such as a post's category and who filed it.
- **device**: kept on this device only.

Three rules follow from this, all settled in the [sync design](sync.md#merging):

- **Deletes are for good.** A deleted row leaves a delete stamp under its key in
  `SyncClock`, and nothing can create it again. A post's key comes from its feed and item
  id, so when the feed is fetched again the same item produces the same key, finds the
  stamp, and is skipped. Deleting a feed deletes its posts on every device.
- **A link to a row deleted on another device reads as empty.** A post filed under a
  topic someone deleted elsewhere shows as unfiled, whichever change arrives first. A link
  to a row that hasn't arrived yet fills in when it does.
- **Links inside JSON use keys,** so a rule or saved search means the same thing on
  every device.

The eight questions this design left for the sync design are answered in
[docs/sync.md](sync.md#the-questions-the-data-model-left-open).

## Tables

Full column notes are in [`db/schema.sql`](../db/schema.sql). All times are UTC
milliseconds.

### Core

`Settings`: the library's settings you've changed, as JSON values. Syncs.
`DeviceSettings`: the same for this device only (see [Settings](#settings)).

The Logs tab, on this device only, in three tables (the [logs design](logs.md) explains
them):

- `Problems`: one row per thing that's wrong, however often it happens, until it ends.
  `Problems.Code` and `Problems.Subject` say what and about what (only one open problem
  per pair); `Problems.Count`, `Problems.FirstSeenAt` and `Problems.LastSeenAt` how much
  and since when; `Problems.Trail` the last five requests about it;
  `Problems.ResolvedAt` when it ended.
- `Logs`: the timeline. `Logs.Code` and `Logs.Params` are the message, put into words
  from the app's catalog; `Logs.Source` is the area and `Logs.LogLevel` the level.
  Repeats join one entry (`Logs.Count`, `Logs.LastAt`), and `Logs.ProblemID` links the
  entries where a problem started, got worse or ended.
- `Requests`: every network request, kept for a week: `Requests.Host`,
  `Requests.Path` (cleaned of tokens), `Requests.Status`, `Requests.Ms` and more.

`FeedID` and `PostID` in all three are plain numbers rather than links, so the log
outlives what it mentions.

### Taxonomy

`Categories` holds categories, subcategories and topics in one tree.

| Column | Kind | Notes |
| --- | --- | --- |
| `Categories.Key` | | Derived from the names for defaults; random otherwise |
| `Categories.ParentID` | changes | Empty for categories. A subcategory's parent is a category, a topic's a subcategory. |
| `Categories.CategoryLevel` | added | Category, Subcategory or Topic; fixed when created |
| `Categories.Name` | changes | Unique among siblings (checked by the app). The same topic name can sit under several subcategories. |
| `Categories.Description` | changes | |
| `Categories.Color` | changes | #rrggbb. Empty means a lighter shade of its parent's color. |
| `Categories.Position` | changes | Sort order among siblings: a fractional index, so moving one item is one change |
| `Categories.IsDefault` | added | Came from the default list |

`Tags`: `Tags.Name`, `Tags.Color`, `Tags.Position`, `Tags.Description`, `Tags.IsDefault`,
like categories but flat.

### Feeds

| Column | Kind | Notes |
| --- | --- | --- |
| `Feeds.Key` | | Derived from the address first added |
| `Feeds.FeedType` | changes | Blog, Calendar, Forum, Podcast, Software, YouTube. Detected, then yours to change. |
| `Feeds.PostType` | | Worked out from the feed type: Article, Event, Message, Podcast, Release, Video |
| `Feeds.TypeSource` | changes | Detected or You. A type you pick stops re-detection. |
| `Feeds.TypeReason` | changes | Why the type was detected, in plain words |
| `Feeds.Name` | changes | Starts as the feed's title |
| `Feeds.Description`, `Feeds.WebsiteURL`, `Feeds.ImageURL` | added | |
| `Feeds.FeedURL` | changes | The feed health center can move it to a new address |
| `Feeds.PreviousFeedURLs` | changes | Earlier addresses, so adding one again finds this feed |
| `Feeds.FeedFormat` | added | RSS, Atom, JSON Feed, iCal, or Web page (events read from a page) |
| `Feeds.Platform`, `Feeds.PlatformID` | added | Where its full history comes from (GitHub, npm, PyPI, YouTube, Discourse, Lemmy, Hacker News...) and that platform's id for it |
| `Feeds.CategoryID` | changes | Where its new posts are filed |
| `Feeds.Status` | changes | Active, Paused (checks off) or Unsubscribed (posts kept) |
| `Feeds.IsFavorite`, `Feeds.Notes` | changes | Notes are sanitized HTML |
| `Feeds.FullText` | changes | Follow setting, Always or Never |
| `Feeds.OlderPostsFetchedAt` | changes | When fetching its older posts last finished, so other devices don't repeat it |
| `Feeds.KeepOffline` | device | Save its new posts offline on this device |
| `Feeds.LastFetchedAt`, `Feeds.LastSuccessAt`, `Feeds.ErrorCount`, `Feeds.NextFetchAt` | device | Each device fetches for itself; what went wrong is in `Problems` |
| `Feeds.HttpETag`, `Feeds.HttpLastModified` | device | Let unchanged feeds be skipped |
| `Feeds.OlderPostsCursor` | device | Where an unfinished older-posts fetch carries on |

### Posts

`Posts` is the list row: small enough that a page of 200 loads in about a millisecond.

| Column | Kind | Notes |
| --- | --- | --- |
| `Posts.Key` | | Feed key + item id; random for posts added by hand |
| `Posts.FeedID` | added | Empty for posts added by hand, or if the feed was deleted and its posts kept |
| `Posts.PostType` | | Follows the feed's type on every device (a trigger moves it when the type changes). Posts added by hand keep their own: changes. |
| `Posts.Name` | added | The title (changes, for posts added by hand) |
| `Posts.AuthorName`, `Posts.PublishedAt` | added | |
| `Posts.StartTime`, `Posts.EndTime`, `Posts.IsAllDay` | added | Events; a repeating event's first date |
| `Posts.DurationSeconds` | added | Episodes and videos (video lengths arrive from YouTube's API after the post) |
| `Posts.WordCount` | added | Reading time, and the length rule |
| `Posts.IsPrerelease` | added | Releases |
| `Posts.ThreadExternalID` | added | Messages: the conversation's first message |
| `Posts.StoryHash` | added | Same story from several feeds: from its link, tracking removed |
| `Posts.TrackersRemoved` | added | Count of tracking links and pixels stripped |
| `Posts.CategoryID` | changes | The lowest level picked: a category, subcategory or topic. The levels above follow from it. |
| `Posts.FiledBy` | changes | Feed, Rule or You. Rules and feed changes never re-file what you filed. |
| `Posts.ReadAt` | changes | Empty = unread |
| `Posts.FavoritedAt` | changes | |
| `Posts.SavedAt` | changes | Read, Listen or Watch later |
| `Posts.PlaybackPosition` | changes | Seconds; empty when not started or finished |
| `Posts.Mark` | changes | Watched or Muted, from watch and mute lists |
| `Posts.CreatedAt` | added | When it joined the library |
| `Posts.IsRead`, `Posts.IsFavorite`, `Posts.IsSaved` | | Worked out from the times above |
| `Posts.IsUnread` | | Unread and not muted: what unread counts count |

`PostBodies` is the rest of each post, read only when it's opened, searched or
downloaded. It belongs to its post: same key, synced with it.

| Column | Kind | Notes |
| --- | --- | --- |
| `PostBodies.ExternalID` | added | The item's id in its feed; the page address for posts added by hand |
| `PostBodies.PostURL`, `PostBodies.CommentsURL` | added | |
| `PostBodies.Summary`, `PostBodies.Content` | added | Sanitized HTML, as the feed sent it |
| `PostBodies.FullContent` | added | The whole article, when fetched; shown and searched instead of Content |
| `PostBodies.ImageURL` | added | Thumbnail |
| `PostBodies.MediaURL`, `PostBodies.MediaType`, `PostBodies.MediaBytes` | added | The enclosure as the feed states it |
| `PostBodies.ChaptersURL` | added | Podcast chapters |
| `PostBodies.Version` | added | Releases |
| `PostBodies.LocationText`, `PostBodies.EventTimeZone`, `PostBodies.Recurrence` | added | Events; Recurrence holds the iCalendar repeat rules |
| `PostBodies.ParentExternalID` | added | Messages: the message it replies to |
| `PostBodies.Notes` | changes | Your notes, sanitized HTML |

`EventDates`: every date an event happens on, worked out on each device from
`PostBodies.Recurrence` for the range the Calendars settings show (one row for an event
that doesn't repeat). Device only, rebuilt when needed.

`PostTags` and `FeedTags` link posts and feeds to tags. They sync, keyed by the two rows
they connect.

`PostSearch` is the search index (SQLite FTS5) over each post's title, summary and text,
ignoring accents. It stores only the words; the text stays in `Posts` and `PostBodies`.
Triggers keep it up to date; `plain_text()` strips the HTML first, so tag names and
attributes aren't searchable words.

### Organizing and views

- `Rules`: rules, including watch and mute lists. `Rules.Conditions` and `Rules.Actions`
  are JSON (match field, operator and value; set category or tag, favorite, mark, keep
  offline, fetch the full article). `Rules.MatchAll` chooses every condition or any. A
  rule for one feed has a feed condition.
- `SavedSearches`: a name and `SavedSearches.Filters` as JSON.
- `UpNext`: the podcast player's queue, in `UpNext.Position` order.
- `CustomThemes`: your themes, with `CustomThemes.Colors` as JSON over a
  `CustomThemes.BaseTheme`.
- `DashboardWidgets`: the built-in widgets and your charts, with
  `DashboardWidgets.Position`, `DashboardWidgets.IsVisible`, and for charts
  `DashboardWidgets.Definition` (measure, grouping, chart style, filters).

All of these sync.

### This device only

- `OfflineItems`: everything saved on this device: kept offline, the recent-reading
  cache, or a download kept in Seymour. `OfflineItems.Kind` is Text, Images, Media,
  Thread or Download; `OfflineItems.Reason` is You, Feed, Rule or Cache (the one automatic
  store); `OfflineItems.Bytes` is the real size on this device, which the Storage screen
  adds up. `OfflineItems.TotalBytes` and `OfflineItems.CheckModified` let an interrupted
  download resume only if it's still the same file (spike 4). The files themselves are in
  the browser's private file storage at `OfflineItems.Path`.
- `UndoRows`: what the last undoable actions changed, so Undo can restore thousands of
  posts without holding them in memory.
- `TotalsFeed`, `TotalsCategory`, `TotalsType`, `TotalsTag`, `TotalsMonth` and
  `TotalsPaused`: running totals (below).

### Sync bookkeeping

How this device merges changes from every device ([sync design](sync.md)):

- `SyncClock`: each row's stamps
- `SyncHeld`: rows that can't show yet (waiting for their feed, or a tag switched off)
- `SyncWaiting`: links to rows that haven't arrived
- `SyncApplied`: how far each device's changes are applied

These four travel in snapshots. `SyncOutbox` (changes not yet uploaded) and
`SyncState` (this device's id and clock) stay on the device.

## Settings

A setting with no row uses the app's default, so the defaults in the Requirements tab
are written once, in the app's list of settings. That list also holds each setting's
label, type, allowed values and section, and the "Every setting visible" test checks it
against the Settings page.

Keys are lowercase with underscores, as in the template. Where a template setting means
the same thing, Seymour keeps its key:

| Template setting | In Seymour |
| --- | --- |
| feed_fetch_interval_minutes (60) | Same key and default: Updates › Check every (15 minutes to 24 hours) |
| post_retention_days (30) | Same key, default 0 = never: Storage › Delete posts older than |
| log_retention_days (90) | Same key, default 0 = forever: Logs › Keep log entries for (device only) |
| time_zone (America/New_York) | Same key, default empty = the device's time zone: Calendars › Time zone |
| notification_retention_days, default_currency_code, unit_system | Not used |

**Device-only settings** (`DeviceSettings`), because they depend on the device:

- Storage: recent-reading cache size, the green, red and stop-downloads levels, and the
  default download destination
- Updates: check in the background, feeds to check at once, notifications, and the
  unread count on the tab and app icon
- Sync: which cloud storage and library this device uses, how often it checks, and what
  disconnecting does
- Logs: what to record, and how long to keep entries and request details
- Read aloud voice (each device has its own voices) and downloading web fonts
- Screen state: column widths, order and visibility per table, the reader pane's width,
  setup progress, and whether protected storage was requested

Every other setting syncs, so Seymour looks and behaves the same on every device. A
setting can move between the two lists later without changing the schema.

## Running totals, indexes and search

**Running totals.** The sidebar's unread counts, the type and tag counts, and the
dashboard's posts per month come from five small tables kept exact by triggers on
`Posts` and `PostTags`. Category totals are kept for each post's own category, and the
app adds up each branch (about 0.15 ms). Bulk changes put a row in `TotalsPaused`, change
the posts, and adjust each affected total once, all in one transaction (spike 1: 25 ms
instead of 395 ms on the Pixel 3a). The tests check the totals against a full recount
after 3,000 random changes.

**Indexes on `Posts`.** One for each way a list opens:

| Index | Serves |
| --- | --- |
| PostsUnread | Unread, newest first (the default view) |
| PostsPublished | All posts, Today, dashboard date ranges |
| PostsFeed, PostsFeedUnread | One feed; newest post per feed for the feed health center |
| PostsCategory, PostsCategoryUnread | Categories, subcategories, topics, Uncategorized |
| PostsType, PostsTypeUnread | Articles, Podcasts, Videos... |
| PostsFavorites, PostsSaved, PostsHalfFinished | Those quick views (small: only matching posts) |
| PostsReadAt | Reading activity on the dashboard |
| PostsStory | Finding the same story from other feeds |
| PostsThread | Grouping messages into conversations |

The three "...Unread" indexes earn their place in a library where most posts have been
read: without them, lists like "Videos, unread" took 9 ms instead of 1 ms here (an
estimated 40 ms instead of 4 on a Pixel 3a). They make marking thousands of posts read or
unread about 50% slower, which happens in the background.

A category's whole branch (the category, its subcategories and their topics) opens as
one index scan per level, merged in date order (`... UNION ALL ... ORDER BY PublishedAt
DESC LIMIT 200`), so it stops after 200 posts however big the branch is.

**Search.** `PostSearch` supports words, "quoted phrases", excluded words, prefixes
(`secu*`) and titles only (`Name:`), all ignoring accents. Results should sort like every
other list, newest first: that takes 4–17 ms here for typical searches and 51 ms for a
word in nearly every post. Sorting by best match ranks every match first and took up to
148 ms here, likely over the 300 ms target on a slow phone, so if Phase 3 offers it, it
should show the newest-first results at once and re-sort when ranking finishes.

## Measured at full size

`npm run measure:db` builds a library of 1,000 feeds and 100,000 posts (realistic word
spread, about 2 KB of text each) in SQLite's WebAssembly build and times what the app
does. Figures are from the development machine, October 23, 2026. Spike 1 found the
Pixel 3a, the slowest test phone, roughly 4 to 5 times slower than a desktop.

| | 30% unread | 2% unread |
| --- | --- | --- |
| Any list of 200 posts (21 kinds) | 0.1–2.1 ms | 0.1–2.1 ms |
| Sidebar counts | 0.05–3.8 ms | about the same |
| Search, newest first | 4–17 ms; 51 ms worst case | about the same |
| Mark one post read | 0.3 ms | 0.4 ms |
| Mark 500 posts read | 11 ms | 10 ms |
| Mark everything read | 336 ms (30,000 posts) | 42 ms (2,000 posts) |
| Mark 20,000 posts unread | 247 ms | 226 ms |
| Delete 1,000 posts | 59 ms | 55 ms |
| Add 200 posts from a refresh | 110 ms | 101 ms |
| Slowest dashboard widget (frequent authors, all time) | 85 ms | 83 ms |
| Database size | 350 MB | 348 MB |

Of the 350 MB, the post text is 202 MB, the search index 119 MB, and the list rows with
all their indexes 25 MB. At 4 to 5 times slower, every list and search would still be
well inside the Requirements' targets on the Pixel 3a; Phase 3's first builds will confirm
it on the phones.

## Changing the schema later

`PRAGMA user_version` records the schema version (1). Each later change is a numbered
migration that runs in one transaction when the app starts. Changes should add rather
than alter (a new column with a default, a new table), because devices on the previous
version keep syncing with the same library until they update.

## Appendix: where each v1 feature's data lives

All 147 v1 features from the Feature list, by their names there. Each section's table
lists the features that store data; the line under it names those that store nothing
beyond settings, or nothing at all.

### Feeds and subscribing

| Feature | Where its data lives |
| --- | --- |
| Add a feed from any address | `Feeds.FeedURL`, `Feeds.PreviousFeedURLs`; the key comes from the address, so duplicates are caught across devices |
| Feed formats | `Feeds.FeedFormat` |
| YouTube from one box | `Feeds.Platform`, `Feeds.PlatformID` (channel or playlist) |
| Feed type filled in automatically | `Feeds.FeedType`, `Feeds.TypeSource`, `Feeds.TypeReason` |
| Calendars by address only | `Feeds.FeedFormat` = iCal |
| Forum detection by known sites | `Feeds.Platform` |
| Forum platform fingerprinting | `Feeds.Platform` |
| Refreshing feeds | `Feeds.LastFetchedAt`, `Feeds.NextFetchAt`, `Feeds.HttpETag`, `Feeds.HttpLastModified` |
| Refresh while the app is closed | The same columns, plus a device setting |
| Handling failing feeds | `Problems.FeedID`, `Feeds.ErrorCount`, `Feeds.LastSuccessAt` |
| Older posts beyond the feed file | `Feeds.OlderPostsFetchedAt`, `Feeds.OlderPostsCursor` |
| YouTube history beyond 15 videos | `Feeds.PlatformID`, with the older-posts columns |
| Full release history | `Feeds.Platform` (GitHub, npm, PyPI), `Feeds.PlatformID` |
| Full forum history | `Feeds.Platform` (Hacker News, Discourse, Lemmy), `Feeds.PlatformID` |
| Events from web pages | `Feeds.FeedFormat` = Web page |
| Full-text articles | `Feeds.FullText`, `PostBodies.FullContent` |
| New posts are always unread | `Posts.ReadAt` starts empty |
| Unsubscribe or delete a feed | `Feeds.Status` = Unsubscribed keeps its posts; deleting the feed but keeping posts leaves them with no `Posts.FeedID` |
| Changing a feed's type | `Feeds.FeedType`; a trigger moves `Posts.PostType` |
| Favorite feeds and feed settings | `Feeds.IsFavorite`, `Feeds.Notes`, `Feeds.Name`, `Feeds.CategoryID`, `Feeds.FullText`, `Feeds.Status` |
| Add a post by hand | A `Posts` row with no `Posts.FeedID` |

Nothing stored (results are live, and subscribing makes a feed): Search by name:
podcasts, blogs, YouTube; Forum search; Software search; Event search.

### Feed and post types

| Feature | Where its data lives |
| --- | --- |
| Six feed types and their post types | `Feeds.FeedType`, `Feeds.PostType`, `Posts.PostType` |
| Type detection with a reason | `Feeds.TypeReason` |
| Read, Listen and Watch later | `Posts.SavedAt` |
| Articles | `PostBodies.FullContent`, `PostBodies.ImageURL`, `Posts.WordCount` |
| Events | `Posts.StartTime`, `Posts.EndTime`, `Posts.IsAllDay`, `PostBodies.LocationText`, `PostBodies.EventTimeZone`, `PostBodies.Recurrence`, `EventDates` |
| Messages | `Posts.ThreadExternalID`, `PostBodies.ParentExternalID` |
| Podcasts | `PostBodies.MediaURL`, `Posts.DurationSeconds`, `Posts.PlaybackPosition` |
| Releases | `PostBodies.Version`, `Posts.IsPrerelease` |
| Videos | `PostBodies.ImageURL`, `PostBodies.MediaURL` |
| Video lengths | `Posts.DurationSeconds` |

### Reading and posts

| Feature | Where its data lives |
| --- | --- |
| Reader pane | `Posts.FavoritedAt`, `Posts.SavedAt`, `Posts.CategoryID`, `PostTags`, `PostBodies.Notes`; its width in `DeviceSettings` |
| Formatting in notes | `PostBodies.Notes` (sanitized HTML) |
| Quick views | `Posts.IsUnread`, `Posts.PublishedAt`, `Posts.FavoritedAt`, `Posts.SavedAt`, `Posts.PlaybackPosition`, `Posts.CategoryID`, `OfflineItems` |
| Marking as read | `Posts.ReadAt` |
| Bulk actions | `TotalsPaused` |
| Deleted posts stay deleted | The delete stamp in `SyncClock` |
| Sorting | The indexes on `Posts` |
| List display options | `Posts.WordCount`, `PostBodies.Summary`, `PostBodies.ImageURL` |
| Saved searches | `SavedSearches` |
| Duplicate stories | `Posts.StoryHash` |

Settings only, or nothing stored: Four layouts; Loading more posts; Read aloud; Row
menus; Keyboard shortcuts.

### Video and podcast playback

| Feature | Where its data lives |
| --- | --- |
| Resume where you stopped | `Posts.PlaybackPosition` |
| Half-finished lists | `Posts.PlaybackPosition` |

Settings only (segments and titles are fetched as videos play): YouTube overlay player;
Link handling; YouTube options; Podcast player; SponsorBlock; DeArrow.

### Organizing

| Feature | Where its data lives |
| --- | --- |
| Category > Subcategory > Topic dropdowns | `Categories.CategoryLevel`, `Categories.ParentID`, `Posts.CategoryID`, `Feeds.CategoryID` |
| Topics | `Categories` rows at the Topic level |
| Organize tab | `Categories.Name`, `Categories.Color`, `Categories.Position`, `Tags.Position` |
| Add new from any dropdown | New `Categories` rows |
| Split | `Posts.CategoryID`, `Feeds.CategoryID` |
| Changing a feed's category | `Feeds.CategoryID`, `Posts.CategoryID`, `Posts.FiledBy` |
| Colors | `Categories.Color` (empty = a shade of the parent's) |
| Default taxonomy | [`db/default-taxonomy.json`](../db/default-taxonomy.json), `Categories.IsDefault`, `Tags.IsDefault` |
| Tags | `Tags.Color`, `Tags.Position`, `TotalsTag` |
| Rules | `Rules.Conditions`, `Rules.Actions`, `Posts.FiledBy` |
| Rules on more fields | `Rules.Conditions` matching `Posts.PostType`, `Posts.WordCount`, `Posts.StartTime`, `PostBodies.Version` |

Nothing stored: Prompts before changes (your answer is remembered for the session only).

### Search, filters and tables

| Feature | Where its data lives |
| --- | --- |
| Full-text search | `PostSearch` |
| Filters | The indexes on `Posts`; author `Posts.AuthorName`, website `Feeds.WebsiteURL`, has notes `PostBodies.Notes` |
| Resizable columns | `DeviceSettings` |
| Show and hide columns | `DeviceSettings` |

Nothing stored: Sortable columns; Select all; No sideways scrolling.

### Offline and storage

| Feature | Where its data lives |
| --- | --- |
| Keep offline | `OfflineItems.Kind`, `OfflineItems.Reason` = You |
| Keep a feed offline automatically | `Feeds.KeepOffline` |
| Recent-reading cache | `OfflineItems.Reason` = Cache |
| Offline badge and list | `OfflineItems` |
| Changes made offline | `SyncOutbox` |
| Storage screen | `OfflineItems.Bytes` |
| Storage levels | `DeviceSettings` |
| Not enough space | `OfflineItems.Bytes`, `OfflineItems.TotalBytes` |
| Deleting offline posts | The `OfflineItems` row (just the copy), or the `Posts` row (the post too) |
| Protected storage | `DeviceSettings` |

Nothing stored: Opens with no connection (the app's own files are cached by the browser).

### Downloads and export

| Feature | Where its data lives |
| --- | --- |
| Download by type | `OfflineItems.Format` |
| Two destinations | Kept in Seymour: `OfflineItems.Kind` = Download. Saved to the device: nothing stored. |
| Download a conversation | `OfflineItems.Kind` = Thread |
| Fetch the whole thread first | `OfflineItems.Kind` = Thread |
| Reddit threads | `OfflineItems.Kind` = Thread |
| Audio format choice | `OfflineItems.Format` |

Nothing stored: Export the current view.

### Sync, backup and data

| Feature | Where its data lives |
| --- | --- |
| Cloud sync | `SyncClock`, `SyncHeld`, `SyncWaiting`, `SyncOutbox`, `SyncApplied`, `SyncState` |
| Encryption passphrase | The library's cloud folder; the passphrase itself is never stored |
| Reconnect and disconnect | `SyncState` |
| Media files in the cloud | `Settings` |
| Seymour backup file | Every synced table. Ticking one ticks what it needs: `Posts` needs `Feeds` and `Categories`; `Feeds` needs `Categories`; `PostTags` needs `Posts` and `Tags`; `FeedTags` needs `Feeds` and `Tags`; `UpNext` needs `Posts`. |
| OPML | `Feeds`, with `Categories` as folders |
| Use recommended settings | Removes rows from `Settings` |

### Dashboard

| Feature | Where its data lives |
| --- | --- |
| Summary and widgets | `TotalsCategory`, `TotalsFeed`, `TotalsType`, `TotalsMonth`, `Posts.ReadAt`, `Posts.FavoritedAt`, `Posts.AuthorName`, `Problems.LastSeenAt` |
| Dashboard filters | `Settings` (time range) |
| Choose your widgets | `DashboardWidgets.Position`, `DashboardWidgets.IsVisible` |
| Build your own charts | `DashboardWidgets.Definition` |
| Dashboard sidebar | The running totals |

### Logs

| Feature | Where its data lives |
| --- | --- |
| Logs tab | `Problems`, `Logs`, `Requests` |
| Troubleshooting tips | `Problems.Code`, `Logs.Code`, with the words in the app's catalog |
| Log settings | `DeviceSettings` |

### Settings and appearance

| Feature | Where its data lives |
| --- | --- |
| Settings sections | `Settings`, `DeviceSettings` |
| Every setting visible | The app's list of settings, checked by a test |
| Your defaults | The app's list of settings |
| Custom theme editor | `CustomThemes` |

Settings only, or nothing stored: Themes; Fonts (the font files are cached by the app);
Layout controls; Display options; American English.

### First launch

| Feature | Where its data lives |
| --- | --- |
| Guided setup | `Categories`, `Tags` and `DashboardWidgets` get what you tick; progress in `DeviceSettings` |
| No preloaded data | Every table starts empty |

Nothing stored: Empty states that teach.

### Connections

| Feature | Where its data lives |
| --- | --- |
| Connections panel | `Settings` |
| oEmbed | Fills in `PostBodies.ImageURL` and missing titles |
| Shared and personal keys | Your keys are kept outside the library, encrypted ([security.md](security.md#secrets-on-the-device)) |

Settings only: Podcast directories; Wayback Machine; Image proxy.

### App layout, navigation and accessibility

| Feature | Where its data lives |
| --- | --- |
| Sidebar for each tab | The running totals |
| Notifications and counts | `TotalsFeed`, plus device settings |

Nothing stored: Logo and slogan; Sidebar tabs; Responsive layout; Accessibility; Command
palette (it reads `Feeds` and `Categories`).

### Additions from the plan review

| Feature | Where its data lives |
| --- | --- |
| Switcher imports | `Feeds`; Pocket items become posts added by hand with `Posts.SavedAt` |
| Watch and mute lists | `Rules`, `Posts.Mark` |
| Paste-anything subscribe | `Feeds.Platform`, `Feeds.PlatformID` |
| Share to Seymour | A new `Feeds` row, or a post added by hand with `Posts.SavedAt` |
| Full podcast player | `UpNext`, `PostBodies.ChaptersURL` |
| Tracker stripping | `Posts.TrackersRemoved`, `TotalsFeed.TrackersRemoved` |
| Undo | `UndoRows` |
| Feed health center | `Problems.FeedID`, `Feeds.ErrorCount`, `Feeds.PreviousFeedURLs`, and each feed's newest post |

Settings only, or nothing stored: Typography and focus mode; Swipe gestures; Add to
calendar (the calendar file is made from the event's columns); High contrast and reduced
motion.

### Later features

These fit without changing what's above. Starter packs export a category's feeds.
Highlights would add a table of passages per post. Catch-up mode reads the existing
indexes. Learned category suggestions read `Posts.CategoryID` and `Posts.FiledBy`. Pages
without feeds would be a new `Feeds.FeedFormat`. Summaries and translation would store
results in `PostBodies`.
