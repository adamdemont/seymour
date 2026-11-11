# Seymour data model

> **The first build's data model (schema version 1).** Kept while the first build's screens still run on it; slice R2 moves the app onto [schema version 2](data-model.md) and deletes this file with `db/schema.sql`.

> **Status, November 8, 2026.** The product was redesigned on November 8 ([decision 11](decisions/0011-new-direction.md)). The tables below are the first build's; they are replaced in slice R1 by one core Items table plus a detail table per section (ArticleDetails, EventDetails, ThreadDetails with ThreadPosts, PostDetails, EpisodeDetails, VideoDetails), People, Moments, Up next, saved views, muted words, Tasks and Projects, with migrations that keep existing libraries. The Trash, sync keys, running totals and search design stand.


How a Seymour library is stored: every table, what each column holds, what syncs between
devices, and why it differs from the Core, Taxonomy, Feeds and Entertainment templates it
started from. Written in Phase 1 (October 2026) and updated on October 27 for the Trash,
resubscribing, per-item types and the modules on the Features tab
([decision 8](decisions/0008-trash-types-resubscribing.md)); Phase 3 builds the app on it.

| File | What it is |
| --- | --- |
| [`db/schema.sql`](../db/schema.sql) | The schema itself, version 1, with a comment on every column |
| [`db/default-taxonomy.json`](../db/default-taxonomy.json) | The 9 categories, 70 subcategories and 5 tags offered in setup |
| [`db/keys.js`](../db/keys.js) | How rows get the key they share across devices |
| [`db/plain-text.js`](../db/plain-text.js) | Turns item HTML into words for the search index |
| [`db/schema.test.js`](../db/schema.test.js) | Checks the rules below (`npm test`) |
| [`db/measure.js`](../db/measure.js) | Times it at 100,000 items (`npm run measure:db`) |
| [`docs/logs.md`](logs.md) | The design of the Logs tab and the three log tables |
| [`docs/sync.md`](sync.md) | How the library syncs between devices |
| [`docs/security.md`](security.md) | Security and privacy, including the device's encrypted store |

## At a glance

- **One library is one SQLite database file** on each device, in the browser's private
  file storage. Several libraries ("Personal", "Work") are several files. Which libraries
  a device has, which one is open, and anything secret (cloud sign-in tokens, your own API
  keys) live outside the library, in the device's own
  [encrypted store](security.md#secrets-on-the-device).
- **Most of it syncs.** Feeds, items, titles, filing, settings and the rest are the same on
  every device. What only makes sense on one device stays there: offline files, logs,
  fetch status, running totals and sync bookkeeping.
- **Everything a feed brings is an item,** whatever its type: an article, a post, an
  episode, an event, an alert, a release. Items are split in two, as spike 1 proved: a
  small `Items` row for lists and counts, and an `ItemBodies` row for the text. In spike 1,
  marking 500 items read took 1.4 seconds with them combined and 18 ms split, on the
  Pixel 3a.
- **An item's type comes from its feed,** unless what it holds says otherwise or you give
  it one yourself. Each device works it out, so changing a feed's type is one change.
- **Deleting moves things to the Trash.** They stay where they are, left out of lists,
  counts and search, until you restore them or empty the Trash.
- **Titles you track** (books, games, movies, music, podcasts, teams, stand-up and TV) are
  their own table, for the Entertainment tab.
- **Counts come from running totals** kept by triggers, so the sidebar never counts
  100,000 items.

```mermaid
erDiagram
  Categories ||--o{ Categories : "contains"
  Categories ||--o{ Feeds : "files"
  Categories ||--o{ Items : "files"
  Categories ||--o{ Titles : "files"
  Feeds ||--o{ Items : "publishes"
  Feeds ||--o{ Titles : "followed by"
  Items ||--|| ItemBodies : "has text"
  Items ||--o{ ItemTags : "tagged"
  Tags ||--o{ ItemTags : "tags"
  Feeds ||--o{ FeedTags : "tagged"
  Tags ||--o{ FeedTags : "tags"
  Titles ||--o{ TitleTags : "tagged"
  Tags ||--o{ TitleTags : "tags"
  Items ||--o{ EventDates : "happens on"
  Items ||--o{ OfflineItems : "saved as"
  Items ||--o| UpNext : "queued"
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
| Core: Notifications | Not used | Seymour has no notification inbox. The new-items notice is momentary, and problems go to `Problems`. |
| Taxonomy: Categories | `Categories` | Adds a sync key, a color, a sort position and the Trash. IsEnabled is dropped: setup only creates the defaults you tick. |
| Taxonomy: Tags | `Tags` | Adds a sync key, a color, a sort position and the Trash. |
| Taxonomy: UserCategories, UserTags | Not used | Multi-user only. |
| Feeds: Feeds | `Feeds` | Seymour's fourteen types, the platform its history comes from, and your per-feed choices: how often it's checked and whether it sends notices, playback for podcasts, full text, and the Trash. FetchIntervalMinutes becomes `Feeds.CheckEveryMinutes`, empty for the Updates setting. Fetch status is kept per device. OrganizationID, PersonID and LocalityID are dropped because Seymour has no Business, People or Geography tables. |
| Feeds: Posts | `Items` and `ItemBodies` | Called items because Seymour follows far more than posts ("Post" is now the Social type's items). Split for speed (spike 1). Read, saved and favorite are times, not yes/no, because the dashboard charts reading activity and recent favorites. Columns for retired types (Price, Salary, LocalityID, OrganizationID) are dropped; columns for each feed type's items are added (events, alerts, releases, papers, recipes, playback, transcripts). |
| Feeds: FeedCategories, PostCategories | `Feeds.CategoryID` and `Items.CategoryID` | Seymour files each feed and item in exactly one place (one Category > Subcategory > Topic choice), so a column replaces the link tables. |
| Feeds: PostTags | `ItemTags` | Keyed by the item and tag themselves; no UserID. |
| (new) | `FeedTags` | The Feeds sidebar lists tags. |
| Feeds: UserFeeds, UserPosts | Not used | Multi-user only. |
| Feeds: Bookmarks, BookmarkCategories, BookmarkTags | Items added by hand | A link you save is an item with no feed, so it gets every item feature: filing, tags, notes, offline, search. |
| Entertainment: Works and its detail tables (MovieDetails, BookDetails, AlbumDetails...) | `Titles` | One row per title you track. Seymour follows titles rather than cataloging them: their details come from TMDB, Open Library, MusicBrainz and the other sources and are refreshed from them, so the columns every section shares are columns and the rest (runtime, seasons, page count, platforms, genres) goes in `Titles.Details` as JSON. |
| Entertainment: PersonWorks | The status, progress, rating and favorite columns of `Titles` | The same lists (Want to, In progress, On hold, Done, Dropped) and a rating from 1 to 10, shown as five stars in halves. |
| Entertainment: WorkCredits, Characters, Franchises, Genres, WorkAvailability, Awards | Not stored | Shown from the title's source when you open it. Where to watch (3.0.6) is kept in `Titles.Details`, refreshed with the rest. |
| Entertainment: WorkParts (series, seasons, episodes) | `Titles.Progress`, and the followed feed's items | A show's or podcast's episodes arrive as items of the feed it's followed through; how far you've got is `Titles.Progress`. |
| Entertainment: Events; Sports: matches | Items of a Calendars feed | Following a team, artist or show adds a calendar feed (3.0.5), so games, releases and air dates are events like any other. |
| Sports: SportsTeams, SportsLeagues | `Titles` rows in the Sports section | Teams and leagues are tracked and followed like any title. |
| (new) | `TitleTags` | Titles are tagged like items. |

### Conventions

| Template convention | In Seymour | Why |
| --- | --- | --- |
| ID: integer, auto-increment | Kept, never reused. Synced tables add a `Key` | ID is this device's own number for a row and what other rows link to; the key is the same on every device. |
| DATETIME in UTC | UTC, as whole milliseconds (INTEGER) | Smaller and faster to compare, and the same form the sync clock and JavaScript use. |
| Option lists as TEXT | Kept, checked by the app | Devices may run different versions for a while. A new value from a newer version must not stop an older one from syncing. |
| A linked row can't be deleted | Links use ON DELETE SET NULL, or CASCADE for a row's own parts | A delete merged from another device must never fail. The app still asks before any delete that affects other items ("Prompts before changes", 0.5.6). |
| Deleting removes the row | Deleting moves a row to the Trash (`TrashedAt`); only deleting it from there, or emptying the Trash, removes it | The Trash (0.1.1): nothing leaves until you say so. |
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
| Feeds | The address it was first added with. It stays the same if the address changes later. A feed deleted for good and subscribed to again gets the next key in a chain made from the old one, the same on every device. Starting fresh when resubscribing makes a new copy with a random key. |
| Items from a feed | The feed's key and the item's id in that feed (RSS guid, iCal UID, video id). An item brought back by resubscribing gets the next key after its old one. |
| Items added by hand | Random |
| Titles | The source it was found in and its id there (TMDB's tv/95480, an Open Library work); random for titles added by hand |
| Categories, subcategories and topics | The parent's key and the name, ignoring case and spaces, so two devices that make "Networking" under the same subcategory make one. Random if that key was deleted or a renamed row already has it. |
| Tags | The name, the same way |
| Built-in dashboard widgets | Their type |
| Settings | `Settings.SettingKey` |
| Item tags, feed tags, title tags, Up Next | The keys of the rows they connect |
| Everything else | Random |

### What syncs

Each column of a synced table is one of four kinds. The tables below mark each column
with one of these labels.

- **added**: stored when the row is added, from the feed or page or as you created it.
  When a feed changes an item it already sent (an event moved, an alert updated, an
  incident resolved), the item is sent again and these columns take the new values; that
  never brings back something deleted and never undoes a change.
- **changes**: set in Seymour, by you, a rule or the app, starting from the feed's value
  where there is one. Syncs to every device, and the most recent change wins. The [sync
  design](sync.md#what-a-change-says) puts these columns in groups that always change
  together, such as an item's category and who filed it.
- **worked out**: calculated from other columns on each device, so it never needs to sync.
- **device**: kept on this device only.

The rules, all settled in the [sync design](sync.md#merging):

- **Deleting is a change like any other.** Moving something to the Trash or restoring it
  sets `TrashedAt`, which syncs, so the Trash is the same on every device.
- **Deleting from the Trash is for good.** A deleted row leaves a delete stamp under its
  key in `SyncClock`, and nothing can create it again. An item's key comes from its feed
  and item id, so when the feed is fetched again the same item produces the same key,
  finds the stamp, and is skipped (0.1.2). The one way back is resubscribing with deleted
  items restored (see [Resubscribing](#resubscribing)). Deleting a feed for good deletes
  its items on every device.
- **A link to a row deleted on another device reads as empty.** An item filed under a
  topic someone deleted elsewhere shows as unfiled, whichever change arrives first. A link
  to a row that hasn't arrived yet fills in when it does.
- **Links inside JSON use keys,** so a rule or saved search means the same thing on
  every device.

The eight questions the first version of this design left for the sync design are
answered in [docs/sync.md](sync.md#the-questions-the-data-model-left-open).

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

`FeedID` and `ItemID` in all three are plain numbers rather than links, so the log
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
| `Categories.Position` | changes | Sort order among siblings: a fractional index, so moving one is one change |
| `Categories.IsDefault` | added | Came from the default list |
| `Categories.TrashedAt`, `Categories.TrashedWith` | changes | In the Trash since; the key of the category it went in with, so restoring that one restores this |

`Tags`: `Tags.Name`, `Tags.Color`, `Tags.Position`, `Tags.Description`, `Tags.IsDefault`,
like categories but flat. A tag in the Trash (`Tags.TrashedAt`) is hidden, and its items
keep it until the Trash is emptied.

### Feeds

| Column | Kind | Notes |
| --- | --- | --- |
| `Feeds.Key` | | Derived from the address first added |
| `Feeds.FeedType` | changes | Blogs, Social, Forums, Images, Books, Podcasts, Video, Calendars, Alerts, Software, Status, Papers, Collections or Recipes. Detected, then yours to change. |
| `Feeds.ItemType` | worked out | The type its items take (see [Item types](#item-types)) |
| `Feeds.TypeSource` | changes | Detected or You. A type you pick stops re-detection. |
| `Feeds.TypeReason` | changes | Why the type was detected, in plain words |
| `Feeds.Name` | changes | Starts as the feed's title |
| `Feeds.Description`, `Feeds.WebsiteURL`, `Feeds.ImageURL` | added | |
| `Feeds.FeedURL` | changes | The feed health center can move it to a new address |
| `Feeds.PreviousFeedURLs` | changes | Earlier addresses, so adding one again finds this feed |
| `Feeds.FeedFormat` | added | RSS, Atom, JSON Feed, iCal, CAP (alerts), OPDS (ebook catalogs), Web page (events and recipes read from a page) or API (a platform's own interface, such as the calendar a followed title adds) |
| `Feeds.Platform`, `Feeds.PlatformID` | added | Where its full history comes from (GitHub, npm, PyPI, YouTube, Discourse, Lemmy, Hacker News, arXiv, TMDB...) and that platform's id for it |
| `Feeds.CategoryID` | changes | Where its new items are filed |
| `Feeds.Status` | changes | Active, Paused (checks off) or Unsubscribed (items kept) |
| `Feeds.IsFavorite`, `Feeds.Notes` | changes | Notes are sanitized HTML |
| `Feeds.FullText` | changes | Follow setting, Always or Never |
| `Feeds.CheckEveryMinutes` | changes | How often it's checked (0.4.14); empty for the Updates setting |
| `Feeds.SendNotices` | changes | Whether its new items bring a notice; empty for the setting |
| `Feeds.PlaybackOptions` | changes | Podcasts (3.5.5): speed, seconds skipped at the start and end, and playing the next episode, as JSON (`{"speed":150,"skipStart":30,"skipEnd":20,"playNext":false}`, only what's set); empty for the Playback settings |
| `Feeds.OlderItemsFetchedAt` | changes | When fetching its older items last finished, so other devices don't repeat it |
| `Feeds.ForgiveDeletesBefore` | changes | Set when you resubscribe with deleted items restored: items deleted before it may come back |
| `Feeds.TrashedAt`, `Feeds.TrashedWith` | changes | In the Trash since, with all its items; the key of the category it went in with |
| `Feeds.KeepOffline` | device | Save its new items offline on this device |
| `Feeds.LastFetchedAt`, `Feeds.LastSuccessAt`, `Feeds.ErrorCount`, `Feeds.NextFetchAt` | device | Each device fetches for itself; what went wrong is in `Problems` |
| `Feeds.HttpETag`, `Feeds.HttpLastModified` | device | Let unchanged feeds be skipped |
| `Feeds.OlderItemsCursor` | device | Where an unfinished older-items fetch carries on, as JSON: the platform's next page and how many items have come (`{"next":"CDIQAA","count":350}`); empty when none is running |

### Items

`Items` is the list row: small enough that a page of 200 loads in about a millisecond.

| Column | Kind | Notes |
| --- | --- | --- |
| `Items.Key` | | Feed key + item id; random for items added by hand |
| `Items.FeedID` | added | Empty for items added by hand |
| `Items.ItemType` | worked out | Its own type, else what it holds, else its feed's (see [Item types](#item-types)) |
| `Items.TypeOverride` | changes | A type you gave it yourself; empty for the usual one |
| `Items.ContentType` | added | What it holds, when that differs from its feed's type: Episode (an audio file), Video, Event (a start time), or Short (a YouTube Short while Shorts are listed separately, 3.10.6) |
| `Items.Name` | added | The title; social posts get one made from their text. Changes for items added by hand. |
| `Items.AuthorName`, `Items.PublishedAt` | added | |
| `Items.StartTime`, `Items.EndTime`, `Items.IsAllDay` | added | Events: start and end, a repeating event's first date. Alerts and incidents: when it began, and when it expires or was resolved (empty while open). |
| `Items.DurationSeconds` | changes | Episodes and videos (video lengths arrive from YouTube's API after the item) |
| `Items.WordCount` | changes | Reading time, and the length rule; set again when the whole article is fetched |
| `Items.IsPrerelease` | added | Releases |
| `Items.Severity` | added | Alerts: Extreme, Severe, Moderate, Minor or Unknown |
| `Items.VideoKind` | added | Videos: Short, Live or Premiere; empty for an ordinary video. Known as the video arrives: a Short from the feed's `/shorts/` link (or, from YouTube's API, a minute or less), Live or Premiere from the API |
| `Items.IsSensitive` | added | Marked sensitive by its author: blurred until tapped (0.7.13) |
| `Items.ThreadExternalID` | added | Discussions and posts: the conversation's first message |
| `Items.StoryHash` | added | Same story from several feeds: from its link, tracking removed |
| `Items.TrackersRemoved` | added | Count of tracking links and pixels stripped |
| `Items.CategoryID` | changes | The lowest level picked: a category, subcategory or topic. The levels above follow from it. |
| `Items.FiledBy` | changes | Feed, Rule or You. Rules and feed changes never re-file what you filed. |
| `Items.ReadAt` | changes | Empty = unread |
| `Items.FavoritedAt` | changes | |
| `Items.SavedAt` | changes | Read, Listen or Watch later |
| `Items.PlaybackPosition` | changes | Seconds; empty when not started or finished |
| `Items.Mark` | changes | Watched or Muted, from watch and mute lists |
| `Items.TrashedAt`, `Items.TrashedWith` | changes | In the Trash since; the key of the feed or category it went in with |
| `Items.CreatedAt` | added | When it joined the library |
| `Items.FeedTrashed` | worked out | Its feed is in the Trash, kept by triggers on each device |
| `Items.InTrash` | worked out | In the Trash itself or with its feed: what lists, counts and search leave out |
| `Items.IsRead`, `Items.IsFavorite`, `Items.IsSaved` | worked out | From the times above |
| `Items.IsUnread` | worked out | Unread, not muted and not in the Trash: what unread counts count |

`ItemBodies` is the rest of each item, read only when it's opened, searched or
downloaded. It belongs to its item: same key, synced with it.

| Column | Kind | Notes |
| --- | --- | --- |
| `ItemBodies.ExternalID` | added | The item's id in its feed; the page address for items added by hand |
| `ItemBodies.ItemURL`, `ItemBodies.CommentsURL` | added | |
| `ItemBodies.Summary`, `ItemBodies.Content` | added | Sanitized HTML, as the feed sent it |
| `ItemBodies.FullContent` | changes | The whole article, when fetched; shown and searched instead of Content |
| `ItemBodies.ImageURL` | added | Thumbnail |
| `ItemBodies.Media` | added | The images and videos it carries, as JSON: address, size, image description, caption, sensitive (galleries, social posts) |
| `ItemBodies.MediaURL`, `ItemBodies.MediaType`, `ItemBodies.MediaBytes` | added | The enclosure as the feed states it: an episode's audio, a book's EPUB |
| `ItemBodies.ChaptersURL` | added | Podcast chapters |
| `ItemBodies.TranscriptURL` | added | The transcript a podcast feed offers (Podcasting 2.0) |
| `ItemBodies.Transcript` | changes | Its text, once fetched (when the episode first opens): plain text, a part per line with its time ("[12:41] Ada: words"), shown beside the player and searchable |
| `ItemBodies.Version` | added | Releases |
| `ItemBodies.LocationText`, `ItemBodies.EventTimeZone`, `ItemBodies.Recurrence` | added | Events; Recurrence holds the iCalendar repeat rules |
| `ItemBodies.AreaText` | added | Alerts: the area affected. Incidents: the service affected. |
| `ItemBodies.RepostOf` | added | Social posts: the post it boosts or quotes (author, address, when), as JSON |
| `ItemBodies.ParentExternalID` | added | Discussions and posts: the message it replies to |
| `ItemBodies.Details` | added | What only one type has, as JSON: a paper's authors, DOI and PDF; a recipe's ingredients, steps, times and servings; a collection object's creator, date and reuse rights; for an item a platform filled in, when that was last fetched (`platformAt`) and whether it's gone from the platform (`gone`) |
| `ItemBodies.Notes` | changes | Your notes, sanitized HTML |

`EventDates`: every date an event happens on, worked out on each device from
`ItemBodies.Recurrence` for the range the Calendars settings show (one row for an event
that doesn't repeat). Device only, rebuilt when needed: the Calendars module writes an
event's rows through the worker's `eventDates` request, for events without any or whose
start has moved, and for every repeating one once a day (v0.13).

`ItemTags` and `FeedTags` link items and feeds to tags. They sync, keyed by the two rows
they connect.

`ItemSearch` is the search index (SQLite FTS5) over each item's title, summary, text and
transcript, ignoring accents. It stores only the words; the text stays in `Items` and
`ItemBodies`. Triggers keep it up to date; `plain_text()` strips the HTML first, so tag
names and attributes aren't searchable words.

### Entertainment

`Titles` holds the books, games, movies, music, podcasts, teams, stand-up and TV you track
in the Entertainment tab (3.0).

| Column | Kind | Notes |
| --- | --- | --- |
| `Titles.Key` | | Source + its id there; random for titles added by hand |
| `Titles.Section` | added | Books, Games, Movies, Music, Podcasts, Sports, Stand-up or TV |
| `Titles.TitleKind` | added | Book, Audiobook, Game, Movie, Artist, Album, Song, Podcast, Channel, Team, League, Comedian, Special or Show |
| `Titles.Source`, `Titles.SourceID` | added | Where it was found (TMDB, Open Library, MusicBrainz, IGDB, TheSportsDB, Podcast Index...) and its id there. Feed (v0.17): a podcast or channel you follow, its id the feed's key, so every device names it the same |
| `Titles.Name`, `Titles.Creator`, `Titles.ReleaseDate`, `Titles.Description`, `Titles.ImageURL` | changes | From the source, refreshed from it. ReleaseDate is YYYY, YYYY-MM or YYYY-MM-DD, since sources often know only the year. |
| `Titles.ExternalIDs` | changes | Its ids elsewhere (IMDb, ISBN, Wikidata), as JSON, for links and pasted addresses (3.0.2) |
| `Titles.Details` | changes | What only some sections have, as JSON: runtime, seasons, page count, platforms, genres, league, and where to watch (3.0.6); its page at the source (`url`). A book (v0.15): `subtitle`, `pages` (the median of its editions), `editions`, `subjects` |
| `Titles.RefreshedAt` | changes | When the details were last refreshed |
| `Titles.Status`, `Titles.StatusAt` | changes | Want to, In progress, On hold, Done or Dropped, worded for each section (Want to Watch, Watching, Watched); empty when it's on no list |
| `Titles.StartedAt`, `Titles.FinishedAt`, `Titles.TimesFinished` | changes | Change with the status |
| `Titles.Progress` | changes | How far along: season and episode, page, track, as JSON |
| `Titles.Rating` | changes | 1 to 10, shown as five stars in halves |
| `Titles.FavoritedAt`, `Titles.CategoryID`, `Titles.Notes` | changes | As for items |
| `Titles.FeedID` | changes | Following it (3.0.5): the feed its new episodes, releases, specials or games arrive in. v0.16: an artist's, a Calendars feed with no file (`FeedFormat` API, `Platform` MusicBrainz), its releases all-day events on their dates |
| `Titles.TrashedAt`, `Titles.TrashedWith` | changes | In the Trash since; the key of the category it went in with |

`TitleTags` tags titles the way `ItemTags` tags items. `TitleSearch` finds a title you
track by its name, creator or description, ignoring accents; finding new titles searches
the sources themselves.

### Organizing and views

- `Rules`: rules, including watch and mute lists. `Rules.Conditions` and `Rules.Actions`
  are JSON (match field, operator and value; set category, tag or type, favorite, mark,
  keep offline, fetch the full article). `Rules.MatchAll` chooses every condition or any.
  A rule for one feed has a feed condition. A rule in the Trash (`Rules.TrashedAt`)
  doesn't run.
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
  the browser's private file storage at `OfflineItems.Path`. An offline copy you delete
  goes to the Trash (`OfflineItems.TrashedAt`) and keeps its file until the Trash is
  emptied.
  - **As built (v0.4):** one copy per item, kind and format (`OfflineItemsItem`). Paths are
    under `offline/`, named by the copy's `ID`: `<ID>.media`, `<ID>/` (an article's images
    and their `manifest.json`), `<ID>.<format>` (a document). A Text copy has no file: the
    text is the item's own, in `ItemBodies`; its `Bytes` is that text's size, and the
    Storage screen's total leaves it out, since the library's file holds it.
  - `OfflineItems.Status` goes Queued, Downloading, Done; or Paused (tried again later) or
    Failed. `OfflineItems.Error` says why it waits or failed: `wifi` (data saver),
    `no-space`, `cleared` (the browser removed the file), `network`, `busy`, or the
    server's answer. `OfflineItems.SourceURL` is the final address after the redirects,
    which a resumed download goes straight to.
  - `OfflineItems.Format` is a download's format by its code: `docx`, `pdf`, `html`, `md`,
    `txt` or `ics`. An episode kept in Seymour as published is its Media copy, the same
    file Keep offline saves, so it's never stored twice.
  - A snapshot carries this device's copies over with their numbers, and the numbering
    with them (`sqlite_sequence`), so a new copy never takes the number of a file still on
    the device.
- `UndoRows`: what the last undoable actions changed, so Undo can restore thousands of
  items without holding them in memory.
- `TotalsFeed`, `TotalsCategory`, `TotalsType`, `TotalsTag`, `TotalsMonth`, `TotalsDay`,
  `TotalsHour`, `TotalsAuthor` and `TotalsPaused`: running totals (below).
- `AppliedRequests`: the id of each write request the library worker applied, so a
  request a tab sends twice during a hand-over applies once (spike 6). Rows older than a
  day go when the library opens.

### Sync bookkeeping

How this device merges changes from every device ([sync design](sync.md)):

- `SyncClock`: each row's stamps
- `SyncHeld`: rows that can't show yet (waiting for their feed, or a tag switched off)
- `SyncWaiting`: links to rows that haven't arrived
- `SyncApplied`: how far each device's log is applied (this device's own: how far it has
  sent, or less for a while after loading a snapshot, until its own log files bring the
  rest back). In a snapshot, it says how far the snapshot includes each device's log.
- `SyncClock`'s row `('*', '*', 'horizon')`: the horizon its stamps were pruned to.

These four travel in snapshots. `SyncOutbox` (changes not yet uploaded, numbered by
`Seq`, which numbers them in the device's log) and `SyncState` stay on the device.
`SyncState` holds this device's id and clock, and its sync: the folder and library it
syncs with (`syncFolder`, `syncLibrary`), how far it has sent (`sentSeq`), when it last
synced (`syncedAt`) and what stopped the last try (`syncError`); the floors its device
file reports (`floors`), whether that file is in the folder yet (`published`), the id of
the locked library's key it holds and the key its own files are encrypted with (`keyId`,
`encryptedFor`; the key itself is in the device's encrypted store, never here), a
snapshot it was asked to write (`snapshotWanted`), how far the search indexes are
rebuilt after loading a snapshot (`searchFrom`), and a place chosen whose library needs
its passphrase before this device can connect (`connectLocked`).

## Item types

Each of the fourteen feed types is its own module on the Features tab, and sets the type
of its items:

| Feed type | Module | Its items |
| --- | --- | --- |
| Blogs | 1.1 | Article |
| Social | 2.1 | Post |
| Forums | 2.2 | Discussion |
| Images | 2.3 | Image |
| Books | 3.1 | Book |
| Podcasts | 3.5 | Episode |
| Video | 3.10 | Video |
| Calendars | 4.1 | Event |
| Alerts | 4.6 | Alert |
| Software | 5.1 | Release |
| Status | 5.5 | Alert |
| Papers | 6.1 | Paper |
| Collections | 6.2 | Object |
| Recipes | 7.1 | Recipe |

An item's type, `Items.ItemType`, is the first of these that's set:

1. `Items.TypeOverride`: a type you gave it, from the reader or a bulk action.
2. `Items.ContentType`: what it holds, when that differs from its feed's type. An audio
   file makes it an episode, a video a video, and a start time an event, so an episode in
   a blog's feed plays in the podcast player and an event in a news feed shows on the
   calendar.
3. `Feeds.ItemType`: its feed's type.
4. Article, for an item added by hand.

Each device works the type out with triggers, from columns that sync, so it never needs
to sync itself. Changing a feed's type (0.4.18) is one change to the feed; every device
then moves its items. The three choices when you change it:

- **All its items move** to the new type: just the change to the feed.
- **Only new items use it:** the items already there get their old type as their own
  type, in one change for all of them, then the feed changes.
- **Pick from a checklist:** the items you don't tick get their old type as their own
  type.

Items with a type of their own keep it whatever the feed does.

## The Trash

Deleting an item, feed, category, tag, rule, title or offline copy moves it to the Trash
(0.1.1). Nothing leaves until you empty it, or until it empties itself if you set
`trash_empty_after_days` (Storage › Empty the Trash automatically; never by default).

- **Things in the Trash stay where they are,** with `TrashedAt` set. That's one change,
  synced like any other, and restoring is another (clearing it).
- **A feed takes its items with it.** `Items.FeedTrashed` follows the feed's `TrashedAt` on
  each device, so moving a feed with 30,000 items to the Trash is one change to the feed.
  An item fetched for that feed on another device meanwhile joins them. Restoring the feed
  brings its items back, except those you'd put in the Trash yourself.
- **A category asks what happens underneath** (0.5.6). If you choose to delete its items,
  they go to the Trash with it, along with its subcategories, topics, feeds and titles;
  each records the category's key in `TrashedWith`, so restoring the category restores
  exactly those. The other choices move them up a level or leave them unfiled.
- **Lists, counts and search leave it out.** `Items.InTrash` covers both ways in. The list
  indexes are partial (`WHERE NOT InTrash`, or `IsUnread`, which already excludes the
  Trash), so the Trash costs lists nothing; `ItemsTrash` lists the Trash itself, newest
  first. Running totals count an item in the Trash as nothing.
- **Deleting from the Trash, or emptying it, is for good:** a sync delete, after the
  10-second Undo period. A deleted item stays deleted when its feed is fetched again,
  even after the Trash is emptied (0.1.2).
- **What it holds** is on the Storage screen: a count of each kind, and the size of the
  offline copies, whose files stay until the Trash is emptied.

Deleting items for good to save space is separate: `item_retention_days` (Storage › Delete
items older than; never by default) deletes old items directly, keeping favorites, saved
and unread items unless you say otherwise.

## Resubscribing

Unsubscribing (0.4.16) sets `Feeds.Status` to Unsubscribed and asks about its items: kept,
they stay readable; deleted, they go to the Trash. Deleting the feed moves it to the Trash
with its items.

Resubscribing (0.4.17) offers three choices:

- **Pick up where it left off:** `Feeds.Status` goes back to Active (and the feed leaves
  the Trash if it was there). The next check brings what the feed has that you don't;
  deleted items stay deleted.
- **Also restore its deleted items:** its items in the Trash come back, and
  `Feeds.ForgiveDeletesBefore` is set to now. As the feed is fetched, an item it still
  offers that was deleted for good before then comes back under the next key after its
  old one ([`itemKeyToFetch`](../db/keys.js)), unread, since it's a new row. The old key
  stays deleted, so the merge rules don't change, and every device works out the same next
  key, so two devices fetching it still make one item. Delete it again later and that
  delete holds, until you resubscribe this way again.
- **Start fresh:** a new copy of the feed, with a random key, fetched in full as if newly
  subscribed (older items too), all unread. The old feed and its items go to the Trash,
  where you can still restore them.

A feed deleted for good and subscribed to again moves on to the next key in the same way
([`feedKeyToAdd`](../db/keys.js)), so it starts empty, like a new subscription, and two
devices that do it make one feed.

## Settings

A setting with no row uses the app's default, so the defaults in the Requirements tab
are written once, in the app's list of settings. That list also holds each setting's
label, type, allowed values and section, and the "Every setting visible" test (0.10.2)
checks it against the Settings page.

Keys are lowercase with underscores, as in the template. Where a template setting means
the same thing, Seymour keeps its key or a close one:

| Template setting | In Seymour |
| --- | --- |
| feed_fetch_interval_minutes (60) | Same key and default: Updates › Check every (15 minutes to 24 hours); a feed can have its own (`Feeds.CheckEveryMinutes`) |
| post_retention_days (30) | `item_retention_days`, default 0 = never: Storage › Delete items older than |
| log_retention_days (90) | Same key, default 0 = forever: Logs › Keep log entries for (device only) |
| time_zone (America/New_York) | Same key, default empty = the device's time zone: Calendars › Time zone |
| notification_retention_days, default_currency_code, unit_system | Not used |

New ones the data model relies on: `trash_empty_after_days` (above) and `modules_off`,
the modules you've switched off (0.13.1). A module that's off keeps its data until you
delete it.

v0.5 adds, all synced: `language`, `formats` (`device` or `own`), `clock`, `week_start`
and `date_order` (General, 0.12.2); `oembed`, `podcasts_apple_search`,
`podcasts_index_search` and `youtube_data` (Connections, 0.11.1, beside `image_proxy`,
which moved there from Reading). And, on this device, `log_request_days` (7, 1 to 30);
`log_level` keeps the lowest level written (`Error`, `Warning`, `Normal` or `Debug`, the
default). Your own keys for a service aren't settings: they're in the device's encrypted
store (docs/security.md).

**Device-only settings** (`DeviceSettings`), because they depend on the device:

- Storage: recent-reading cache size (`recent_cache_items`), the green, red and
  stop-downloads levels (`storage_green_gb`, `storage_red_gb`, `storage_stop_mb`), the
  default download destination (`download_destination`), data saver (`data_saver`), and
  whether protected storage was asked for (`storage_protect_asked`)
- Updates: check in the background, feeds to check at once, notifications, and the
  unread count on the tab and app icon
- Sync: which cloud storage and library this device uses, how often it checks, and what
  disconnecting does
- Logs: what to record, and how long to keep entries and request details
- Read aloud voice (each device has its own voices) and downloading web fonts
- Screen state: column widths, order and visibility per table, the reader pane's width,
  setup progress, whether protected storage was requested, and the episode in this
  device's player (`player_item`), so it's there after a reload

**Settings that follow you** (0.2.8): every other setting syncs, except the sections this
device keeps to itself, listed in its `own_sections` device setting (the display settings
by default). For those sections this device reads and writes `DeviceSettings`, and the
library's values in `Settings` stay as they are for the other devices. A setting can move
between the two lists later without changing the schema.

## Running totals, indexes and search

**Running totals.** The sidebar's unread counts, the type and tag counts, and the
dashboard's items per month come from five small tables kept exact by triggers on `Items`
and `ItemTags`. Each trigger takes an item's old share off the total it was in and adds
its new share to the one it's in now, so any mix of changes in one update adds up; an
item in the Trash counts as nothing. Category totals are kept for each item's own
category, and the app adds up each branch (about 0.1 ms). Bulk changes put a row in
`TotalsPaused`, change the items, and adjust each affected total once, all in one
transaction (spike 1: 25 ms instead of 395 ms on the Pixel 3a). The tests check the totals
against a full recount after 3,000 random changes, in and out of the Trash.

**Indexes on `Items`.** One for each way a list opens:

| Index | Serves |
| --- | --- |
| ItemsUnread | Unread, newest first (the default view) |
| ItemsPublished | All items, Today, search newest first |
| ItemsFeed, ItemsFeedUnread | One feed; newest item per feed for the feed health center |
| ItemsCategory, ItemsCategoryUnread | Categories, subcategories, topics, Uncategorized |
| ItemsType, ItemsTypeUnread | Articles, Episodes, Videos, Events... |
| ItemsFavorites, ItemsSaved, ItemsHalfFinished | Those quick views (small: only matching items) |
| ItemsTrash | The Trash, newest first |
| ItemsReadAt | Reading activity on the dashboard |
| ItemsStory | Finding the same story from other feeds |
| ItemsThread | Grouping posts and discussions into conversations |
| ItemsName, ItemsAuthor, ItemsLength | The filter panel's title, author and length sorts (0.7.10) |
| FeedsName (on `Feeds`) | Sorting by feed: the feeds in name order, each through ItemsFeed |
| ItemBodiesFull (on `ItemBodies`) | Counting whole articles kept, for Storage |
| ItemsDashboard | Every Dashboard widget but the authors, read without the items (0.9) |
| ItemsCreated, ItemsFavorited | The Dashboard's "new today" and latest favorites |

The three sort indexes added on November 3 made the filter panel's sorts 6 to 15 times faster at 100,000 items and add 3.4% to the cost of items arriving. The list indexes leave out the Trash. `ItemsFeed` and `ItemsCategory` hold every item,
Trash included, because links and the Trash's own lists need them; the lists that use
them add `NOT InTrash`. A test checks that each list's query uses the index made for it.

The three "...Unread" indexes earn their place in a library where most items have been
read: without them, a category branch's unread list took 9 ms instead of 1 ms here (an
estimated 40 ms instead of 5 on a Pixel 3a). They make marking thousands of items read or
unread about 50% slower, which happens in the background.

A category's whole branch (the category, its subcategories and their topics) opens as
one index scan per level, merged in date order (`... UNION ALL ... ORDER BY PublishedAt
DESC LIMIT 200`), so it stops after 200 items however big the branch is.

**Search.** `ItemSearch` supports words, "quoted phrases", excluded words, prefixes
(`secu*`), titles only (`Name:`) and transcripts only (`Transcript:`), all ignoring
accents. Results should sort like every other list, newest first: that takes
3–17 ms here for typical searches and 61 ms for a word in nearly
every item. Sorting by best match ranks every match first and took up to 136 ms
here, likely over the 300 ms target on a slow phone, so if Phase 3 offers it, it should
show the newest-first results at once and re-sort when ranking finishes. `TitleSearch`
does the same for the titles you track.

## Measured at full size

`npm run measure:queries` times every named query the app runs, exactly as the library
worker runs it, on the same library, with its query plan; `LIBRARY=file` reuses a library
saved with `SAVE=file`. On November 3, 2026 it found the app's queries well behind the
designed ones below (lists 12 to 78 ms, the filter panel 130 to 217 ms, search up to
1.1 s), from sorting full rows, a catch-all filter statement, ranking every search match
and copying rows value by value out of WebAssembly. After the fixes, lists take 3 to 7 ms
here, the filter panel 3 to 16 ms and search 10 to 62 ms, a word in nearly every item
being the slowest.

A list then opens with its first 50 rows and widens to 200 as soon as they show
(app/screens/Items.jsx): 0.7 to 1.1 ms here for the quick views, an estimated 4 to 6 ms on
the Pixel 3a, against 3 to 7 ms here for 200. Still over the 10 ms phone estimate on
opening: a tag's list and the filter panel's tag, notes, author and combined filters (3 to
7 ms here), which sort every matching item before the first 50, and the Feeds table
(1,000 feeds, 9 to 14 ms). Every screen also used to run each of its queries twice as it
opened (core/use-query.js); now once.

The Dashboard was next: its widgets read every item in their range, up to 600 ms for all
time. Now each reads `ItemsDashboard`, which holds every column a widget counts, so
SQLite never reads the items themselves; local days, weekdays and hours come from
arithmetic with the device's offsets from UTC, worked out for the range in JavaScript,
instead of SQLite's date functions on every item; and all time without a category reads
the running totals where they hold the answer (by category, feed and type, items by
month). The widgets name stored columns (`TrashedAt IS NULL AND FeedTrashed = 0` rather
than `NOT InTrash`), because SQLite counts a generated column as needing the whole row,
which no index holds. The three new indexes add about 3.5% to the cost of items arriving
and about a third to marking thousands read (20,000 items, three runs). A test holds every widget to the plain way of asking (SQLite's
local time functions, every item read) in four time zones, across clock changes. Over 30
days or one category, every widget now takes 2 to 11 ms here. All time without a category
read all 100,000 items for activity, the heatmap, progress and the weekday chart: 23 to
90 ms here, an estimated 120 to 450 ms on the Pixel 3a, over the 50 ms target (0.9.1).
So `TotalsDay` (each local day's items, unread, read, starred and saved) and `TotalsHour`
(items by hour of the week) are kept by triggers like `TotalsMonth`, and counted again
with it when the library opens in another time zone; those widgets now read about 1,100
and 168 rows. `TotalsAuthor` does the same for the frequent authors.

Measured again on November 5, 2026, after v0.5 (the speed pass): everything within its
phone estimate but the Feeds table (1,000 feeds, 25 ms on the Pixel 3a) and the filter
panel's category with unread sorted by title (16 ms). Two things were fixed:
- **Pickers no longer reread the feed list.** The command palette, which is always
  mounted, used the Feeds table's query, and so did the filter panel and Split. That query
  reads items for each feed's newest date, so it ran again each time an item was read,
  played (every 15 seconds) or arrived. They now ask `feeds.names` (5 ms on the phone,
  reading no items), and the Dashboard's failing feeds ask `feeds.attention`.
- **Running a rule on existing items** read the newest 2,000 in one go (165 ms on the
  phone). It now reads them 500 at a time (40 to 50 ms each), so a list asked for meanwhile
  doesn't wait behind it.

New cases cover the v0.5 queries (custom themes, sync status, half-finished episodes,
YouTube's 30-day refresh, Shorts, a linked video). Moving Shorts when their setting
changes read every item (65 ms here); it now reads YouTube's feeds' items only, from the
feeds (`CROSS JOIN`, so SQLite can't start from the items): 6.5 ms with 8,000 YouTube
videos in the library. A YouTube link in an article finds its video the same way. The Feeds table still reads every feed at once; showing it 50
rows at a time, as item lists open, is the next step if it's slow on a phone.

`npm run measure:db` builds a library of 1,000 feeds of every type and 100,000 items
(realistic word spread, about 2 KB of text each, 1% of them in the Trash) in SQLite's
WebAssembly build and times what the app does. Figures are from the development machine,
October 27, 2026. Spike 1 found the Pixel 3a, the slowest test phone, roughly 4 to 5 times
slower than a desktop.

| | 30% unread | 2% unread |
| --- | --- | --- |
| Any list of 200 items (22 kinds) | 0.2–2.0 ms | 0.1–3.0 ms |
| Sidebar counts | 0.06–3.2 ms | 0.05–3.5 ms |
| Search, newest first | 3–17 ms; 61 ms worst case | 3–17 ms; 56 ms worst case |
| Mark one item read | 0.4 ms | 0.4 ms |
| Mark 500 items read | 11 ms | 12 ms |
| Mark everything read | 366 ms (30,000 items) | 64 ms (2,000 items) |
| Mark 20,000 items unread | 274 ms | 289 ms |
| Move 1,000 items to the Trash | 20 ms | 27 ms |
| Move the busiest feed to the Trash, with its 450 items | 9 ms | 14 ms |
| Empty the Trash (1,000 items) | 66 ms | 89 ms |
| Delete 1,000 items for good | 44 ms | 59 ms |
| Change the busiest feed's type, moving its 450 items | 6 ms | 6 ms |
| Add 200 items from a refresh | 114 ms | 98 ms |
| Slowest dashboard widget (frequent authors, all time) | 86 ms | 77 ms |
| Database size | 352 MB | 351 MB |

Of the 352 MB, the item text is 204 MB, the search index 119 MB, and the list rows with
all their indexes 26 MB. Against the first measurements on October 23, the new columns,
the Trash and worked-out types changed little: every list and search is within a few
milliseconds of before, and bulk changes within about 10%. At 4 to 5 times slower, every list and search
would still be well inside the Requirements' targets on the Pixel 3a; Phase 3's first
builds will confirm it on the phones.

## Changing the schema later

`PRAGMA user_version` records the schema version (1). Nothing has shipped, so this update
kept version 1. Each later change is a numbered migration that runs in one transaction
when the app starts. Changes should add rather than alter (a new column with a default, a
new table), because devices on the previous version keep syncing with the same library
until they update.

## Appendix: where each v1 feature's data lives

All 186 v1 features on the Features tab, by number. Each section's table lists the
features that store data; the line under it names those that store nothing beyond
settings, or nothing at all.

### 0.1 to 0.3 Library, sync and offline

| # | Feature | Where its data lives |
| --- | --- | --- |
| 0.1.1 | Trash | `Items.TrashedAt`, `Feeds.TrashedAt`, `Categories.TrashedAt`, `Tags.TrashedAt`, `Rules.TrashedAt`, `Titles.TrashedAt` and `OfflineItems.TrashedAt`; `Items.TrashedWith` and the others like it; `Items.FeedTrashed` and `Items.InTrash`; the `trash_empty_after_days` setting (see [The Trash](#the-trash)) |
| 0.1.2 | Deleted items stay deleted | The delete stamp in `SyncClock`; `Feeds.ForgiveDeletesBefore` for the way back |
| 0.1.3 | Undo | `UndoRows`; a delete waits out the Undo period before it syncs |
| 0.2.1 | Cloud sync | `SyncClock`, `SyncHeld`, `SyncWaiting`, `SyncOutbox`, `SyncApplied`, `SyncState` |
| 0.2.2 | Encryption passphrase | The library's cloud folder; the passphrase itself is never stored |
| 0.2.3 | Reconnect and disconnect | `SyncState` |
| 0.2.4 | Media files in the cloud | `Settings` |
| 0.2.5 | Seymour backup file | Every synced table. Ticking one ticks what it needs: `Items` needs `Feeds` and `Categories`; `Feeds` needs `Categories`; `Titles` needs `Feeds` and `Categories`; `ItemTags` needs `Items` and `Tags`; `FeedTags` needs `Feeds` and `Tags`; `TitleTags` needs `Titles` and `Tags`; `UpNext` needs `Items`. |
| 0.2.6 | Automatic backups | `Settings`, or `DeviceSettings` when they're saved to this device |
| 0.2.7 | Export and import settings | `Settings` and `DeviceSettings` |
| 0.2.8 | Settings that follow you | The `own_sections` device setting (see [Settings](#settings)) |
| 0.3.2 | Keep offline | `OfflineItems.Kind` (Text, Images, Media), `OfflineItems.Reason` = You, `OfflineItems.Status`, `OfflineItems.SourceURL` |
| 0.3.3 | Keep a feed offline automatically | `Feeds.KeepOffline` |
| 0.3.4 | Recent-reading cache | `OfflineItems.Reason` = Cache (Kind Text); `recent_cache_items` in `DeviceSettings` |
| 0.3.5 | Offline badge and list | `OfflineItems` not in the Trash, the cache's left out |
| 0.3.6 | Changes made offline | `SyncOutbox` |
| 0.3.7 | Storage screen | `OfflineItems.Bytes`, and what the Trash holds |
| 0.3.8 | Storage levels | `storage_green_gb`, `storage_red_gb` in `DeviceSettings` |
| 0.3.9 | Not enough space | `OfflineItems.Bytes`, `OfflineItems.TotalBytes`; `storage_stop_mb` in `DeviceSettings` |
| 0.3.10 | Deleting offline items | `OfflineItems.TrashedAt` (just the copy), or `Items.TrashedAt` (the item too) |
| 0.3.11 | Protected storage | `storage_protect_asked` in `DeviceSettings` |
| 0.3.12 | Data saver | `data_saver` in `DeviceSettings`; `OfflineItems.Error` = wifi while it holds a copy |
| 0.3.13 | Download by type | `OfflineItems.Format` (docx, pdf, html, md, txt, ics) |
| 0.3.14 | Two destinations | Kept in Seymour: `OfflineItems.Kind` = Download, or the Media copy for an episode as published. Saved to the device: nothing stored. `download_destination` in `DeviceSettings` |

Nothing stored: 0.1.4 Several tabs at once (the tabs share one database, as spike 6
proved); 0.2.9 Export the current view; 0.3.1 Opens with no connection (the app's own
files are cached by the browser).

### 0.4 Subscribing and fetching

| # | Feature | Where its data lives |
| --- | --- | --- |
| 0.4.1 | Add a feed from any address | `Feeds.FeedURL`, `Feeds.PreviousFeedURLs`; the key comes from the address, so duplicates are caught across devices |
| 0.4.2 | Feed formats | `Feeds.FeedFormat` |
| 0.4.3 | Paste-anything subscribe | `Feeds.Platform`, `Feeds.PlatformID` |
| 0.4.4 | Share to Seymour | A new `Feeds` row, or an item added by hand with `Items.SavedAt` |
| 0.4.6 | Feed types | `Feeds.FeedType`, `Feeds.ItemType`, `Items.ContentType`, `Items.ItemType` (see [Item types](#item-types)) |
| 0.4.7 | Feed type filled in automatically | `Feeds.FeedType`, `Feeds.TypeSource` |
| 0.4.8 | Type detection with a reason | `Feeds.TypeReason` |
| 0.4.9 | New items are always unread | `Items.ReadAt` starts empty |
| 0.4.10 | Refreshing feeds | `Feeds.LastFetchedAt`, `Feeds.NextFetchAt`, `Feeds.HttpETag`, `Feeds.HttpLastModified` |
| 0.4.11 | Refresh while the app is closed | The same columns, plus a device setting |
| 0.4.12 | Handling failing feeds | `Problems.FeedID`, `Feeds.ErrorCount`, `Feeds.LastSuccessAt` |
| 0.4.13 | Feed health center | `Problems.FeedID`, `Feeds.ErrorCount`, `Feeds.PreviousFeedURLs`, and each feed's newest item |
| 0.4.14 | Checks and notices per feed | `Feeds.CheckEveryMinutes`, `Feeds.SendNotices`, `Feeds.Status` = Paused; quiet hours in `Settings` |
| 0.4.15 | Favorite feeds and feed settings | `Feeds.IsFavorite`, `Feeds.Notes`, `Feeds.Name`, `Feeds.CategoryID`, `Feeds.FullText`, `Feeds.Status` |
| 0.4.16 | Unsubscribe or delete a feed | `Feeds.Status` = Unsubscribed, or `Feeds.TrashedAt` (see [Resubscribing](#resubscribing)) |
| 0.4.17 | Resubscribing | `Feeds.Status`, `Feeds.ForgiveDeletesBefore`, `Feeds.TrashedAt`, and the next keys in [`db/keys.js`](../db/keys.js) |
| 0.4.18 | Changing a feed's type | `Feeds.FeedType`; `Items.TypeOverride` on items that keep their old type |
| 0.4.19 | Add an item by hand | An `Items` row with no `Items.FeedID` |
| 0.4.20 | oEmbed | Fills in `ItemBodies.ImageURL` and missing titles |

Nothing stored (results are live, and subscribing makes a feed): 0.4.5 Search by name.
Settings only: 0.4.21 Image proxy.

### 0.5 and 0.6 Organizing and search

| # | Feature | Where its data lives |
| --- | --- | --- |
| 0.5.1 | Category > Subcategory > Topic dropdowns | `Categories.CategoryLevel`, `Categories.ParentID`, `Items.CategoryID`, `Feeds.CategoryID`, `Titles.CategoryID` |
| 0.5.2 | Topics | `Categories` rows at the Topic level |
| 0.5.3 | Organize tab | `Categories.Name`, `Categories.Color`, `Categories.Position`, `Tags.Position` |
| 0.5.4 | Add new from any dropdown | New `Categories` rows |
| 0.5.5 | Split | `Items.CategoryID`, `Feeds.CategoryID` |
| 0.5.6 | Prompts before changes | Deleting with what's underneath: `Categories.TrashedWith`, `Items.TrashedWith` and the rest (see [The Trash](#the-trash)). Your answer is remembered for the session only. |
| 0.5.7 | Changing a feed's category | `Feeds.CategoryID`, `Items.CategoryID`, `Items.FiledBy` |
| 0.5.8 | Colors | `Categories.Color` (empty = a shade of the parent's) |
| 0.5.9 | Default taxonomy | [`db/default-taxonomy.json`](../db/default-taxonomy.json), `Categories.IsDefault`, `Tags.IsDefault` |
| 0.5.10 | Tags | `Tags.Color`, `Tags.Position`, `TotalsTag` |
| 0.5.11 | Rules | `Rules.Conditions`, `Rules.Actions`, `Items.FiledBy` |
| 0.5.12 | Rules on more fields | `Rules.Conditions` matching `Items.ItemType`, `Items.WordCount`, `Items.StartTime`, `ItemBodies.Version` |
| 0.5.13 | Watch and mute lists | `Rules`, `Items.Mark` |
| 0.5.14 | Filters | The indexes on `Items`; type `Items.ItemType`, author `Items.AuthorName`, website `Feeds.WebsiteURL`, has notes `ItemBodies.Notes` |
| 0.5.15 | Saved searches | `SavedSearches` |
| 0.6.1 | Full-text search | `ItemSearch`, and `TitleSearch` for titles |

### 0.7 Reader, lists and players

| # | Feature | Where its data lives |
| --- | --- | --- |
| 0.7.3 | Reader pane | `Items.FavoritedAt`, `Items.SavedAt`, `Items.CategoryID`, `ItemTags`, `ItemBodies.Notes`; its width in `DeviceSettings` |
| 0.7.4 | Formatting in notes | `ItemBodies.Notes` (sanitized HTML) |
| 0.7.5 | Quick views | `Items.IsUnread`, `Items.PublishedAt`, `Items.FavoritedAt`, `Items.SavedAt`, `Items.PlaybackPosition`, `Items.CategoryID`, `OfflineItems` |
| 0.7.6 | Read, Listen and Watch later | `Items.SavedAt`, worded by `Items.ItemType` |
| 0.7.7 | Marking as read | `Items.ReadAt` |
| 0.7.8 | Bulk actions | `TotalsPaused`; setting the type writes `Items.TypeOverride` |
| 0.7.10 | Sorting | The indexes on `Items` |
| 0.7.11 | List display options | `Items.WordCount`, `ItemBodies.Summary`, `ItemBodies.ImageURL` |
| 0.7.12 | Duplicate stories | `Items.StoryHash` |
| 0.7.13 | Sensitive content | `Items.IsSensitive`, and `sensitive: true` on each picture in `ItemBodies.Media` that's marked so (v0.12) |
| 0.7.20 | Resizable columns | `DeviceSettings` |
| 0.7.21 | Show and hide columns | `DeviceSettings` |
| 0.7.27 | Resume where you stopped | `Items.PlaybackPosition` |
| 0.7.28 | Half-finished lists | `Items.PlaybackPosition` |

Settings only, or nothing stored: 0.7.1 Four layouts; 0.7.2 Layout per type; 0.7.9
Loading more items; 0.7.14 Row menus; 0.7.15 Swipe gestures; 0.7.16 Keyboard shortcuts;
0.7.17 Command palette (it reads `Feeds` and `Categories`); 0.7.18 Sortable columns;
0.7.19 Select all; 0.7.22 No sideways scrolling; 0.7.23 Share an item; 0.7.24 Read aloud;
0.7.25 Link handling; 0.7.26 Where links open.

### 0.8 Appearance, layout and accessibility

| # | Feature | Where its data lives |
| --- | --- | --- |
| 0.8.3 | Sidebar for each tab | The running totals |
| 0.8.6 | Custom theme editor | `CustomThemes` |

Settings only, or nothing stored: 0.8.1 Logo and slogan; 0.8.2 Sidebar tabs; 0.8.4
Responsive layout; 0.8.5 Themes; 0.8.7 Fonts (the font files are cached by the app);
0.8.8 Typography and focus mode; 0.8.9 Layout controls; 0.8.10 Display options; 0.8.11
Tooltips; 0.8.12 Accessibility; 0.8.13 High contrast and reduced motion; 0.8.14 Follows
your device's settings; 0.8.15 Vision options; 0.8.16 Reading and listening aids; 0.8.17
Motor and attention aids.

### 0.9 to 0.15 Dashboard, settings, connections, language, modules, logs and security

| # | Feature | Where its data lives |
| --- | --- | --- |
| 0.9.1 | Summary and widgets | `TotalsCategory`, `TotalsFeed`, `TotalsType`, `TotalsMonth`, `Items.ReadAt`, `Items.FavoritedAt`, `Items.AuthorName`, `Problems.LastSeenAt` |
| 0.9.2 | Dashboard filters | `Settings` (time range) |
| 0.9.3 | Choose your widgets | `DashboardWidgets.Position`, `DashboardWidgets.IsVisible` |
| 0.9.4 | Build your own charts | `DashboardWidgets.Definition` |
| 0.9.5 | Dashboard sidebar | The running totals |
| 0.9.6 | Notifications and counts | `TotalsFeed`, `Feeds.SendNotices`, plus device settings |
| 0.10.1 | Settings sections | `Settings`, `DeviceSettings` |
| 0.10.2 | Every setting visible | The app's list of settings, checked by a test |
| 0.10.3 | Your defaults | The app's list of settings |
| 0.10.4 | Use recommended settings | Removes rows from `Settings` |
| 0.10.5 | Guided setup | `Categories`, `Tags` and `DashboardWidgets` get what you tick; progress in `DeviceSettings` |
| 0.10.6 | No preloaded data | Every table starts empty |
| 0.11.1 | Connections panel | `Settings` |
| 0.11.2 | Shared and personal keys | Your keys are kept outside the library, encrypted ([security.md](security.md#secrets-on-the-device)) |
| 0.12.2 | Language and formats | `Settings` |
| 0.13.1 | Module switches | The `modules_off` setting; a module's data stays until you delete it |
| 0.14.1 | Logs tab | `Problems`, `Logs`, `Requests` |
| 0.14.2 | Troubleshooting tips | `Problems.Code`, `Logs.Code`, with the words in the app's catalog |
| 0.14.3 | Log settings | `DeviceSettings` |
| 0.15.1 | Tracker stripping | `Items.TrackersRemoved`, `TotalsFeed.TrackersRemoved` |

Nothing stored: 0.10.7 Empty states that teach; 0.11.3 Remote service switches (fetched
from the relay, never kept in the library); 0.12.1 American English.

### 1. News and articles

| # | Feature | Where its data lives |
| --- | --- | --- |
| 1.1 | Blogs | `Feeds.FeedType` = Blogs; its items are articles |
| 1.1.1 | Articles | `ItemBodies.FullContent`, `ItemBodies.ImageURL`, `Items.WordCount` |
| 1.1.2 | Full-text articles | `Feeds.FullText`, `ItemBodies.FullContent` |

### 2. Social and community

| # | Feature | Where its data lives |
| --- | --- | --- |
| 2.1, 2.2, 2.3 | Social, Forums, Images | `Feeds.FeedType`; their items are posts, discussions and images |
| 2.1.1 | Social posts | `Items.ThreadExternalID` (the conversation's first post; a post that starts one, its own id), `ItemBodies.ParentExternalID`, `ItemBodies.RepostOf` as `{ kind: 'boost' \| 'quote', author, handle, url, at, text }` (a quote's words in `text`), `ItemBodies.Media` (a video's preview with `video`: its address), `ItemBodies.Details` as `{ post: { handle, replyTo: { handle, url, account, self }, cw, card: { url, title, description, image }, poll: { options, closes } } }` (v0.12) |
| 2.2.1 | Messages | `Items.ThreadExternalID` (a thread on a site whose conversations Seymour reads: `<site>#<kind>:<id>`), and `ItemBodies.Details` as `{ forum: { kind, origin, id }, thread: { messages: [{ id, parent, author, at, html }], count, at } }`: the whole conversation as last read (v0.14) |
| 2.2.3 | Forum detection by known sites | `Feeds.Platform` |
| 2.2.4 | Forum platform fingerprinting | `Feeds.Platform` |
| 2.2.5 | Full forum history | `Feeds.Platform`, `Feeds.PlatformID`, `Feeds.OlderItemsFetchedAt` |
| 2.2.6 | Fetch the whole thread first | `OfflineItems.Kind` = Thread |
| 2.2.7 | Download a conversation | `OfflineItems.Kind` = Thread |
| 2.3.1 | Image galleries | `ItemBodies.Media` as a list of `{ url, width, height, caption, alt }`: the core keeps an item's Media RSS pictures and image enclosures there for every feed, and the Images module adds the pictures in its text; `ItemBodies.ImageURL` is the gallery's tile |

Nothing stored: 2.2.2 Forum search.

### 3. Entertainment

| # | Feature | Where its data lives |
| --- | --- | --- |
| 3.0.1 | Entertainment tab | `Titles.Section` |
| 3.0.2 | Find a title | `Titles.Source`, `Titles.SourceID`, `Titles.ExternalIDs`; the key comes from the source, so a title added on two devices is one |
| 3.0.3 | Lists and statuses | `Titles.Status`, `Titles.StatusAt`, `Titles.StartedAt`, `Titles.FinishedAt`, `Titles.TimesFinished`, `Titles.Progress` |
| 3.0.4 | Ratings and notes | `Titles.Rating`, `Titles.Notes`, `Titles.FavoritedAt`, `Titles.CategoryID`, `TitleTags`, `TitleSearch` |
| 3.0.5 | Follow for new releases | `Titles.FeedID`: a Calendars feed with `Feeds.FeedFormat` = API and `Feeds.Platform` = the title's source |
| 3.0.6 | Where to watch | `Titles.Details`, refreshed with `Titles.RefreshedAt` |
| 3.1.1 | Books | `Titles` in the Books section |
| 3.1.4 | Audiobooks | A Books feed per audiobook; its chapters' audio makes them episodes (`Items.ContentType`), so they play in the podcast player |
| 3.2, 3.3, 3.4, 3.8, 3.9 | Games, Movies, Music, Stand-up, TV | `Titles` in those sections; following one adds the feed its new games, releases, specials or episodes arrive in (3.0.5) |
| 3.5.1 | Podcasts | `ItemBodies.MediaURL`, `Items.DurationSeconds`, `Items.PlaybackPosition`, `ItemBodies.TranscriptURL`, `ItemBodies.Transcript`; statuses and ratings through a `Titles` row that follows the podcast's feed |
| 3.5.4 | Full podcast player | `UpNext`, `ItemBodies.ChaptersURL` |
| 3.5.5 | Playback per podcast | `Feeds.PlaybackOptions` |
| 3.7.1 | Sports schedules | `Titles` (a team or league) following a Calendars feed of its games |
| 3.10.1 | Videos | `ItemBodies.ImageURL`, `ItemBodies.MediaURL` |
| 3.10.2 | YouTube from one box | `Feeds.Platform`, `Feeds.PlatformID` (channel or playlist) |
| 3.10.3 | YouTube history beyond 15 videos | `Feeds.PlatformID`, with the older-items columns (`Feeds.OlderItemsCursor` on this device, `Feeds.OlderItemsFetchedAt` synced) |
| 3.10.4 | Video lengths | `Items.DurationSeconds` |
| 3.10.6 | YouTube options | `Items.VideoKind` labels Shorts, live streams and premieres; the rest are settings |
| 3.10.9 | Connect your YouTube account | `Feeds` rows for your subscriptions, liked videos and playlists; the sign-in is kept outside the library, encrypted |

Settings only, or nothing stored: 3.5.2 Podcast directories; 3.5.3 Podcast player;
3.10.5 YouTube overlay player; 3.10.7 SponsorBlock (segments are asked for as a video
plays); 3.10.8 DeArrow (titles and thumbnails are asked for as videos are listed, and
shown in place of the feed's without being kept); 3.10.11 More SponsorBlock categories
(your choice for each is a setting); 3.10.12 Chapters from descriptions (read from
`ItemBodies.Summary` as the video plays).

### 4. Events and local

| # | Feature | Where its data lives |
| --- | --- | --- |
| 4.1.1 | Events | `Items.StartTime`, `Items.EndTime`, `Items.IsAllDay`, `ItemBodies.LocationText`, `ItemBodies.EventTimeZone`, `ItemBodies.Recurrence`, `EventDates` |
| 4.1.2 | Calendars by address only | `Feeds.FeedFormat` = iCal |
| 4.1.3 | Calendar platform recognition | `Feeds.Platform` |
| 4.1.4 | Events from web pages | `Feeds.FeedFormat` = Web page; an event in another type's feed takes the Event type from its start time (`Items.ContentType`) |
| 4.6.1 | Alerts | `Items.Severity`, `Items.StartTime`, `Items.EndTime` (expiry), `ItemBodies.AreaText`; `Feeds.FeedFormat` = CAP for agencies' alert feeds |

Nothing stored: 4.1.5 Add to calendar (the calendar file is made from the event's
columns); 4.2.1 Event search (results are live, and "use my location" is matched to a
city on the device and not kept).

### 5. Software and tech

| # | Feature | Where its data lives |
| --- | --- | --- |
| 5.1.1 | Releases | `ItemBodies.Version`, `Items.IsPrerelease`; a release's `ItemBodies.ExternalID` is its page (`release:github.com/<owner>/<repo>/releases/tag/<tag>`, in lowercase), so the feed's copy and the platform's are one item |
| 5.1.3 | Full release history | `Feeds.Platform` (GitHub, GitLab, Forgejo for Codeberg and Gitea too, PyPI; npm and the registries ecosyste.ms covers come with 5.1.2), `Feeds.PlatformID` (`owner/repo` on GitHub; the host and path elsewhere, `codeberg.org/forgejo/forgejo`; a PyPI package's name) |
| 5.5.1 | Incidents | Alert items: `Items.StartTime`, `Items.EndTime` (empty while open), `Items.Severity`, `ItemBodies.AreaText` (the service). When the status page updates an incident, the item is sent again: its feed's columns as a put sent again, `Name` and `ReadAt` (empty: unread again) as a set. An agency's update to an alert (CAP's references) is sent as that alert the same way. |

Nothing stored: 5.1.2 Software search.

### 6. Learning and research

| # | Feature | Where its data lives |
| --- | --- | --- |
| 6.1.1 | Papers | `ItemBodies.Details` as `{ "paper": { authors, doi, pdf, journal, arxiv, volume, issue, pages } }` and `ItemBodies.Summary` (the abstract, arXiv's announcement taken off); `Items.AuthorName` is the first author with "et al." past two; citations are made from them on the device |

### 7. Home

| # | Feature | Where its data lives |
| --- | --- | --- |
| 7.1.1 | Recipes | `ItemBodies.Details` as `{ "recipe": { name, description, image, yields, servings, prepMinutes, cookMinutes, totalMinutes, ingredients, sections, cuisine, category }, "recipeAt" }`, read from the recipe page's JSON-LD the first time it opens (`recipe` is null when the page has none, so it isn't asked again) and sent to other devices as a put sent again; scaling, units and cook mode store nothing |

### 8 to 13. Tools and storage connectors

| # | Feature | Where its data lives |
| --- | --- | --- |
| 8.1.1 | OPML | `Feeds`, with `Categories` as folders |
| 8.1.2 | Switcher imports | `Feeds`; Pocket's, Instapaper's and Omnivore's saved articles become items added by hand with `Items.SavedAt` (and `Items.ReadAt`, and their tags as `ItemTags`, where the file has them) |
| 10.1.1 | Older items beyond the feed file | `Feeds.OlderItemsFetchedAt`, `Feeds.OlderItemsCursor` |
| 10.2.1 | Audio format choice | `OfflineItems.Format` |
| 13.1 to 13.5 | Google Drive, Dropbox, OneDrive, Box, a folder on your computer | Which one this device uses is a device setting; the folder you chose (13.5) is remembered by the browser for this device; sign-ins are kept outside the library, encrypted |

Nothing stored: 10.1.2 Wayback Machine (saved copies are looked up when needed).

### Later features

These fit without changing what's above:

- **Feeds of the existing types and formats:** email newsletters (1.2), topic feeds
  (1.3), GitHub Discussions (2.2.8), ebooks (3.1.2, OPDS), library catalogs (3.1.3), game
  news (3.2.1), app updates (5.2), research papers by author (6.1.2), collections (6.2),
  shopping watches (7.2.1) and pages without feeds (8.3). Bluesky and Mastodon threads
  (2.1.2, 2.1.3) use `Items.ThreadExternalID`.
- **More in `ItemBodies.Details`:** supported-until dates (5.3) and security advisories
  (5.4) on releases, and the place an event happens for the events map (4.3) and weather
  (4.5). Holidays (4.4) are a calendar worked out on the device.
- **New tables or groups:** highlights (10.3) would add a table of passages per item, and
  shopping lists (7.2.2) a table of their own. Resume reading (9.5) would add a reading
  position to `Items`, synced like playback. Radio stations (3.6) would be titles in a
  Radio section. Privacy options (12.1) would add a private flag to `Categories`.
- **Reading what's there:** catch-up mode and the morning digest (9.6) read the existing
  indexes; listen to articles (9.4) extends `UpNext` to articles; learned category
  suggestions (10.4) read `Items.CategoryID` and `Items.FiledBy`; summaries and
  translation (9.2) would store results in `ItemBodies`.
- **Settings only, or nothing stored:** starter packs and recommended feeds (8.2), look up
  (9.1), where it's discussed (9.3), other web archives (10.1.3), AI-assisted type
  detection (10.5), send to (11.1) and publish a feed (11.2). Shared libraries (11.3) sync
  each person the way a device syncs.
