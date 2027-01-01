# Seymour sync

How one library stays the same on every device, using only the person's own cloud
storage: the change-log format, merging, encryption, and how new devices start.
Written in Phase 1 (October 2026), with [decision 4](decisions/0004-sync.md), and updated
for the Trash, item types and resubscribing with
[decision 8](decisions/0008-trash-types-resubscribing.md); Phase 3 builds it.

| File | What it is |
| --- | --- |
| [`sync/spec.js`](../sync/spec.js) | What syncs, table by table: keys, groups of columns, links, parents |
| [`sync/merge.js`](../sync/merge.js) | The merge rules, working on the real schema |
| [`sync/merge.test.js`](../sync/merge.test.js) | Each rule on its own (`npm test`) |
| [`sync/simulate.js`](../sync/simulate.js) | Randomized devices, all rules mixed (`npm run simulate:sync`) |
| [`sync/syncer.js`](../sync/syncer.js) | Spike 2's transport on the real library: pushing the outbox as log files, pulling other devices' logs in order, snapshots, cleaning up, the horizon |
| [`sync/codec.js`](../sync/codec.js) | The sync files' framing and format header (format 2), snapshots in pieces, and the passphrase |
| [`sync/snapshot.js`](../sync/snapshot.js) | What a snapshot leaves out, and how the device that loads one rebuilds it |
| [`sync/folder.js`](../sync/folder.js) | Where a library's files live: the folder on this computer, and the interface every place gives |
| [`sync/cloud/`](../sync/cloud/) | Google Drive, Dropbox and OneDrive as places, their requests (retries, rate limits) and signing in to them |
| [`sync/syncer.test.js`](../sync/syncer.test.js), [`sync/folder.test.js`](../sync/folder.test.js), [`sync/passphrase.test.js`](../sync/passphrase.test.js) | Devices syncing through a folder that loses requests and lists late (`npm test`) |
| [`sync/cloud/providers.test.js`](../sync/cloud/providers.test.js), [`signin.test.js`](../sync/cloud/signin.test.js) | Devices syncing through each provider's imitated API (`fakes.js`), and the sign-in (`npm test`) |
| [`spikes/02-sync/engine`](../spikes/02-sync/engine/) | Spike 2's file transport, encryption and providers, proven on real devices |

## At a glance

- **No server holds anything.** Each device keeps the whole library. The cloud folder
  holds each device's log of its own changes and a recent snapshot. Seymour's relay only
  helps two providers sign in (Google and Microsoft), and never sees a file.
- **Each device writes only its own files,** so two devices can never overwrite each
  other, and any provider's plain file storage is enough.
- **Changes merge by fixed rules** that give the same library whatever order they arrive
  in, however often, with clocks that are wrong. The most recent change wins.
- **Deleting goes through the Trash.** Moving something there, or back, is an ordinary
  change. Deleting it from the Trash is for good: an item you deleted can't come back
  because another device fetched it again (unless you resubscribe and ask for it), and
  deleting a feed takes its items with it on every device.
- **A new device downloads the database itself.** For 100,000 items that's 69 MB,
  readable 2 seconds after it arrives.
- **An optional passphrase encrypts everything,** so the cloud provider can't read the
  library.

## The cloud folder

Each library is a folder inside Seymour's own folder. Several libraries can sit side by
side.

| Where | Seymour's folder | What Seymour can see |
| --- | --- | --- |
| Google Drive | `My Drive/Seymour` to start; move it anywhere in your Drive and every device still finds it, by the tag Seymour gave it | Only what it made (`drive.file`) |
| Dropbox | `Apps/Seymour` | Only that folder (app folder) |
| OneDrive | `Apps/Seymour` | Only that folder (`Files.ReadWrite.AppFolder`) |
| A folder on this computer | `<your folder>/Seymour` | Only the folder you chose |

```
Personal/
  library.json                                   which library, its format, how it's locked
  devices/<device>.json                          each device: name, version, last seen, how far it has synced
  logs/<device>-<first>-<last>.seylog            a device's changes, numbered, never edited
  snapshots/<stamp>-<device>.seysnap             the whole library, for starting a device
  snapshots/<stamp>-<device>.vector.json         which changes that snapshot includes
  media/<item key>.<ext>                         only if "Sync media files" is on (off by default)
  backups/Seymour backup <YYYY-MM-DD>.seymour    automatic backups (on by default: weekly, 4 kept), locked like the rest
  files/<row key>.seyfile                        files kept in Files (scans, PDFs, photos), locked like the rest
  calendar/seymour-<tasks|events>.ics            calendar feeds that are on (never encrypted: calendar apps read them)
  shared/list-<id>.json                          shared reading lists (never encrypted: seymourfeeds.com/list reads them)
```

Syncing lists only `devices/`, `logs/` and `snapshots/`, so it never touches the rest.
**Automatic backups** (round 9, `cloudBackups` in workers/library-ops.js) are made by
whichever device syncs first once one is due (the synced setting `backup.newest` says when
the last was, so other syncs don't ask the cloud); one a day at most, the oldest past Keep
deleted. They're encrypted with the library's key when it has a passphrase, and setting
or removing one locks or unlocks them to match. Removing Seymour's folder from the cloud
removes them, the calendar feeds and the shared reading lists too.

**Files** (December 20, `cloudFiles` in workers/library-ops.js) keeps the bytes of files
added in Files on the device, in the browser's Cache Storage (`seymour-files`, one entry
per SHA-256, app/file-store.js); the Attachments row that syncs holds only the name, type,
size and checksum. After a sync, a device sends the files it has that the cloud doesn't
(`files/<row key>.seyfile`, framed like every other file and encrypted with the library's
key when it has a passphrase) and brings down the ones it lacks, checking each against
the row's checksum before keeping it. The header names only the library, never the
file's name, type or checksum. At most 12 go each way per sync, and the rest go a second
later. Setting or removing a passphrase locks or unlocks them with the backups. A file
whose row is deleted and emptied from the Trash stays in the cloud until Seymour's folder
is removed (a later cleanup can prune them).

- **A folder on this computer** (Chrome and Edge on computers) is a folder your own sync
  app carries to your other computers: Syncthing, or the desktop apps of Dropbox,
  OneDrive, Nextcloud or Box Drive. Libraries go in a Seymour folder inside the one you choose:
  `<your folder>/Seymour/Personal/`. The folder's handle stays in the browser (IndexedDB),
  never in the library, and the browser can ask again for permission to use it.
- **Cloud storage** is reached straight from the device: the library worker sends its
  requests to the provider, with a sign-in kept in the device's
  [encrypted store](security.md#secrets-on-the-device), never in the library or the
  folder. Each provider lists a library in three requests (one per folder, at once); Google
  Drive finds things by id, so the ids they've found are kept between syncs.
- **Flat folders,** so any provider lists a whole library in a few requests.
- **Each device writes only its own `devices/` file and log files.** Log files are never
  edited, only merged into larger ones by their device and removed when no longer needed.
- **Device ids are random,** 12 letters, made when a device joins.
- **`library.json` says `"format": 2`.** The test libraries from Phase 1's spike are
  format 1; the app recognizes them and doesn't open them. Connecting to a place that
  holds one leaves it as it is and makes a new library beside it, under the name given or
  the next free one (`Personal 2`); one a newer version made still stops the connection.
- **A device's changes are numbered by their place in its outbox** (`SyncOutbox.Seq`). A
  log file covers `<first>` to `<last>`, and the device's next one starts at `<last>` + 1.
  A playback position replaced before it was sent leaves its number unused, never a
  different change under the same number. A push that failed, or seemed to, is sent again
  under the same name with the same changes, or more if more were made meanwhile; a device
  that read the first copy applies the overlap again, which changes nothing.
- **A device file** says the device's name ("Google Chrome on Windows"), its version, when
  it was last seen, how far it has applied each device's log (its own: how far it has
  sent), its horizon, the horizon it has pruned its stamps to, its sending floors, and
  whether it's stuck behind a removed file (see [Cleaning up](#cleaning-up)). It's
  rewritten when that changes, and at least hourly while the device syncs.
- **Every file is framed the same way** (spike 2): `SEY1`, the header's length, the
  header (what the file is, its library and device, `"format": 2`, compression,
  encryption), then the body, gzip-compressed JSON.

## What a change says

A log file holds up to 5,000 changes. Each change is:

```js
{ h: "0mvx3b9k400002gq4ri7hzvbmx", o: "set", t: "Items", k: "1fV3...", v: { ReadAt: 1792750000000 } }
```

| | |
| --- | --- |
| `h` | Its stamp: the time, a counter and the device. Comparing two stamps says which change is newer, and every device agrees (hybrid logical clock, [spike 2](../spikes/README.md#spike-2-sync-through-the-persons-own-cloud-storage)) |
| `o` | `put` creates a row, `set` changes some of its columns, `del` deletes it |
| `t`, `k` | The table and the row's key. `ks` instead of `k`: one change for many rows ("mark 30,000 items read") |
| `v` | Column values. A link to another row is that row's key, not this device's ID |

Every column of a synced table is one of these, set out in
[`sync/spec.js`](../sync/spec.js):

- **Fixed:** written when the row is created (an item's text, its feed, when it was
  published). When a feed changes an item it already sent (an event moved, an alert
  updated, an incident resolved), the device that notices sends the item again as a put,
  and the newest put's fixed columns win (rule 3). So does a platform's refresh (a
  video's details fetched again, docs/api-access.md): the page names only what changed
  (`again: true`), and the library worker fills in the rest from the row as it stands,
  so what goes out is a whole put like any other.
- **In a group:** columns that change together, by `set`. An item's groups include
  `filing` (category and who filed it), `read`, `favorite`, `saved`, `playback`, `mark`,
  `type` (a type you gave it), `trash` (when it went to the Trash, and with what),
  `notes`, `fullText` (the whole article and its word count) and `transcript`. Grouping
  means a merge can never take one change's category and another's filer. A set made on this
  device that names only some of a group's columns goes out with the rest of the group as
  it stands here (`wholeGroups` in workers/library-ops.js, December 16), so no device keeps
  its own value for the columns it left out.
- **Device-only** columns (when a feed was last checked...) and columns each device works
  out for itself (an item's type, whether its feed is in the Trash) aren't listed, so they
  never sync.

An item's text (`PostBodies`) travels with the item as part of the same row.

## Merging

The rules, for every row:

1. **A row exists once it's been put, until it's deleted.** A put after a delete does
   nothing: deletes are for good. Moving something to the Trash isn't a delete but a set
   to its `trash` group, so restoring it is just another set; only deleting from the
   Trash, or emptying it, sends a delete. Tags and places in Up Next are switched on and
   off instead of deleted, so they can come back; settings are never deleted (resetting
   one sets it back to the default).
2. **Each group shows its newest set.** Until there is one, it shows the newest put's
   value. A put's values are defaults that never undo a deliberate change, so a second
   device fetching an item you've read can't mark it unread.
3. **Fixed columns come from the newest put.** A put that changes an item's section (its
   source moved to another section, November 19) also makes that section's details when
   the item didn't have them, as a new item's would be; the old section's stay, unread.
4. **An item belongs to its feed.** It exists only while its feed does. Deleting a feed
   for good is one change, and on every device it takes all the feed's items, including
   items another device fetched at the same moment. An item that arrives before its feed
   waits until the feed arrives. Tags on an item or its place in Up Next go the same way.
5. **A link to a row that was deleted reads as empty.** A link to a row that hasn't
   arrived yet fills in when it does.
6. **Each device works out an item's type and whether its feed is in the Trash** from
   columns that sync (the type you gave it, what it holds, its feed's type, the feed's
   place in the Trash), so they never conflict and changing a feed's type or trashing a
   feed is one change, not one per item.
7. **A row's delete stamp is the oldest delete that reached it,** so when two devices
   delete the same item, every device ends up with the same stamp. Resubscribing relies
   on it (see [Keys](#keys)).
8. **The newest change wins,** and a change made after seeing another always counts as
   newer, so a phone whose clock runs fast can't override what you did since.

These rules give the same library whatever order changes arrive in, and applying a
change twice does nothing. That's what lets devices sync through plain files, with no
server deciding the order.

### The questions the data model left open

| Question | Answer |
| --- | --- |
| How a change names the rows it links to, and how a link to a missing row resolves the same way everywhere | By key (rule 5). A link to a deleted row is empty on every device; deletes are final, so nothing can come back to change that. A link to a row not yet received is noted in `SyncWaiting` and filled in when the row arrives, so the order changes arrive in doesn't matter. |
| A feed deleted on one device while another adds items to it | Rule 4: deleting a feed for good deletes its items everywhere, whatever order the changes arrive in. One change, not one per item. Moving a feed to the Trash takes its items with it the same way (rule 6). |
| Two devices making "Networking" under the same subcategory, or the same feed under different addresses | Most of these merge on their own, because keys come from names and addresses (see [Keys](#keys)). The rest are found when they arrive and shown as a problem with a **Merge them** button (see [Duplicates](#duplicates)). |
| A fetch refreshing a row must never bring it back after a delete | Rule 1: a put after a delete does nothing. |
| The playback position changes every few seconds while playing | A newer position replaces the older one in the outbox while it hasn't been uploaded, so one position goes per sync. |
| "Mark everything read" as one change, not 30,000 | One change lists every key (`ks`). For 30,000 items it's 515 KB compressed against 635 KB as separate changes; the random keys are most of it either way. |
| What a new device downloads | The database file itself (see [New devices](#new-devices)). |
| Devices on different versions | Changes for tables or columns a device doesn't know are refused whole, never half-applied (see [Versions](#versions)). |

## Keys

Every synced row has a key that's the same on every device ([`db/keys.js`](../db/keys.js)).
Where a row has a natural identity, the key comes from it, so two devices that add the
same thing make one row, not two.

| Rows | Key made from |
| --- | --- |
| Feeds | The address they were first added with. A feed deleted for good and subscribed to again gets the next key after the old one (`feedKeyToAdd`), so two devices that resubscribe still make one feed. Starting fresh when resubscribing makes a new copy with a random key. |
| Items from a feed | The feed's key and the item's id in that feed. An item brought back by resubscribing gets the next key after its old one (below). |
| Titles | The source they were found in and their id there |
| Categories, subcategories, topics | The parent's key and the name, ignoring case and spaces. If that key was deleted, or a renamed row already has it, a random key. |
| Tags | The name, the same way |
| Built-in dashboard widgets | Their type |
| Settings | The setting's key |
| An item's, feed's or title's tag | The two keys, separated by a space |
| A place in Up Next | The item's key |
| Items and titles added by hand, rules, saved searches, themes, your charts | Random |

**Bringing deleted items back.** Resubscribing with "also restore deleted items" sets the
feed's `ForgiveDeletesBefore` to that moment. When the feed is fetched, an item whose key
was deleted before then comes back under the next key, a key derived from the old one
(`itemKeyToFetch` in [`db/keys.js`](../db/keys.js)). The old key stays deleted, so none of
the rules above change; every device works out the same next key from the same delete
stamp (rule 7), so two devices fetching the item still make one row; and a delete after
the resubscribe is newer than the feed's stamp, so it holds. A device that hasn't heard of
the resubscribe yet just leaves the item deleted until it has.

## Duplicates

Some duplicates can't merge by key:

- two devices rename different categories to the same name at the same time
- the same feed added under two addresses (with and without `www`, say)

When one arrives, the device opens a problem in Needs attention ([`feed.duplicate` and
`organize.duplicate-name`](logs.md#the-catalog)) with a **Merge them** button.

- **Merging two categories or tags** moves every item, feed, title, child and tag from one
  to the other, then deletes the empty one.
- **Merging two feeds** keeps every item. Items both feeds have get the newer read,
  favorite, filing, tags and notes; items only the second one has are re-created under
  the first. Then the second feed is deleted.

Either way it's an ordinary set of changes, so every device ends up the same.

## Changed on two devices

The merge settles every disagreement on its own (rule 8), and sync never stops to ask. But
when two devices change the same name, title, date or text before either has seen the
other's change, the person may want the one that lost. Since R16 ([r16-plan.md](r16-plan.md)),
Seymour keeps that one for 30 days and shows it in Needs attention.

- **What counts** is set in [`db/v2/conflicts.js`](../db/v2/conflicts.js) (`COUNTED`): the
  groups a person writes (names, titles, notes, a journal entry's text and day, a task's
  dates and project, a project's due date). Read and played marks, favorites, Done,
  positions and settings aren't counted.
- **Every log file says what its writer had seen.** Its header carries `seen`, the newest
  stamp it had applied from each other device (kept in `SyncSeen`, which snapshots carry
  too), and `seqs`, each change's number, when numbers skip. Older versions ignore both.
- **A clash is found by one of the two devices,** as it applies the other's change to a
  counted group whose newest change is its own, with different values:
  - the incoming change is older and new to this device: neither had seen the other, and
    this device's change stays;
  - the incoming change is newer and its file's `seen` says its writer hadn't yet seen
    this device's change: the incoming change stays.

  Anything else is a later decision or a file read again, and shows nothing. A false
  clash can't happen in the first case; one can be missed only if the writer applied this
  device's change in the moment between making its own and sending it.
- **A clash is a synced row in `Conflicts`,** keyed by table, row, group and the two
  stamps (sorted), so both devices that notice it make the same row. It holds both
  versions' values, links as keys. Its `resolved` group is what a choice sets: Keep this
  one, Keep it as is, Keep both, or changing the thing again (`edited`), so it clears on
  every device.
- **Keep this one instead** is an ordinary change of the row back to the other values,
  made now, so it wins everywhere. **Keep both** (long text only) makes a journal entry's
  other text a draft entry for the same day with the same links, or puts task or project
  notes one under the other.
- **A clash between two other devices** is found by those two, not by a third, and still
  shows everywhere once it syncs.
- The switch in Sync and devices, "Tell me when two devices change the same thing" (on by
  default), only hides them; clashes are still recorded.

## New devices

A new device, or one away so long that the logs it missed were cleaned up, starts from a
snapshot, then reads the logs written after it.

**A snapshot is the library's database file,** minus everything that belongs to one
device: logs, problems, offline items, Undo, running totals, event dates, device
settings, the outbox, and the search indexes, which the new device rebuilds itself. It
does keep the sync stamps, held rows and waiting links, so nothing in flight is lost.

Measured at 1,000 feeds and 100,000 items, with the sync stamps a real library carries
(re-measured on October 27 with the new columns):

| | Database file | Rows, one by one (spike 2's way) |
| --- | --- | --- |
| Download, compressed | 69 MB | 60 MB |
| Making it on the sending device | 15 s | 18 s |
| New device: ready to read | **2.0 s** | **62 s** |
| New device: search ready | 20 s (built in the background) | with the rows |

These are desktop figures; on the Pixel 3a, roughly 4 to 5 times slower, that's about 10
seconds against about 5 minutes. The file is a little bigger, but the new device skips
rebuilding 100,000 items' worth of indexes. Spike 2 kept the row stream "until the phone
tests decide"; with the real schema's indexes, the measurement decides.

- **Who writes snapshots:** a device on the newest version in the library (no device file
  names a newer version or library format), and not behind itself. One is written when
  the logs since the newest snapshot pass 10 MB or 30 days (since the library was made,
  before the first), or when a device says it's stuck. The device seen in the last day
  whose id comes first is asked first; the others step in once a snapshot is twice
  overdue, so two phones rarely both upload one. Only a device with nothing waiting to be
  sent writes one, right after sending, so a snapshot holds exactly what the logs hold.
  The two newest are kept.
- **Writing** (in the library worker, beside the library in the browser's storage):
  `VACUUM INTO` a new file, empty the device's parts and compact it
  ([`sync/snapshot.js`](../sync/snapshot.js)), then read it out a megabyte at a time
  (SQLite's `sqlite_dbpage`), compressed as it goes, cut into 1 MiB pieces (encrypted
  each, in a locked library). Where the place has the optional
  `writePieces(path, pieces, size)` (a provider's resumable upload), the pieces go as
  they're made, after a first pass works out the size, so the file is never held whole;
  elsewhere they're gathered and written at once. Its vector goes last, so a snapshot
  without one isn't counted: how far it includes each device's log (its `SyncApplied`),
  its horizon, version and size.
- **Loading** a new device's, or one behind a removed log's: the newest snapshot that
  leaves no gap (after it, every device's next change is still in a log). Its pieces are
  checked and decrypted as they arrive (from a place's optional `readPieces(path)`, or the
  file read whole) and written, decompressed, to a file beside the library (the storage
  pool's chunked import). Then, in the library
  worker, with nothing waiting in between: check it's exactly a Seymour library (0.2 s;
  see [security.md](security.md#library-files-from-outside)), bringing one from an older
  version up to date; count the running totals ([`db/v2/totals.js`](../db/v2/totals.js); 0.6 s was measured on the first build's schema);
  put in it what belongs to this device (its changes not yet sent, applied again on top
  with new stamps if the snapshot's horizon has passed them, its sync state, settings,
  Logs, offline items and request ids, and its feeds' fetching state, moved to the
  snapshot's numbering); and copy it over the library with SQLite's backup, one
  transaction. Until that commits, the library is exactly as it was; its file is never
  removed, and no other tab sees half of it. Then the newer logs, this device's own
  included where the snapshot holds less of them than it sent. The search indexes build
  in the background, 2,000 items at a time, and carry on if the library reopens first.
- **A snapshot that fails its check** is passed over: a new device reads the logs instead.
- **Phase 3 checks on the phones** how long a snapshot takes to stream out of and into the
  browser's storage at 100,000 items.

## Cleaning up

- **Log files** go once every active device has applied them and both kept snapshots
  include them (spike 2). Each device removes only its own, and none while any device's
  file can't be read. A device not seen for 90 days doesn't hold this back: when it
  returns, it finds itself behind a removed file, and once that gap has lasted three
  syncs and an hour (a slow listing doesn't), it reloads from a snapshot that covers it
  and keeps the changes it made meanwhile. If none does, its device file says it's stuck,
  and the next device that can writes a fresh snapshot for it. Snapshots beyond the
  newest two go, and so does one that never got its vector, once it's a day old.
- **A device merges its own small log files** once it has 50: files that follow on from
  each other become one, up to 5,000 numbers. A file a late listing hides breaks the run,
  so a merged file never covers changes it doesn't hold.
- **Stamps** for old changes go once every device has every change older than the
  library's horizon. Each device vouches for its own log: every change it will still send
  is stamped above its *sending floor* (the oldest stamp waiting in its outbox, or its
  clock), and its device file keeps its last 32 floors, each with how much it had sent.
  From how far it has applied another device's log, a device picks that device's floor,
  and its *horizon* is the lowest of these and its own floor (a device away 90 days whose
  whole log it has doesn't count); it reports that in its file. The library's horizon is
  the lowest horizon of every device seen in 90 days, and never newer than a day ago,
  which covers two clocks up to a day apart. (Further apart, a device whose clock is
  behind could make a change, before the others list its file, that they've already
  pruned past; the randomized test keeps its shorter horizon past its clocks' four hours
  apart for that reason.) A device that comes back after the horizon has passed
  its unsent changes, or one that joins with changes made before it connected (older than
  a day), gives them new stamps before sending them, so the others don't pass them over:
  nobody has seen the old stamps. A delete's stamp is kept for good, so a deleted row
  stays deleted, and an old set keeps an empty mark so a late put can't undo it. For
  100,000 items the stamps take 9.3 MB, and 1.8 MB once pruned.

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
  device ids, change counts, times) and sizes. Never names, items, feeds or settings.
- **Each device keeps the unlocked key** in its own
  [encrypted store](security.md#secrets-on-the-device), so it doesn't ask every time.
  The key never goes in the library, the folder, a backup or an export, and goes from the
  store when the device stops syncing.
- **In a locked library a file that isn't encrypted is refused,** since anyone with access
  to the folder could have put it there. `library.json` keeps the wrapped key, the Argon2id
  settings and salt, and a key id, so a device can tell when the lock changed.
- **Setting one when a library is made** locks it from its first file. **Setting one
  later** writes the wrapped key into `library.json`; the device that locked it encrypts
  its own files again in place and writes a fresh snapshot, removing its unencrypted ones.
  Every other device finds an encrypted file it can't open, reads `library.json`, and asks
  for the passphrase (`sync.locked` in the Logs); until then the others refuse its new
  unencrypted files, and once it's unlocked, it encrypts its own files again too.
- **Where it's set** (R14 step 2): Settings → Sync and devices → Passphrase sets or
  changes it, and a device that finds the library locked asks for it there, once.
- **Removing it** (R14 step 3) asks for the current passphrase, then writes `library.json`
  without the wrapped key and with `unlocked`: a fixed text naming the library and the key
  id, sealed with the key (sync/codec.js `removalProof`). A device holding the key keeps
  refusing unencrypted files while `library.json` doesn't say it's locked, unless that
  proof opens with its key and names the key id it holds; then it carries on without
  asking, writes its own files again without encryption (its encrypted snapshots removed,
  a fresh one written), and keeps the old key only to read files still encrypted with
  it. So a person with access to the folder can't switch the encryption off, and an old
  proof can't unlock a library locked again since with a new key.

## What syncs, as switches

Features 0.2.1 and 12.9 (built November 24, designed the same day): a device can keep some
kinds of data to itself, both ways, and nothing is lost when it stops.

- **Five switches, per device,** in Settings → Sync and devices, the first four on by default
  (sync/kinds.js says which change is which):
  - **Your reading:** what's read, played or watched, favorites and Done, where you are in
    an episode or video (a change to Items that sets only those columns), `UpNext`,
    and Watchlist (`Works`, `PersonWorks` and their details).
  - **Tasks and projects:** `Projects`, `Tasks`, `TaskTags`, `TaskDependencies`,
    `TaskAmounts`, `TaskHabits`, `HabitDays`, `TaskEvents`, `ProjectOptions`, `TaskTemplates`, `TaskTemplateItems`, `Goals`,
    `ProjectGoals`, `ProjectTrips`, and the jobs you're tracking (`JobApplications`).
  - **Journal:** `JournalEntries`, `JournalTags`, `JournalLinks`, `DayCheckIns`.
  - **Settings:** `Settings`, `SavedPlaces`, `Watches`, `JobBoards`, `JobSearches` and `Products` (DeviceSettings never sync anyway).
- **A fifth, Reproductive health, starts off** (December 19): `CycleLog`, and the rows the
  module's tabs keep on shared tables (`PersonMedications` and `Appointments` whose `RowTab`
  starts `health.reproductive.`; a later change to such a row is told by the tab the device
  has for it, `rowTab` in workers/library-ops.js). It's held from the first time the module is
  on, on that device (`sync.reproductiveSeen`), so turning the module off again keeps holding
  it; the module's Privacy tool turns it on, and erases every row it keeps, the Trash's too.
  Sources, items, categories, tags, people, moments and the notes about changes made on two
  devices always sync: everything else hangs off them.
- **Off means neither way, and nothing is lost.** A change this device makes to a kind
  that's off goes into `SyncOutbox` marked held (`Coalesce` is `held:<kind>`, with the
  usual often-changing tag after it, so one playback position still replaces the one
  before) and is never sent. A change another device sent to it is kept as it came in
  `SyncHeldIn`, not applied. The worker keeps which kinds are off in `SyncState`
  (`heldKinds`); the page tells it (library.syncHold) whenever a switch changes.
- **Back on, it settles:** the held outbox rows go out, numbered after everything this
  device has sent (other devices skip any number they've applied), with their own stamps;
  then the held incoming ones merge, oldest stamp first. Every change merges by its stamp
  whatever order it arrives in, so both devices end as if nothing had been held: the newer
  change wins wherever it was kept. A change that turns out to clash with one made on the
  other device before either had seen the other is noted there, as for any late change,
  and the note syncs.
- **Pruning waits for them:** a device never prunes past a change it holds, either way,
  and its sending floor counts the changes it holds, so no other device prunes past them
  either (Cleaning up, above). Stamps pile up a little while a kind is off.
- **Snapshots:** a device that keeps a kind to itself, or holds anything, never writes
  the library's snapshot; the others do. Reloading from one carries what it holds.
- **Restoring a backup on every device** clears what's held, with the rest of the outbox.
- **The words:** each switch says what it covers and that, turned back on, what changed
  here goes out and what changed elsewhere comes in. Sync and devices counts what's kept:
  "3 changes kept on this device while something doesn't sync".
- **The checks:** two syncer tests (two devices, one keeping journal and reading; and a
  newer change winning whichever device kept it, with pruning held back), the randomized
  three-device run switching kinds off and on at random (it found a held change replacing
  another before this shipped), and a browser test of the switch and what it holds.

## Removing a device

R14 step 3 (Settings → Sync and devices → Devices):

- **A removal is kept in the remover's own device file** (`removes`: device id → when),
  since each device writes only its own files. In a locked library that file is
  encrypted, so only a device holding the library's key can remove one; a device file
  planted without the key is refused like any other unencrypted file.
- **The removed device stops the next time it opens,** or within a few syncs if it's open
  (device files are read every 10 syncs): before sending anything it finds itself in
  another device's `removes`, stops syncing as Disconnect does (its library kept, the
  library's key dropped, the sign-in forgotten), and says which device removed it, in
  Sync and devices and in the Logs (`sync.removed`).
- **It can connect again:** a removal holds only until the device's `connectedAt` (in its
  device file) is newer than it.
- **Removed devices don't hold the library back:** like a device away more than 90 days,
  they don't count for the library's horizon or for cleaning up logs, once their log has
  been applied here.
- **Disconnect's choices:** keep everything; clear what came from other devices (the
  library replaced with an empty one, carrying over what's this device's alone as when a
  snapshot loads, so its changes not yet sent stay); or clear everything Seymour keeps on
  this device (the library and its pool, the encrypted store, remembered folders,
  downloads, the app's offline copy; every tab starts afresh). Also delete Seymour's
  folder removes `library.json` first, so every other device stops at its next sync
  (`gone`, keeping its copy), then every other file.
- **Copy to my other devices** sends this device's own settings and layouts (views,
  columns, Home, the panel, the theme, the opening screen) once, as the synced setting
  `device.shared`; each other device takes it the first time it arrives. What's about one
  device only stays: snoozes, recent searches, reminders shown, Device-only mode.

## Restoring a backup

R14 step 4 (Settings → Import and export → Backup → Restore). A backup is the whole
library as one file, made whether it has synced or not. Restoring one on a device that
doesn't sync replaces its library, and the device starts again as one that never synced.
On a device that syncs it replaces the library on every device, since a restore can't be
merged in as changes: a row deleted since the backup can never be put back under its key
(rule 1 of [Merging](#merging)). So the library starts a new **epoch** (below).

A downloaded backup can be **locked with a passphrase of its own** (December 16): the file's
key is Argon2id of that passphrase with a random salt, whose settings and salt are in the
file's header (authenticated with every piece, as for any streamed file), and the pieces are
AES-256-GCM as a locked library's are. Nothing else opens it: not the library's key, not
Seymour. Restore asks for the passphrase; a wrong one and a damaged file are the same to the
cipher, so both are refused whole and said as either.

The new epoch:

- **The device that restores** checks the file and puts it in place first (nothing in the
  cloud changes if that fails). Then `library.json` gets `epoch` one higher and
  `restored` (which device, when), and every other file goes: logs, snapshots, device
  files. Every device's removals are gathered into its own first, so a removed device
  stays removed. Its next sync writes the restored library's snapshot. If the cloud can't
  be reached just then, its next sync does all of this (`restoring` in SyncState).
- **Every device reads `library.json` at every sync** (one small file), so the others hear
  of it at their next sync. A newer epoch starts a device again: what it hadn't sent is
  gone (as the Restore sheet says), it forgets how far it had applied each log, removes
  any files it wrote in the old epoch, and waits, sending and receiving nothing, until the
  restored library's snapshot is up. Then it starts from it like a new device, and syncing
  carries on. A device that comes back to the library after Disconnect does the same if
  the library was restored meanwhile (`epoch` outlives Disconnect).
- **The passphrase** stays as it was: the library keeps its id and key.

## When devices sync

- **library.json is read at every sync** (since R14 step 4: a restore on every device is
  heard of at once); every device's file every 10 syncs.
- **When Seymour opens,** about 2 seconds after any change, every 60 seconds while it's
  open, when the connection returns and when you come back to it (app/sync.js, R14), and
  in the background where the device allows it (the installed app on Android, later). The
  first build's "Sync every" setting isn't in the rebuild; Device-only mode (Settings →
  Sync and devices) stops it on one device.
- **One sync at a time,** queued in the database worker: send first, then receive.
- **On real devices** (spike 2), sending a change took 1.4 to 3.3 seconds, and a routine
  check with nothing new took 0.2 to 1.1 seconds, inside the Requirements' 60 seconds.
- **Offline,** changes wait in `SyncOutbox`; the sync indicator shows how many.
- **Undo and deletes:** moving something to the Trash is undone like any other change.
  Deleting from the Trash is for good, so it waits out the Undo period (10 seconds) before
  it reaches the library and the outbox. Until then it's only hidden, and Undo just
  cancels it. Other actions (marking read, filing) are undone with ordinary new changes.
- **Problems** (access expired, the cloud full, no connection for a day) open problems in
  Needs attention with their fixes ([`sync.*`](logs.md#sync)).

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
covered all three providers on real devices and a 50,000-item library on the Pixel 3a. It
also covered 300 randomized runs: 411,569 changes through a cloud folder that lost
requests and listed files late, with clocks up to two hours wrong. Every device matched.

**The merge rules on the real schema** are tested here:

- [`sync/merge.test.js`](../sync/merge.test.js) checks each rule with two or three
  devices exchanging changes in different orders. It covers items fetched again, deleted
  items and feeds, groups, rows and links arriving early, tags, many rows in one change,
  names, pruning, playback positions, changes from a newer version, the Trash, two
  devices deleting the same item, resubscribing with deleted items restored, item types,
  a feed changing an item it already sent, and titles.
- [`sync/simulate.js`](../sync/simulate.js) mixes everything at random. Each run has 2 to
  5 devices with clocks up to two hours wrong, making every kind of change the app makes,
  including the Trash, emptying it, the three ways of resubscribing, items' own types,
  feeds changing items, and titles. They exchange changes in random pieces, late,
  sometimes twice. Devices join from a copy of another's database, and old stamps are
  pruned. At the end it checks:
  - every device matches every other, and a fresh device that applies every change in a
    different order
  - running totals match a recount, the search indexes match the items and titles, every
    item's type and Trash state match its feed, and every link points somewhere real
  - nothing is left waiting
  - no deleted item or feed came back, an item came back under a new key only after its
    old one was deleted, and no item outlived its feed

**On the version 2 library, with every section** (`db/v2/simulate.test.js`, Quality step
2, November 17): four devices through a folder that loses requests and lists late,
snapshots, cleaning up and a device joining late, now making the writes of every section
built since R2 (projects, task edits, repeats, tags and favorites; Saved's tag pages and
order; highlights and their notes; saved views; muted words; settings, Home's shared
layout among them; people's notes, follows and TMDB numbers; shows, episodes and movies;
the Journal's tags and Write about this). 400 runs of 260 steps: every device identical.
The longer runs found one way to fall behind: a device whose first device file hadn't
reached the folder yet was unknown to the others, so one of them removed log files it
still needed. That's what healing is for (below, "Cleaning up"): it reloads from a
snapshot once the gap has lasted three syncs and an hour, and the test now lets the hour
pass at once so the runs show it does.

**Result** (`STEPS=1500 npm run simulate:sync`, October 27, with the Trash, item types,
resubscribing and titles): 300 runs and 284,972 changes; nothing failed. Along the way:

- 767 devices joined from a copy of another's library
- old stamps were pruned 21,758 times
- 6,150 deliveries repeated changes already applied
- 2,733 unsent playback positions were replaced

The rules came into play constantly:

- 52,174 puts refused because the row had been deleted
- 28,552 rows waited for their parent, and 5,827 links for their row
- 415,081 rows went with a deleted parent (counted on every device)

Every device matched every other and a fresh replay, every item's type and Trash state
matched its feed, and no deleted item or feed came back.

## For Phase 3

**Done in slice 1 (November 2026): the engine over a folder on this computer.**

- **Spike 2's transport on the real library.** The library worker's operations
  ([`workers/library-ops.js`](../workers/library-ops.js)) give
  [`sync/syncer.js`](../sync/syncer.js) the outbox, `SyncApplied` and the merge. Pushing
  turns the outbox into log files of up to 5,000 changes, then lets those rows go;
  pulling lists the folder and applies each other device's log files in order, one file
  per transaction, observing each change's stamp. `SyncState.sentSeq` keeps how far this
  device has sent, `SyncApplied` how far it has applied each log.
- **The folder in format 2:** `library.json`, `devices/<device>.json`,
  `logs/<device>-<first>-<last>.seylog`, framed by [`sync/codec.js`](../sync/codec.js)
  with its format header. Files are unencrypted for now; the codec keeps spike 2's
  AES-256-GCM files ready for the passphrase.
- **The folder on this computer** ([`sync/folder.js`](../sync/folder.js)), with the
  interface every place will give (list, read, write and remove, in flat folders).
- **Versions:** a file is applied whole or not at all. One holding a change from a newer
  version (a table, kind or column this one doesn't know) stops that device's log at that
  file, with `sync.newer-version` in the Logs; this device's own changes still go out and
  other devices' logs still apply. A damaged file stops its device's log the same way
  (`sync.damaged-file`) until a readable copy arrives. Changes made here pass the same
  check, so a device never sends what it would refuse.
- **When:** on opening, about 2 seconds after a change, and every 60 seconds, in the tab
  in charge ([`core/sync.js`](../core/sync.js)); one sync at a time in the library worker,
  send first, then receive.
- **Settings → Sync and data** chooses the folder, syncs now, shows the last sync, the
  changes waiting and what stopped the last try, and stops syncing. Problems go to the
  Logs: `sync.unreachable`, `sync.signed-out` (the browser wants permission again),
  `sync.full`, `sync.damaged-file` and `sync.newer-version`; a sync that works ends them.
- **Tidying:** a device merges its own small log files (see [Cleaning up](#cleaning-up)).
- **Tests:** [`sync/syncer.test.js`](../sync/syncer.test.js) runs three devices, each its
  own library and library worker operations, through a folder that loses one request in
  sixteen (some after they worked) and shows new files up to 12 ticks late. They make
  every kind of change [`sync/simulate.js`](../sync/simulate.js) makes, sync in random
  order, sometimes twice in a row or twice at once, go offline and merge their logs. At
  the end every device matches a replay of every log file in a random order, running
  totals match a recount, outboxes are empty, nothing waits, no sync problem is open, and
  a fourth device that joins late matches too. 8 runs of 260 steps: 627 syncs, 130 cut
  short by the folder. Separate tests cover a device offline, a repeated delivery, a
  newer version's change, a damaged file, a late joiner, merging logs around a hidden
  file, and which libraries a device can connect to; app/app.test.js syncs the app in
  Chromium through a real folder handle.

**Done in slice 2 (November 2026): the cloud connectors** (13.1 to 13.4), in
[`sync/cloud/`](../sync/cloud/), ported from spike 2's providers. Box (13.4) was dropped
on December 3, 2026, before launch, at Adam's choice: it offered no narrower permission than
all your files. A device still connected to it is asked to disconnect and choose another
place; its library stays on the device.

- **Google Drive, Dropbox and OneDrive** each give the same place and library folder
  as the folder on this computer ([`sync/folder.js`](../sync/folder.js)), laid out as
  [above](#the-cloud-folder), and fail the same way: a file that isn't there is a 404, full
  storage is the `sync.full` problem, anything else is worth trying again later
  (`sync.unreachable`), and an ended sign-in is `sync.signed-out` with **Reconnect**.
- **Requests** ([`http.js`](../sync/cloud/http.js)) carry the access token, are tried four
  more times with backoff (0.5, 1, 2 and 4 seconds, with a little jitter) when the
  provider is busy (5xx) or the connection drops, wait as long as a rate limit's
  `Retry-After` asks (Google's rate-limit 403 included), up to a minute (longer ends this
  sync, and the next tries again), and refresh a refused token once.
- **Files still on their way** (empty) are passed over in listings, and an empty
  download is "still on its way", as with the folder on this computer. **Late listings** wait as before: a
  device's file that doesn't follow on from what was applied waits for the ones before it.
  Drive allows two files of one name, so where two devices make the Seymour folder or
  `library.json` at the same moment, both settle on the older one.
- **Large files** go up through each provider's resumable or chunked upload, a chunk at a
  time from pieces that can arrive one by one, never whole in memory: Drive in 8 MiB
  chunks, Dropbox's upload session in 8 MiB, OneDrive's in 10 MiB. OneDrive gets
  files up to 60 MB whole instead, in one request, because Microsoft starts removing the addresses its
  upload sessions use on April 1, 2027. After a failure the upload asks the
  provider how far it got and carries on from there; a lost answer to a piece that did
  arrive is noticed the same way. **The interface gains an optional fifth request** for
  this, `writePieces(path, pieces, size, { ifAbsent })`, which the folder on this computer
  has too, and `writeInPieces` works with any place; snapshots use it.
- **Signing in** ([`signin.js`](../sync/cloud/signin.js)): see
  [security.md](security.md#signing-in-to-cloud-storage). The return address is the app's
  own `/connect/done`; tokens are refreshed two minutes before they run out, under a lock
  every tab and the worker share, since Microsoft refuses a refresh token once it's been
  used.
- **Settings → Sync and data** offers what Seymour's relay says is ready
  (`/api/config`), then a folder on this computer where the browser has one, each with
  what Seymour can see there; once connected it shows the provider and the account, with
  **Sync now**, **Reconnect** when the sign-in has ended, and **Sign out**.
- **Tests:** [`providers.test.js`](../sync/cloud/providers.test.js) runs each provider
  against an imitation of its API ([`fakes.js`](../sync/cloud/fakes.js)) with two devices
  syncing through the library worker's own operations, until they match: listings with
  paging, a file listed late and one still on its way, 3 MiB written in 1 MiB pieces with
  one piece's answer lost after it arrived and another refused as busy, replaced and
  refused with ifAbsent; a token refused (refreshed once), 429 with Retry-After, 5xx and
  dropped connections retried, full storage, and an ended sign-in, each a problem until
  fixed. [`signin.test.js`](../sync/cloud/signin.test.js) covers each provider's sign-in
  address, the return (refused from another tab, twice, or too late), the code swap and
  PKCE, the refresh lock, and signing out. app/app.test.js signs in to all four in
  Chromium through Settings, with the providers answered by the same imitations, under
  the real security policy.

**Also done in slice 2 (November 2026): the rest of the transport.**

- **Snapshots** as database files ([New devices](#new-devices)): written by a device on the
  newest version when 10 MB or 30 days of logs have built up since the last, or when a
  device says it's stuck; `VACUUM INTO` in the library worker, emptied of the device's
  parts ([`sync/snapshot.js`](../sync/snapshot.js), as `npm run measure:snapshot`
  measured), streamed out in 1 MiB pieces. The two newest are kept. A new device starts
  from the newest that leaves no gap, keeping the changes it made before connecting; a
  device behind a removed log reloads from one, keeping its unsent changes, Logs,
  settings and offline items. The library worker checks a snapshot beside the library in
  the storage pool and copies it over the open library in one transaction, so the library
  is never half replaced and its file is never removed; the totals are counted and the
  search indexes built in the background. A snapshot that fails its check is passed over.
- **Snapshots go up through the place's `writePieces`** (above), by `writeInPieces`, after a
  first pass works out the size, so the file is never held whole; a place without it
  gets the file whole. Coming in, an optional `readPieces(path)` does the same where a
  place has one (none does yet).
- **Cleaning up** ([Cleaning up](#cleaning-up)): each device removes its own logs once
  every device seen in 90 days has applied them and both kept snapshots include them;
  snapshots beyond the newest two go.
- **The horizon:** device files report sending floors, a horizon and what they've pruned
  to; old stamps are pruned below the library's horizon; changes that would fall below it
  get new stamps before they're sent.
- **The passphrase** ([Encryption](#encryption)): optional, when a library is made or
  later; Argon2id (hash-wasm, 64 MiB, 3 passes) unlocks a random key; every file
  AES-256-GCM with its header bound in, snapshots in numbered pieces with the last marked;
  changing the passphrase wraps the same key again; the unlocked key is kept in the
  device's encrypted store. Joining a locked library asks for it, and Settings → Sync and
  devices warns that a forgotten passphrase means a lost cloud copy before one is set.
- **When:** also when the connection returns, and every 30 seconds to 5 minutes as Settings
  → Sync and data's "Sync every" says (a setting kept on each device, 60 seconds unless
  changed).
- **Tests:** [`sync/syncer.test.js`](../sync/syncer.test.js)'s three devices now also write
  snapshots (some through the folder's pieces), remove logs, prune stamps, and a fourth
  joins from a snapshot; the replay applies every log file ever written, removed ones
  included. 8 runs of 260 steps: 579 syncs, 135 cut short by the folder, 19 snapshots kept
  at the end, 14 of 24 devices' first logs cleaned up, every device pruned, and every late
  device started from a snapshot; `SEEDS=40` passed too. Separate tests: a new device
  from a snapshot then the logs after it; a device away 100 days behind removed logs that
  reloads, keeping its offline changes, a change made while the snapshot downloaded, its
  settings, a feed's fetching state and its Logs (renumbered); a stuck device that gets a
  fresh snapshot; a snapshot with a trigger of its own refused, and one from before a table
  was added brought up to date. [`sync/passphrase.test.js`](../sync/passphrase.test.js):
  the Argon2id settings, a wrong passphrase or another library's refused, a piece altered,
  reordered, dropped, added, cut short or moved from another snapshot refused, a library
  locked from the start, changing the passphrase, and locking one later. app/app.test.js
  starts a browser from a snapshot made in Node, keeping its own change, has it write one
  in the storage pool for a stuck device, and starts a third device from that.

**Left:**

- **Each provider on real devices through the app** (spike 2 proved Google Drive,
  Dropbox and OneDrive), including Drive finding the Seymour folder after it's moved.
- **`readPieces`** for the folder on this computer and each provider, so a snapshot
  coming in is never held whole either.
- **Moving a device to another library.** A device that has synced with one library
  can't connect to another yet: the changes it already sent would never reach the new
  one. The same library moved to another folder is fine. (Snapshots make this possible:
  start the new library from a snapshot of this device's.)
- **Choosing among several libraries** in one folder, and the rest of the connecting flow
  ([flows.md](flows.md#connecting-cloud-storage)); today a device joins Personal, or the
  first library there, or makes Personal. Setup's cloud storage step, and the Reconnect
  banner.
- **Open Dropbox** (or Drive, OneDrive) as the `sync.full` problem's fix.
- **Background sync on Android.**
- **The outbox:** the Undo period for deletes. (Replacing unsent playback positions,
  `SyncOutbox.Coalesce`, is done.)
- **Duplicates:** detecting them on arrival, and the two merge actions.
- **The fetcher:** working out keys with `feedKeyToAdd` and `itemKeyToFetch`, and
  sending an item again when its feed changes it.
- **On the phones:** how long making and loading a snapshot of a 100,000-item library
  take in the storage pool, and how much memory they use.
- **Two devices locking a library at the same moment:** the second `library.json` wins.
  The first device asks for the passphrase that won, but the files it wrote in between,
  encrypted with a key nobody else has, stay refused by the others: encrypting a device's
  files again under a new key is still to do. Removing a passphrase isn't offered.
