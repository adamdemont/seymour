# Seymour architecture

> **Status, November 11, 2026.** The product was redesigned on November 8 ([decision 11](decisions/0011-new-direction.md)); this document describes the engine the rebuild keeps (the library, sync, the relay, security, the code layout) and the first build's module interface. Slice R1 built the section model's data layer, schema version 2 ([data-model.md](data-model.md)): one `Items` table with a detail table per section, People, Moments, the links between items the Context panel reads, and the merge engine taking its table rules as an argument so both schema versions run through it. It sits beside version 1 until slice R2 moves the app onto it, when this document's module interface is rewritten for the always-present sections. Until then, where it and decision 11 disagree, decision 11 wins. Slice R11 (November 16) removed the last of the dropped kinds' code; the module history below (v0.8 to v0.17) is the first build's, kept as it was. The screens are in [screens.md](screens.md), the flows in [flows.md](flows.md), the section specs in [modules/](modules/README.md).


How Seymour is put together: the parts that run on each device, the two that Seymour runs
itself, how a module plugs into the core and how it's switched off, the hooks a Premium
tier would use, and the code, tools and checks Phase 3 starts from. Written at the end of
Phase 1 (October 2026) from what the spikes proved; Phase 3 builds it.

| Document | What it covers |
| --- | --- |
| [docs/data-model.md](data-model.md) | Schema version 2: every table, what syncs, the Context panel's queries |
| [docs/sync.md](sync.md) | How a library syncs through the person's own cloud storage |
| [docs/security.md](security.md) | The sanitizer, the page's security rules, the encrypted store |
| [docs/logs.md](logs.md) | The Logs tab and its catalog |
| [docs/api-access.md](api-access.md) | Seymour's keys for outside services |
| [spikes/README.md](../spikes/README.md) | What each spike proved, with results from real devices |
| [docs/decisions/](decisions/) | Decision records 1 to 9 |

## At a glance

- **Everything that belongs to a person stays on their devices and in their own cloud
  storage.** Seymour runs only two things: the app host, which serves the app's files,
  and the relay, which fetches what a page isn't allowed to fetch itself and holds
  Seymour's keys for outside services. Neither keeps anything about anyone
  ([decision 1](decisions/0001-no-running-costs.md)).
- **One core and built-in modules.** The core (0.1 to 0.15 on the Features tab) is always
  on. Each module (the fourteen feed types, Entertainment's sections, the tools, the
  storage connectors) plugs into the core through one interface, never into another
  module, and can be switched off.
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
  cloud[(The person's cloud<br/>Drive, Dropbox, OneDrive, Box, a folder)]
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
  ready for translation (0.12). The spelling test checks the catalog.
- **Themes are CSS custom properties,** set through the style object, which the security
  rules allow. Style attributes in markup are refused, so components never write one.
  Their values come from the design system's tokens in [`design/`](../design/)
  ([decision 10](decisions/0010-design-system.md)).
- **Accessible by construction:** components follow the WAI-ARIA Authoring Practices
  patterns (menus, dialogs, comboboxes, tabs, trees), every control has an accessible
  name and a tooltip, and axe-core runs in the browser tests (0.8.11, 0.8.12).
- **Loaded in pieces:** the first download holds the shell, the item list and the
  reader; each module's screens, and anything large (charts, the audio converter, Mozilla
  Readability), load when first used.
- **One player for the page's life** ([`core/player.js`](../core/player.js)): its audio
  element belongs to no screen, so playback carries on as screens change; the docked bar
  and the reader's panel only draw its signals. An item type's player part answers what
  only it knows (a podcast's own speed, what plays next), so an episode in a blog plays
  the same way with Podcasts off. A module's own player (the Video module's overlay, with
  YouTube's player in a frame) is drawn in the core's floating slot beside the bar, so it
  outlives screen changes too; one thing plays at a time (`alongside`).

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
  Google Drive, Dropbox, OneDrive or Box ([`sync/cloud/`](../sync/cloud/)), whose sign-in
  the worker reads from the device's encrypted store; encryption follows in Phase 3
  (docs/sync.md).
- **The logbook runs here,** writing `Problems`, `Logs` and `Requests` (docs/logs.md).

### The fetch worker

A second worker in the tab in charge does the network work, so a big feed being read never
holds up the library.

- **When:** each feed's next check comes from `Feeds.NextFetchAt`, its own interval or
  the Updates setting, and quiet hours. Four feeds at once by default.
- **How:** straight from the site when it allows web pages to read it (CORS), otherwise
  through the relay's batch route, packed by expected cost (spike 3). Unchanged feeds are
  skipped with `ETag` and `Last-Modified`.
- **Reading:** RSS, Atom and RDF with fast-xml-parser, JSON Feed natively, iCalendar,
  CAP alerts and OPDS by their modules' readers, and pages' h-feed, JSON-LD and h-event
  markup. Workers have no HTML parser, so page markup is read with a small parser in the
  worker; full articles (Readability) are extracted in the page, where `DOMParser` is,
  only when asked for.
- **On arrival:** tracking parameters and pixels are stripped
  ([`security/trackers.js`](../security/trackers.js)), each item's type and story hash
  are worked out, and its key comes from
  [`itemKeyToFetch`](../db/keys.js), which asks the library worker for delete stamps.
  Items go to the library worker a feed at a time, one transaction each.
- **Platforms:** older items, full histories and lengths come from modules' platform
  parts (YouTube, GitHub, Discourse, arXiv...). They run beside the checker in the tab in
  charge, since what they read is a small answer from the relay or the platform's API
  (YouTube's first, v0.4): `fill` adds what the feed leaves out of new items before
  they're written, and `older` gives a page of history at a time to the core's
  older-items runner ([`core/older-items.js`](../core/older-items.js)), which carries on
  after a reload from `Feeds.OlderItemsCursor`. `refresh` (v0.5) fetches again what a
  platform gave before its rules say it's too old to keep (YouTube: 30 days), once a day
  with housekeeping ([`core/platform-refresh.js`](../core/platform-refresh.js)), written
  as the items' puts sent again so one device's refresh serves them all.
- **Downloads** of episodes and other large files run in a download worker that writes
  straight to the private file storage, resuming only the same file (spike 4). Built in
  v0.4 ([`workers/download.js`](../workers/download.js)): the tab in charge's offline
  manager ([`core/offline-manager.js`](../core/offline-manager.js)) queues what to save
  and sends each download's progress to every tab; any tab can ask it to keep, remove or
  retry a copy through the library's requests.

### The service worker

- **Offline:** it keeps the app's own files, so Seymour opens with no connection (0.3.1).
  It keeps the page as `/`, where Cloudflare serves it: Cloudflare answers `/index.html`
  with a redirect, and a browser won't open a page a service worker answers with one
  (v0.17.2). The relay answers a screen's address with the page from `/` too.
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
- **Downloads with the app closed:** Background Fetch, given the file's final address,
  and the finished file moved into the private file storage (spike 4). Not built yet: it
  comes with the Android app's work, and the download worker covers Keep offline while
  Seymour is open.
- **Refreshing with the app closed (0.4.11):** where the browser offers Periodic
  Background Sync (the installed app in Chrome and Edge, mainly on Android), it fetches
  the feeds that are due through the relay and keeps the answers. It can't open the
  library: SQLite's storage mode needs a dedicated worker, which a service worker can't
  start. So it records which items look new against each feed's last-seen ids, can show a
  notice, and the library takes the kept answers in the next time Seymour opens. Phase 3
  confirms this on the phones.
- **No network shortcuts:** it never answers relay or cloud requests from its cache.

### Files on the device

- **The library:** one SQLite file per library in the private file storage.
- **Offline files** (kept offline, the recent-reading cache, downloads): files in
  the private file storage, listed in `OfflineItems` with their real sizes, which the
  Storage screen adds up (spike 4). They're under `offline/`, named by their copy's number
  (docs/data-model.md, "This device only").
- **Fonts** (v0.5): Google Fonts you chose, in the browser's Cache Storage
  (`seymour.fonts`), under addresses of Seymour's own: they belong to no item, so they
  aren't offline copies (docs/security.md, "Fonts and site icons").
- **Secrets** (cloud sign-ins, your own API keys under `ownkey:<service>`, a library's
  unlocked key, a Premium license key): the device's encrypted store, outside the library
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
| `/api/svc/<service>/...` | One route per outside service a module uses, holding Seymour's key, with its own per-device limit (`LIMIT_SERVICE`) and a short cache. The first is `/api/svc/podcastIndex/search` (v0.4), then YouTube's `channel`, `list` and `videos` (v0.4). SponsorBlock's `segments` and DeArrow's `branding` (v0.4) hold no key and share each answer through the cache, under the relay's own limits | Phase 3 and 4, with each module |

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
  answers for the library, the same way the service worker does. Phase 3 confirms it on
  the phones.
- **Its own origin** is added to the relay's allowed origins, so the relay still refuses
  requests from anywhere else.

## The module interface

The core never changes to fit a module. A module adds to the core through a fixed set of
extension points, described by a manifest, and talks to other modules only through the
core.

### What a module is

A folder, `modules/<number>-<name>/` (`modules/3.5-podcasts/`), holding:

- `module.js`: the manifest, small enough that every module's manifest loads with the
  app;
- its parts, each loaded only when first needed: screens, readers, platform readers, a
  settings section, a setup step;
- its catalog entries (words, log entries), its tests, and its spec and acceptance
  checks from Phase 2 (`docs/modules/`).

```js
/** @type {import('../../core/modules.js').Module} */
export default {
  id: '3.5',
  name: 'Podcasts',
  reliesOn: [],                         // other modules it needs, by number
  services: ['applePodcasts', 'podcastIndex'], // relay routes it calls (Services tab)
  premium: false,                       // see "Premium hooks"
  feedTypes: [{ type: 'Podcasts', itemType: 'Episode', priority: 50, detect, feedSettings: () => import('./FeedPlayback.jsx') }],
  itemTypes: [{ type: 'Episode', later: 'items.listenLater', reader: () => import('./Reader.jsx'), player: () => import('./player.js') }],
  settings,                             // its settings with their defaults, in its sections or the core's
  sections: ['podcasts'],               // Settings sections of its own
  search: [{ id: 'podcastIndex', label: () => t('podcasts.search.podcastIndex'), service: 'podcastIndex', run: () => import('./podcast-index.js') }],
  refine: () => import('./refine.js'),  // what it reads from formats the core reads
  queries,                              // named queries, also given to the library worker
  catalog,
};
```

The manifest holds what the core must know at once: detection (it runs as feeds are
found), settings with their defaults, its words and its queries' SQL. Everything with a
screen or a network request is a part, loaded the first time it's needed (Podcasts: a
reader part, a player part, a feed-settings part, two search sources and a refinement,
none of them in the first download). `modules/index.js` registers the manifests for the
page; `modules/queries.js` gives the library worker the queries alone. Setup steps,
widgets and rule fields join the interface with the first module that uses them; the
Video module (3.10, v0.4) brought finders, platforms and the floating player:

```js
  finders: [{ id: 'youtube', recognize, find: () => import('./finder.js') }],             // what Add's box recognizes before searching by name
  platforms: [{ id: 'YouTube', recognize: platformIdOf, part: () => import('./platform.js') }], // Feeds.Platform and its id, from the feed's address
  itemTypes: [{ type: 'Video', reader, thumbnails: true, layout: 'cards', ownImage: true, external: (row) => row.url, lists: () => import('./lists.js') }],
```

v0.5 brought the Connections and Modules screens' parts: a module's outside services, each
with its switch, your own key if it takes one, and its test (loaded when Test is pressed);
its name and a line on what it adds; and `base` for the type every other falls back to,
which can't be switched off (Blogs):

```js
  label: () => t('video.module.name'), about: () => t('video.module.about'),
  connections: [{ id: 'youtube', name, about, paused, setting: 'youtube_data', keyed: true, ownKey: { where: 'https://console.cloud.google.com/…' }, test: () => import('./connection-test.js') }],
```

v0.7's Releases module (5.1) was the first of Phase 5's feed types, and needed three small
additions: a refinement is told the feed's item type and platform (`refine(item, feed,
{ itemType, platform })`), and runs before the checker picks out the new items, since it may
give an item the id it's known by (a release, by its page, so the same release from the
platform's history is the same item); a feed's items carry a version and whether it's a
pre-release (`ParsedItem.version`, `.prerelease`, written to `ItemBodies.Version` and
`Items.IsPrerelease`); and an item type can name its Default download format setting
(`downloadSetting`), whose format the Download dialog offers first. Its search sources
wait for their tab before they're asked (`SearchPlug.lazy`), so words typed for a podcast
never reach GitHub, and one can credit its data under its results (`SearchPlug.credit`). v0.8's
Papers (6.1) added that the feed reader keeps every author when a feed names several
(`ParsedItem.authors`) and RSS 1.0's namespaced elements (journals' PRISM), a refinement
can give an item what only its type has (`ParsedItem.details`, written to
`ItemBodies.Details`), and an item type can name the setting for how much of its summary a
card shows (`snippetSetting`). v0.10's Alerts (4.6) and Status pages (5.5) share an item type,
so a refinement is told the feed's type too (`RefineAbout.feedType`); a type can say its
items carry their own times (`timed`: an alert's start doesn't make it an Event), name the
settings for a severity band on its rows (`bandSetting`) and for listing open items first
(`openFirstSetting`); an item can carry its severity and area (`ParsedItem.severity`,
`.area`), and ask to update one already here (`ParsedItem.refresh`, an incident's new
updates; `.replaces`, an alert's update), which the checker sends as a put sent again,
unread; and a module can do its own work after each round of checks (`Module.afterCheck`:
expired alerts read and put away, notices for severe ones). v0.11's Images (2.3) added a
fifth layout, the gallery, offered on a type's list when its type says (`gallery`), with its
tile size from the type's setting (`gallerySizeSetting`) and the layout itself from another
(`layoutSetting`) until you pick one; and the feed reader keeps every picture an item carries
in Media RSS or as an image enclosure (`ParsedItem.media`, written to `ItemBodies.Media`).
v0.12's Social (2.1) let a type bring a layout of its own, drawn by its module
(`ownLayout`: the timeline), show an item's words itself in the reader (`ownText`: a post,
with its thread) and say what its download holds (`downloadAs`: the thread); let a platform
read a feed's newest items better than its file does (`PlatformPart.latest`: Bluesky's and
Mastodon's reposts and replies), which the checker asks in place of the file, and for a new
feed's first items beside it; and gave posts their conversation and parent
(`ParsedItem.thread`, `.parent`, a Mastodon reply's thread worked out from its parent's),
the post they repost or quote (`.repostOf`), and the core's Sensitive content (0.7.13:
`.sensitive`, blurred until tapped, or not added).
v0.13's Calendars (4.1) had the core keep a calendar file's raw times, zones and repeat
rules for a module to read (`extra.ical`), write an event's zone and rules
(`ParsedItem.timeZone`, `.recurrence`), compare an updated item's start, place and repeats,
and take a platform's newest items as a feed's whole set (`latest`'s `only`: a site's
calendar file for its RSS feed); and gave the library worker a request for a table that
stays on the device (`eventDates`), where the module keeps each date an event happens on.
v0.14's Forums (2.2) had the core read what made a feed (`ParsedFeed.generator`), for
recognizing forum software, and moved the Markdown reader into the core
(`core/markdown.js`), which Software and Forums both use.
v0.15's Entertainment (3.0) and Books (3.1) gave modules screens of their own
(`Module.screens`, loaded the first time they open; the rail's tab shows while the module
is on) and the Entertainment tab's sections (`TitleSectionPlug`: a section's lists' words,
where its titles are found, and its part of a title's page), and put titles in the Trash
and the category and tag pickers. v0.16's Music (3.4) let a platform's feeds have no file
(`PlatformPlug.fileless`: an artist's MusicBrainz page, read only by `latest`, which names
the feed too), for Follow for new releases (3.0.5). v0.17 let a section be the feeds of a
type you follow (`TitleSectionPlug.feedType`: Podcasts, Video), each made a title as the
tab opens, and a source find feeds to follow (`TitleSourcePlug.feeds`: Apple Podcasts).

### What a module can add

| Extension point | What it adds | Used by, for example |
| --- | --- | --- |
| Feed types | A feed type, its item type, its detection rules with their reasons, its icon and color, and its part of a feed's settings | Each of the fourteen feed types; a podcast's own playback |
| Item types | How its items look in lists and the reader (its part beside the core's), its layouts, its wording (Listen later, Download episode), and how its items play in the core's player: options, the address, what plays next, chapters, its own controls in the docked bar. Also: a thumbnail in every layout, the layout its list opens in, where a Ctrl, Cmd or Shift-click goes, and what lists show in place of a title or picture (on screen only, [`core/shown.js`](../core/shown.js)) | Episodes, videos, events, alerts, papers, recipes |
| Readers | A feed format the fetch worker can read, or what it reads from a format the core reads (its namespaced elements, kept for modules on each item) | iCalendar (Calendars), CAP (Alerts), OPDS (Books); an episode's transcript and chapters |
| Link players | Links in an item's text that play in Seymour instead of opening (0.7.25), by the attribute the sanitizer marks them with | YouTube (v0.5) |
| Platforms | Older items, full history, lengths, whole threads from one platform: what a feed's address names (`Feeds.Platform`, `Feeds.PlatformID`), `fill` for new items, `older` a page at a time, `refresh` what it gave before it's too old to keep | YouTube (v0.4); GitHub, GitLab, Forgejo, PyPI (v0.7); Bluesky, Mastodon, whose `latest` reads a feed's newest items in place of its file (v0.12); The Events Calendar, Mobilizon, read through their calendar files (v0.13); Discourse and Lemmy, a forum's whole history (v0.14); arXiv |
| Finders | What Add's box recognizes and turns into feed addresses before searching by name | A YouTube handle, ID or address (v0.4); Mastodon and Bluesky handles (v0.12); webcal links and Meetup groups (v0.13) |
| Players | Its own player, drawn in the core's floating slot over every screen, taking turns with the audio player | YouTube's overlay (v0.4) |
| Search | A "find by name" source in Add a feed or Find a title, a tab each, shown only when the keyed service it needs is ready (`/api/config`) | Apple Podcasts, Podcast Index; GitHub, GitLab, Codeberg, npm, ecosyste.ms (v0.7); Hacker News, Lemmy, Stack Exchange (v0.14); LibriVox in Add, Open Library in Find a title (v0.15); Marginalia, Ticketmaster, TMDB |
| Sections | A sidebar tab or section of its own: screens by the route's name (`screens`), and the Entertainment tab's sections (`titleSections`) | Entertainment's tab and a title's page; Books (v0.15) |
| Settings | Settings with their defaults, in its own section or one the core has | Every feed type; Playback |
| Setup | A step in the guided setup | Storage connectors |
| Widgets | Dashboard widgets and chart measures | Podcasts' listening time |
| Rules | Rule fields and actions | Software's version, Calendars' event date |
| Queries | Named queries for its screens, run by the library worker | Every module with a screen |
| Tables | Its own tables, created by the schema's migrations whether it's on or off | Entertainment's `Titles` |
| Log entries | Catalog entries with their tips and fixes | Every module that can fail |
| Relay routes | A route under `/api/svc/` holding Seymour's key for its service | YouTube, TMDB, Podcast Index |
| Connections | Its outside services on the Connections screen: what each is for, its switch, your own key, its test; the core asks each before a request whether it's on, paused or set up (`core/services.js`) | YouTube, SponsorBlock, DeArrow (v0.5); Apple Podcasts, Podcast Index; GitHub with your own token, GitLab, Forgejo, PyPI (v0.7) |
| Storage | A storage connector: list, read, write and remove the library's files | Google Drive, Dropbox, OneDrive, Box, a folder (13) |

Everything a module adds is registered when the app starts, from the manifests, and
looked up by the core; nothing a module adds can change what the core does for another
module.

### Rules every module follows

- **Built in, never downloaded:** modules are part of Seymour's own code, so the page's
  security rules (no outside code) hold.
- **Through the core only:** a module never imports another module. One that relies on
  another names it in `reliesOn` (Where it's discussed relies on Forums), and the module
  manager says so before either is switched off.
- **Its data in the library:** a module's items, titles and settings live in the tables
  the data model describes, so sync, backup, the Trash and search cover them with no
  work of its own.
- **Loaded when used:** a module's manifest is a few hundred bytes; everything else loads
  the first time it's needed, which keeps the first download under 250 KB however many
  modules there are.
- **Tested on its own:** each module's tests run with only the core and the modules it
  relies on.

### Switching a module off

The module manager (0.13.1) keeps the modules you've switched off in the `modules_off`
setting, which syncs, so a module is off on every device.

- **Off means hidden and quiet:** its sidebar entries, screens, settings, setup step,
  widgets and search sources disappear; feeds of its types aren't checked; its relay
  routes aren't called. The registry (`core/modules.js`) answers only from the modules
  that are on, so everything a module adds goes with it in one place; its words, queries
  and settings' definitions stay, so its data still reads correctly. Its items stay in
  the quick views as plain items (decided in v0.5: taking them out of lists, counts and
  search, the way the Trash's are, needs the running totals to know about modules, and
  waits until a module needs it).
- **Work that has to happen whether a module is on reaches it anyway:** `allModules()` is
  the modules that are on, and `registeredModules()` is every module, on or off. Anything
  that must run with a module off, such as refreshing YouTube data before YouTube's 30
  days are up, walks `registeredModules()`.
- **The base type can't be switched off:** Blogs (`base: true`), since every feed no other
  module claims is a blog.
- **Its data stays** until you delete it. The module manager offers to move it to the
  Trash, and switching the module back on brings everything back as it was.
- **Modules that rely on it are named first,** and switching it off asks whether to
  switch them off too.
- **A remote switch is different:** it pauses an outside service everywhere (0.11.3)
  without switching any module off, and says so where the service is used.

## Premium hooks

Premium isn't decided ([decision 7](decisions/0007-license-and-premium.md)). These hooks are
designed now and built only if it is.

- **A Premium module is flagged in its manifest** (`premium: true`). Only extras that run
  on Seymour's servers can be Premium; reading, sync, privacy and accessibility never are.
  Its switch in the module manager shows Premium and asks for a license key.
- **The license key is a small signed record:** the email address, the plan, when it was
  issued and when it ends, signed with Seymour's private Ed25519 key. The app checks the
  signature with the public key built into it, using the browser's Web Crypto, with no
  request to anyone. It's kept in the device's encrypted store, and travels to other
  devices only inside an encrypted library.
- **The relay enforces it, not the app:** a Premium route checks the key's signature,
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
| Build | Vite with Preact's preset; the service worker built with vite-plugin-pwa (Workbox, injecting Seymour's own service worker) | Fast builds, code splitting by module, and a service worker that keeps spike 4's Background Fetch and media handling |
| Database | SQLite WebAssembly (`@sqlite.org/sqlite-wasm`) | Spike 1 |
| Feed reading | fast-xml-parser; Mozilla Readability for full articles | Works in a worker; Readability is the standard |
| Sanitizer | DOMPurify behind Trusted Types and a strict security policy | Spike 5 |
| Encryption | hash-wasm (Argon2id) and Web Crypto | Spike 2 |
| Charts | Chart.js, loaded with the dashboard | Planned on the Plan tab |
| Tests | `node:test` for the data model, sync, security and relay, as now; Vitest for components; Playwright for the app in real browsers, offline too | The Phase 1 tests keep running unchanged |
| Code quality | Seymour's own rules as tests (`scripts/rules.test.js`): no raw HTML outside `ItemText`, no words outside the catalog, no module importing another, every catalog key used and every used key present | Turns the security and translation rules into checks that need no linter setup |
| Android | Capacitor | One code base |
| Hosting | Cloudflare Workers on the free plan, deployed by Workers Builds | In use since October 22 |

### Layout

```
app/          the page (index.html, main.jsx), screens, components, the catalog, styles
core/         the core's logic: catalog, router, the library client, module registry, settings
workers/      library.js, fetch.js, download.js and the service worker
modules/      one folder per module, by number: 1.1-blogs/, 3.0-entertainment/, 13.5-folder/
db/           the schema, keys, logbook and log catalog (Phase 1)
sync/         the sync spec, merge and simulation (Phase 1)
security/     the sanitizer, trackers, security policy and encrypted store (Phase 1)
design/       the design system's tokens and component CSS, which the app imports as they are
relay/        the Cloudflare Worker, with one file per outside service
scripts/      the build, the token generator and the code-rule tests
android/      the Capacitor project (Phase 4)
docs/         design documents, decisions and module specs
spikes/       Phase 1's spikes, kept as records and served at their original addresses
dist/         the build Cloudflare serves (not committed)
```

Imports use aliases for the folders (`@core/catalog.js`, `@db/keys.js`), set in
`vite.config.js` and `jsconfig.json`.

### Checks on every change

| Check | How | Target |
| --- | --- | --- |
| Tests | `npm test` on every pull request | All pass |
| Types | `tsc --noEmit` over the JavaScript | No errors |
| First download | The build report | 250 KB or less of compressed JavaScript |
| Security rules | Playwright with the real headers | No refusals and no outside requests |
| Accessibility | axe-core in Playwright | No violations |
| Spelling | The spelling test over code, catalog and docs | US English |
| Lists, search, changes | The measurement scripts at 100,000 items | Inside the Requirements' targets |

Pull requests into main and pushes to main run these with GitHub Actions
(`.github/workflows/ci.yml`, since Phase 3 slice 0). To keep inside the plan's included
minutes, a slice's stacked pull requests don't each run them: the whole suite runs on the
developer's side before every push, and once on GitHub on the stack's top branch (run by
hand) before the slice merges; a newer push cancels a run still going, and a change that
touches only Markdown runs nothing. Each release adds Lighthouse and a manual accessibility pass, and Phase 6 the
full device matrix. The code rules are `scripts/rules.test.js`; the budget is checked by
`scripts/build.mjs`; the app's smoke test runs the build in Chromium under the real
headers (`app/app.test.js`).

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
- **Modules plug in through the manifest and the extension points above,** and are
  switched off by the synced `modules_off` setting.
- **Premium, if chosen, is enforced at the relay** with an offline-checkable signed key.

## For Phase 3

- Confirm on the phones that the service worker's and the Android app's closed-app
  refresh hand their answers to the library as designed.
- Measure the first download as modules are added, against the 250 KB budget.
- The core's spec and the spec template are in [`docs/modules/`](modules/); each
  module's spec is written as its build starts, against the extension points above, and
  an extension point is added only by changing this document first.
