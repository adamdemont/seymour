# R2: the frame, on schema version 2 (plan)

Written November 11, 2026, after R1. R2 rebuilds the frame from the approved prototype
(round 1) and moves the app onto [schema version 2](data-model.md). It starts when Adam
approves round 1; nothing here changes the app before then.

## What R2 builds

From the Plan tab's roadmap:

- **The panel.** Three tabs (Sections, Taxonomy, Sources), categories under sections, A to
  Z with drag, counts, no pins. The Sources tab also gets People (round 3).
- **The bars.** The status line and the phone bar.
- **Add.** The global Add, which routes to each section's sheet.
- **Views and help.** The Views menus and the contextual ? sheet.
- **Settings.** The shell with its groups and search.
- **The other frame screens.** Following, Needs attention, the Trash, and Bring your
  stuff.
- **The new type and colors.** Atkinson Hyperlegible Next, Literata and Fraunces, served
  from seymourfeeds.com (decided November 11). The Daylight and Midnight colors are
  adjusted so every text color passes WCAG AA on every background. The fonts are **done November 14**:
  variable Latin files under the OFL in `app/public/fonts`, Fraunces for screen and section
  titles (the Headings group in `design/tokens.json`), and the font settings' built-in
  choices are the two new faces.

The checks it must pass are in [modules/core.md](modules/core.md): the R2 parts of 0.3 to
0.7 and 0.15 to 0.17.

## Moving the app onto version 2

The library worker (`workers/library-ops.js`, `workers/library.js`) is tied to version 1 in
these places. R2 changes each one, then deletes `db/schema.sql`, `sync/spec.js`'s version 1
rules, `core/queries.js`'s version 1 queries and `docs/data-model-v1.md` in the same pull
request.

| Where | Tied to version 1 by | Becomes |
| --- | --- | --- |
| `LibraryOps` constructor, `TOUCHES` | `sync/spec.js` | `db/v2/sync-spec.js` (the merge engine already takes rules as an argument) |
| `LibraryOps.query` | `core/queries.js` | The frame's queries on version 2, written with the screens. Started November 14: `db/v2/queries.js` has the panel's three tabs, the status line, Needs attention, Following, the Trash and settings |
| Totals after changes and snapshots | `TOTALS`, `db/totals.js`, `localTotals()` (month, day and hour totals in local time) | `db/v2/totals.js`: version 2 has no local-time totals, so `localTotals()` goes |
| Search rebuild after a snapshot | `ItemSearch` columns `Name...`, `TitleSearch` | `ItemSearch` (Title, Author, Summary, Content, Transcript), `MomentSearch`, `TaskSearch` |
| `carryOver` (a snapshot replacing the library) | `Feeds`, `OfflineItems`, feed fetch columns, `feed:` subjects | `Sources` and its fetch columns, `OfflineCopies`, `source:` subjects; plus `EpisodePeople`, `ItemOutLinks` and `ThreadPosts`, which triggers rebuild or this device fetches again |
| The logbook (`db/logbook.js`) and `docs/logs.md` | `FeedID` in Problems, Logs and Requests | `SourceID` |
| Device-only writes (`DEVICE_KEYS`, `DEVICE_COLUMNS`) | `Feeds` fetch columns | `Sources` fetch columns |
| `sync/testing.js` `syncDevice` | `db/testing.js` | Done: `db/v2/testing.js` has its own `syncDevice`, and `db/v2/simulate.test.js` runs random devices, snapshots and a late joiner on version 2 |
| Backups (0.1.4) | `core/backup.js` read version 1's rules | Done: `backupBatches` takes the rules; a version 2 backup reads back into an empty library identical (`db/v2/sync.test.js`). The worker's dump now aliases each part (version 2 items have seven) |
| `LibraryOps.offline`'s recent-reading cache | `OfflineItems`, `Feeds.FullText`, `Items.WordCount` | Rewritten with the reader in R3, on `OfflineCopies` and `ArticleDetails` |

The order is:

1. Make the library worker take a schema profile (rules, totals, search, carry-over, log
   columns), with version 1 as the default. All of today's tests must still pass. **Done
   November 11**: `workers/profile-v1.js`; the logbook takes its source column.
2. Add the version 2 profile, and run the syncer on version 2. **Done November 11**:
   `db/v2/profile.js`. `db/v2/sync.test.js` syncs two version 2 devices through a folder
   with the library worker's own operations, then a third joins from a snapshot and ends
   identical, with search, links and Context working.
3. Build the frame's screens on version 2's queries. **Started November 14**: the worker is
   one host (`workers/library-host.js`) with an entry per schema; `workers/library-v2.js`
   opens version 2 in its own storage pool (`seymour-v2`), and `core/library-tab.js` takes
   the worker and a lock name, so a tab of the first build and a tab of the new frame never
   share files. The frame's first queries are in `db/v2/queries.js`, with the store's
   category and tag writes.
4. Switch the app over and delete version 1. Split in two (November 14):
   - **4a, done November 14**: the frame is the app at `/`; the first build's screens,
     components, modules, and the core code only they used are deleted, with their tests and
     words. The frame lets go of the first build's storage pool (`.seymour`) once it's in
     charge. The privacy policy's check against the Connections screen comes back with
     that screen.
   - **4b, done November 14**: the engine's own tests (db/, sync/, workers/) and
     `sync/simulate.js` run on version 2; version 1's schema, profile, queries, totals,
     rules, snapshot cleaner, measurements and data model are deleted. The worker's offline
     copies and event dates write version 2's tables. The first randomized run on version 2
     found the two-level category triggers stopping a merge when two devices re-nest at
     once; the rule is now how the tree is read (`CategoryTree`), not a refusal.

## Reading sources in the frame (decided November 14)

So device checkpoint 1 has something real in it, R2 reads feeds and calendars itself:
`app/next/checker.js` reads each source that's due through the fetch worker, maps new
entries with `db/v2/from-feed.js` and stores them with `db/v2/store.js`; health, when it
was checked and the site's caching headers are this device's own. Add finds the feed at a
pasted link and follows it in the section `sectionOf` guesses (you can change it); Bring
your stuff reads an OPML file. Each section's slice (R3 to R7) adds what its own fetcher
knows (full text, a video's length, a post's thread) on top.

## Writing goes through the write layer

Every screen writes through `db/v2/store.js`, which already covers following, storing what
sources send, every item action, the Trash, people, moments and tasks. Its changes go
through the library worker unchanged. Lists fold muted words with `db/v2/muted.js`. Events
offers occasions from `db/v2/occasions.js`.

## Device checkpoint 1

R2 ends at device checkpoint 1. The holding page comes down (`relay/src/hold.js`), the new
app goes up at seymourfeeds.com, and Adam checks it on the desktop, the S21 and the Pixel
3a with the steps on Waiting on you. Any installed copy of the first build has already
retired itself, so the new one installs clean.
