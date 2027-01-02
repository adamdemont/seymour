# Seymour architecture

> **Status, November 20, 2026.** Caught up for the rebuild ([decision 11](decisions/0011-new-direction.md)) in Quality step 7: the first build's module interface is replaced by [The sections](#the-sections), the thirteen sections as built in R2 to R15, and the paths below are the rebuild's. The engine (the library, sync, the relay, security) is the one Phase 1 proved and the rebuild kept. The screens are in [screens.md](screens.md), the flows in [flows.md](flows.md), the section specs in [modules/](modules/README.md), what changed when in [releases.md](releases.md).


How Seymour is put together: the parts that run on each device, the two that Seymour runs
itself, how the sections are built, the hooks a Premium tier would use, and the code, tools
and checks. Written at the end of Phase 1 (October 2026) from what the spikes proved, and
brought up to date for the rebuild on November 20.

| Document | What it covers |
| --- | --- |
| [docs/data-model.md](data-model.md) | Schema version 2: every table, what syncs, the Context panel's queries |
| [docs/sync.md](sync.md) | How a library syncs through the person's own cloud storage |
| [docs/security.md](security.md) | The sanitizer, the page's security rules, the encrypted store |
| [docs/logs.md](logs.md) | The problem catalog behind Needs attention, and the developer log |
| [docs/api-access.md](api-access.md) | Seymour's keys for outside services |
| [spikes/README.md](../spikes/README.md) | What each spike proved, with results from real devices |
| [docs/decisions/](decisions/) | Decision records 1 to 11 |

## At a glance

- **Everything that belongs to a person stays on their devices and in their own cloud
  storage.** Seymour runs only two things: the app host, which serves the app's files,
  and the relay, which fetches what a page isn't allowed to fetch itself and holds
  Seymour's keys for outside services. Neither keeps anything about anyone
  ([decision 1](decisions/0001-no-running-costs.md)).
- **Thirteen sections, always there.** Six fixed (Home, Search, Saved, Projects, Tasks,
  Journal), six content sections that sources fill (Articles, Events, Forums, Social,
  Podcasts, Videos) and Settings. Every section's items live in the same tables, so sync,
  the Trash, search, favorites and Context cover them all ([The sections](#the-sections)).
- **In the browser, four parts:** the screens, built with Preact
  ([decision 9](decisions/0009-preact-and-javascript.md)); the library worker, which runs
  the SQLite database, the merge and sync; the fetch worker, which fetches and reads
  feeds; and the service worker, which keeps the app working offline and does what can
  be done with the app closed.
- **One tab runs the library at a time,** and every other tab works through it (spike 6).
- **Every change to the library is a sync change,** applied by the same merge rules
  whether it was made here or arrived from another device (docs/sync.md).
- **The Android app is the same app** wrapped with Capacitor; it fetches feeds itself and
  needs the relay only for Seymour's keys.

```mermaid
flowchart LR
  subgraph device[A device]
    direction TB
    subgraph tab[The tab in charge]
      ui[Screens<br/>Preact]
      lib[Library worker<br/>SQLite, merge, sync]
      fetch[Fetch worker<br/>fetching and reading feeds]
    end
    other[Other tabs<br/>screens only]
    sw[Service worker<br/>offline, background]
    opfs[(Private file storage<br/>the library, offline files)]
  end
  host[App host<br/>Cloudflare]
  relay[Relay<br/>Cloudflare Worker]
  sites[Feeds and sites]
  services[Outside services<br/>YouTube, Podcast Index...]
  cloud[(The person's cloud<br/>Drive, Dropbox, OneDrive, a folder)]
  ui <--> lib
  other <-- BroadcastChannel --> lib
  fetch --> lib
  lib <--> opfs
  sw <--> opfs
  fetch -- direct when the site allows --> sites
  fetch -- otherwise --> relay
  relay --> sites
  relay -- Seymour's keys --> services
  lib -- encrypted change files --> cloud
  host -. the app's files .-> sw
```

## The parts on a device

### The screens

The page's main thread draws the screens and nothing else, so it never stalls while the
library works.

- **Preact 11 with Preact Signals**, chosen on October 27 after spike 7: 6 KB, and it works
  under Seymour's security rules unchanged (see [The code](#the-code)).
- **Data comes from named queries.** A screen asks the library worker for a query by
  name with its values (`items.list` with a filter, `totals.sidebar`), never with SQL of
  its own. The worker holds each query's SQL, prepared once. A query's result is a
  signal: when the library worker says what changed, each tab re-runs the visible
  queries that read those tables, so every open tab stays current.
- **Lists draw only the rows on screen** (windowing), so 10,000 loaded items scroll at 60
  frames a second, and a page of 200 comes from the list indexes in about a millisecond
  (docs/data-model.md).
- **Feed HTML reaches the page in one place:** an `ItemText` component that runs the
  sanitizer each time it's shown and writes its output through the `seymour-item`
  Trusted Types policy (docs/security.md). Preact has no other way to write raw HTML
  under the page's rules, and a lint rule forbids `dangerouslySetInnerHTML` everywhere
  else.
- **Addresses are real paths** (`/items/unread`, `/feeds/<key>`, `/settings/storage`), so
  a screen can be bookmarked, shared to, and reopened after the phone discards the tab.
  The app host serves the app for any path that isn't a file. Every screen and its
  address is in [screens.md](screens.md#addresses); the core flows through them are in
  [flows.md](flows.md).
- **No words in components.** Every piece of text comes from a catalog by code, as the
  log catalog already does ([`db/log-catalog.js`](../db/log-catalog.js)): counts with
  their nouns, dates and numbers through the browser's `Intl`, US English first and
  ready for translation (0.12). The spelling test checks the catalog. Long words only a
  few screens show (every setting's help, the Switching from… guides, the importers' and
  the takeout's words) are parts of the catalog of their own, loaded with those screens
  ([`app/words.js`](../app/words.js)); the code rules check that every file using a
  part's words loads it.
- **Themes are CSS custom properties,** set through the style object, which the security
  rules allow. Style attributes in markup are refused, so components never write one.
  Their values come from the design system's tokens in [`design/`](../design/)
  ([decision 10](decisions/0010-design-system.md)).
- **Accessible by construction:** components follow the WAI-ARIA Authoring Practices
  patterns (menus, dialogs, comboboxes, tabs, trees), every control has an accessible
  name and a tooltip, and axe-core runs in the browser tests (0.8.11, 0.8.12).
- **Loaded in pieces:** the first download holds the frame and the catalog; each screen,
  and anything large (Mozilla Readability, the zip writer, the importers), loads when first
  used, and every screen is fetched in the background a few seconds after the app opens
  ([`app/lazy.js`](../app/lazy.js)).
- **One player for the page's life** ([`app/player.js`](../app/player.js)): its audio
  element belongs to no screen, so playback carries on as screens change; the player bar
  and the full player only draw its signals. One Up next holds episodes, videos and
  articles read aloud. YouTube plays in its own frame in the floating video player
  ([`app/VideoPlayer.jsx`](../app/VideoPlayer.jsx)), which also outlives screen changes;
  one thing plays at a time.

### The library worker

A dedicated worker in the tab in charge, as spikes 1 and 6 proved.

- **SQLite in WebAssembly**, its file in the browser's private file storage
  (`opfs-sahpool` storage mode, which needs no special server headers). One library is one
  file; the schema is [`db/v2/schema.sql`](../db/v2/schema.sql), and migrations run in one
  transaction when it opens.
- **One tab in charge:** the tab holding the library's Web Lock runs this worker. Other
  tabs send it requests on a BroadcastChannel and get answers back the same way. When the
  tab in charge closes or is frozen, the next tab in the lock's queue opens the library;
  a request carries an id recorded with its change, so a request sent twice applies once,
  and a tab keeps each request until it's answered (spike 6).
- **Every change goes through the merge.** A change you make becomes a sync change (put,
  set or delete, [`sync/spec.js`](../sync/spec.js)), applied by the same `Merger` that
  applies other devices' changes, and added to the outbox in the same transaction. One
  code path means a change made here and the same change arriving from another device
  can't differ. Device-only tables (logs, offline files, totals) are written directly.
- **Running totals and bulk changes:** triggers keep the totals exact; bulk actions pause
  them and adjust each total once (docs/data-model.md).
- **Undo:** each undoable action records what it changed in `UndoRows`. Deleting from the
  Trash waits out the 10-second Undo period before it reaches the library.
- **After each write, every tab hears what changed** (tables and keys), and re-runs what
  it shows.
- **Sync runs here too:** the merge needs the database, and the cloud requests are
  ordinary `fetch` calls. Spike 2's transport runs here now
  ([`sync/syncer.js`](../sync/syncer.js)), through a folder on this computer or through
  Google Drive, Dropbox or OneDrive ([`sync/cloud/`](../sync/cloud/)), whose sign-in
  the worker reads from the device's encrypted store. With a passphrase, every change
  file and snapshot is encrypted before it leaves the device (R14, docs/sync.md).
- **The logbook runs here,** writing `Problems`, `Logs` and `Requests` (docs/logs.md).

### The fetch worker

A second worker in the tab in charge does the network work, so a big feed being read never
holds up the library.

- **When:** each feed's next check comes from `Feeds.NextFetchAt`, its own interval or
  the Updates setting, and quiet hours. Four feeds at once by default.
- **How:** straight from the site when it allows web pages to read it (CORS), otherwise
  through the relay's batch route, packed by expected cost (spike 3). Unchanged feeds are
  skipped with `ETag` and `Last-Modified`.
- **Reading:** RSS, Atom and RDF with fast-xml-parser, JSON Feed natively and iCalendar
  by a line reader, all into one shape ([`core/feed-parse.js`](../core/feed-parse.js)),
  and pages' h-feed, JSON-LD and h-event markup. Workers have no HTML parser, so page markup is read with a small parser in the
  worker; full articles (Readability) are extracted in the page, where `DOMParser` is,
  only when asked for.
- **On arrival:** tracking parameters and pixels are stripped
  ([`security/trackers.js`](../security/trackers.js)), each item's type and story hash
  are worked out, and its key comes from
  [`itemKeyToFetch`](../db/keys.js), which asks the library worker for delete stamps.
  Items go to the library worker a feed at a time, one transaction each.
- **Platforms:** what a feed leaves out comes from each section's platform readers,
  run by the checker in the tab in charge ([`app/checker.js`](../app/checker.js)): whole
  threads from Discourse, Lemmy, Hacker News, Lobsters and Stack Exchange
  ([`core/forum-platform.js`](../core/forum-platform.js)); posts from Mastodon, Bluesky
  and Nostr ([`core/social-networks.js`](../core/social-networks.js)); a YouTube channel's
  older videos and playlists, and TMDB's shows, through the relay. What a platform's terms
  say can't be kept long is fetched again in time
  ([`core/platform-refresh.js`](../core/platform-refresh.js): YouTube, 30 days), once a
  day, written as the items' changes sent again so one device's refresh serves them all.
- **Downloads:** a favorite's episode is kept in the browser's cache by the page
  ([`app/offline.js`](../app/offline.js), R9), each copy an `OfflineCopies` row of this
  device's. The download worker from spike 4 ([`workers/download.js`](../workers/download.js)),
  which writes straight to the private file storage and resumes only the same file, isn't
  used by the rebuild yet; it's kept for downloading whole shows.

### The service worker

- **Offline:** it keeps the app's own files, so Seymour opens with no connection (0.3.1).
  It keeps the page as `/home`, which the relay answers with the page from `/`, always whole:
  Cloudflare answers `/index.html` with a redirect, and a browser won't open a page a service
  worker answers with one (v0.17.2).
- **The front page:** `/` is this app. With `FRONT = "welcome"` under `vars` in `wrangler.jsonc`
  it is the Welcome page instead, and this app stays at `/home` and all its other addresses with
  the same library; removing the setting is the way back (`relay/src/front.js`). The installed app
  starts at `/home?bare`, and with no connection `/` still opens this app. It is off.
  A favorite's kept episode plays from the page itself (a blob: address from the cache
  `seymour-offline`). A favorite's pictures (an article's, once its text is kept, and a
  post's) are kept by the page in the cache `seymour-pictures`, under their own
  addresses, and the service worker answers a picture from there before asking its site
  (Quality step 1; `app/offline.js`, `core/pictures.js`).
- **Updates:** a new version installs beside the old one and waits; every screen shows
  "A new version of Seymour is ready" with Reload, and only Reload (in any tab) swaps it,
  so nothing changes mid-task (`app/app-shell.js`). Seymour looks for one when it opens,
  when you come back to it, and every hour. The app's cache is `seymour-app-<version>`;
  older versions' caches go once the new one takes over, and the first build's
  (`seymour-<version>`) with them.
- **Offline notice:** with no connection, every screen says so and what still works.
- **Not built yet, with the app closed:** downloads (Background Fetch, spike 4) and
  refreshing (Periodic Background Sync). Both wait for the Android app's work (Quality
  step 5). The service worker can't open the library, since SQLite's storage mode needs a
  dedicated worker, so what it fetches is to be kept and taken in the next time Seymour
  opens. Until then, sources are checked while Seymour is open.
- **No network shortcuts:** it never answers relay or cloud requests from its cache.

### Files on the device

- **The library:** one SQLite file per library in the private file storage.
- **Offline files** (a favorite's kept episode, its pictures): the browser's Cache
  Storage, `seymour-offline` and `seymour-pictures`, under addresses of Seymour's own
  (`/offline/audio/<key>`, `/offline/pictures/<key>`), which Settings, Storage adds up
  ([`app/offline.js`](../app/offline.js)).
- **Fonts** ship with the app (`app/public/fonts/`), so no font is fetched from anyone
  else.
- **Secrets** (cloud sign-ins, your Mastodon or Bluesky sign-in, a library's unlocked
  key, and a Premium license key if there is ever one): the device's encrypted store, outside the library
  (docs/security.md).
- **Small per-tab state** (a half-typed search, a tab's scroll position): sessionStorage,
  never anything that matters.

## What Seymour runs

### The app host

Cloudflare serves the app's built files with its security headers, from the same Worker
as the relay, on the free plan. `main` deploys to seymourfeeds.com through Workers
Builds; every other branch gets a preview (the `previews` block in `wrangler.jsonc`).
When the app is built, its build output becomes the files the Worker serves, and the
spikes stay in the repository as records.

### The relay

A Cloudflare Worker ([`relay/src`](../relay/src/)) that stores nothing about anyone.

| Route | What it does | Proven in |
| --- | --- | --- |
| `POST /api/fetch`, `GET /api/fetch` | One address passed straight through, Range requests included: pages, large feeds, media, and images through the image proxy | Spike 3, spike 4 |
| `POST /api/fetch-batch` | Up to 12 small feeds in one request, streamed back as each is ready | Spike 3 |
| `POST /api/auth/token` | Adds Seymour's secret to Google's and Microsoft's sign-ins, and stores nothing | Spike 2 |
| `GET /api/config` | The public ids the page needs to start a sign-in (Dropbox's app key, Google's and Microsoft's client ids), which keyed services are ready, and, under `paused`, the remote service switches (0.11.3): which outside services are down, closed or over their limit, so every copy of Seymour pauses them with a plain notice. Edited as the `PAUSED_SERVICES` Cloudflare variable, with no app update; the app asks again every 10 minutes (docs/api-access.md, "Pausing a service") | Spike 2; pauses v0.5 |
| `GET /api/health` | Which of Seymour's keys are set, never their values | Phase 1 |
| `/api/svc/<service>/...` | One route per outside service a section uses, holding Seymour's key, with its own per-device limit (`LIMIT_SERVICE`) and a short cache. The first is `/api/svc/podcastIndex/search` (v0.4), then YouTube's `channel`, `list` and `videos` (v0.4). SponsorBlock's `segments` and DeArrow's `branding` (v0.4) hold no key and share each answer through the cache, under the relay's own limits | Built with each section (R3 to R13) |

- **Limits:** per device and per address, a minute at a time (`LIMIT_DEVICE`,
  `LIMIT_IP`), and nothing kept beyond the minute.
- **Safety:** private and reserved network addresses are refused, redirects are
  followed only to public ones, and sizes and times are capped (spike 3).
- **Cost:** under 7 ms of the free plan's 10 ms per request, measured; the app fetches
  directly whenever a site allows it, so the relay carries only what it must.

### The Android app

The same build, wrapped with Capacitor for Google Play.

- **Feeds without the relay:** the app's native HTTP has no web-page restrictions, so it
  fetches every feed and page directly. Outside services still go through the relay,
  because Seymour's keys never ship inside an app.
- **The same storage:** Android's WebView is Chromium, with the same private file storage,
  Web Locks and workers the web app uses.
- **Refreshing with the app closed:** a background task fetches due feeds and keeps the
  answers for the library, the same way the service worker would. Quality step 5 builds
  it and confirms it on the phones.
- **Its own origin** is added to the relay's allowed origins, so the relay still refuses
  requests from anywhere else.

## The sections

The first build plugged modules into the core through manifests and could switch each one
off. The rebuild has none of that ([decision 11](decisions/0011-new-direction.md)):
Seymour is thirteen sections that are always there, listed once in
[`app/sections.js`](../app/sections.js), and each section's code lives in plain files
named for it. What used to be an extension point is now a place in the code that every
section fills in the same way.

### The thirteen

| Kind | Sections | What they hold |
| --- | --- | --- |
| Fixed | Home, Search, Saved, Projects, Tasks, Journal | Your own things and views across everything; always in this order |
| Content | Articles, Events, Forums, Social, Podcasts, Videos | What sources bring; you can drag these six into your own order (the synced `panel.sectionOrder` setting, read by `contentOrder()`) |
| Settings | Settings | Last, always |

Each entry has an id (its address and catalog key, `frame.section.<id>`), its g-then-letter
shortcut, and, for a content section, the name its items carry in the library
(`Posts.Section`: `Articles`, `Events`...). The phone's bottom bar is Home, Search, Saved
and Tasks (`TAB_BAR`).

### What a content section is made of

Every content section is built from the same parts, each in a known place:

| Part | Where | Articles, for example |
| --- | --- | --- |
| Its items | One detail table beside `Posts` ([data-model.md](data-model.md), Section details), its sync rule ([`db/v2/sync-spec.js`](../db/v2/sync-spec.js)) and its default kind ([`db/v2/store.js`](../db/v2/store.js)) | `ArticleDetails`; kind `Post` |
| From a feed | One mapping function from what the feed reader parsed to what the library stores ([`db/v2/from-feed.js`](../db/v2/from-feed.js)) | An article's reading time and full-text address |
| Beyond the feed | Platform readers in `core/`, run by the checker ([`app/checker.js`](../app/checker.js)) after the feed | Forums: `forum-platform.js`, `forum-threads.js`; Social: `social-networks.js`; Videos: `platform-refresh.js` |
| Its screens | `app/screens/<Section>.jsx` and its item page, each loaded the first time it's shown (`lazyScreen`, [`app/lazy.js`](../app/lazy.js)) and drawn by the frame ([`app/Frame.jsx`](../app/Frame.jsx)) | `Articles.jsx`, `Reader.jsx` |
| Its addresses | `/<section>`, `/<section>/view/<id>` and `/<section>/source/<key>`, shared by all six, plus any of its own ([`app/router.js`](../app/router.js)) | `/articles/view/unread` |
| Its Add sheet | `app/Add<Section>.jsx`, opened by the one Add ([`app/Add.jsx`](../app/Add.jsx)), with a finder for names and links where the section has one | `AddArticle.jsx`; `forum-finder.js`, `social-finder.js`, `calendar-finder.js` |
| Its queries | Named queries in [`db/v2/queries.js`](../db/v2/queries.js), run by the library worker; screens never write SQL | `articles.list`, `articles.item`, `articles.totals` |
| Its settings | Rows in [`app/settings-list.js`](../app/settings-list.js), in the Sections group; layouts and columns per device in [`app/prefs.js`](../app/prefs.js) | `articles.olderThan`; `articles.view`, `articles.columns` |
| Its words | Catalog keys under its own prefix ([`app/catalog/en.js`](../app/catalog/en.js)) | `frame.articles.*` |
| Outside services | A route on the relay holding Seymour's key, one file each ([`relay/src/`](../relay/src/)) | Marginalia for blogs by name; YouTube and TMDB for Videos; Podcast Index |
| Bring and take | Readers for other apps' exports in `core/*-io.js`, planned by [`app/imports.js`](../app/imports.js); its part of the takeout zip ([`core/takeout.js`](../core/takeout.js)) | `saved-io.js`, `history-io.js` |

The fixed sections have the same shape without sources: their own tables (Tasks,
Projects, Journal, Moments), their screens, queries, settings and words.

### What every section gets without asking

Because every section's items are rows in `Posts`, the core gives them these with no
code of the section's own:

- **Sync, backup and the Trash:** every write goes through the merge
  ([sync.md](sync.md)); deleting moves to the Trash and restores what went with it.
- **Counts:** the panel's and status line's numbers come from running totals kept by
  triggers.
- **Search:** the full-text index covers every section; Search groups by section with
  counts ([`db/v2/search.js`](../db/v2/search.js)).
- **Favorites, Done, tags and categories,** and the Saved screen that reads them.
- **Context:** the panel's links between an item and the rest of the library (People,
  notes, tasks, journal entries, other sections) ([`db/v2/context.js`](../db/v2/context.js)).
- **Add Task, Write about this, muted words, the player and Up next** for anything that
  plays, each a shared component the section's screens place.

### Rules the sections keep

- **The frame decides the shared things.** Lists, tables, the reader's shell, menus,
  dialogs and Add look and behave the same in every section (`app/ui.jsx`); a section
  adds its columns and badges, not its own versions.
- **A section's data stays in the library's tables,** never in a store of its own, so
  everything above keeps working. What an outside service sends that its terms don't let
  Seymour keep stays on the device and is fetched again (TMDB's `TitleCache`, YouTube's
  30 days).
- **Screens may share pieces.** One section's screen can use another's small parts (an
  event's badges on Needs attention, a post's poll on its page); the code rules
  (`scripts/rules.test.js`) still hold: no raw HTML outside `ItemText`, no words outside
  the catalog, every catalog key used.
- **Loaded when used:** each screen is a piece of its own, fetched in the background a few
  seconds after the app opens, so the first download stays under 250 KB.
- **Sections you use** (the module manager, decided November 29 by the Development
  Runbook): any section but Home, Search, Saved and Settings can be switched off, from
  Settings, Sections or its menu in the panel. The list is one synced setting,
  `sections.off`, read through `app/sections-on.js`: an off section is left out of the
  panel, the bottom bar, Home, Search and Saved; its sources aren't checked and nothing in
  it notifies. Its data stays in the library (sync, backup and Trash keep covering it), and
  its screen offers Switch it on.

### Adding a section later

A new section (as Journal was in R12, and Movies and shows inside Videos in R13) means:
a row in `app/sections.js`; its tables and their sync rules, in a schema migration
([data-model.md](data-model.md), "Changing the schema later"); its screens, queries,
settings and words; its line in Bring and take; and its spec in [modules/](modules/README.md)
and screens in [screens.md](screens.md) first, from an approved prototype round.

## Premium hooks

Premium isn't decided ([decision 7](decisions/0007-license-and-premium.md)). These hooks are
designed now and built only if it is.

- **A Premium feature is marked as one** in the settings that turn it on. Only extras
  that run on Seymour's servers can be Premium; reading, sync, privacy and accessibility
  never are. Its switch shows Premium and asks for a pass. The module registry's `plus` flag marks such a module; none has it.
- **The pass is a small signed record** (`core/pass.js`, December 16): a random ID, the
  plan, when it was issued and when it ends, and no email address, signed with Seymour's
  private ECDSA P-256 key (Web Crypto verifies P-256 in every browser; Ed25519 not yet in
  all). The app checks the signature with the public keys built into it, with no request to
  anyone, and gives the plan for 14 days past its end while a renewal goes through. Plans,
  prices and perks are in one file, `core/plans.js`; none is offered yet.
- **The relay enforces it, not the app:** a Premium route checks the pass's signature,
  plan and end date on every request, applies the plan's limits, and stops spending at
  the monthly cap, falling back to the free source (decision 7's rules). A check in the
  app alone could be removed by anyone building it, so the app's check only decides what
  to show.
- **Premium features that keep data** keep only what they need, encrypted where they can
  be, and delete it when switched off (Requirements); each is listed in the privacy
  policy.
- **Remote service switches** can turn off any paid service without an app update.

## The code

### Choices

| | Choice | Why |
| --- | --- | --- |
| Language | JavaScript modules, with types written as JSDoc comments and checked by TypeScript (`checkJs`, strict) | Chosen October 27: the Phase 1 code carries on as it is, the tests run without a build step, and types are still checked on every test run |
| Screens | Preact 11 and Preact Signals | Chosen October 27 from spike 7 ([decision 9](decisions/0009-preact-and-javascript.md)) |
| Accessible components | Built in Seymour, to the WAI-ARIA Authoring Practices patterns | Radix UI needs React; the patterns are small and well documented |
| Build | Vite with Preact's preset; Seymour's own service worker (`app/sw.js`) given the build's file list by `scripts/build.mjs` | Fast builds, code splitting by screen |
| Database | SQLite WebAssembly (`@sqlite.org/sqlite-wasm`) | Spike 1 |
| Feed reading | fast-xml-parser; Mozilla Readability for full articles | Works in a worker; Readability is the standard |
| Barcodes | The browser's own BarcodeDetector where there is one, else zxing-wasm (MIT), loaded only when a photo is read and left out of the offline files | Reads UPC and EAN on the device in every browser, iPhone included ([app/barcode.js](../app/barcode.js)) |
| Text in scans | Tesseract (tesseract.js 7, Apache-2.0) in a worker, its engine and English served from Seymour's own `/ocr/` (copied by `scripts/build.mjs`), started through the `seymour-url` Trusted Types policy (`app/public/ocr/start.js`) | Reads on the device; nothing loads from a CDN ([app/ocr.js](../app/ocr.js)) |
| Loop habits | Loop Habit Tracker's CSV export read on the device, its format taken from Loop's own exporter (uhabits `HabitsCSVExporter.kt`), brought in through the import ledger with keys made from the habit's name and day | The same export twice adds nothing; Undo takes it out ([core/loop-io.js](../core/loop-io.js)) |
| Hazard history | OpenFEMA Disaster Declarations Summaries (public domain, CORS open) asked from the device with the county's name and state | No key, no relay, nothing written ([core/hazard-history.js](../core/hazard-history.js)) |
| Sanitizer | DOMPurify behind Trusted Types and a strict security policy | Spike 5 |
| Encryption | hash-wasm (Argon2id) and Web Crypto | Spike 2 |
| Tests | `node:test` for everything: the data model, sync, security, the relay and the readers, and the app in real Chromium through Playwright (`app/frame.test.js`), offline too | The Phase 1 tests keep running unchanged |
| Code quality | Seymour's own rules as tests (`scripts/rules.test.js`): no raw HTML outside `ItemText`, no words outside the catalog, every catalog key used and every used key present | Turns the security and translation rules into checks that need no linter setup |
| Android | Capacitor | One code base |
| Hosting | Cloudflare Workers on the free plan, deployed by Workers Builds | In use since October 22 |

### Layout

```
app/          the page (index.html, main.jsx), screens, components, the catalog, styles
core/         logic shared by the page and the workers, with no DOM: the catalog, the library
              client, feed and platform readers, importers, the takeout, time and repeats
workers/      the library worker (library-v2.js, library-host.js, library-ops.js), fetch.js, download.js
db/           keys, the logbook and log catalog; db/v2/ the schema, write layer and named queries
sync/         the merge, the syncer, the simulation, and sync/cloud/ the five cloud connectors
security/     the sanitizer, trackers, security policy and encrypted store (Phase 1)
design/       the design system's tokens and component CSS, which the app imports as they are
relay/        the Cloudflare Worker, with one file per outside service
scripts/      the build, the token generator and the code-rule tests
docs/         design documents, decisions, section specs (docs/modules/) and slice plans
spikes/       Phase 1's spikes, kept as records and served at their original addresses
dist/         the build Cloudflare serves (not committed)
```

Imports use aliases for the folders (`@core/catalog.js`, `@db/keys.js`), set in
`vite.config.js` and `jsconfig.json`.

### Checks on every change

| Check | How | Target |
| --- | --- | --- |
| Tests | `npm test` on every pull request and daily on main, in twelve parts on twelve machines at once (`scripts/test-ci.mjs`: the unit tests, the browser tests split by name, and the in-depth design's module walks and tool tests in eight parts of their own); the Phase 1 spikes' browser tests (`npm run test:spikes`) weekly | All pass |
| Types | `tsc --noEmit` over the JavaScript | No errors |
| First download | The build report | 250 KB or less of compressed JavaScript |
| Security rules | Playwright with the real headers | No refusals and no outside requests |
| Accessibility | axe-core in Playwright | No violations |
| Spelling | The spelling test over code, catalog and docs | US English |
| Lists, search, changes | The measurement scripts at 100,000 items | Inside the Requirements' targets |

Pull requests into main run these with GitHub Actions (`.github/workflows/ci.yml`), and
main runs them once a day rather than again after every merge. To keep inside the plan's
included minutes, a slice's stacked pull requests don't each run them: the whole suite runs on the
developer's side before every push, and once on GitHub on the stack's top branch (run by
hand) before the slice merges; a newer push cancels a run still going, and a change that
touches only Markdown runs no tests. A pull request also runs the new app's, live data's and starter
sets' checks when it touches what they read, and **All checks** passes only when every one of them did:
that is the name `main`'s rule requires. Each release adds Lighthouse and a manual accessibility pass, and Phase 6 the
full device matrix. The code rules are `scripts/rules.test.js`; the budget is checked by
`scripts/build.mjs`; the browser tests run the build in Chromium under the real headers
(`app/frame.test.js`).

## How a refresh flows

1. The fetch worker picks the feeds that are due and fetches them, directly or through
   the relay.
2. It reads each feed, strips trackers, works out each item's type, and asks the library
   worker for each new item's key.
3. The library worker applies the new items as sync changes in one transaction per feed:
   the merge, the outbox, the totals and the search index all update together.
4. Every tab hears which feeds and items changed and re-runs what it shows; a notice says
   how many new items arrived (0.9.6).
5. About 2 seconds later, the library worker sends the outbox to the cloud as this
   device's next change file (docs/sync.md).

## Decided here

- **The screens are built with Preact, in JavaScript with checked types**
  ([decision 9](decisions/0009-preact-and-javascript.md), your choice on October 27).
- **Two workers in the tab in charge:** the library worker (database, merge, sync, logs)
  and the fetch worker (network and reading), so neither waits for the other.
- **Screens use named queries,** never SQL of their own.
- **Every change to the library goes through the merge,** whatever made it.
- **The service worker never opens the library;** what it fetches with the app closed is
  taken in when Seymour next opens.
- **Thirteen sections, always present,** each built from the same parts in the same places
  ([The sections](#the-sections)); nothing is switched off (decision 11, R2).
- **Premium, if chosen, is enforced at the relay** with an offline-checkable signed key.

## Still to do

- Confirm on the phones that the Android app's closed-app refresh hands its answers to the
  library as designed (Quality step 5).
- Keep the first download under 250 KB: the catalog is the part that grows, so words
  that only some screens show go in a part of their own ([`app/words.js`](../app/words.js)).
- A new section, or a new part every section has, is added by changing
  [The sections](#the-sections) first.
- `db/v2/queries.js` (2,200 lines) is split into a file per section the next time each
  section's queries change, with no change in behavior (approved November 20); the main
  navigation prototype is split by section when prototype round 8 is folded into it.
- Versions: `package.json`'s version (1.0.0 from beta) goes to every device's file in the
  sync folder, to Settings, About, and to Send feedback, with the build's date. A release
  raises it: the third number for fixes, the second for features.
- Once a month a scheduled check runs `npm audit` and lists outdated packages, with a pull
  request when something needs it, and the relay's request count is looked at: its "only
  Seymour" check can be imitated outside a browser, and its per-device and per-address
  limits are what cap that. If it's ever abused, the app fetches a short-lived signed pass
  from the relay first (still no accounts).
