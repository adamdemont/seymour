# Seymour and commons

[commons](https://github.com/adamdemont/commons) (private) holds ready-made table specs for all of Adam's apps,
standard lists (topics, languages, currencies) and the live places data at `https://data.adamdemont.com`.
Seymour uses it this way (decided December 15, 2026):

- **New tables start from commons.** Before writing a new table, look for it: `npm run commons -- list <word>`
  and `npm run commons -- show <Table>`. Build an app-specific table only for something truly unique to Seymour.
- **The young See More tables move onto commons by adding commons tables beside them** (Places, Products,
  Jobs). See "How young tables move" below.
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

## Commons tools

`npx -y github:adamdemont/commons init` (run December 15, at commons 1.5.1) added the shared commons section to
`CLAUDE.md` and three scripts: `commons`, `db:types` and `db:check`. Those tools read an app's tables from
`migrations/`. Seymour has no migrations of its own (each device creates its tables from `db/v2/schema.sql`), so:

- `migrations/0001_seymour_schema.sql` is a copy of `db/v2/schema.sql`, made by
  `node scripts/commons-migrations.mjs`. A test fails when it's out of date, and nothing else goes in `migrations/`
  (commons' own SQL goes to `db/commons/` with `--dir`).
- `commons.json` records the tables copied from commons (`ProductPrices`, `ApplicationStatusHistory`) and the
  Seymour tables that share a commons name (Tasks, Projects, People and so on), at the commons version last
  reviewed. `npm run commons -- diff` then lists only what commons changed since. Commons has no command for
  recording tables an app already had, so these entries were written by hand once; after this, only commons
  changes the file (`upgrade` writes a migration we adapt by hand, as with `add`).
- `npm run db:types` writes `db-types.ts`, a row type for every table.
- `npm run db:check` reports about 230 errors, on purpose (December 15): Seymour's small cache and
  link tables have no `ID`, and synced tables keep each column group's change stamp in the sync log instead of an
  `UpdatedAt`. Adding the columns would break the rule that a table's columns never change once on devices. The
  rules Seymour does share (PascalCase names, under 100 columns, no secrets) are checked by
  `scripts/commons-migrations.test.js` in CI, where commons can't run.

After changing `db/v2/schema.sql`: `node scripts/commons-migrations.mjs`, `npm run db:types`, `npm run db:check`.

### December 15 review (commons 1.0.0 to 1.5.1)

- DATE columns are now declared TEXT and may hold a year or a month (1985, 1985-09). Seymour's day columns were
  already TEXT and hold whole days.
- People gained BirthName, Description and Slug; finances and people gained Budgets, BudgetLines, SavingsGoals,
  AccountBalances, Occupations and PersonOccupations. Seymour has no feature that needs them yet.
- The Topics list is unchanged for Seymour: `core/topic-words.json` came out the same.

## Standard lists

- **Topics** (IPTC Media Topics and the IAB Content Taxonomy): `core/topic-words.json`, made by
  `node scripts/topic-words.mjs <commons checkout>`, gives category suggestions the words of the standard
  topic with the same name as each of your categories (December 15). It's loaded only on a source's page.
- **Languages and currencies**: not copied. The browser's `Intl.DisplayNames` and `Intl.NumberFormat` already
  name every language and currency in the reader's own language.

## How young tables move onto commons

Each library is a SQLite file on each device, and devices sync changes by table and column name, so
renaming a table or a column on devices that update at different times would break sync. Seymour
moves onto commons by adding instead (December 15):

1. The commons table is added under its commons name, beside the Seymour table it improves on
   (`ProductPrices` beside `Products`, `ApplicationStatusHistory` beside `JobApplications`,
   `PlaceKeys` for a place's key in the places data).
2. New data is written to it from then on.
3. Older data is copied in by the app when it first shows it, with keys built from the original
   row and moment, so every device that copies makes the same rows and nothing is doubled.
4. The older column (a JSON `History`) is still written for one more release, so a device that
   hasn't updated yet keeps working; it can stop once every device has updated.

Nothing is renamed and nothing is deleted. `DayCheckIns` already has commons' `MoodLog` columns
(a day, mood and energy, 1 to 5), so it keeps its name.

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
| JobBoards | Organizations (Business), Feeds | Close: a company and its public jobs board |
| JobSearches | JobSearches (Career) | Close: commons' Keywords and WorkArrangement are in `JobSearches.Query` |
| JobApplications, ApplicationStatusHistory | JobApplications, ApplicationStatusHistory (Career) | `ApplicationStatusHistory` from commons since December 15; `JobApplications` close (Title, Url, Stage for JobTitle, JobURL, Status) |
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
| DayCheckIns | MoodLog (Health) | Same columns (day, mood, energy) |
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
10. Job stages: "Declined" (you turned down an offer) in JobApplications and ApplicationStatusHistory.
11. Tools: `db:check` and `db:types` should skip a full-text index's own tables (`ItemSearch_data` and the like).
12. Tools: a way to record tables an app already had (an "adopt" command), so `diff` can follow them. `diff` also
    says "no commons.json" when the file is there but lists no tables.
13. Tools: a way for `db:check` to skip a table that breaks a rule on purpose, with the reason.
