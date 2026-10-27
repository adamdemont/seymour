# Phase 1 spikes

Throwaway prototypes that prove the riskiest parts of Seymour work before the real app
is built in Phase 3. Nothing here is production code; findings feed the architecture
document and decision records.

| Spike | Question it answers | Status |
| --- | --- | --- |
| [01-database](01-database/) | Can SQLite with full-text search run fast enough, and keep its data, inside a phone's browser? | All 19 checks pass on Windows and Android (version 3); iPhone checked at the end of Phase 1 |
| [02-sync](02-sync/) | Can one library stay the same on several devices using only the person's own cloud storage? | Proven on real devices with Dropbox, Google Drive and OneDrive, including a 50,000-post library on the Pixel 3a |
| [03-relay](03-relay/) | Can a free relay fetch feeds and pages for everyone, safely, within Cloudflare's limits? | Works on Cloudflare's free plan: all six types, every request under 7 ms, about 260 heavy users a day; unsafe addresses refused |
| [04-media](04-media/) | Can a phone save podcast episodes of 100 MB and more, resume interrupted downloads, and play them with no connection? | Works on Android (Galaxy S21): 160 MB saved in 10 s, resumed safely, saved with the app closed, played and skipped offline; iPhone checked at the end of Phase 1 |
| [05-security](05-security/) | Does every browser stop hostile posts, under the Content Security Policy the app will use, and does the app still work inside it? | All checks pass on Android (Galaxy S21, Pixel 3a), in Edge on Windows, and in automated Chromium tests; iPhone at the end of Phase 1 |
| [06-tabs](06-tabs/) | Can several tabs share one library, with one tab running the database and another taking over when it closes or is frozen? | Yes, on every device tested: Edge (Windows 11), Chrome, Samsung Internet and Edge (Galaxy S21), and Chrome (Pixel 3a). Nothing lost or doubled through hand-overs, closing, and up to 16 minutes with the phone locked and both tabs frozen |
| [07-ui](07-ui/) | Which interface framework works under Seymour's security rules, at what size? | Preact, React and no framework work unchanged; Lit and Svelte each need an exception for their own HTML, and Lit's styling is still refused; Solid can't run. Preact chosen October 27 ([decision 9](../docs/decisions/0009-preact-and-javascript.md)) |

## Running locally

The browser's private file storage needs a secure context, which `localhost` is.

```sh
npm install
npx wrangler dev          # serves the spikes and the relay at http://localhost:8787
npm test                  # unit, scenario and provider-adapter tests, and spike 5 in Chromium
npm run build:spike5      # after changing security/: copies it into spike 5, writes spikes/_headers
npm run simulate -- 200   # randomized multi-device sync runs
npm run measure           # sync sizes and speeds for a 50,000-post library
```

Spike 2 has a testing mode for two tabs acting as two devices, with pretend cloud
storage inside the browser: open `/02-sync/?cloud=local&device=1` and
`/02-sync/?cloud=local&device=2`.

## Spike 1 results on real devices (50,000 posts)

| | Edge, Windows desktop | Chrome, Galaxy S21 | Samsung Internet, Galaxy S21 | Chrome, Pixel 3a |
| --- | --- | --- | --- | --- |
| Checks passed (version 1) | 16 of 16 | 16 of 16 | 16 of 16 | 15 of 16 |
| Import 50,000 posts | 8.9 s | 9.4 s | 9.6 s | 24.5 s |
| Searches | 0.6–4.5 ms | 0.9–8.2 ms | 1.0–6.2 ms | 3.3–16.8 ms |
| Lists of 200 posts | ≤ 33.8 ms, all lists | ≤ 1.3 ms | ≤ 1.4 ms | ≤ 4.4 ms |
| Unread counts by category, recounted | ≤ 33.8 ms | 25.1 ms | 25.2 ms | 98.7 ms |
| Posts per month, recounted | ≤ 33.8 ms | 46.9 ms | 48.2 ms | **134 ms (target 100)** |
| Mark one post read | 9.7 ms | 3.9 ms | 3.4 ms | 13.7 ms |
| Mark 500 posts read | 1.6 ms | 5.6 ms | 5.2 ms | 10.9 ms |
| Mark a whole category read | 15.7 ms | 54.2 ms | 59.4 ms | 108 ms |
| Longest screen freeze | 31.6 ms | 17.7 ms | 19.4 ms | 33.5 ms |
| Space the browser allows | 11.3 GB | 11.1 GB | 67.6 GB | 11.1 GB |
| Space the browser reports as used | Not recorded | 352 MB | 352 MB | 352 MB |

Only the summary of the Edge run was kept, so its list timings show the slowest list.
The iPhone check waits for a borrowed iPhone or a cloud device service at the end of
Phase 1.

### Pixel 3a, versions 2 and 3 (50,000 posts)

| | Version 1 | Version 2: running totals | Version 3: bulk changes in one step |
| --- | --- | --- | --- |
| Unread counts by category | 98.7 ms | 0.8 ms | 0.6 ms |
| Unread counts by feed | — | 2.4 ms | 2.4 ms |
| Posts per month | **134 ms** | 3.7 ms | 0.7 ms |
| Mark one post read | 13.7 ms | 18.4 ms | 4.3 ms |
| Mark 500 posts read | 10.9 ms | 48 ms | 17.6 ms |
| Mark a whole category read | 108 ms | 395 ms | 24.5 ms |
| Mark 20,000 posts unread at once | — | — | 170 ms |
| Searches | 3–17 ms | 3–17 ms | 4–62 ms |
| Longest screen freeze | 33.5 ms | 972 ms | none while the page was showing |
| Checks passed | 15 of 16 | 17 of 18 | **19 of 19** |

Version 2's 972 ms "freeze" was most likely the page being hidden (switching apps or the
screen turning off), when the browser stops drawing. Version 3 records the step behind
each pause and whether the page was hidden; its only pause (941 ms) was while hidden.

## Spike 1 findings

- Storage mode: `opfs-sahpool`, which needs no special server headers.
- Write-ahead journaling with exclusive locking works, and makes single changes about
  3x faster.
- **Post state and post text live in separate tables.** With them combined, marking 500
  posts read took 1.4 s at 10,000 posts; split, it takes 2–21 ms at 50,000.
- An index on unread posts only (`WHERE is_read = 0`) keeps marking posts read cheap.
- Bulk imports drop the per-post triggers, then rebuild the search index and running
  totals once at the end.
- **Bulk changes update the totals in one step (version 3).** Version 2's triggers
  updated the totals post by post, which made marking a category read 3.7 times slower
  on the Pixel (395 ms). Bulk changes now switch the trigger off, adjust each affected
  feed and category once, and switch it back on, in one transaction: 25 ms.
- **Counts come from running totals, not recounts (version 2).** Posts are never
  deleted automatically, so libraries only grow. Recounting unread posts by category
  and posts per month took 99 ms and 134 ms on the Pixel 3a at 50,000 posts and would
  keep growing. Small totals tables kept exact by triggers answer the same questions in
  about 1 ms at any size; the triggers add a few milliseconds to marking posts read.
  Month totals use the device's time zone and are rebuilt once if it changes.
- The screen never froze longer than 34 ms on any device, because all database work
  runs in a worker.
- **The browser's "space used" figure can't be trusted for Seymour's own usage.** For
  the same 137 MB database, Chrome and Samsung Internet on Android reported 352 MB on
  both phones, to within a few bytes, while desktop Chromium matched the real file size
  exactly. Seymour adds up its own files for the storage
  meter and uses the browser only for the space allowed. Spike 4 checks the real file
  sizes on a phone.
- **Only one tab can hold the database at a time.** A second tab fails with "Access
  Handles cannot be created". The pages now wait their turn (Web Locks) and carry on when
  the other tab closes. Spike 6 proves the real app's answer: one tab runs the database
  for every tab, and another takes over when it closes.
- Even the Pixel 3a imports about 2,000 posts a second, but a new device should still
  download a database snapshot rather than replay every change.

## Spike 2: sync through the person's own cloud storage

### How it works

- **Each device writes only its own files**, so two devices never fight over one file.
  A library is a folder with `library.json`, `devices/<device>.json`,
  `logs/<device>-<first>-<last>.seylog` and `snapshots/`.
- **Changes are stamped with hybrid logical clocks**, so devices agree on which change is
  newest even when their clocks are wrong, and a change made after seeing another always
  wins over it.
- **Merge rules:** creating a row sets defaults that never undo a deliberate change, so a
  second device fetching the same post can't mark it unread again. The newest deliberate
  change to a field wins. A delete wipes out older changes. The rules give the same
  result in any order, and applying a change twice does nothing.
- **New devices start from a snapshot**, then read the logs written after it.
- **Self-healing:** if a device falls behind logs that were cleaned up while it was away,
  it reloads from a snapshot that leaves no gaps. It keeps its unsent changes and reads
  its own uploaded ones back. If no such snapshot exists, it flags itself in its device
  file, and the next device to sync writes a fresh one.
- **Files are gzip-compressed**, and optionally encrypted with AES-256-GCM. The library
  key is wrapped by a key derived from the passphrase with Argon2id (64 MiB, 3 passes).
- **Snapshots stream in 1 MiB pieces.** Each piece is encrypted on its own, numbered, and
  the last is marked, so dropped, reordered, added, altered or cut-short pieces are all
  detected. A snapshot never has to fit in memory whole.
- **Sign-in:** OAuth with PKCE. Dropbox swaps tokens directly. Google and Microsoft only
  give lasting sign-ins to apps holding a secret, so their token swaps pass through the
  relay. The relay adds the secret and stores nothing. Files never pass through it.

### Results so far (Node, this machine)

- **Tests:** 20 tests cover the merge rules, recovery, encryption, and each provider
  adapter run against an imitation of its API, plus the folder adapter in Chromium.
- **Randomized runs:** 300 runs of 2–5 devices made 411,569 changes through a cloud
  folder that lists new files late and failed 21,831 requests, some after saving. Clocks
  were up to two hours out, and devices went away past cleanup. Every device matched
  every other device, and matched the result of applying every change in time order.
  That included 81 recoveries from snapshots.
- **A 50,000-post library:**

| | Result |
| --- | --- |
| Log files for 50,000 new posts | 22.5 MB compressed, from 62.6 MB of text |
| A day of reading (500 new posts, 400 read, 10 favorites) | 0.2 MB |
| Marking 20,000 posts read | 0.3 MB |
| Snapshot of the whole library | 22.9 MB; the same encrypted |
| Unlocking with a passphrase (Argon2id) | 0.3 s |
| New device: load the snapshot | 2.8 s |
| New device: replay every log instead | 3.4 s |

A snapshot made from the database file itself would be about the same size (24 MB
without the search index, 43 MB with it). It would load faster, but it would tie the
cloud format to the app's database layout. The streamed snapshot is kept for now; the
phone tests decide.

### Real devices: all three providers (October 22)

A Windows desktop (Edge) and a Galaxy S21 (Chrome) shared one encrypted library through
each provider in turn, on the same work account. Changes made on either device reached
the other every time.

| | Dropbox | Google Drive | OneDrive |
| --- | --- | --- | --- |
| Create the library (desktop), including the passphrase | 4.3 s | 9.9 s | 3.4 s |
| Join it (S21), including unlocking | 5.9 s | 6.9 s | 6.3 s |
| Unlocking with the passphrase (S21) | 1.3 s | 1.7 s | 1.1 s |
| Send a change (S21) | 2.2 s | 3.3 s | 1.6–1.9 s |
| Routine check, nothing new (desktop) | 0.5–0.6 s | 0.2 s | 0.8–1.1 s |

Google Drive's first setup is slowest because each folder is made and looked up
separately. After that it is the quickest to check. The S21 found the Seymour folder the
desktop had made without the person picking it, which confirms the limited Drive
permission (files Seymour made itself) works across devices. The phone timings were
taken before the parallel-fetch change.

### Real devices: OneDrive (October 22)

A Windows desktop (Edge) and a Galaxy S21 (Chrome) shared one encrypted library through
OneDrive on a work Microsoft account.

| | Result |
| --- | --- |
| Create the library and set the passphrase (desktop) | 1.0 s |
| Join it on the S21, including unlocking (1.1 s) | 6.3 s, 8 changes |
| Send 5 new posts / 3 read marks / a rename | 1.4 s / 1.9 s / 1.6 s |
| Routine check every 60 seconds, nothing new | 0.8–1.1 s, 3 requests |
| Sync when the page opens | 2.1–3.8 s, 5–12 requests, one after another |
| Changes made on one device seen on the other | Yes, both ways |

Found and fixed along the way:
- **Reading the account name needs User.Read.** The app-folder permission doesn't cover
  it.
- **Refreshes must ask only for granted scopes.** Microsoft only renews a sign-in for the
  scopes it was given, so each device now sends its own scopes back with a refresh.
- **Empty passphrase message.** Joining an encrypted library with the box empty showed
  Argon2's "Password must be specified".
- **A tab from before the take-turns fix held the database.** The page now explains this.
- **Slow sync when the page opens.** It made its requests one after another. Listings,
  device files and snapshot details are now fetched at once, and log files download a
  few ahead of being applied.

### Real devices: a 50,000-post library on the Pixel 3a (Dropbox, encrypted)

| | Result |
| --- | --- |
| Unlock with the passphrase (Argon2id, 64 MiB) | 0.8 s (PBKDF2 for comparison: 0.24 s) |
| Record 50,000 new posts as sync changes | 24.1 s, about 2,100 a second |
| Upload them | 27.4 s, 29.4 MB |
| Write a snapshot | 16.1 s, 20.7 MB |
| Start the phone fresh from the snapshot | 19.5 s, all 50,000 posts, nothing missing |
| Routine check afterwards | 0.2 s |

No errors and no running out of memory, with encryption on. A new phone joining a large
library is ready in about 20 seconds, which needs a progress bar in the real app but no
other change.

Found: the 60-second sync ran at the same time as the test's own upload, so some files
were uploaded twice. That's harmless, because the file names and contents match, but
it's wasteful. The real app runs one sync at a time through a queue in the database
worker.

### A folder kept in sync by your own app (added October 27)

The page's **A folder on this computer** button uses the browser's File System Access
API (Chrome and Edge on computers) to keep libraries in a folder that the person's own
sync app carries to their other computers: Syncthing, or the desktop apps of Nextcloud,
Box, Dropbox or OneDrive. This is Features 13.5.

- **Where:** a `Seymour` folder inside the chosen one (or the chosen one, if it's already
  called Seymour), with the same library layout as the cloud providers.
- **Why it suits sync apps:** each device writes only its own files, so a sync app never
  sees two devices change one file, and never makes conflict copies. The browser writes
  to a temporary `.crswap` copy and swaps it in when complete, so half a file is never
  uploaded. It does create an empty file first, so empty files count as still arriving.
- **Passed over:** hidden files and the browser's temporary copies, plus older Macs'
  `.<name>.icloud` stubs if someone picks a folder in iCloud Drive.
- **Permission:** the chosen folder is remembered in the browser. After a reload Chrome
  may ask again, which only a tap can allow, so the page shows **Reconnect folder**.
  Chrome 122 and later can be told to allow it on every visit.
- **Tests:** the adapter passes against a stand-in for the browser's folder handles
  (two devices syncing an encrypted library, hidden and empty files, moved-off-disk
  files, permission) and against Chromium's own folder handles. In Chromium, two devices
  also share an encrypted library through the page, with the folder picker stood in
  for, and a reload finds the folder again without asking.
- **iCloud waits for the iPhone and iPad apps.** Apple offers no iCloud Drive access for
  web apps. Its web option, CloudKit JS, works only with an existing CloudKit app made
  in Xcode, and needs the Apple Developer Program ($99 a year).

## Spike 3: the relay

Browsers can't fetch most feeds directly (sites don't allow it), so the app asks
Seymour's relay, a Cloudflare Worker, to fetch them. The relay keeps nothing.

### Limits that shape it (Cloudflare's free plan)

Seymour has no running costs ([decision 1](../docs/decisions/0001-no-running-costs.md)),
so the relay must fit the free plan:

- 100,000 relay requests a day for everyone, reset at midnight UTC
- 10 ms of computing per request (occasional overruns are allowed; consistent ones
  are stopped)
- 50 outside requests per relay request

### What computing time costs (measured on Cloudflare, October 22)

| Relay request | CPU time |
| --- | --- |
| One feed on its own, any size (2 MB here), passed through untouched | about 1–2 ms |
| Batch of 10 unchanged feeds | about 7 ms |
| Batch of 30 unchanged feeds | about 13 ms |
| Batch of 10 changed feeds, 1.1 MB read | about 12.7 ms |

So a batch costs about 1 ms, plus 0.3 to 0.65 ms per feed (more when each feed is on a
different site, since each needs its own connection), plus about 5 ms per megabyte the
relay reads. Reading feeds piece by piece cost about 40 ms per megabyte; Cloudflare's
one-step read (`readAtLeast`) brought that down to about 5.

### How the app and relay keep within it

- **Straight from the site when possible.** Feeds whose sites allow web pages to read
  them don't use the relay at all. The app remembers which ones they are.
- **Batches for routine checks, sized to the limit.** A batch holds at most 12 feeds and
  reads at most 512 KB (256 KB per feed). The app packs each batch by its expected cost,
  under 8 ms, from each feed's last size and whether it last said "unchanged".
- **Large feeds on their own.** The single route passes the site's compression straight
  through without reading it, so a 10 MB podcast feed costs no more than a tiny one. A
  large feed that answers "unchanged" goes back into batches; when it changes, the relay
  hands it back unread and the app fetches it on its own.
- **Nothing is compressed by the relay.** Compressing costs far more computing time than
  the free plan allows, so batch answers aren't labeled as text.

### How it works

- `GET /api/fetch?url=` fetches one address and passes it through untouched, with the
  site's compression. It's used for pages, large feeds and large files such as podcast
  episodes, and Range requests work.
- `POST /api/fetch-batch` checks up to 12 small feeds in one request, six at a time.
  Each feed is read in one step and sent as soon as it's ready. A feed over 256 KB comes
  back marked "large". Once the batch has read 512 KB, any further changed feed comes
  back marked "full", unread. The app sends each feed's last size, so known-large feeds
  are handed back without being read.
- **Conditional requests:** the app sends back each feed's ETag and Last-Modified, so
  an unchanged feed is a tiny "304 Not Modified".
- **Safety:** only http and https on ports 80, 443, 8080 and 8443 are fetched. Private,
  local and reserved addresses are refused, in every form (decimal, hex, IPv6, mapped),
  and so are local names and addresses with passwords. Redirects are followed by hand,
  at most 10, and each one is checked again. Sites have 20 seconds to answer.
- **Privacy:** sites see Cloudflare and a plain "Seymour" user agent: no cookies, no
  IP address, no referrer. Feeds fetched straight from a site do show it the person's
  network address, as any installed reader does.
- **App-only:** the relay only answers Seymour's own pages, judged by Origin and
  Sec-Fetch-Site. Each device has a limit of 120 requests a minute, and each network
  address 600. The counters last a minute and keep nothing else.

### Tests

32 pass, covering addresses in every form, redirects to private addresses, loops,
long chains of analytics redirects,
Range requests, compression passed through, batches and their size limits, the one-step
read, the outside-request budget, app-only access and limits.

### Real network (October 22, Windows desktop)

**Free-plan check:** 25 real feeds of all six types, checked three times, ten seconds
apart.

| | First check | Second | Third |
| --- | --- | --- | --- |
| Feeds fetched (of 25) | 24 | 24 | 24 |
| Straight from the site | 4 | 4 | 4 |
| Relay requests | 10 (5 batches) | 7 (3 batches) | 4 (3 batches) |
| Unchanged | — | 18 | 18 |
| Over the network from the relay | 3.5 MB | 1.2 MB | 1.2 MB |
| Time | 3.9 s | 4.9 s | 2.6 s |

- **Computing time:** every request under 7 ms; the typical one about 2 ms.
- **Feed type detected correctly:** 24 of 24. Hacker News refuses Cloudflare (419).
- **Capacity:** the third check used 0.16 relay requests per feed. Someone with 200
  feeds checked hourly for 12 hours a day would use about 384 requests, so the free
  plan covers about 260 such people a day. Most people have fewer feeds and use the app
  less; checking rarely-updated feeds less often (Phase 3) stretches it further.
- **Safety:** 18 of 18 unsafe addresses were turned away. Two public names that point at
  127.0.0.1 were blocked by Cloudflare itself (status 530).
- **Limits:** of 130 rapid requests, 101 were answered and 29 turned away.
- **Feed discovery:** theverge.com led to its feed, which was detected as a blog.

### Findings

- **Computing time per request is the constraint, and it's now met.** The first design
  (one batch of 25 feeds, compressed on the way out) peaked at about 1 second. Passing
  single feeds through untouched, reading batches in one step, and sizing batches from
  the measured cost brought every request under 7 ms.
- **Fetching straight from the site works for some feeds.** 4 of 25 allowed it,
  including the two largest podcast feeds (6.3 MB and 2.1 MB), so 8.4 MB never touched
  the relay.
- **Cloudflare's shared cache helps feeds that never say "unchanged".** On the third
  check, YouTube, Reddit, Discourse and the calendars came from Cloudflare's cache: a
  popular feed is fetched from its site once every five minutes, whoever asks.
- **Some sites never say a feed is unchanged.** YouTube, Reddit, Lemmy, Discourse and
  Google Calendar send no usable ETag or Last-Modified; NPR and Daring Fireball send
  them but answer 200 anyway. The app checks these less often, adapting to how often
  each one actually changes.
- **Comparing whole feeds can't tell if some changed.** YouTube includes live view
  counts, and Reddit and Google Calendar include the time they were generated, so every
  copy differs. The app compares post by post.
- **The first check of many new feeds costs more relay requests** (10 for 25 feeds,
  against 4 later), because the relay can't know sizes yet. When someone subscribes, the
  app fetches each feed once on its own and learns its size, so this happens only when
  importing many feeds at once.
- **Some sites refuse Cloudflare's network.** Hacker News answers 419. hnrss.org carries
  the same posts. The Android app doesn't need the relay for feeds at all.
- **Workers Paid isn't planned** ([decision 1](../docs/decisions/0001-no-running-costs.md)).
  Web users who outgrow the shared free allowance can deploy their own relay, with their
  own free allowance, or use the Android app.
- **Outside APIs (YouTube, Podcast Index, ticket and event services)** use the same
  route with Seymour's keys added and per-device limits. The open questions there are
  quotas and approvals, not the relay, so they move to the Phase 1 API-access task.

## Spike 4: offline media

Can a phone save podcast episodes of 100 MB and more, resume interrupted downloads, and
play them with no connection? **Yes, on Android.** Tested on a Galaxy S21 (Chrome 155)
in two rounds, October 22 and 23. The iPhone check comes at the end of Phase 1.

### How it works

- **Finding episodes:** a big episode (100 MB or more) and a small one from five real
  podcasts. A 2-byte request checks whether each podcast's server lets web pages
  download from it (CORS and Range), and whether the relay can reach it.
- **Three ways to save:**
  1. **With progress:** a worker downloads into the browser's private file storage
     (OPFS), resuming with Range requests. Before resuming, it checks that the server
     still has the same file (its size, and its date when the server gives one), and
     starts over if not.
  2. **Without the relay:** the browser downloads a file it isn't allowed to read into
     its cache. There's no progress and no resuming.
  3. **With the app closed:** Chrome's Background Fetch, with progress in a
     notification; the service worker moves the finished file into OPFS.
- **Playing:** from OPFS, or from the cache through the service worker, which also
  keeps the page working with no connection.
- **Keeping it:** the page asks the browser not to clear its storage when space runs
  low.

### Results (Galaxy S21, Chrome 155)

| Check | Result |
| --- | --- |
| Podcast servers that allow direct downloads | 5 of 5 |
| Big episode with progress, cut off at 30% and resumed | The Vergecast, 160.1 MB in 10.4 s (123 Mbit/s); resumed with one request; no gap or repeat at the join |
| Small episode without the relay | Planet Money, 32.1 MB in 0.8 s, but storage grew by 45.7 MB |
| Small episode with the app closed | Saved in about 2 s (round 2); failed in round 1, see below |
| Playback start | 16–77 ms, online and offline |
| Skipping to the middle and to 1 minute before the end | Every skip landed within 1 s of its target, in about 0.3 s, for all three ways of saving, online and offline |
| Page opening with no connection | Works |
| Keeping storage | Granted in round 2, once the site had a web app manifest; refused in round 1 |
| Space allowed | About 10.7 GB |

### Findings

- **Download straight from the podcast's server.** All five allow it, so episodes never
  need the relay or count against its free allowance. The relay stays as the fallback;
  its redirect limit went from 5 to 10, because The Vergecast's episode passes through
  more than 5 analytics services on the way to the file.
- **Save with progress, into the app's own files.** It's fast, exact and resumable,
  and shows progress. Saving without the relay costs extra space, because Chrome pads
  files it can't read: 34.8 MB for 32.0, 40.4 for 32.3, and 45.7 for 32.1, so 9% to
  42% more. It also can't resume or show progress, so it's a last resort only.
- **Podcasts insert ads per download.** Planet Money's episode came back at four
  different sizes across four downloads (31.97 to 32.29 MB), and The Vergecast's at
  two (159.4 and 160.1 MB). Both ran 3 to 6 minutes longer than their feeds said. So:
  - Sizes and lengths come from the saved file, not the feed. The Vergecast's feed said
    101 MB for a 160 MB file.
  - Resuming goes to the final address after the redirects, which is the actual file,
    and checks it's the same file first. Megaphone (The Vergecast's host) gives no file
    date, so only the size can be compared there.
- **Downloads with the app closed need the final address.** Round 1's went through four
  tracking redirects and failed with "fetch-error". Round 2's went straight to the final
  address and saved in 2 seconds. The app finds the final address first, with a 2-byte
  request, and gives that to Background Fetch.
- **Ask to keep storage.** Chrome granted it once the site had a web app manifest.
  Without it, Android may clear saved episodes when the phone runs low on space.
- **The browser's storage figures can't be trusted for the Storage screen.** After files
  were deleted, Chrome reported 4.3 GB of files that didn't exist, and later left out a
  160 MB episode. The Storage screen adds up the app's own file sizes, which are exact,
  and uses the browser's figure only for free space.

## Spike 5: hostile posts

Posts built to break in, rendered under the Content Security Policy the app will use.
The design is in [docs/security.md](../docs/security.md).

### Results on real devices (October 23)

| | Chrome 155, Galaxy S21 | Chrome 155, Pixel 3a | Edge 155, Windows desktop |
| --- | --- | --- | --- |
| Hostile posts (54) | None got through, none ran | None got through, none ran | None got through, none ran |
| Outside requests from the posts | None | None | None |
| Formatting kept | Everything | Everything | Everything |
| Policy: inline scripts, eval, outside styles and frames | All refused | All refused | All refused |
| Trusted Types | Enforced | Enforced | Enforced |
| SQLite under the policy | Ready in 145 ms | Ready in 323 ms | Ready in 100 ms |
| Encrypted store: all five checks | Pass (23 ms) | Pass (67 ms) | Pass (34 ms) |
| Cleaning a 19 KB article | 23 ms | 69 ms | 16 ms |
| Cleaning a 56 KB article | 72 ms | 192 ms | 48 ms |
| YouTube player, controlled by messages | Answered; played, skipped, paused | Answered; played, skipped, paused | Answered; played, skipped, paused |
| Scripts added on the way | Cloudflare's analytics (refused); none on a second run with version 2 | Cloudflare's analytics (refused) | None (version 2, with `no-transform`) |

Both phone reports said "1 outside request from hostile posts". It wasn't the posts: it was
Cloudflare's Web Analytics, which was adding its script to every page of
seymourfeeds.com. The policy refused it on this page, but the older spikes have no
policy, so it ran there. Version 2 of the spike reports scripts added on the way
separately, and every page now tells Cloudflare not to change it
(`Cache-Control: no-transform`), which stops the script being added at all. Edge's run,
on version 2, found no added scripts and passed every check.

### Findings

- **The sanitizer, Trusted Types and the policy work the same on Android and Windows**
  as in the automated Chromium tests.
- **Controlling YouTube's player with messages works,** so no YouTube script is needed
  in the page.
- **Cleaning is fast enough for opening a post,** at 69 ms for a typical article on the
  Pixel 3a. A long one takes 192 ms there, so the reader cleans the next post while you
  read the current one.
- **A Cloudflare setting had turned on analytics** without anything in the repository
  changing. The policy caught it; `no-transform` now stops it for every page; and spike
  5 will show if anything like it happens again.

## Spike 6: tabs sharing one library

Only one tab at a time can hold the database's files (spike 1). Can every open tab still
use the library, and can another tab carry on when the one holding it closes, goes into
the background or is frozen, without losing or doubling a change?

### How it works

- **One tab is in charge:** the one holding the Web Lock `seymour-spike6-library`. It
  runs the database worker; every other tab sends it requests on a BroadcastChannel,
  addressed by tab, and gets the answers back the same way. Every tab queues for the
  lock, so when the tab in charge closes, the browser hands it to the next one, which
  opens the database. No tab opens the files without the lock.
- **Nothing is lost:** a tab keeps each request until it's answered. The tab in charge
  acknowledges a request as soon as it arrives, so the sender knows it's alive even when
  the database is busy. Requests go again to each new tab in charge, and again after 2
  seconds without an acknowledgement.
- **Nothing is doubled:** each write carries a request id, recorded in the same
  transaction as the change, so a write sent twice (to the old tab in charge and again
  to the new one) applies once.
- **Every tab stays current:** after each write, the tab in charge tells every tab what
  changed.
- **Hand-over:** when a hidden tab is in charge and another tab is shown, the shown tab
  asks for the library. The tab in charge finishes what it has, closes the database and
  says so; the new tab takes the lock from it (`steal`) and opens the database. If the
  tab in charge doesn't answer in 4 seconds, the new tab takes the lock anyway.
- **Frozen tabs:** Chrome freezes background tabs (on Android after about five minutes),
  and a frozen tab's worker would keep the files, so no other tab could open them. Just
  before freezing, the browser tells the page (the `freeze` event); the tab in charge
  then ends its worker, which lets go of the files, and gives up the lock.

### Results in Chromium (automated tests, this machine)

| | Result |
| --- | --- |
| Unread list, search, counts and marking a post read, through another tab | 1–7 ms each; the database itself takes 1–5 ms of that |
| A change made in one tab heard in another | 4–7 ms |
| Four hand-overs in 15 seconds under about 240 writes a second | Every write applied exactly once (about 2,900 counted writes); unread counts match a recount; longest wait 200–300 ms |
| The tab in charge closed during a stream of writes | Another took over in 170–490 ms; every write applied once |
| The tab in charge frozen (the `freeze` event) | Another took over in 230–320 ms; every write applied once |
| The tab in charge stuck, still holding the files (frozen with no warning) | Nothing could open the database ("Access Handles cannot be created") until it came back; writes waited up to 8.8 s, then every one applied once |

Headless Chromium doesn't freeze pages, so the frozen and stuck cases are driven
directly: the `freeze` event is sent to the page, and "stuck" stops the tab answering
while its worker keeps the files.

### Findings

- **The design works on every device tested:** Edge on Windows 11; Chrome, Samsung
  Internet and Edge on the Galaxy S21; and Chrome on the Pixel 3a. All 21 checks passed
  on each, with no lost or doubled change and no moment with two tabs in charge,
  across hand-overs, closing, and up to 16 minutes with the phone locked.
- **Phones freeze every background tab, and it's fine.** With the screen locked, all
  three Android browsers froze both tabs, the one in charge letting go of the library
  first each time. On unlocking, the library answered in 32 to 220 ms. Edge on Windows
  froze nothing in ten minutes.
- **Slowest device, still far inside the targets:** on the Pixel 3a, lists, search and
  changes took 2.4 to 18.7 ms (targets 50 to 300 ms), and the library was unavailable
  for 0.47 to 0.67 s each time it changed tabs (target 2 s).
- **Every timing is measured within one tab.** Each tab's clock starts when the tab
  opens, so times from two tabs aren't compared.
- **The lock can reach the next tab before the old tab's last message does,** so a tab
  taking over learns why from that message when it arrives, not before.
- **A take-over cut short by another left a tab stuck (fixed October 27).** When two
  tabs took the library one after the other, as when several visible tabs give up on a
  stuck one at once, the first could stay "taking over" for good, its requests never
  sent. It showed up as an occasional hang in the stuck-tab test. Such a tab now goes
  back to working through the tab in charge and sends what it was holding; a test cuts
  a take-over short on purpose.
- **A frozen tab that gets no warning would block the library until it comes back,**
  since its worker keeps the files. Every freeze on the devices came with the warning
  (the `freeze` event), which the design uses; the stuck-tab test covers the case
  without one.
- **The tab being used now takes the library back** when a hidden tab takes charge on
  its own, as one did on waking in Samsung Internet (changed October 27, with a test).

### The test page

The page walks through six steps from one main tab: open a helper tab, speed (with this
tab in charge, then through the helper), hand-overs, leaving Seymour in the background
for six minutes, closing the tab in charge, and copying the results. The main tab opens
the helper and later closes it, puts it in charge when a step needs that, and collects
every result, so one copy holds everything. Results are kept for the tab
(sessionStorage), so a reload, or a phone reloading a tab it discarded in the
background, loses nothing. An automated test presses the six steps in order in
Chromium.

### Edge on Windows 11 (October 27): all 21 checks pass

| | Result |
| --- | --- |
| Unread list, search, counts, marking an item read: this tab in charge | 0.3–4.5 ms (search 4.5 ms) |
| The same through the other tab | 0.7–5.1 ms; the cost of going through another tab is about 1 ms |
| A change heard by the other tab | 0.8–1.1 ms |
| Four hand-overs in 15 seconds under a stream of changes | 18,229 of 18,229 arrived exactly once; counts match; library unavailable 231–288 ms each time; longest wait 303 ms |
| Away from Seymour for 9 min 48 s, the tab in charge in the background | Edge froze neither tab. Back on the main tab, the library answered in 133 ms (the background tab answered); this tab then took charge, unavailable 508 ms. 6,428 changes after, all once |
| The tab in charge closed during a stream of changes | Library unavailable 292 ms; 23,588 of 23,588 arrived once; longest wait 1.0 s |

The tab letting go of the library took 16–34 ms each time. The longest wait, 1.0 s,
came from changes sent to the closing tab as it shut, sent again once the main tab
took charge. Edge on a computer didn't freeze a background tab within ten minutes, so
the freezing path is for the phones to show.

### Chrome on the Galaxy S21 (October 27): all 21 checks pass

| | Result |
| --- | --- |
| Unread list, search, counts, marking an item read: this tab in charge | 0.5–6.1 ms (search 6.1 ms) |
| The same through the other tab | 1.1–9.6 ms |
| A change heard by the other tab | 0.6–1.4 ms |
| Four hand-overs in 15 seconds under a stream of changes | 15,103 of 15,103 arrived exactly once; counts match; library unavailable 314–357 ms each time; longest wait 380 ms |
| Phone locked for 10 min 31 s, the helper tab in charge | Chrome froze both tabs. On unlocking, the library answered in 38 ms, and 7,697 changes after all arrived once |
| The tab in charge closed during a stream of changes | Library unavailable 334 ms; 29,007 of 29,007 arrived once; longest wait 352 ms |

The first real freeze, and the design held. About 26 seconds after the screen locked,
Chrome froze the helper tab in charge; it let go of the library first, as designed. The
main tab got the library but was frozen itself while opening it, and let go too, so no
frozen tab kept the files. On unlocking, the helper woke and took charge, then the main
tab took over 0.7 s later; nothing waited, since the first answer came in 38 ms.

The report mislabeled two things, fixed for the next runs: a tab taking charge on
waking was called "first tab", with ten minutes "unavailable" that was really the
phone asleep; and the main tab's take-over on being shown was called "asked to by a
step".

### Samsung Internet on the Galaxy S21 (October 27): all 21 checks pass

| | Result |
| --- | --- |
| Unread list, search, counts, marking an item read: this tab in charge | 0.9–8.2 ms (search 8.2 ms) |
| The same through the other tab | 1.3–9.9 ms |
| A change heard by the other tab | 0.9–2.4 ms |
| Four hand-overs in 15 seconds under a stream of changes | 16,787 of 16,787 arrived exactly once; counts match; library unavailable 276–350 ms each time; longest wait 349 ms |
| Phone locked for 15 min 46 s, the helper tab in charge | Samsung Internet froze both tabs. On unlocking, the library answered in 220 ms, and 3,584 changes after all arrived once |
| The tab in charge closed during a stream of changes | Library unavailable 299 ms; 29,992 of 29,992 arrived once; longest wait 320 ms |

Samsung Internet (version 30, on Chromium 143) behaved like Chrome, with one
difference: on unlocking, the hidden helper tab woke and took charge (opening the
library took 763 ms), and the tab being used carried on working through it rather than
taking over. Nothing was lost, but the design wants the tab in use in charge, since a
hidden one can be frozen again at any moment. Fixed: when a hidden tab takes charge on
its own, a visible tab now asks for the library at once; a test covers it.

### Edge on the Galaxy S21 (October 27): all 21 checks pass

| | Result |
| --- | --- |
| Unread list, search, counts, marking an item read: this tab in charge | 0.4–7.4 ms (search 7.4 ms) |
| The same through the other tab | 1.1–8.1 ms |
| Four hand-overs in 15 seconds under a stream of changes | 16,621 of 16,621 arrived exactly once; counts match; library unavailable 299–339 ms each time; longest wait 358 ms |
| Phone locked for 7 min 30 s, the helper tab in charge | Edge froze both tabs. On unlocking, the library answered in 32 ms; the helper woke and took charge, and the tab being used took over 0.55 s later. 7,088 changes after, all once |
| The tab in charge closed during a stream of changes | Library unavailable 292 ms; 22,937 of 22,937 arrived once |

Edge on Android behaved like Chrome on Android.

### Chrome on the Pixel 3a (October 27): all 21 checks pass

| | Result |
| --- | --- |
| Unread list, search, counts, marking an item read: this tab in charge | 2.4–17.5 ms (search 17.5 ms) |
| The same through the other tab | 4.2–18.7 ms |
| Four hand-overs in 15 seconds under a stream of changes | 2,638 of 2,638 arrived exactly once; counts match; library unavailable 470–670 ms each time; longest wait 734 ms |
| Phone locked for 6 min 49 s, the helper tab in charge | Chrome froze both tabs. On unlocking, the library answered in 140 ms; the helper woke and took charge, and the tab being used took over 0.74 s later. 2,568 changes after, all once |
| The tab in charge closed during a stream of changes | Library unavailable 466 ms; 11,038 of 11,038 arrived once; longest wait 501 ms |

The Pixel 3a sends about a sixth as many changes a second as the S21 under the same
test, and its library takes 0.4 to 0.6 s to open where the S21's takes 0.3 s.

## Spike 7: interface frameworks under Seymour's security rules

Seymour's pages refuse any script, style or HTML that isn't Seymour's own (spike 5): HTML
can only be written through the sanitizer's Trusted Types policy, and style attributes in
markup are refused. Which interface framework works inside those rules, and what does
each add to the 250 KB first download?

### How it works

The same small app is written once per framework (`src/`): 2,000 rows from a list, a
filter box, a button that marks everything read, a toggle on each row, a color on each
row, and an item's text written through the sanitizer's policy. `build.mjs` bundles each
one, minified, and records its compressed size. `compare.mjs` serves each with the app's
real security headers ([`security/csp.js`](../security/csp.js)), opens it in Chromium,
uses it the way a person would, and records whether it worked, what the browser refused,
and how long it took. `ALLOW=1` also lets Lit and Svelte create their own HTML policy, to
see whether that's the only thing in their way. It isn't part of `npm test`; to run it:

```sh
cd spikes/07-ui && npm install && npm run compare
```

### Results (Chromium, this machine, October 27)

| | Compressed size | Under Seymour's rules | With its own HTML policy allowed | Show 2,000 rows | Mark all read |
| --- | --- | --- | --- | --- | --- |
| No framework | 0.8 KB | Works | | 20–29 ms | 219–235 ms |
| Preact 11.1 | 6.2 KB | Works | | 25–42 ms | 117–139 ms |
| React 19.3 | 68.1 KB | Works | | 32–41 ms | 121–136 ms |
| Lit 3.3 | 7.5 KB | Refused: creates its own HTML policy (`lit-html`) | Runs, but the browser refuses all 2,000 of its style attributes | | 105–139 ms |
| Svelte 5.57 | 22.2 KB | Refused: creates its own HTML policy (`svelte-trusted-html`) | Works | 65–84 ms | 157–177 ms |
| Solid 1.9 | 6.5 KB | Refused: writes HTML without Trusted Types, so it can't start | | | |

Times vary from run to run; two runs are shown as a range.

### Findings

- **Preact works under the rules exactly as they are,** at 6 KB. Like React, it builds the
  page element by element, so the only way to put raw HTML in is through Seymour's
  sanitizer policy: the security design holds with no exceptions.
- **React works too, at 68 KB,** more than a quarter of the first-download budget, for the
  same model as Preact.
- **Lit and Svelte write their templates as HTML,** through a Trusted Types policy of their
  own. Allowing it would give every template, and their raw-HTML features, a way around
  the sanitizer. Lit also writes style attributes, which the rules refuse.
- **Solid can't run at all:** it writes HTML with no Trusted Types support.
- **No framework is the smallest,** but every screen would have to update itself by hand;
  redrawing the whole list took the longest here.
- **Speed doesn't decide it:** Preact, React, Svelte and no framework all drew 2,000 rows
  in under 100 ms, the target the earlier spikes set for a list, and Phase 3 draws only
  the rows on screen anyway.

