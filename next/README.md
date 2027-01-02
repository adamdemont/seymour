# Seymour's new app

The prototype Adam approved on December 25, 2026, becoming the real app: 12 groupings, 71 modules, 1,757 features. It is served at `/next/`
on every deploy, beside today's app, until Adam says to put it live.

| To do | Command |
|---|---|
| Build everything | `npm run build` (this app alone: `node next/tools/site.mjs && npx vite build --config next/vite.config.js`) |
| Look at it | `npm run build && node next/browser/serve.mjs 8123`, then http://127.0.0.1:8123/next/ (same security headers as the live site) |
| Test | `node --test "next/tests/*.mjs" "next/library/*.test.mjs"`, `node next/tools/ui-check.mjs`, `node next/tools/sample.mjs` |
| Test in a browser | `node next/browser/library.mjs chromium` (or `firefox`, `webkit`; add `phone`), `node --test next/browser/new-library.test.mjs`, `node next/browser/keys.mjs` (everything by keyboard), `node next/browser/devices.mjs` (two computers, one folder), `node next/browser/clouds.mjs` (a computer and a phone through three pretend clouds) |
| Open and press everything | `node next/browser/crawl.mjs 1/10` to `10/10` (add `phone`; `new` for a new library; `only=G06` for some) |
| Change a table | Edit `schema/`, then `node next/tools/check.mjs --write && node next/tools/site.mjs --tables` (needs commons beside this repository) |
| Use a new icon | `LUCIDE=<lucide's icon-nodes.json> node next/tools/site.mjs` |

**How it keeps things.** `app/core/store.js` holds the open library in memory, and every screen reads it there. `app/ui/vault.js` watches it and
saves each change to the encrypted library in `library/`: `crypt.js` (Argon2id, AES-256-GCM, the password and recovery code), `idb.js` (IndexedDB)
and `library.js` (a log of sealed changes, folded into 512 sealed pages; damage, missing pieces and old copies are noticed, never written over).
Ready-made lists come with the app (`tools/site.mjs`, `app/core/starter.js`), so a library holds only what the person added or changed. The sample
family opens without a password, and nothing done there is kept.

## Live data

What an outside site answers becomes ordinary rows in the tables every tool already reads, so a tool needs no change. Everything is asked through
Seymour's relay, so the site never sees the device; each question belongs to one `OutsideServices` row (its switch is in Privacy) and is listed there.

- **A job** runs by itself: `{ id, service, name, every (minutes), atMost?, onlyAsked?, tools: ['I05/now'], needs(s), missing?(s), get(net, x, s), keep(s, x, answer, w) }`.
  `recalls.js` is a good one to read.
- **A lookup** runs on a button under a tool: `{ id, service, label, sends?, tools, ask(v, s), get(net, x, s), keep?(s, x, answer, w), show?(answer, s, x) }`.
  `ask` gives `{ key, ... }`, `{ say }` when something is missing, or null for no button. `show` gives `{ headline, lines, items, credit, none }`; an item fills
  fields (`set`) or saves rows (`rows`) when pressed. `look-places.js` is a short one.
- **Asking**: `net.json(service, words, url)` for any public address, `net.text` for its text, `net.relay` for the relay's own services, and
  `net.keyed(service, words, who, path)` for data that needs Seymour's key (`relay/src/keyed.js` lists them; the key never leaves the relay).
- **Saving**: `w.put(table, key, set, { first })` with a fixed Key, `w.fill(table, row, set)` for empty fields of the person's own row, and
  `w.sweep(table, filter, keepKeys)` for old answers. What a person typed is never written over.
- **Checking**: `next/tests/live*.test.mjs` with answers in the site's own shape, a real question in `tools/asks/`, and the Live data workflow, which asks the real sites.

## The plan it is built from

| Path | What it is |
|---|---|
| `schema/*.schema` | The tables, in commons' format plus the directives below. One file per grouping; `x-core` is shared. |
| `features/*.map` | One line per feature: what it reads, writes and fetches, how it works, what it connects to. |
| `rules/*.json` | The connection rules, as data the app runs. |
| `sample/*.json` | The ready-made lists, and the made-up family for looking around and the tests. |
| `data/` | Generated and kept in Git, so a build needs neither commons nor Lucide: the tables and icons the app reads. |
| `tools/check.mjs` | Checks all of it and builds the SQL in a real SQLite. `node tools/check.mjs F` for one area. |
| `tools/show.mjs` | Look up a table, a word, or a module's features. |
| `plan.json` | The approved modules, features, rules and one-home merges. |

commons is private; the tools read it from `../commons` beside this repository (or `COMMONS=<path>`).

## Schema format

```
use Vehicles | optional new description     start from commons' table (always look there first)
@home G05                                   the one module that owns the list
@also D02 I01                               modules that show part of it
@title ModelYear, VehicleModelID, Nickname  columns that name a row (links use the linked row's name; 'text' is literal)
@subtitle LicensePlate
@money Amount | Spent | PaidDate | LeaseID.MyRole = Tenant   counted only when this is true (also: not IsPlanned; several: | A = x | not B)
@paid DepositAmount | DepositTransactionID      the link that names this amount's own bank payment, when it isn't TransactionID
@basic Nickname, ModelYear, MakeModelText        what a form shows first, in this order; the rest sits under More
@list MakeModelText, Status, PurchaseDate      columns a list shows after the title
@many UsualDays | Mon, Tue, Wed, Thu, Fri, Sat, Sun    a TEXT column where a person can pick several; kept as "Mon, Wed"
@group Money: PurchasePrice PayoffAmount      a small heading under More
@label MakeModelText | Make and model         when the column name reads badly
@note NextDueDate | The next day it is due.   the help a form shows, in place of the column's note; nothing after | shows none (z-help.schema)
@title A, B | C                               C is used when A and B are both empty
@done Status = Sold, Returned                these dates stop needing you (also: @done PaidDate, @done PaidDate for DueDate)
@date RegistrationEndDate | Expires | 45 | Registration ends     kind, days of notice, label
@money PurchasePrice | Spent | PurchaseDate                      kind, and the date it counts on
@blur VIN LicensePlate                      extra columns privacy mode blurs (money and health blur anyway)
@part Vehicles                              only makes sense inside that parent (hidden from search)
+TireSize TEXT | e.g. 215/55R16             add a column
~FuelType TEXT [Gasoline, Diesel, Electric] replace a column
-Trim                                       remove one
+index VehicleID, ServiceDate               add a rule; "-check ..." removes one

table PetBoarding | What it is for           a table commons doesn't have: same lines, without the +
PetID -> Pets!                              a link (! = required, and the row goes when its parent goes)
extend Vehicles                             add to a table another file defines (then +, @date, @also lines)
source nws | Name | URL | key or none | license | cost | what is sent
```

Added to every table by the tool: ID, Key, TrashedAt, CreatedAt, UpdatedAt, and its row in `Records`, `RecordDates`,
`RecordMoney` and search. Links to places tables become text places keys. No UserID: one library, one person;
an empty PersonID means you.

Date kinds: Expires, Due, Renews, CancelBy, ReturnBy, Starts, Ends, Happened, Birthday, Anniversary, FollowUp,
Appointment, Service, SupportEnds, Deadline. Money kinds: Spent, Earned, Owed, Owned, Price, Planned, Saved.

## Feature map format

`ID ~ reads ~ writes ~ outside sources ~ how it works ~ connected modules`, for example

`G05-04 ~ Vehicles.ModelYear,VIN; Recalls.* ~ RecallMatches.*; Tasks.Name,DueDate ~ nhtsa ~ Checks each vehicle by model and year weekly; a new recall becomes a match, a Home card and a task. ~ K03 X`


## Kinds
Dates: Expires, Due, Renews, CancelBy, ReturnBy, Starts, Ends, Happened, Birthday, Anniversary, FollowUp, Appointment, Expected, Service, SupportEnds, Deadline.
Money: Spent, Refunded (lowers what you spent), Earned, Owed, OwedToYou, Owned, Price (information only), Planned, Saved.
Owed, OwedToYou and Planned amounts stop counting when the table's `@done` line says the row is settled. How every dollar is
counted once is written at the top of `schema/d1-finances.schema`.

## Camera, microphone and reading words

Everything here runs on the device, and nothing opens the camera or microphone without a press.

- `app/ui/capture.js`: `Camera` (says it is on, and lets go when done, hidden or left), `ScanCode` (store barcodes, VINs, Seymour labels) and
  `PhotoWords` (printed words from photos and PDFs). To add a button to a tool, add a line to `READS`, `SCANS` or `PICKS`.
- `app/modules/record-here.js` and `useMic` in `app/ui/files.js`: recordings, kept in the library like any other file.
- `app/modules/pdf-words.js` reads the words in a PDF; `app/modules/anki.js` reads an Anki file; `app/modules/phone-alarm.js` hands a time to the
  calendar app, because a closed web page cannot ring.
- Readers: zxing-wasm (MIT) and Tesseract (Apache 2.0), loaded on first use from Seymour's own site and kept for offline use.

## Records that stay on one device
`@device` tables never sync. Four Settings keys let a person choose otherwise: `sync-cycle`, `sync-pregnancy`, `sync-recovery`,
`sync-ballot-notes`. While a key is off, everything about those rows stays too: reminders, files, notes, tasks, history and rule
runs. See `docs/security-and-sync.md`.

## Review everything, on a preview

On a branch's preview, `/next/?family&review` opens the app beside a panel that walks through every page, module, tab, feature, tool, table,
ready-made list and source, with Keep, Change and Remove. Answers stay in that browser until they're copied or saved as a file. The files are in
`review/`; `scripts/build.mjs` adds them only to previews, or with `REVIEW=1`, so the live site never has them.
