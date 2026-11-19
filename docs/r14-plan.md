# R14: Sync and devices (plan)

Written November 18, 2026, after Quality step 4 found that the rebuild has no screen to
turn sync on or make a backup (docs/quality-plan.md, "Found"). Adam said go the same
night, ahead of the Android app (Quality step 5). The engine is built and proven
(docs/sync.md: the cloud folder, merging, snapshots, encryption, the two-device runs);
this slice puts it in front of people. Each step is one pull request, merged at Adam's
go-ahead; device checkpoint 12 follows the last.

## What's approved, and what's prototyped first

- **Approved in round 1, built as it is:** Settings → Sync and devices (This device: its
  name, Cloud connected or not, Connect a cloud or Disconnect, Device-only mode; Devices,
  each with Last seen and Remove; how conflicts settle; On disconnect: keep everything,
  clear what was synced, or clear everything); Import and export → Backup (The whole
  library as one file: Back up now, Restore, Last backup); Privacy → Remove Seymour's
  folder from my cloud; the panel's sync line (Synced 2 min ago, Syncing, Offline with
  changes kept); Needs attention's sync lines.
- **Prototype round 6, reviewed before it's built:** what round 1 shows only as a button.
  - Connect a cloud: pick Google Drive, Dropbox, OneDrive, Box, or a folder on this
    computer; what each can reach, said before you sign in; signing in; then a new
    library (with or without a passphrase, said plainly that a lost passphrase can't be
    recovered) or the one already there.
  - A second device: connect to the same cloud, unlock with the passphrase, the library
    arriving from the snapshot, then searching while the index builds.
  - Change or remove the passphrase; a passphrase typed wrong.
  - Devices: Remove, and what the removed device sees; Disconnect with its three choices.
  - Back up now (the file, and what's in it) and Restore (what's in the file, before
    anything changes; replace this library or cancel).
  - The sync line's states, including waiting changes and a sign-in that expired, and
    their Needs attention lines with Reconnect.

## Steps

1. **Connect and sync.** The sign-in for each provider and its return (`/connect/done`,
   sync/cloud/signin.js), a folder on this computer (Chrome and Edge), a new or existing
   library, this device's name; sync when Seymour opens, after a change, every minute and
   when the connection returns; the panel's sync line; Disconnect with its choices.
2. **The passphrase.** Lock a library, unlock it on another device, change it; the
   wrong-passphrase and lost-passphrase paths.
3. **Devices.** The list with Last seen, Remove, Device-only mode; Copy to my other
   devices (per-device settings and layouts, once).
4. **Backup and Restore.** The whole library as one file (core/backup-tables.js) and
   Restore into a fresh browser, checked first (db/file-check.js); Last backup.
5. **When sync goes wrong.** Needs attention and the Logs for an expired sign-in (with
   Reconnect), a full cloud, no sync for a day, two devices disagreeing; Remove Seymour's
   folder from my cloud.

Each step runs the two-device tests against the real screens, and the privacy policy and
terms are updated in the same pull request as what they describe (sync and backups are
back; the Google Drive permission; Box's broader one).

## Decided here (Adam, November 18)

- **Everything syncs.** Round 1's What syncs switches are left out: the engine syncs the
  whole library, and syncing only parts would let devices disagree in ways that are hard
  to repair. Device-only mode stays, and per-device settings and layouts stay on each
  device unless copied. Partial sync is on the list for later.
- **Sync on cellular waits for the Android app,** which knows the network for certain; a
  web page can only guess, and only in Chrome on Android.
- **Prototype round 6 before building,** for the screens round 1 showed only as a button.

## Proposed (Adam reviews with round 6)

- **Google Drive's folder** is `Seymour` in My Drive, which you can move anywhere in your
  Drive; Seymour finds it wherever it goes (the folder picker was dropped,
  docs/security.md).
- **Backups are made by hand,** with Last backup on Settings and a gentle reminder in
  Needs attention after 30 days for a library that doesn't sync. Automatic backups to a
  folder on the computer can follow later.
- **The order of providers** in Connect a cloud: Google Drive, Dropbox, OneDrive, Box, a
  folder on this computer (the Features tab's order).

## As built

- **Step 1** (November 19): Connect a cloud in Settings → Sync and devices offers the
  clouds the relay is set up for, and a folder on this computer where the browser can
  (Chrome and Edge on a computer). Signing in goes to the provider's page and back to
  `/connect/done`; then the place is looked at first (`syncPeek`, workers/library-ops.js
  `peekPlace`), so the sheet says "a new library" or "Join your library" (its name, when
  it last changed and on which device, how many devices, locked or not) before asking
  for anything. A new library takes the name you give it (Personal unless you give one).
  A locked library's devices are counted but not named until it's unlocked, since their
  files are encrypted. Syncing runs when Seymour opens, about 2 seconds after a change,
  every minute, when the connection comes back and when you come back to the page; never
  in Device-only mode. The panel's line says Synced, Syncing, Offline with changes kept,
  or the trouble in a few words, and opens Sync and devices. Disconnect keeps everything
  on this device; its other two choices (clear what came from other devices, clear
  everything) and deleting the cloud folder come with Devices in step 3, where the engine
  learns them. The privacy policy and terms say sync is back.
- **Step 2** (November 19): Sync and devices has a Passphrase card once a device is
  connected: Off with Set a passphrase…, or On with Change…. Setting one checks it's four
  or more words or 16 characters and typed the same twice, then locks the library
  (`syncLock`): from the next sync every file is encrypted, earlier files are encrypted
  again in place and a fresh snapshot replaces the old ones. Another device that syncs
  after that finds it locked: its card says Locked on another device and asks for the
  passphrase once (`syncUnlock`), with Forgot the passphrase? under it, and the panel's
  line says so meanwhile. Changing it asks for the current one (`syncChangePassphrase`
  wraps the same key again), so the other devices carry on without asking. A passphrase
  is never kept in a draft; its fields empty when the sheet closes.
  Round 6's **Remove the passphrase** isn't built yet: other devices refuse a library
  whose library.json stops saying it's locked (the rule in `libraryKey`), which is what
  stops someone with access to the cloud folder from switching the encryption off.
  Removing it needs proof only a device holding the key can make (see the pull request).
- **Step 3, first part** (November 19): the Devices card lists this device (This one,
  Now) and the others, newest first, with Last seen (from their device files, read when
  Seymour opens and every 10 syncs). Remove… says what happens and offers Remove and
  change the passphrase for a locked library; the device is marked at once, and stops
  syncing the next time it opens, keeping its library and saying which device removed it
  (docs/sync.md, "Removing a device"). Copy to my other devices sends this device's own
  settings and layouts once. Device-only mode is the setting under the cards, as built in
  step 1. Disconnect's other two choices, deleting the cloud folder and Remove the
  passphrase (with its proof, decided November 19) are the second part.
- **Step 3, second part** (November 19): Disconnect opens a sheet with round 6's three
  choices (keep everything; clear what came from other devices; clear everything on this
  device, asked once more) and Also delete Seymour's folder, which stops the other devices
  too. Remove the passphrase asks for the current one and leaves a proof made with the
  key, which the other devices check before carrying on without asking (docs/sync.md,
  "Encryption"). Privacy's Clear all data and Remove Seymour's folder from my cloud use
  the same pieces in step 5.
- **Step 4, first part** (November 19): Settings → Import and export → Backup. Back up now
  makes the file first (a copy as a snapshot is made, with everything made here whether
  it has synced or not; Seymour's file format, compressed, not encrypted) and shows its
  name, size and what's in it, then Download saves it; Last backup under the card. Restore
  reads the file's header to show when and where it was made and what's in it before
  anything changes, then checks the whole file (every page and every link between rows)
  and replaces the library in one step, keeping what's this device's alone; the device
  starts again as one that never synced, so connecting it afterward starts a new library
  from the restored one. A device that syncs disconnects first for now; Restore on every
  device at once is the second part. Found on the way: snapshots carried the query
  planner's statistics, which the file check refused, so a new device fell back to the
  logs; the check now drops them.
- **Step 4, second part** (November 19): Restore on a device that syncs says every
  device gets the restored library and what changed since is gone everywhere, then
  Replace on every device. The library starts a new epoch (docs/sync.md, "Restoring a
  backup"): library.json says so and the old files go; every device reads library.json at
  every sync, starts again from the restored library's snapshot, and carries on.
- **Step 5** (November 19): Needs attention has a Sync and backups group: an expired
  sign-in (Reconnect signs in again and syncing carries on), a full cloud, the passphrase
  another device set (Enter the passphrase), this device removed, the library deleted
  from the cloud (new problem `sync.gone`), a newer Seymour on another device (Update), and
  a day without reaching the cloud (Sync now; a passing failure waits until it has lasted
  a day). A library only this device has gets No backup yet / No backup in 30 days, with
  Back up now and Snooze a week; one that syncs doesn't, since the cloud has a copy.
  Privacy has the Clear card: Clear all data on this device (asks, then asks again) and
  Remove Seymour's folder from my cloud, both built on Disconnect's pieces. Left for
  later: "two devices disagreeing" in Needs attention, which needs the merge to report
  conflicts a person would notice (docs/quality-plan.md, "Found").
