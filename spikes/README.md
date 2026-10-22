# Phase 1 spikes

Throwaway prototypes that prove the riskiest parts of Seymour work before the real app
is built in Phase 3. Nothing here is production code; findings feed the architecture
document and decision records.

| Spike | Question it answers | Status |
| --- | --- | --- |
| [01-database](01-database/) | Can SQLite with full-text search run fast enough, and keep its data, inside a phone's browser? | All 19 checks pass on Windows and Android (version 3); iPhone checked at the end of Phase 1 |
| [02-sync](02-sync/) | Can one library stay the same on several devices using only the person's own cloud storage? | Proven on real devices with Dropbox, Google Drive and OneDrive, including a 50,000-post library on the Pixel 3a |
| [03-relay](03-relay/) | Can a free relay fetch feeds and pages for everyone, safely, within Cloudflare's limits? | Safe and works for all six types; reworked to fit Cloudflare's free plan (being measured) |

## Running locally

The browser's private file storage needs a secure context, which `localhost` is.

```sh
npm install
npx wrangler dev          # serves the spikes and the relay at http://localhost:8787
npm test                  # unit, scenario and provider-adapter tests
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
  the other tab closes. The real app needs a proper hand-over: one tab runs the database,
  and another tab offers "Use Seymour here".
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

- **Tests:** 16 tests cover the merge rules, recovery, encryption, and each provider
  adapter run against an imitation of its API.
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

## Spike 3: the relay

Browsers can't fetch most feeds directly (sites don't allow it), so the app asks
Seymour's relay, a Cloudflare Worker, to fetch them. The relay keeps nothing.

### Limits that shape it (Cloudflare's free plan)

Seymour has no running costs ([decision 1](../docs/decisions/0001-no-running-costs.md)),
so the relay must fit the free plan:

- 100,000 relay requests a day for everyone, reset at midnight UTC
- 10 ms of computing per request
- 50 outside requests per relay request

How the app and relay keep within it:

- **Straight from the site when possible.** Feeds whose sites allow web pages to read
  them don't use the relay at all.
- **Batches for routine checks.** One feed per request wouldn't scale: someone with 400
  feeds checked hourly would use 9,600 requests a day, so the free plan would cover
  about ten such people. A batch carries up to 30 feeds, so 400 feeds take 14 requests.
- **Batches carry only small feeds.** Reading a feed costs computing time, so each feed
  in a batch can be up to 1 MB and the whole batch about 2 MB. Larger feeds come back
  marked "large", and the app fetches them on their own from then on.
- **Single fetches never read the feed.** The site's compression passes straight through
  to the device, which Cloudflare does without decompressing it. A 10 MB podcast feed
  costs the same computing time as a tiny one.
- **Nothing is compressed by the relay.** Compressing costs far more computing time than
  the free plan allows (see Findings), so batch answers aren't labelled as text.

### How it works

- `GET /api/fetch?url=` fetches one address and passes it through untouched, with the
  site's compression. It's used for pages, large feeds and large files such as podcast
  episodes, and Range requests work.
- `POST /api/fetch-batch` checks up to 30 small feeds in one request, six at a time.
  Each feed's result is sent as soon as it's ready. A feed over 1 MB comes back marked
  "large". Once the batch has carried 2 MB, any further changed feed comes back marked
  "full", unread, for the app to fetch on its own.
- **Conditional requests:** the app sends back each feed's ETag and Last-Modified, so
  an unchanged feed is a tiny "304 Not Modified".
- **Safety:** only http and https on ports 80, 443, 8080 and 8443 are fetched. Private,
  local and reserved addresses are refused, in every form (decimal, hex, IPv6, mapped),
  and so are local names and addresses with passwords. Redirects are followed by hand,
  at most 5, and each one is checked again. There's a 20-second limit and a 10 MB limit
  for feeds and pages.
- **Privacy:** sites see Cloudflare and a plain "Seymour" user agent: no cookies, no
  IP address, no referrer.
- **App-only:** the relay only answers Seymour's own pages, judged by Origin and
  Sec-Fetch-Site. Each device has a limit of 120 requests a minute, and each network
  address 600. The counters last a minute and keep nothing else.

### Local results (wrangler dev; this machine can only reach GitHub and PyPI)

- **4 software feeds:** fetched in one batch and all detected as Software, then
  checked again with all 4 "unchanged", 0 bytes.
- **Safety:** 18 of 18 unsafe addresses were turned away.
- **Limits:** 130 rapid requests: 99 answered, 31 refused (the local limiter is
  approximate, as Cloudflare's is).
- **Tests:** 26 pass, covering addresses in every form, redirects to private
  addresses, loops, size limits, Range requests, batches, the outside-request budget,
  app-only access and limits.

### Real network (October 22, Windows desktop)

| | First check | Checked again |
| --- | --- | --- |
| Feeds fetched (of 25, in one relay request) | 24 (Hacker News refuses Cloudflare: 419) | 24 |
| Feed type detected correctly | 24 of 24 | — |
| Unchanged ("304", almost free) | — | 12 |
| Feed text | 22.6 MB | 5.2 MB |
| Over the network, compressed | 3.6 MB | 0.8 MB |
| Time | 3.9 s | 3.4 s |

- **Safety:** 18 of 18 unsafe addresses were turned away. Two public names that point at
  127.0.0.1 were blocked by Cloudflare itself (status 530).
- **Limits:** of 130 rapid requests, 101 were answered and 29 turned away.
- **Feed discovery:** theverge.com led to its feed, which was detected as a blog.
- **Shared cache:** Cloudflare's cache works on workers.dev. Repeat fetches within five
  minutes show REVALIDATED and EXPIRED, so a popular feed is fetched once for everyone.

### Findings

- **Computing time is the constraint.** A batch carrying 23 MB of feeds, compressed on
  the way to the device, used up to about a second of computing time, against the free
  plan's 10 ms. Cloudflare allows occasional overruns but stops a Worker that runs over
  consistently. Streaming without copying made no measurable difference, so the cost is
  in decompressing and recompressing, not in the relay's own code.
  - **Fix:** single fetches pass the site's compression straight through (Cloudflare
    documents that this skips decompressing). Batches carry only small feeds and aren't
    recompressed.
  - The free-plan check on the spike page measures the result.
- **Workers Paid isn't planned.** Seymour has no running costs
  ([decision 1](../docs/decisions/0001-no-running-costs.md)). For the record:
  - Workers Paid costs $5 a month and includes 10 million requests and 30 million
    computing-milliseconds.
  - Someone with 400 feeds checked hourly would use about 10,000 requests and 250,000
    computing-ms a month, so the base plan would cover roughly 100 such people.
  - The Android app needs no relay. Web users who outgrow the shared free allowance can
    deploy their own relay, with their own free allowance.
- **Some sites never say a feed is unchanged.** YouTube, Reddit, Lemmy, Discourse and
  Google Calendar send no ETag or Last-Modified. NPR, Daring Fireball and Lex Fridman
  send them but answer 200 anyway. The app checks these less often, adapting to how
  often each one actually changes, and skips re-reading any feed whose content hash
  hasn't changed.
- **Large feeds go one at a time.** Podcast feeds run to 2–10 MB, since they list every
  episode. The app checks them through the streamed single-fetch route (no batching).
  Feeds over 1 MB are therefore kept out of batches.
- **Some sites refuse Cloudflare's network.** Hacker News answers 419. hnrss.org carries
  the same posts. The Android app doesn't need the relay for feeds at all.
- **Outside APIs (YouTube, Podcast Index, ticket and event services)** use the same
  route with Seymour's keys added and per-device limits. The open questions there are
  quotas and approvals, not the relay, so they move to the Phase 1 API-access task.
