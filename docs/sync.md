# Seymour sync

How one library stays the same on every device, using only the person's own cloud
storage: the change-log format, merging, encryption, and how new devices start.
Written in Phase 1 (October 2026), with [decision 4](decisions/0004-sync.md); Phase 3
builds it.

| File | What it is |
| --- | --- |
| [`sync/spec.js`](../sync/spec.js) | What syncs, table by table: keys, groups of columns, links, parents |
| [`sync/merge.js`](../sync/merge.js) | The merge rules, working on the real schema |
| [`sync/merge.test.js`](../sync/merge.test.js) | Each rule on its own (`npm test`) |
| [`sync/simulate.js`](../sync/simulate.js) | Randomized devices, all rules mixed (`npm run simulate:sync`) |
| [`sync/measure-snapshot.js`](../sync/measure-snapshot.js) | How a new device should start (`npm run measure:snapshot`) |
| [`spikes/02-sync/engine`](../spikes/02-sync/engine/) | Spike 2's file transport, encryption and providers, proven on real devices |

## At a glance

- **No server holds anything.** Each device keeps the whole library. The cloud folder
  holds each device's log of its own changes and a recent snapshot. Seymour's relay only
  helps two providers sign in, and never sees a file.
- **Each device writes only its own files,** so two devices can never overwrite each
  other, and any provider's plain file storage is enough.
- **Changes merge by fixed rules** that give the same library whatever order they arrive
  in, however often, with clocks that are wrong. The most recent change wins.
- **Deletes are for good.** A post you deleted can't come back because another device
  fetched it again, and deleting a feed takes its posts with it on every device.
- **A new device downloads the database itself.** For 100,000 posts that's 69 MB,
  readable 4 seconds after it arrives.
- **An optional passphrase encrypts everything,** so the cloud provider can't read the
  library.

## The cloud folder

Each library is a folder inside Seymour's own app folder (Google Drive: a folder you
choose; Dropbox and OneDrive: `Apps/Seymour`). Several libraries can sit side by side.

```
Personal/
  library.json                                   which library, its format, how it's locked
  devices/<device>.json                          each device: name, version, last seen, how far it has synced
  logs/<device>-<first>-<last>.seylog            a device's changes, numbered, never edited
  snapshots/<stamp>-<device>.seysnap             the whole library, for starting a device
  snapshots/<stamp>-<device>.vector.json         which changes that snapshot includes
  media/<post key>.<ext>                         only if "Sync media files" is on (off by default)
```

- **Flat folders,** so any provider lists a whole library in a few requests.
- **Each device writes only its own `devices/` file and log files.** Log files are never
  edited, only merged into larger ones by their device and removed when no longer needed.
- **Device ids are random,** 12 letters, made when a device joins.
- **`library.json` says `"format": 2`.** The test libraries from Phase 1's spike are
  format 1; the app recognizes them and doesn't open them.

## What a change says

A log file holds up to 5,000 changes. Each change is:

```js
{ h: "0mvx3b9k400002gq4ri7hzvbmx", o: "set", t: "Posts", k: "1fV3...", v: { ReadAt: 1792750000000 } }
```

| | |
| --- | --- |
| `h` | Its stamp: the time, a counter and the device. Comparing two stamps says which change is newer, and every device agrees (hybrid logical clock, [spike 2](../spikes/README.md#spike-2-sync-through-the-persons-own-cloud-storage)) |
| `o` | `put` creates a row, `set` changes some of its columns, `del` deletes it |
| `t`, `k` | The table and the row's key. `ks` instead of `k`: one change for many rows ("mark 30,000 posts read") |
| `v` | Column values. A link to another row is that row's key, not this device's ID |

Every column of a synced table is one of these, set out in
[`sync/spec.js`](../sync/spec.js):

- **Fixed:** written when the row is created and never changed by sync (a post's text,
  its feed, when it was published).
- **In a group:** columns that change together, by `set`. A post's groups include
  `filing` (category and who filed it), `read`, `favorite`, `saved`, `playback`, `mark`,
  `notes` and `fullText` (the whole article and its word count). Grouping means a merge
  can never take one change's category and another's filer.
- **Device-only** columns (when a feed was last checked...) aren't listed, so they never
  sync.

A post's text (`PostBodies`) travels with the post as part of the same row.

## Merging

The rules, for every row:

1. **A row exists once it's been put, until it's deleted.** A put after a delete does
   nothing: deletes are for good. Tags on a post and places in Up Next are switched on
   and off instead of deleted, so they can come back; settings are never deleted
   (resetting one sets it back to the default).
2. **Each group shows its newest set.** Until there is one, it shows the newest put's
   value. A put's values are defaults that never undo a deliberate change, so a second
   device fetching a post you've read can't mark it unread.
3. **Fixed columns come from the newest put.**
4. **A post belongs to its feed.** It exists only while its feed does. Deleting a feed is
   one change, and on every device it takes all the feed's posts, including posts another
   device fetched at the same moment. A post that arrives before its feed waits until
   the feed arrives. Tags on a post or in Up Next go the same way.
5. **A link to a row that was deleted reads as empty.** A link to a row that hasn't
   arrived yet fills in when it does.
6. **A post's type follows its feed** on every device, worked out by the database; only
   posts added by hand keep their own.
7. **The newest change wins,** and a change made after seeing another always counts as
   newer, so a phone whose clock runs fast can't override what you did since.

These rules give the same library whatever order changes arrive in, and applying a
change twice does nothing. That's what lets devices sync through plain files, with no
server deciding the order.

### The questions the data model left open

| Question | Answer |
| --- | --- |
| How a change names the rows it links to, and how a link to a missing row resolves the same way everywhere | By key (rule 5). A link to a deleted row is empty on every device; deletes are final, so nothing can come back to change that. A link to a row not yet received is noted in `SyncWaiting` and filled in when the row arrives, so the order changes arrive in doesn't matter. |
| A feed deleted on one device while another adds posts to it | Rule 4: deleting a feed deletes its posts everywhere, whatever order the changes arrive in. One change, not one per post. |
| Two devices making "Networking" under the same subcategory, or the same feed under different addresses | Most of these merge on their own, because keys come from names and addresses (see [Keys](#keys)). The rest are found when they arrive and shown as a problem with a **Merge them** button (see [Duplicates](#duplicates)). |
| A fetch refreshing a row must never bring it back after a delete | Rule 1: a put after a delete does nothing. |
| The playback position changes every few seconds while playing | A newer position replaces the older one in the outbox while it hasn't been uploaded, so one position goes per sync. |
| "Mark everything read" as one change, not 30,000 | One change lists every key (`ks`). For 30,000 posts it's 515 KB compressed against 635 KB as separate changes; the random keys are most of it either way. |
| What a new device downloads | The database file itself (see [New devices](#new-devices)). |
| Devices on different versions | Changes for tables or columns a device doesn't know are refused whole, never half-applied (see [Versions](#versions)). |

## Keys

Every synced row has a key that's the same on every device ([`db/keys.js`](../db/keys.js)).
Where a row has a natural identity, the key comes from it, so two devices that add the
same thing make one row, not two.

| Rows | Key made from |
| --- | --- |
| Feeds | The address they were first added with. A feed added again after being deleted gets a random key. |
| Posts from a feed | The feed's key and the item's id in that feed |
| Categories, subcategories, topics | The parent's key and the name, ignoring case and spaces. If that key was deleted, or a renamed row already has it, a random key. |
| Tags | The name, the same way |
| Built-in dashboard widgets | Their type |
| Settings | The setting's key |
| A post's tag, a feed's tag | The two keys, separated by a space |
| A place in Up Next | The post's key |
| Posts added by hand, rules, saved searches, themes, your charts | Random |

## Duplicates

Some duplicates can't merge by key:

- two devices rename different categories to the same name at the same time
- the same feed added under two addresses (with and without `www`, say)

When one arrives, the device opens a problem in the Logs tab ([`feed.duplicate` and
`organize.duplicate-name`](logs.md#the-catalog)) with a **Merge them** button.

- **Merging two categories or tags** moves every post, feed, child and tag from one to the
  other, then deletes the empty one.
- **Merging two feeds** keeps every post. Posts both feeds have get the newer read,
  favorite, filing, tags and notes; posts only the second one has are re-created under
  the first. Then the second feed is deleted.

Either way it's an ordinary set of changes, so every device ends up the same.

## New devices

A new device, or one away so long that the logs it missed were cleaned up, starts from a
snapshot, then reads the logs written after it.

**A snapshot is the library's database file,** minus everything that belongs to one
device: logs, problems, offline items, Undo, running totals, event dates, device
settings, the outbox, and the search index, which the new device rebuilds itself. It
does keep the sync stamps, held rows and waiting links, so nothing in flight is lost.

Measured at 1,000 feeds and 100,000 posts, with the sync stamps a real library carries:

| | Database file | Rows, one by one (spike 2's way) |
| --- | --- | --- |
| Download, compressed | 69 MB | 60 MB |
| Making it on the sending device | 13 s | 19 s |
| New device: ready to read | **4.3 s** | **50 s** |
| New device: search ready | 21 s (built in the background) | with the rows |

These are desktop figures; on the Pixel 3a, roughly 4 to 5 times slower, that's about 20
seconds against nearly 4 minutes. The file is a little bigger, but the new device skips
rebuilding 100,000 posts' worth of indexes. Spike 2 kept the row stream "until the phone
tests decide"; with the real schema's indexes, the measurement decides.

- **Who writes snapshots:** any device on the newest version in the library. One is
  written when the logs since the last snapshot pass 10 MB or 30 days, or when a device
  says it's stuck. The two newest are kept.
- **Writing:** `VACUUM INTO` a new file, empty the device's parts, compress, and encrypt in
  1 MiB pieces (spike 2), uploaded through each provider's resumable uploads.
- **Loading:** download, check and decrypt each piece, decompress into a new database
  file, open it, check that it's exactly a Seymour library (0.2 s; see
  [security.md](security.md#library-files-from-outside)), run any migrations for this
  version, rebuild the running totals (0.4 s), then pull the newer logs. The search index
  builds in the background.
- **Phase 3 checks on the phones** that a snapshot can stream out of and into the
  browser's storage without holding the whole file in memory.

## Cleaning up

- **Log files** go once every active device has applied them and a snapshot includes them
  (spike 2). A device not seen for 90 days doesn't hold this back: when it returns, it
  reloads from a snapshot and keeps the changes it made meanwhile.
- **Stamps** for old changes go once every device has every change older than a horizon,
  which each device reports in its `devices/` file. A delete's stamp is kept for good, so a
  deleted row stays deleted, and an old set keeps an empty mark so a late put can't undo
  it. For 100,000 posts the stamps take 9.2 MB, and 1.8 MB once pruned.

## Encryption

As proven in spike 2:

- **The passphrase never leaves the device.** It unlocks a random library key with
  Argon2id (64 MiB of memory, 3 passes; 0.8 s on the Pixel 3a). Changing it only re-wraps
  that key; files don't need re-encrypting.
- **Every file is encrypted with AES-256-GCM.** Its header is bound into the encryption,
  so a file can't be altered or moved to another library. Snapshots are encrypted in
  1 MiB pieces, numbered, with the last one marked, so a dropped, reordered, added,
  altered or cut-short piece is refused.
- **A forgotten passphrase means a lost cloud copy,** and the app says so before you set
  one. Each device's own copy keeps working.
- **What the provider can still see:** that it's a Seymour library, the file names (random
  device ids, change counts, times) and sizes. Never names, posts, feeds or settings.
- **Each device keeps the unlocked key** in its own
  [encrypted store](security.md#secrets-on-the-device), so it doesn't ask every time.

## When devices sync

- **When Seymour opens,** about 2 seconds after any change, every 60 seconds while it's
  open (Sync settings: 30 seconds to 5 minutes), when the connection returns, and in the
  background where the device allows it (the installed app on Android).
- **One sync at a time,** queued in the database worker: send first, then receive.
- **On real devices** (spike 2), sending a change took 1.4 to 3.3 seconds, and a routine
  check with nothing new took 0.2 to 1.1 seconds, inside the Requirements' 60 seconds.
- **Offline,** changes wait in `SyncOutbox`; the sync indicator shows how many.
- **Undo and deletes:** since deletes are for good, a delete waits out the Undo period
  (10 seconds) before it reaches the library and the outbox. Until then it's only hidden,
  and Undo just cancels it. Other actions (marking read, filing) are undone with ordinary
  new changes.
- **Problems** (access expired, the cloud full, no connection for a day) open problems in
  the Logs tab with their fixes ([`sync.*`](logs.md#sync)).

## Versions

- **New versions only add:** tables, columns and groups. What an existing group means
  never changes, so older devices keep syncing with newer ones.
- **A change from a newer version that this device doesn't understand** (a table or
  column it doesn't know) is refused whole, never half-applied. The device stops reading
  that one device's log at that point and shows "Galaxy S21 uses a newer version of
  Seymour" with **Update Seymour** ([`sync.newer-version`](logs.md#sync)). Its own changes
  still upload, and other devices' logs still apply. After updating, it carries on from
  where it stopped. Seymour checks for updates every time it opens, so this is brief.
- **Only a device on the newest version writes snapshots,** so a snapshot never lacks
  something a newer device made. A snapshot from an older version is migrated on load.
- **Each file's header and `library.json` carry the format number.** A change to the file
  format itself (rare) raises it, and older versions ask to update before opening.

## How it was proven

**The transport** (files, providers, encryption, snapshots, recovery) was proven in
[spike 2](../spikes/README.md#spike-2-sync-through-the-persons-own-cloud-storage). That
covered all three providers on real devices and a 50,000-post library on the Pixel 3a. It
also covered 300 randomized runs: 411,569 changes through a cloud folder that lost
requests and listed files late, with clocks up to two hours wrong. Every device matched.

**The merge rules on the real schema** are tested here:

- [`sync/merge.test.js`](../sync/merge.test.js) checks each rule with two or three
  devices exchanging changes in different orders. It covers posts fetched again, deleted
  posts and feeds, groups, rows and links arriving early, tags, many rows in one change,
  names, pruning, playback positions, and changes from a newer version.
- [`sync/simulate.js`](../sync/simulate.js) mixes everything at random. Each run has 2 to
  5 devices with clocks up to two hours wrong, making every kind of change the app makes.
  They exchange changes in random pieces, late, sometimes twice. Devices join from a copy
  of another's database, and old stamps are pruned. At the end it checks:
  - every device matches every other, and a fresh device that applies every change in a
    different order
  - running totals match a recount, the search index matches the posts, and every link
    points somewhere real
  - nothing is left waiting
  - no deleted post or feed came back, and no post outlived its feed

**Result** (`STEPS=1500 npm run simulate:sync`, October 23): 300 runs and 276,424
changes; nothing failed. Along the way:

- 767 devices joined from a copy of another's library
- old stamps were pruned 21,838 times
- 6,139 deliveries repeated changes already applied
- 3,265 unsent playback positions were replaced

The new rules came into play constantly:

- 55,357 puts refused because the row had been deleted
- 40,158 rows waited for their parent, and 8,779 links for their row
- 459,730 rows went with a deleted parent (counted on every device)

Every device matched every other and a fresh replay, and no deleted post or feed came
back.

## For Phase 3

- **Port spike 2's transport** onto `sync/merge.js`:
  - changes in the form above, in format 2
  - snapshots as database files, written only by the newest version
  - resumable uploads for large snapshots
- **The outbox:** replacing unsent playback positions (`SyncOutbox.Coalesce`), and the
  Undo period for deletes.
- **The horizon:** each device reports in its `devices/` file how far it has every change;
  the minimum across active devices is the library's horizon.
- **Duplicates:** detecting them on arrival, and the two merge actions.
- **On the phones:** streaming a snapshot in and out of browser storage, and how long a
  new phone takes with a 100,000-post library.
