# Security and sync for the planned library

A design review and the rules for building it (December 24, 2026). It starts from what already works: the sync engine in
[docs/sync.md](../../../docs/sync.md) (change files, stamps, merging, snapshots, conflicts, passphrase), which is tested and
stays. This page says what the plan changes: a password is no longer optional, the copy on the device is encrypted too,
and some lists stay on one device.

## In plain words

- **Your password makes a key that opens another key.** A random *library key* encrypts everything. Your password, each
  passkey and your recovery sheet each hold their own locked copy of it. Seymour keeps only the locked copies.
- **Lose all of them and the library is gone.** Nobody can reset it, so setup asks for a password and then a printed sheet.
- **Your cloud folder only sees scrambled files.** It can tell that you use Seymour, how many devices, when, and how much.
- **Each device keeps a whole copy and works offline.** Devices swap small encrypted change files. The newest change to
  each field wins, and a lost value you typed is kept for 30 days to bring back.
- **A few lists stay on one device** until you say otherwise: cycle and birth control, pregnancy, recovery, ballot notes.
  Everything attached to them stays too.
- **Locks inside Seymour are doors, not safes,** unless a module has its own password. Hiding a module protects from a glance.
  It doesn't protect from someone who has your password and looks around.
- **Removing a device can't erase it.** It stops new changes from reaching it. What it already had, it still has.

## What it protects against

| Someone who | Can they read the library? |
|---|---|
| Runs or breaks into your cloud storage | No, unless they guess the password. They can delete files, or put back old ones |
| Finds or copies a locked device or browser profile | No, unless they guess the password |
| Uses your device while Seymour is open | Yes, except modules with their own password |
| Knows your password and has a device or the folder | Yes. Only a new library key stops what comes *next* |
| Is signed in to the account that copies your passkeys | Possibly: it is the same as having the passkey |
| Controls the device (spyware, a harmful browser extension, a managed work computer) | Yes. No web app can stop this, and Seymour must say so |

## 1. Keys and locks

### What current guidance says

| Subject | Guidance (checked December 24, 2026) | What Seymour uses |
|---|---|---|
| Password to key | [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html): Argon2id, at least 19 MiB and 2 passes, 1 lane. [RFC 9106](https://www.rfc-editor.org/rfc/rfc9106) for less memory: 64 MiB, 3 passes, 4 lanes, 128-bit salt, 256-bit result | Argon2id, **64 MiB, 3 passes, 1 lane**, as `sync/codec.js` does today (browser WebAssembly runs one lane at a time). 0.8 s on a Pixel 3a |
| Fallback | OWASP: PBKDF2-HMAC-SHA256, 600,000 rounds | None. If Argon2id can't get memory, say so; never quietly use less |
| Password length | [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b/authenticators): 15 characters or more when it is the only factor, no rules about symbols, no forced changes, a blocklist, allow paste and password managers | The same |
| Passkeys | [WebAuthn PRF](https://developers.yubico.com/WebAuthn/Concepts/PRF_Extension/Developers_Guide_to_PRF.html): treat the result as raw material for HKDF, and use it to wrap a random key, never as the data key | The same |

### The keys

```
password      -> Argon2id ------------------\
recovery code -> Argon2id -------------------> 256-bit wrapping key -> opens WrappedKey -> library key (random, 256 bits)
passkey       -> PRF -> HKDF-SHA-256 -------/

library key -> HKDF-SHA-256, one "info" word each:
   seymour/v1/db      the database on this device
   seymour/v1/sync    change files, snapshots and backups in the folder
   seymour/v1/files   attachments, on the device and in the folder
   seymour/v1/names   HMAC for file names, so a name never gives away a file's checksum
```

An export you make by hand uses its **own** password and a fresh random key, not the library key.

1. **Library key:** 32 bytes from `crypto.getRandomValues`, made once at setup, before any row is written.
2. **Wrapping:** AES-256-GCM, a new random 12-byte nonce each time. Bind in (additional data): library ID, the method's Key,
   `KeyNumber`, `ModuleCode` or empty, and `seymour/wrap/v1`. A wrapped copy moved elsewhere then fails to open.
3. **Password:** normalize to NFC. Minimum 15 characters, maximum at least 128. Offer six random words from a shipped list
   of 7,776 (about 77 bits). Refuse anything on a shipped blocklist of common passwords, and the person's own name, birthday or "seymour".
   No symbol rules, no expiry, paste allowed. **Test strength on the device; never send the password or part of its hash.**
4. **The salt** is 16 random bytes, new each time a method is set. For a passkey it is the 32-byte PRF input.
5. **Raising the settings later:** when a stored setting is below the current one, wrap again after the next right password.
   Read settings within limits (8 MiB to 2 GiB, 1 to 20 passes) so a changed lock file can't freeze the device, and
   **refuse settings below 19 MiB and 2 passes**, so nobody can weaken it.
6. **Never store or log** a password, recovery code, PRF result, wrapping key or raw library key. Keep the open key only in the
   library worker's memory, and overwrite byte arrays after use. JavaScript can't promise memory is wiped; the help page says so.

### Where the lock lives

`LibraryLock` is *inside* the encrypted database, so it can't be what opens it. The working copy is a small unencrypted
**lock file**: `library.json` in the cloud folder and the same file beside the database on each device. It holds, for each
method, exactly what `LibraryLock` holds except labels and dates. Rules:

- The file is the truth. `LibraryLock` is `@device`: filled from the file after unlocking, for the "How it's locked" page.
- Write the new file beside the old one, read it back and **open the key with it**, then replace. Keep one old copy until then.
- It gives away: that this is a Seymour library, how many ways it opens, passkey IDs, and whether a module has its own lock.
  So a module's method is written there as a random ID, never as `F06`. The code sits only in the table.
- Labels ("Fingerprint on the laptop", "Paper in the fire safe") stay in the table and never go in the file.

| `KeySettings` for | Value |
|---|---|
| Strong phrase, Recovery sheet | `{"v":1,"memoryKiB":65536,"passes":3,"parallelism":1,"wrap":"A256GCM","iv":"…"}` |
| Passkey | `{"v":1,"kdf":"HKDF-SHA-256","info":"seymour/v1/passkey","wrap":"A256GCM","iv":"…","rpId":"…"}` |

### Passkeys

- **Support** ([Corbado's tests](https://www.corbado.com/blog/passkeys-prf-webauthn), updated December 16, 2026):

  | Where | Works |
  |---|---|
  | iPhone, iPad (iOS 18+), Mac (Safari 18+, Chrome 132+, Firefox 139+) | Yes, in Apple Passwords. Avoid iOS 18.0 to 18.3, which could lose data when a phone signs in another device |
  | Android (Chrome, Edge, Samsung Internet; Firefox 149+) | Yes, in Google Password Manager |
  | Windows 11 with the February 2026 update | Yes: Firefox 148+, Chrome and Edge 147+ (146 only when signing in, not when creating) |
  | Windows 10, older Windows 11 | Windows Hello: no. A security key: only on Windows 11 |
  | 1Password, Proton Pass, Keeper, Enpass | Yes in those tests. Bitwarden is unreliable; Dashlane and NordPass don't return it |

- **Never trust the browser's "supported" flag.** Create the passkey, then **sign in with it at once and open the key with the
  result**. Only then save the row. If no PRF result comes back, say "This passkey can't lock Seymour" and save nothing.
- Create with `residentKey: 'preferred'`, `userVerification: 'required'`, `extensions: { prf: {} }`; sign in with `evalByCredential`
  and the method's `Salt`. Always require user verification: a security key gives a **different** result without it.
- The challenge is random and thrown away. No server checks the signature. The passkey is a key holder here, not a sign-in.
- Read the "backed up" flag into `IsCopiedByMaker`, and show: "Anyone signed in to that Apple or Google account may be able to open this."
- **A passkey belongs to one web address** (`rpId`). If Seymour moves to a new address, every passkey stops working. Settle the
  final address first, and always keep a password.
- **At least one password must always be active.** A passkey can be deleted by its maker's app without Seymour knowing.

### The recovery sheet

- 160 random bits, printed as 32 characters in groups of four (Crockford base32: no I, L, O or U), plus a check character.
- It is a full key. The sheet says so, and "Keep it where you keep your will, not with this device."
- Made once and never shown again. `SheetPrintedAt` when printed; `SheetConfirmedAt` when two groups chosen at random are typed back.
  Remind until confirmed. Compare on the spot and discard; never store any of the code. X-48's "keeps only a way to check it"
  means `WrappedKey`: the right code opens it.
- Print through the browser's print dialog. Don't put it in Attachments, `SentDocuments`, the clipboard or a file name.
- Making a new sheet turns the old one off.

### Changing the password, and when someone else knew it

| You want to | What happens |
|---|---|
| Change your password | Ask for the current one, wrap the **same** library key with the new one, replace the lock file. Quick; nothing else changes |
| Shut out a person or a device ("Someone else may have it") | A **new library key**, below |

**A changed password doesn't shut out anyone who already had the old one.** An old `library.json` (cloud services keep old
versions) opens with the old password and gives the same key. The change-password page must ask "Could someone else know the old one?"
If yes, make a new library key:

1. Ask for a **new** password. Make a new library key, `KeyNumber` + 1.
2. Wrap it with the new password only. Set every passkey and sheet to `IsActive = 0`: they can't be wrapped without being used
   again. List them with "Set up again".
3. Rewrite the lock file, this device's database and files, then a fresh snapshot. Then remove older logs, snapshots and backups
   from the folder, and tell the person to empty the cloud's trash and old versions, with the page for their provider.
4. Other devices find a higher `KeyNumber` and ask for the new password. Their unsent changes are kept and sent after.
5. Survive interruption: keep both keys (each wrapped by the new password) until every file is rewritten; then drop the old one.

### Adding and removing a device

- **Add:** connect the cloud folder, read `library.json`, unlock with any method, load the newest snapshot. The device makes its
  random ID (the Key of its `AppDevices` row, used in its file names). Every other device shows "A new device opened your library: …".
- **Tidy up a device you still have:** erase it from that device: database, files, caches, key store, service worker; then `RemovedAt`.
- **Lost or in someone else's hands:** `IsTrusted = 0` **and** a new library key, **and** end Seymour's access at the cloud provider
  (Google drops every device at once, so the others sign in again). The switch alone stops nothing. The button does all three, and says
  what the device may still hold. If it ever opens online, it locks and offers to erase itself. That is a courtesy, not protection.

### Locks on a module or record

| `LockLevel` | What it does | What it really is |
|---|---|---|
| None | Opens with the library | |
| Ask again | After `AskAgainMinutes`, asks for the password or passkey | A door. The data is readable to the open app |
| Second check | Asks every time. `RecordMarks.IsLocked` works the same | A door |
| Its own method (`LibraryLock.ModuleCode` filled) | A **separate key** the library key can't open | A real lock |

- Check a door by opening `WrappedKey` again, never by comparing with something stored.
- **A real lock needs its own encrypted database file.** Its rows, dates, money, search words, reminders, history, tags, marks and
  files all go in that file. Main-library rows never name it. Links across the two files are by Key and are resolved only while both are open.
  SQLite doesn't check foreign keys across files, so the write function must. While locked, Home, search, rules and yearly cost act as if
  it were empty and say nothing. **The current tables can't do this in one file.** Until the second file is built, F06-09 must say
  "asks again", not "its own lock".
- A module password has no way back unless it gets its own sheet. Say so before it is set. Never offer the library password as a way in.
- `FailedTries` is for showing only. Anyone with the file can guess without Seymour, so the strength is Argon2id and the password.
  On screen, wait 1, 2, 4 … up to 60 seconds after five wrong tries. **Never erase after wrong tries**: a child or an angry partner could use it.

### Lock timing

- Lock after 15 minutes away by default (1 on a shared device), on "Lock now", on quick exit, and when the page reloads.
- Don't keep the open key between visits. Today `security/secrets.js` keeps an unusable-outside key in IndexedDB so sync never asks again;
  with that, the library would open **without** a password, against the promise. A passkey makes opening quick.
- Cloud sign-ins and AI keys stay in that key store, now also encrypted under a key from the library key.
- A locked tab shows only "Seymour" as its title, clears the page from memory, and its address holds no record name.

## 2. Encrypting the copy on the device

- **SQLite runs in a worker on the browser's private file system** (`opfs-sahpool`), as now. It needs no special headers and
  [works in all major browsers since March 2023](https://sqlite.org/wasm/doc/trunk/persistence.md); one connection, so one tab is in charge. Private windows may not keep it.
- **SQLite's own free build doesn't encrypt.** SQLite reads pages without waiting and the browser's encryption makes you wait, so page
  encryption must be inside the WebAssembly. Use [SQLite3 Multiple Ciphers](https://utelle.github.io/SQLite3MultipleCiphers/) (default
  ChaCha20-Poly1305; also encrypts journals) with the raw `db` key, not a passphrase.
- **Test this first; the plan depends on it.** Published projects run it in browsers, but I found no official statement that it works with
  `opfs-sahpool`, and at least one report of an encrypted file that wouldn't reopen in another file layer (wa-sqlite issue 104;
  I couldn't read its details). Check on a Pixel 3a and an iPhone: create, close, reopen, kill mid-write, load a snapshot (the pool's import
  looks for SQLite's plain header, which an encrypted file lacks), change the key, 100,000 rows, search speed.
- **If it fails:** keep SQLite in memory and save encrypted pieces. Slower to open and heavier on phones, but still encrypted.
  Don't ship with an unencrypted file.
- Settings: `temp_store = MEMORY`, `secure_delete = ON`, `foreign_keys = ON`, `trusted_schema = OFF`. `VACUUM` after erasing a private list.
- **Everything else on the device counts too:**

| Place | Rule |
|---|---|
| Attachments (today plain, in Cache Storage under their checksum) | Encrypt in 1 MiB pieces as snapshots are; name by HMAC |
| Service worker's cache | Only Seymour's own files and public pictures. Pictures for hidden or private records: never |
| IndexedDB and localStorage | Nothing from the library. Theme and text size only |
| Addresses and tab titles | Random Keys only, never a record name. Hidden modules: `/` and "Seymour" |
| Browser history | A hidden module replaces the current entry instead of adding one |
| Form fields | `autocomplete="off"` and `spellcheck="false"` on every `@blur` field: some browsers' spelling help sends the text away |
| Errors and `Logs` | Table and field names only, never values |
| Clipboard | Copy only on a tap; say that other apps can read it |

- Ask for lasting storage (`navigator.storage.persist()`) after setup. Safari [erases a site unused for seven days](https://developer.mozilla.org/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)
  of browsing. With `IsStoragePersistent` false and no sync folder, ask for a backup in the first session.

## 3. Sync

### What is built (January 1, 2027)

Your devices can share one library through your own Dropbox, Google Drive or OneDrive, or a folder (Chrome or Edge), **off until someone turns it on**
under Backup and devices.

| File | Does |
|---|---|
| `merge.js` | Puts changes from several devices together. Any order, any number of times, the same library. `RUNS=3000 node --test next/library/merge.test.mjs` tries 3,000 made-up ones |
| `stays.js` | Decides what never leaves this device. Every way out asks it |
| `sync.js` | Swaps sealed files through a folder that may be slow, late or fail after it worked. Takes any place `sync/folder.js` or `sync/cloud/` gives |
| `library.js` | `lockFile()` and `join()` let another device open the same library with the same password. `follows()` takes over a password changed elsewhere, only when whoever wrote it had the library open |
| `app/core/together.js` | Between the open library and `sync.js`: what to tell, what to put in. What is typed while a round runs is never written over |
| `app/ui/devices.js` | Turns it on and off, and runs a round after a save, every two minutes, and when the window or connection comes back. One window does it for all |
| `app/cloud.worker.js`, `app/ui/cloud.js` | The one part that reaches a cloud, with `sync/cloud/`. It is served with its own rule that allows those three, so the page itself still reaches nobody but Seymour. It gets sealed files and the sign-in, never the library or its key |
| `browser/clouds.mjs` | A computer and a phone through each of the three, against `sync/cloud/fakes.js` |
| `browser/devices.mjs` | Two real browsers and one folder: joining, both ways, a restart, a changed password, stopping |

Where they differ from the plan below, and why:

- **Changes are stamped with when they were made, not when they were sent.** A phone that was offline all day can't win over what you typed since.
- **A snapshot is merged, not loaded.** Merging whole libraries gives the same answer as merging their changes, so no device ever starts over and
  old deletions never have to be forgotten.
- **Two rows that may exist only once show as one, and both stay underneath.** Nothing is moved or deleted to join them, so every device agrees
  without asking. Rows keep random Keys.
- **`Status` and its dates are separate groups.** Together, paying a bill on the phone would undo a date fixed on the laptop.
- **Change files use the library key itself,** each bound to its library and its name, instead of a second key made from it. The open key can't be
  read out of the browser, so no key can be made from it.
- **When two devices change the same field before they meet, the newer one counts.** The other goes in that record's history, on the device where it was written over,
  with Put back (`Together.remember`), and a message names the record.
- **Photos and small PDFs sit in their row, so they go with the changes.** Bigger files and recordings go through `files/<key>.sey` (`library/share-files.js`): sealed,
  bound to the library and the name, sent once and fetched once. The row decides: one that stays here keeps its file here, and one deleted for good or made private
  takes the file out of the folder. The name is the row's random key, so the folder shows how many files there are and how big, nothing else.
- **The Trash empties after the days you chose, or when you say so** (`core/emptying.js`). A record takes its parts, marks, tags and history along; one that
  something you still have needs stays, and says what needs it. With sharing on, it waits until this device has heard from the others, so nothing they put back is lost.
  Someone whose details you erased (K07) also leaves the history then: their old name, and the old words of the notes it was taken out of.
- **A cloud's sign-in is kept sealed in the library,** and a renewed one is used only after it is saved. Signing in leaves the page, so the library locks;
  the sign-in page comes back to `/connect/done`, and `app/new-app-return.js` sends the new app's sign-ins on to it without the one-time code in the address.
- **What was written is noted in the same step as the write** (`sync-touched`), so closing the browser in the middle forgets nothing.
- **Times a service was last asked stay** with the device that asked. They would otherwise go back and forth forever.
- **The lock file in the folder is as strong as your password.** Whoever can open the folder can try passwords against it, as with a saved copy.
- **`ChangeBatches` stay** with the history they describe: their labels hold titles.
- **Settled, with no setting to change it:** protection orders, crime victim, custody safety and immigration records stay, with everything that points to them
  and the papers, events and payments they point to.

Not built yet: joining a second device, the counts that should add up, files and photos, keeping a lost value for 30 days, and the screens.

### What the tables hold

| Table | Holds | Goes to other devices |
|---|---|---|
| `AppDevices` | One row a device; its Key is the device's ID in file names. A device writes only its own row, except trust and removal | Yes, but never `IsThisDevice` |
| `SyncFolders` | This device's connection and its last problem. The sign-in is in the key store | No (`@device`) |
| `LibraryLock` | A picture of the lock file | No (`@device`) |
| `RecordChanges` | History to read and undo | No (`@device`): each device writes its own as changes are made and arrive |
| `ChangeBatches` | One undoable step | Yes, unless any row in it stays |
| `Records`, `RecordDates`, `RecordMoney`, `RecordsSearch` | Worked out from the rows | Never. Each device makes its own |

**`RecordChanges` can't be the thing that travels.** `Added` rows have no values, hidden modules leave values empty, and the
prototype writes links as this device's numbers (`store.js`, `keep()`). Keep the engine's own bookkeeping tables, made by the tool like
`Records` and never shown: `SyncOutbox` (waiting changes), `SyncClock` (a stamp per row and group), `SyncApplied`, `SyncSeen`, `SyncWaiting`
(links whose row hasn't come), `SyncHeld` and `SyncHeldIn`. The row, its registry rows, its history and its outbox entry are saved in **one
transaction**. `RecordChanges.SyncedAt` only mirrors the outbox for the "waiting" count.

### What a change says

`{ h: stamp, o: put | set | del, t: table, k: Key, v: { column: value }, b: batch Key }`. Files, framing, 5,000 changes a file,
snapshots, clean-up and conflicts are as in docs/sync.md.

- **The stamp** (`SyncOrder`) is 26 characters: 9 for the time and 5 for a counter in base 36, then the 12-letter device ID. Compared as text.
  A device that sees a stamp ahead of its clock makes its next one later still. **Refuse to move the clock more than 24 hours ahead**: hold that
  file and say whose clock is wrong, or one bad device wins every conflict for years.
- **IDs never leave a device.** Every link goes as the other row's `Key`. That includes links hidden in text: `Filters`, `FieldValues`,
  `AnswersJSON`, `GuessFields`, `FilledValues`, `KeptValues`, old and new values, exports. Store Keys in those columns from the start.
- A link to a row that hasn't arrived waits in `SyncWaiting` and shows as empty (`Records.IsMissing`). A required link: hold the whole row.
- **Order doesn't matter.** Two devices with the same change files have the same library. Keep `sync/simulate.js` and run it on the new tables.

### Keys

- Rows with no natural name: a random UUID.
- **Rows that can exist only once get a Key made from what makes them unique,** or two offline devices make two rows and the second breaks
  SQLite's unique rule. 459 tables have such a rule. Key = first 26 characters, base32, of SHA-256(table | each value, links as Keys).
  "Me" is always `me`. `Settings` use `SettingKey`, `ModuleSettings` the code, `RecordMarks` the type and Key, `RecordTags` all three.
- When a unique value is changed later and two rows collide, merge them: the smaller Key stays, each group takes its newer value, links move,
  and the other row is deleted with `MergedIntoKey`. Every device reaches the same answer. Tell the person when they typed both.
- **A row a rule makes gets its Key from the rule run:** `DedupeKey` + step number + loop row. `RuleRuns` uses `DedupeKey`. Otherwise two devices
  that both do the daily check make every task twice.
- **Rules run only where the change was made,** never while applying someone else's. The daily pass waits until sync has caught up, or 60 seconds.

### Which value wins

The newest stamp wins **for each group of columns**. A build step writes the group of every column and a test fails if one is missing:

| Columns | Rule |
|---|---|
| Any column not below | Its own group; newest wins |
| `EntityType` + `EntityKey` (and any pair like it); a pair of latitude and longitude; amount + currency; value + unit | One group: never half of each |
| Columns named together in `oneof`, `atmostone` or `check` (447 tables) | One group, so a merge can't break the rule |
| `Status` with the dates its `@done` lines name | One group |
| `TrashedAt` | Its own group. Editing a trashed row doesn't bring it back; restoring is a newer change |
| Text you write (notes, body, answers) | Newest wins, and the other version is kept 30 days with Keep both |
| Counts that go up (`OpenCount`, `SpamCount`, `UseCount`, `AcceptedCount`, `ReviewCount` …) | Send each device's own part; show the sum. Newest-wins would lose taps |
| Amounts on hand (`QuantityOnHand`, balances) | Newest wins, both sides kept when they clash; better, a ledger row for each use |
| Worked-out columns (`NextDueDate`, `RemindAt`, `HoursSlept`, `CurrentValue` …) | Not sent when Seymour worked them out. If the person typed over it, sent as a normal change |
| Seen, opened, position | Largest time wins; no conflict is shown |
| `IsThisDevice`, `WaitingChanges`, sizes, `FailedTries` | Never sent, or only by the device they describe |

### Deleting

- Trash is an ordinary change. Children aren't trashed one by one; they hide with their parent.
- Emptying the Trash sends `del`, which is **final** on every device and takes `@part` rows with it. Keep the Key and the stamp forever.
- If another device restored the row meanwhile, it stays deleted, but that device offers "Keep a copy" (a new Key).
- `Erase` (F05-23, private lists, "remove from other devices") is `del` with `erase: true`: each device also deletes the row's
  history, marks, tags, reminders, conflicts and files. The old change files go at the next clean-up, not at once. Say so.
- Undo on a synced row is a new change back to the old values.

### Different versions

- **New versions only add** tables, columns and choices. A changed meaning is a new column.
- A change naming a table, column or **choice** the device doesn't know is refused whole. Reading that one device's file stops there with
  "Newt's tablet uses a newer Seymour"; its own changes still go out. It carries on after updating.
- Only a device on the newest version writes snapshots. `AppDevices.LibraryVersion` says who is behind.
- docs/data-model.md now lets a device start afresh on update. Once private lists live on one device, that would destroy the only copy.
  **Before the first real use of a private list, starting afresh must end** and migrations begin.

### Files

`Attachments` syncs the name, type, size and checksum; the bytes follow as encrypted files under a random name. `FileURL` differs by device, so it isn't sent.
Check the checksum before keeping a file. A file goes only when no row that syncs uses it. Files of private rows never upload.

## 4. Records that stay on one device

### Which

| Setting (kept on each device, off) | Tables |
|---|---|
| `sync-cycle` | `CycleLog`, `BirthControl`; and the columns `HealthProfiles.CycleStage`, `TypicalCycleDays`, `TypicalPeriodDays` |
| `sync-pregnancy` | `Pregnancies`, `PregnancyBabies`, `PregnancyTimers` |
| `sync-recovery` | `CravingLog`, `RecoveryPaths`, `RecoveryReasons`, `RecoverySlips` |
| `sync-ballot-notes` | `BallotChoices` |
| No setting; never syncs | `PrivateQuizzes`, `PrivateQuizAnswers`, `BenefitMatches`, `EarlySignRules`, every other `@device` table |
| You choose | A record (`RecordMarks.StaysOnDevice`) or a module (`ModuleSettings.SyncChoice`) |

- **Legal matters sync by default.** Losing a court date hurts more, and a lawyer's deadline belongs on every device. Exception: protective
  orders, crime victim, custody with a safety concern and immigration start with `StaysOnDevice`, hidden and quiet, with one line
  saying that this device is then the only copy.
- **Both devices must agree.** A device sends a private list only if its own setting is on, and keeps one it receives only if its own is on. The
  switches are under Backup and devices once sharing is on. Turning one off takes those rows from the others and keeps them here.
- **The only copy is a risk.** The cloud's automatic backup leaves these rows out, so "never leaves this device" stays true. A backup made by hand
  includes them. Show "Not in your cloud backup: 3 private lists" beside the backup button, and remind monthly.

### The rule that stops leaks: what touches a private row stays with it

One function, `stays(row)`, decides. Every way out calls it: outbox, snapshot, backup, share link, household scope, AI, calendar file. A row stays when **any** is true:

1. Its table is `@device`, or its setting above is off.
2. Its record mark or module says so.
3. It points to a row that stays, by a link column or by any `EntityType`/`EntityKey` pair (106 tables have one).
4. It is part (`@part`) of a row that stays, or is a mark, tag, note, reminder, file, person, cost, rule run, gap check or history of one.
5. It was made while handling a row that stays: by a rule, a checklist, an import, a capture or an autofill. The write function adds a
   `StaysOnDevice` mark at that moment.
6. It names a private table in a text column: `SavedViews.TableName`, `DashboardCards.SourceTable`, `DashboardCardSources.SourceTable`,
   `CustomFields.TableName`, `PatternFindings.SeriesA` and `SeriesB`, `Imports.TargetTable`, `Captures.GuessTable`, `Rules.TriggerTable`,
   `RuleActions.TargetTable`, `Goals.CountTable`, `Habits.CountTable`, `Templates.AppliesToTable`.
7. A private row points **to** it through one of these, because the row itself gives it away: `BirthControl.PersonMedicationID` and
   `HealthDeviceID`; `Pregnancies.HospitalBagListID` and `SurgeryID`; `RecoveryPaths.HabitID`; `RecoveryReasons.AttachmentID`.
   The medicine's doses, fills, schedules and refill tasks follow by rule 3.

Other rows a private row points to (people, doctors, candidates) sync as usual and say nothing about it. If a row has already synced and
starts to stay, send `erase`, give it a new Key here, and warn that old copies may sit in the cloud's history.
Test: fill every private table, link everything, sync, and search the decrypted files for the words. None may appear.

### Leaks found in the plan

| Where | What leaks | Rule |
|---|---|---|
| `SymptomLog.CycleLogID`; `Appointments.PregnancyID`; `HealthMeasurements.PregnancyID` | A row that syncs, pointing at one that doesn't | Rule 3: the whole row stays |
| `HealthProfiles.CycleStage` and the two "typical" columns | They sync with the profile although F05-23 says cycle data doesn't | Send these columns only with `sync-cycle` on |
| `PersonMedications`, `MedicationDoses` | A daily pill gives away birth control | Rule 7 |
| `LifeChanges` "Pregnancy", its project, tasks and lists; F05-26 also writes `People.FirstName` | The checklist tells everyone | Rule 5. A baby named before birth stays until you say so |
| `CalendarEvents` for recovery meetings (F06-17), and `SavingsGoals.Name` | Shown as "Busy" to others, but still syncs | Rule 3; the goal gets a plain name or rule 5 |
| `PatternFindings`, `InteractionWarnings`, `CopingUses`, `LogTriggers`, `FoodTries`, dentist and doctor pages in `SentDocuments` | Findings that quote private rows | Rules 3, 5 and 6 |
| `Imports.FileName`, `ImportProblems.RawRow`, `Captures.RawText` | "flo-export.csv", "period started" | Rules 5 and 6 |
| `ChangeBatches.Label`, `RecordChanges.TitleWas`, `RuleRuns.Explanation` | The prototype copies titles into them even for hidden records and modules that keep no history | Use "Changed a private record"; leave values empty |
| `AIRequests`, which syncs | The exact text sent, on every device | Make it `@device` (its file section isn't mine to edit) |
| `RecordMarks` | The mark that says "stays" would itself sync | Rule 4 |
| `ModuleSettings.OpenCount` and `FirstOpenedAt`, `DigitalUseDays` | Still count when `KeepsHistory` is off | Don't write them for such a module |
| `find()` in `store.js` | Ignores the hidden-from-search switches and locks | Never index hidden or locked rows; search them only from inside |
| Notices on a lock screen | A title can hold a diagnosis | Follow `NotificationText`, `IsQuiet` and `CoverTitle`; private lists always say "Reminder" |

No ready-made rule reads a private table today, so rule runs leak nothing yet. Rule 5 is for the ones people make.

## 5. Privacy of single fields

- **What gets blurred.** `Nothing`; `Amounts` = every `@money` and money-sized column; `Amounts and names` = those, every `@blur` column, titles made from
  one, and **every value in the health modules** (F01 to F07) except reference lists; `Everything` = all values. A column that is part of a
  title blurs the title. Blurred text isn't in the page until tapped (a style can be switched off), is read as "Hidden" by screen readers, and
  shows for 10 seconds. Copies, printouts, cards and charts follow the same rule.
- **What was checked.** A script read every column name in `out/tables.json` for words about health, money, place, family, law, politics, sign-ins and ID numbers, and I
  judged each unblurred match. About 210 columns in more than 100 tables gained `@blur`: undo labels and suggestion reasons, letters' names and recipients,
  addresses reached by a link, links to a medicine, condition or immigration case, legal strategy, aid and tax notes, private notes on money,
  password manager entry names, and support group names. Ordinary `Notes` on hobbies, tools and plants stay clear; `Everything` covers them.
- **Full numbers.** No column asks for a full card, bank, Social Security, government ID or member number, or for a password, PIN or key. Accepted in full, blurred:
  VIN, plate, serial, IMEI, order, tracking, police report and booking numbers, which are needed whole. A booking code with a last name opens a trip, so it is
  never shared. `MaturityTerms.SerialNumber` (paper savings bonds) is the closest call: the Treasury asks for it, so it stays, blurred.
- **Free text is the hole.** People paste secrets into notes. `Captures` and `CustomFields` promise a check; run the same one in the **write function** on every text column
  before anything is saved, indexed or logged: 13 to 19 digits that pass the card check (Luhn), `###-##-####`, a valid bank account pattern beside the
  words account or routing, "password:", "PIN" with digits, private key headers, 12 or 24 seed words. Offer "Keep the last four". A person may keep the
  rest, except a full card or Social Security number. Run it on imports, OCR text and AI answers too. Password columns in an import are dropped before the preview.

### What outside requests give away

Every site asked directly sees the device's internet address, so "Never your name" isn't "nobody knows". `WhatIsSent` already says so. The risky ones:

| Request | What it can reveal | Rule |
|---|---|---|
| RxNorm, DailyMed, openFDA, MedlinePlus, condition names as you type | A diagnosis or medicine | Ship the common names; ask only on a tap; never on each key press |
| ClinicalTrials.gov (condition + place), clinician search (specialty + ZIP) | Illness and area | A tap each time; state only by default |
| Election lookup, Census address, flood, soil | Your exact home | A tap each time; keep the answer, not the address |
| Weather and other hourly checks | A daily trail of where you are | Round to 0.01 degree, about a mile; saved places only, never the live position |
| Recall and price checks | What you own and take | Prefer whole public lists matched on the device; mix no person into them |
| Wikipedia, search words, pictures | "Divorce", "abortion", "bankruptcy" | On a tap; no pictures loaded for hidden modules |
| Pwned Passwords | Nothing useful: five characters of a hash | Fine as planned |
| Your own AI | Everything in the text | Shown first; names and numbers out by default; hidden and private rows never offered |

A hidden module asks nothing by itself. For it, `OutsideRequests` keeps the service and time only. Seymour's relay logs no address or query.
Clear `OutsideRequests` and `RecentSearches` after 90 days.

## 6. When home isn't safe

**What Seymour can honestly promise is small.** If a partner knows the password, or can make someone open the library, nothing inside it is safe except a module
with its own password they don't know, and even that can be demanded. Say this before someone writes down something dangerous.
[Safety Net](https://techsafety.org/blog/2017/8/30/so-you-wanna-build-an-app-safety-first) (the US network against domestic violence) advises the same: warn first and
suggest a safer device, warn that a shared cloud account can expose or delete everything, and treat disguises with care.

- **Before writing.** L04-14, H02-10 and Mental open with: hotlines, "Could someone else open this device, this browser or your cloud account?", and "Changing
  settings can be noticed. An advocate can help you plan first." Work from a device the other person never had, or on paper.
- **Hidden modules** leave the menu, search, Home, recents, suggestions, yearly cost, memories, share pickers, the module list and counts.
  They open by typing their `NeutralName` exactly. The settings page says "Some items are hidden" only after the password is typed again. Full
  backups and exports still hold them, because a backup must be complete; that page says so.
- **Quick exit:** one tap or Escape three times. In this order: cover the screen, stop sound, lock the module, replace the page, open `QuickHideTo`. No question,
  no animation, no trace, and Back must not return. It hides from a glance; it doesn't clear the browser's own history.
  `QuickHideTo` allows only pages with no private rows. If the whole library should close, go to an outside weather page instead.
- **Disguises:** a neutral name and icon inside Seymour only. Don't disguise the app itself: people lose it or delete it by mistake.
- **No "pressure password" that opens a fake library** and no erase on wrong tries. The first can get someone hurt when discovered; the second destroys evidence.
- **Clues for you, not for them.** "How it's locked" shows each method's last use and each device's first and last day here. "I don't know this one" leads to safety
  advice first, then the new library key. New-device notices never name a hidden module.
- **Evidence.** History of a legal matter's log is worth keeping, so "keeps no history" is a choice with its cost explained: entries then don't prove when they were
  written. A copy goes to a trusted person or advocate, not only the device.
- **Contact safety.** `Contacts.IsNoContact`, `PersonAddresses.IsSecret` and `LegalMatters.SafeAddressID` win over autofill, letters, cards, maps, sharing and
  "address changed" notices. Check them last, just before anything leaves. Trip and "away" dates never show on a shared calendar unless ticked.
- **Mental health.** Crisis help works while the module is locked and in quiet mode, needs no record, and leaves none. It can't work before the library password (the owner's rule), so the
  **lock screen shows 988 and 911 as plain text**; that reveals nothing personal. Seymour never contacts anyone by itself.

### Sharing at home

- **Each share has its own random key** (`SharedScopes.KeyNumber`), wrapped for each device's public key (`PublicKeyText`), never the library key.
  Use a well-reviewed HPKE library (RFC 9180). The private half stays in that device's key store. Compare a six-word code on both screens (`KeyCheckedAt`) before anything is sent,
  or whoever carries the keys could swap them.
- `stays()`, hidden, locked, `IsLeftOut` and `LeavesOutPrivate` apply first. **Their device is told nothing**: no gap, count, "1 item hidden" or link to a missing row. Free text that
  mentions a hidden record isn't caught; preview "What Morgan will see" before sharing.
- Private events go as "Busy" with a time only. Offer to leave even that out.
- **Stopping:** make a new share key; their copy stops updating. Seymour sends no notice and shows them no "removed" page, but they can notice. Say "They keep what they already have."
- Changes from someone else are checked against `Access` and the share **on receipt**, on every device. A device that sends more is ignored and it shows in history.
- A parent's reach over a teen: a teen's own library is theirs. Sharing goes from the teen by choice; never offer a hidden watching mode.
- **A shared device isn't a safe copy.** `IsSharedDevice` leaves private lists off, but the app does the leaving out: that device holds the library key and could read
  the whole folder. For a family tablet, use a household share with its own key instead.

### Links

- The page is encrypted with a new random key that sits after `#` in the address, which browsers don't send to a server. `LinkCode` is the other half. Show the link once; Seymour can't show it again.
- `ExpiresAt` 7 days by default, 90 at most. `MaxOpens` is counted by the server, so previews by chat apps use up opens: count only after a tap on "Open".
- Ending a link deletes the scrambled page. Whoever opened it may have a copy.
- The page is noindex, sends no referrer, loads nothing from elsewhere, and names neither you nor what is in it until opened.

## Checks to write

1. Right and wrong password; every method alone; settings below the floor refused; changed lock file refused; power cut at each step of a password change and of a new library key.
2. No row, word or key in any file on the device or in the folder is readable without the library key. Search the raw bytes.
3. The leak test in section 4, with each setting off, on one side and on both.
4. `sync/simulate.js` over all tables that sync: random order, repeats, wrong clocks, unique clashes, two devices running rules, one old version.
5. Every column has a merge rule or is named as the device's own.
6. For a hidden module: no trace in search, Home, title, address, history, notices, labels, logs or a household copy.

## Where the plan and the promises disagree

| Promise | Today | Decision |
|---|---|---|
| Always encrypted | docs/sync.md: calendar feeds and shared reading lists in the folder are never encrypted, since other apps read them | Off by default, a plain warning, cover titles only, no hidden or private rows. The owner decides whether to keep them at all |
| Always asks for the password | `security/secrets.js` keeps an open key | Stop keeping it |
| Its own lock for Mental (F06-09) | One database file | Build the second file, or change the words |
| Untick to stop a lost device | A switch can't | New library key plus ending cloud access, in one button |
