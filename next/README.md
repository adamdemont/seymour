# The planned library

Every table, field, rule and feature link for the framework Adam approved on December 23, 2026: 12 groupings,
72 modules, 1,757 features. It is a design, not the live app: `db/v2/schema.sql` still runs Seymour.

| Path | What it is |
|---|---|
| `schema/*.schema` | The tables, in commons' format plus the directives below. One file per grouping; `x-core` is shared. |
| `features/*.map` | One line per feature: what it reads, writes and fetches, how it works, what it connects to. |
| `rules/*.json` | The connection rules, as data the app runs. |
| `sample/*.json` | Made-up rows for the prototype and the tests. |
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

## Records that stay on one device
`@device` tables never sync. Four Settings keys let a person choose otherwise: `sync-cycle`, `sync-pregnancy`, `sync-recovery`,
`sync-ballot-notes`. While a key is off, everything about those rows stays too: reminders, files, notes, tasks, history and rule
runs. See `docs/security-and-sync.md`.
