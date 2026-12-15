# Seymour and commons

[commons](https://github.com/adamdemont/commons) (private) holds ready-made table specs for all of Adam's apps,
standard lists (topics, languages, currencies) and the live places data at `https://data.adamdemont.com`.
Seymour uses it this way (decided December 15, 2026):

- **New tables start from commons.** Before writing a new table, look for it: `npm run commons -- list <word>`
  and `npm run commons -- show <Table>`. Build an app-specific table only for something truly unique to Seymour.
- **The young See More tables move onto commons shapes** (Places, Products, Jobs, day check-ins), one step at a
  time. See "Moving" below.
- **The established tables keep their names.** The feed core, Categories and Tags, Projects and Tasks, People,
  Moments and every device-only table stay as they are; the table below records their commons match.
- **Never edit commons from here.** Something every app would need goes on the "Missing from commons" list at the
  end, for Adam to add there.

## Adding a commons table

commons is not a dependency: it's private, and CI (and the public repository) can't install it. Run it when you
need it:

```sh
npm run commons -- add MoodLog --dir db/commons   # commons' SQL, as commons writes it, plus commons.json
```

`db/commons/` keeps commons' original SQL for reference; it is never applied. The table goes into
`db/v2/schema.sql` adapted to Seymour's conventions:

| commons | Seymour |
|---|---|
| `DATETIME` text (UTC) | `INTEGER` milliseconds since 1970 (UTC), as every Seymour table |
| `DATE` | `TEXT` `YYYY-MM-DD` with a `GLOB` check |
| `BOOLEAN` | `INTEGER` 0 or 1 with a `CHECK` |
| `DECIMAL(12,2)` money | the type of the Seymour column it sits beside: `REAL` for product prices (as `Products.Price`), cents for task amounts |
| `ID` only | `ID` plus `Key TEXT NOT NULL UNIQUE` on every synced table (the same on every device) |
| `UserID` | left out: one library belongs to one person |
| deletes | `TrashedAt` where things go to the Trash |
| plain table | `STRICT`; links `ON DELETE SET NULL` (or `CASCADE` for a row's own parts) so sync can't fail |
| `UpdatedAt` trigger | the app sets `UpdatedAt`; sync groups decide what travels together (`db/v2/sync-spec.js`) |

Column and table names stay as commons spells them. A synced table also needs its entry in `db/v2/sync-spec.js`.

`npm run commons -- diff` says when commons has improved a table Seymour copied (from `commons.json`); write
Seymour's own change if we want it.

## Moving a young table onto commons

Each library is a SQLite file on each device, and devices sync changes by table and column name. So a move:

1. Adds the commons-shaped table (a new name where commons' differs).
2. Copies the old rows on each device in one transaction when it opens the new version, keeping every value.
3. Translates changes still arriving from a device on the old version (`sync/`), until every device has updated.
4. Keeps the old rows until the copy is checked; nothing is deleted in the same release.

## Seymour's tables and their commons match

| Seymour | commons | Fit |
|---|---|---|
| Settings | Settings (Core) | Close: labels and defaults live in the app; values are JSON |
| Categories | Categories (Taxonomy) | Close: plus Color, Position, Trash |
| Tags | Tags (Taxonomy) | Close: plus Color, Note, Position |
| Sources | Feeds (Feeds) | Close: Section and SourceKind for FeedType; plus Platform, Options, Rules, fetch health |
| Items, ItemBodies | Posts (Feeds) | Close: split in two so lists stay fast |
| ArticleDetails, EventDetails, ThreadDetails, PostDetails, EpisodeDetails, VideoDetails | Posts | Partial: most section columns aren't in commons |
| ItemTags | PostTags (Feeds) | Same |
| SourceTags | none | Not in commons |
| Sources.Rules, MutedWords | FeedRules (Feeds) | Close |
| UpNext, TagItemOrder | Lists, ListItems (Content) | Close |
| SavedViews | none | Not in commons |
| People | People (People) | Close |
| PersonIdentities | none | Not in commons |
| Moments, MomentTags | Notes (Content) | Close: highlights need Quote, Anchor, AtSeconds |
| MomentCards | none | Not in commons |
| ItemRatings, ItemViewings | Reviews (Content), PersonWorks (Entertainment) | Close |
| Places, PlaceKeys | Localities (Geography, through the places API) | Places API since December 15; `PlaceKeys` holds each place's key |
| Watches | none | Not in commons |
| JobBoards | Organizations (Business), Feeds | Moving |
| JobSearches | JobSearches (Career) | Moving |
| JobApplications | JobApplications, ApplicationStatusHistory (Career) | Moving |
| Products, ProductPrices | Products, ProductPrices (Finances) | `ProductPrices` from commons since December 15; `Products` close (Url, Title, Target for ProductURL, Name, TargetPrice) |
| Projects, ProjectOptions, ProjectGoals | Projects (Productivity) | Close |
| Goals | Goals (Productivity) | Same |
| Tasks, TaskEvents | Tasks, TaskCompletions, Reminders (Productivity) | Close |
| TaskTags, TaskBlockers, TaskFavorites, ProjectTemplates | none | Not in commons |
| ProjectTrips | Trips (Travel) | Close |
| TaskHabits, HabitDays | Habits, HabitCheckIns (Habits) | Close |
| TaskAmounts | RecurringTransactions (Finances) | Close |
| JournalEntries, JournalTags | JournalEntries, JournalEntryCategories (Productivity) | Same |
| JournalLinks | none | Not in commons |
| DayCheckIns | MoodLog (Health) | Moving |
| Logs, Problems | Logs (Core) | Close: plus message codes and counts |

App-specific, this device only: DeviceSettings, Conflicts, the Sync tables, AppliedRequests, the Totals tables,
UndoRows, Imports, EventDates, ItemOutLinks, EpisodePeople, ThreadPosts, OfflineCopies, TitleCache, Requests and
the search indexes.

## Missing from commons

For Adam to add to commons, since every local-first or multi-device app would need them:

1. A stable `Key` on every table, so rows match across devices and imports.
2. Trash columns (`TrashedAt`) as a standard option.
3. An option for integer UTC times (milliseconds).
4. Watches: a saved "tell me when" rule and what it already told you.
5. Saved places: a person's named spots (Home, Work) linked to a Locality.
6. Highlights in Notes: Quote, Anchor and AtSeconds.
7. Feeds: FeedTags, and post columns for podcast episodes, forum threads and social posts.
8. Products: InStock and LowestPrice. Tasks: blockers, favorites and templates.
9. SavedViews: a table's saved filters, sort and columns.
