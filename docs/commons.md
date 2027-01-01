# Seymour and commons

[commons](https://github.com/adamdemont/commons) (private) holds ready-made table specs for all of Adam's apps,
standard lists (topics, languages, currencies) and the live places data at `https://data.adamdemont.com`.
Seymour uses it this way (decided December 15, 2026):

- **Fully commons, no backward compatibility** (Adam, December 15). Only Adam uses Seymour so far, so a table
  becomes commons' table outright, renamed and reshaped, and an update may start every library afresh.
  The library format number (`PRAGMA user_version` in `db/v2/schema.sql`) goes up with such a change; a device
  opening an older library deletes it and starts empty (`workers/library-host.js`). A sync folder written by an
  older format stops with "newer version" until it's cleared.
- **New tables start from commons.** Before writing a new table, look for it: `npm run commons -- list <word>`
  and `npm run commons -- show <Table>`. Build an app-specific table only for something truly unique to Seymour.
- **The feed core uses commons' names** (library format 4, December 15): Feeds (was Sources, with FeedURL and
  FeedFormat), Posts (was Items), PostTags (was ItemTags), PostBodies (was ItemBodies), FeedID and PostID
  everywhere; Posts.Name, Posts.PostURL and Posts.AuthorName (library format 5). The rest of commons' Posts
  columns (StartTime, MediaURL and so on) stay in Seymour's per-section detail tables.
- **Never edit commons from here.** Something every app would need goes on the "Missing from commons" list at the
  end, for Adam to add there.

## Adding a commons table

commons is not a dependency: it's private, and CI (and the public repository) can't install it. Run it when you
need it:

```sh
npm run commons -- add MoodLog --dir db/commons   # commons' SQL, as commons writes it, plus commons.json
```

`db/commons/` keeps commons' original SQL for reference; it is never applied. The table goes into
`db/v2/schema.sql` adapted to Seymour's conventions:

| commons | Seymour |
|---|---|
| `DATETIME` text (UTC) | `INTEGER` milliseconds since 1970 (UTC), as every Seymour table |
| `DATE` | `TEXT` `YYYY-MM-DD` with a `GLOB` check |
| `BOOLEAN` | `INTEGER` 0 or 1 with a `CHECK` |
| `DECIMAL(12,2)` money | the type of the Seymour column it sits beside: `REAL` for product prices (as `Products.Price`), cents for task amounts |
| `ID` only | `ID` plus `Key TEXT NOT NULL UNIQUE` on every synced table (the same on every device) |
| `UserID` | left out: one library belongs to one person |
| deletes | `TrashedAt` where things go to the Trash |
| plain table | `STRICT`; links `ON DELETE SET NULL` (or `CASCADE` for a row's own parts) so sync can't fail |
| `UpdatedAt` trigger | the app sets `UpdatedAt`; sync groups decide what travels together (`db/v2/sync-spec.js`) |

Column and table names stay as commons spells them. A synced table also needs its entry in `db/v2/sync-spec.js`.

## Commons tools

`npx -y github:adamdemont/commons init` (run December 15, at commons 1.5.1) added the shared commons section to
`CLAUDE.md` and three scripts: `commons`, `db:types` and `db:check`. Those tools read an app's tables from
`migrations/`. Seymour has no migrations of its own (each device creates its tables from `db/v2/schema.sql`), so:

- `migrations/0001_seymour_schema.sql` is a copy of `db/v2/schema.sql`, made by
  `node scripts/commons-migrations.mjs`. A test fails when it's out of date, and nothing else goes in `migrations/`
  (commons' own SQL goes to `db/commons/` with `--dir`).
- `commons.json` records the tables copied from commons (`ProductPrices`, `ApplicationStatusHistory`) and the
  Seymour tables that share a commons name (Tasks, Projects, People and so on), at the commons version last
  reviewed. `npm run commons -- diff` then lists only what commons changed since. `upgrade --dir db/commons`
  records a review: its migration is kept in `db/commons/` for reference and adapted by hand, never applied.
  `defaults` (keys, trash, ms-times: Seymour is offline-first and multi-device) makes every later `add` write
  Seymour-shaped tables.
- `npm run db:types` writes `db-types.ts`, a row type for every table.
- `npm run db:check` passes with 131 allowed exceptions, each listed in `commons.json` with its reason (Adam,
  December 15): Seymour's link, detail, cache and sync tables have no `ID` of their own, and synced tables keep
  each column group's change stamp in the sync log instead of an `UpdatedAt`. Adding the columns would break the
  rule that a table's columns never change once on devices. CI runs `check --ci` (it fails on any break not in
  the list) when the `COMMONS_READ_TOKEN` secret is set, and `scripts/commons-migrations.test.js` checks the shared
  rules (PascalCase names, under 100 columns, no secrets) on every run.
- `rebuild` and `switch` aren't needed: each device creates its tables from `db/v2/schema.sql`, so a table
  is changed there and the library format goes up.

After changing `db/v2/schema.sql`: `node scripts/commons-migrations.mjs`, `npm run db:types`, `npm run db:check`.

### December 15 review (commons 1.0.0 to 1.5.1)

- DATE columns are now declared TEXT and may hold a year or a month (1985, 1985-09). Seymour's day columns were
  already TEXT and hold whole days.
- People gained BirthName, Description and Slug; finances and people gained Budgets, BudgetLines, SavingsGoals,
  AccountBalances, Occupations and PersonOccupations. Seymour has no feature that needs them yet.
- The Topics list is unchanged for Seymour: `core/topic-words.json` came out the same.

### December 15 review (commons 1.5.1 to 1.12.1)

Commons added all 13 things Seymour asked for. Seymour now uses each (library format 3, December 15):

- Key, Trash and integer milliseconds: set as `defaults` for later adds.
- Copied from commons, replacing Seymour's own: `Watches` and `WatchHits` (what a watch found is a row each),
  `SavedPlaces` (replaces Places and PlaceKeys; `PlaceKey` holds the places data key), `Highlights`,
  `HighlightTags` and `HighlightCards` (were Moments), `FeedTags` (was SourceTags), `TaskDependencies` (was
  TaskBlockers), `Tasks.IsFavorite` and `Tasks.FavoritedAt` (was TaskFavorites), `TaskTemplates` and
  `TaskTemplateItems` (was ProjectTemplates), `SavedViews` (TableName, Filters, Sort, Columns).
- `Products`, `ProductPrices` and `JobApplications` take commons' column names (Name, ProductURL, ImageURL,
  CurrencyCode, LowestPrice, TargetPrice; JobTitle, JobURL, Status, Priority). Their JSON `History` columns are
  gone: `ProductPrices` and `ApplicationStatusHistory` are the only history.
- "Declined" is a job status. Posts' MediaURL, MediaType and MediaSizeBytes: `EpisodeDetails.AudioURL`,
  `AudioType` and `AudioBytes` until Items moves to Posts.

### December 15 review (commons 1.12.1 to 1.14.0)

- `diff` and `upgrade`: nothing changed in the tables Seymour copied.
- The 1.14.0 `rebuild`/`switch` fix (rows in linked tables could be deleted) doesn't touch Seymour: it never ran
  either command and has no D1. Its tables are made on each device from `db/v2/schema.sql`.
- The cost rules are in CLAUDE.md.

### December 15 review (commons 1.14.0 to 1.16.0)

- PR 441 merged while commons was mid-update. `diff` afterward showed only 1.16.0 additions, so nothing was lost.
- Added (library format 6): `RecordLinks`, `RecordTopics` and `Interests`, keyed by table and Key like every
  Seymour row. RecordTopics and Interests use Seymour's Categories. The Topics standard list (2,097 rows) isn't
  copied: `core/topic-words.json` already carries what Seymour uses from it. `PlaceKey` was added on
  `JobSearches` and `JobApplications`. A words watch's `WatchType` is now commons' `Words` (was Search).
- Not taken: Posts' MediaType, MediaSizeBytes, SeasonNumber, EpisodeNumber, ReplyCount, ParentExternalID and
  AuthorHandle. Seymour keeps those in its section detail tables (EpisodeDetails, ThreadDetails, PostDetails).
  Recalls and Legislators aren't needed until the modules that use them.
- The screens that use these tables (job to company to feed, gathering, Civic, frost-aware tasks) come with the
  redesign.

## Standard lists

- **Topics** (IPTC Media Topics and the IAB Content Taxonomy): `core/topic-words.json`, made by
  `node scripts/topic-words.mjs <commons checkout>`, gives category suggestions the words of the standard
  topic with the same name as each of your categories (December 15). It's loaded only on a source's page.
- **Airports** (airportsdata, MIT): `core/airports.json`, made by `node scripts/airports.mjs <commons checkout>` from
  commons' travel seed, lists every airport with an IATA code, its city, region, country and time zone (December 16). It's
  loaded only while Flights is open; the library gets an `Airports` row (keyed `airport:<code>`, synced like any row) only
  for the airports your flights use, never the whole list of 7,964.
- **Subjects** (CIP 2020, NCES, public domain): `core/subjects.json`, made by `node scripts/subjects.mjs <commons
  checkout>`, lists every six-digit program with its two-digit family (December 16). It's loaded only while Schools or
  Courses is open; a `Subjects` row (keyed `subject:<code>`) is made only for the subjects you pick.
- **Languages and currencies**: not copied. The browser's `Intl.DisplayNames` and `Intl.NumberFormat` already
  name every language and currency in the reader's own language.

## Seymour's tables and their commons match

| Seymour | commons | Fit |
|---|---|---|
| Settings | Settings (Core) | Close: labels and defaults live in the app; values are JSON |
| Categories | Categories (Taxonomy) | Close: plus Color, Position, Trash |
| Tags | Tags (Taxonomy) | Close: plus Color, Note, Position |
| Feeds | Feeds (Feeds) | Close: Section and SourceKind for FeedType; plus Platform, Options, Rules, fetch health |
| Posts, PostBodies | Posts (Feeds) | Close: split in two so lists stay fast |
| ArticleDetails, EventDetails, ThreadDetails, PostDetails, EpisodeDetails, VideoDetails | Posts | Partial: most section columns aren't in commons |
| PostTags | PostTags (Feeds) | Same |
| FeedTags | FeedTags (Feeds) | From commons |
| Feeds.Rules, MutedWords | FeedRules (Feeds) | Close |
| UpNext, TagItemOrder | Lists, ListItems (Content) | Close |
| SavedViews | SavedViews (App Platform) | From commons (Filters holds the whole view) |
| People | People (People) | Close |
| PersonIdentities | none | Not in commons |
| Highlights, HighlightTags | Highlights (Content) | From commons, plus Seymour's notes and kinds |
| HighlightCards | none | Not in commons |
| ItemRatings, ItemViewings | Reviews (Content), PersonWorks (Entertainment) | Removed December 15: Watchlist uses PersonWorks |
| SavedPlaces | SavedPlaces (Geography; places API) | From commons |
| Watches, WatchHits | Watches, WatchHits (Productivity) | From commons |
| JobBoards | Organizations (Business), Feeds | Close: a company and its public jobs board |
| JobSearches | JobSearches (Career) | Close: commons' Keywords and WorkArrangement are in `JobSearches.Query` |
| JobApplications, ApplicationStatusHistory | JobApplications, ApplicationStatusHistory (Career) | From commons; Company and Location stay text (no Organizations table) |
| Products, ProductPrices | Products, ProductPrices (Finances) | From commons, plus the last check (Price, Store, CheckedAt, Problem) |
| Projects, ProjectOptions, ProjectGoals | Projects (Productivity) | Close |
| Goals | Goals (Productivity) | Same |
| Tasks, TaskEvents | Tasks, TaskCompletions, Reminders (Productivity) | Close |
| TaskDependencies, TaskTemplates, TaskTemplateItems | same (Productivity) | From commons |
| TaskTags | none | Not in commons |
| ProjectTrips | Trips (Travel) | Close |
| TaskHabits, HabitDays | Habits, HabitCheckIns (Habits) | Close |
| TaskAmounts | RecurringTransactions (Finances) | Close |
| JournalEntries, JournalTags | JournalEntries, JournalEntryCategories (Productivity) | Same |
| JournalLinks | none | Not in commons |
| DayCheckIns | MoodLog (Health) | Same columns (day, mood, energy) |
| Logs, Problems | Logs (Core) | Close: plus message codes and counts |

App-specific, this device only: DeviceSettings, Conflicts, the Sync tables, AppliedRequests, the Totals tables,
UndoRows, Imports, EventDates, ItemOutLinks, EpisodePeople, ThreadPosts, OfflineCopies, TitleCache, Requests and
the search indexes.

## The in-depth design's tables (December 19, commons 1.28.0)

`scripts/spec-app.mjs` builds the 84 tables of the design's new modules in commons' own shape. Its source is
`design/everything/commons/shapes.json`, a snapshot of commons' definitions made by `node scripts/commons-shapes.mjs`
(CI can't read the private commons repository, so the snapshot is committed; rerun it after a commons release).

- Names: commons' table and column names. Two tables are named otherwise there (EstateItems is `EstateDocuments`,
  Submissions is `CreativeSubmissions`), and the design's other spellings are mapped in `scripts/spec-app-map.js`
  (`COMMONS_NAMES`: Kind is `BenefitType`, `ClaimType` and so on).
- Columns: commons' columns in commons' order, with its options and defaults. Columns commons has that the design's
  forms don't name are under "More" in the form; bookkeeping columns (`COMMONS_HIDDEN`: checksums, external IDs)
  are kept but not shown. Links to tables Seymour doesn't have (Users, Calendars) are left out.
- Required: what the form requires. A column commons requires that a person can't always fill in (the person a
  row is about, since one library is one person's) is optional here.
- Seymour's own: `design/everything/commons/seymour-own.json` lists what Seymour keeps beyond commons: four columns
  (Attachments.PersonID, PersonOccupations.JobTitleID, Events.ElectionID, DNATests.Name) and two whole-number
  fixes. (Attachments' Photo and Letter document types were Seymour's own until commons 1.28.0 added them.) Religious options are left out (genealogy's "Church Record").
- Words: commons stores "Cancelled"; Seymour stores the same value and shows "Canceled".

## Missing from commons

For Adam to add to commons. The first 13 were added in commons 1.12.1 (December 15). Open:

1. Tools: `upgrade` writes `ALTER TABLE Products ADD COLUMN InStock` though `diff` says the column is already in
   the app.
2. Tools: the `defaults` (keys, trash, ms-times) can only be set by an `add`; an app with nothing new to add has to
   write them into commons.json by hand. `upgrade` and `adopt` could take the flags too.

### December 15: PersonDocuments (commons 1.17.0)

Adam added `PersonDocuments` to commons for the Documents module (Government group). Seymour's copy keeps
commons' columns except the optional links commons leaves out until their tables exist (UserID,
IssuingCountryID, IssuingStateID, IssuerOrganizationID, StorageLocationID). The issuing place is
`IssuingPlaceKey` (a places-API key such as `state:US-FL`). `PersonID` may be empty, meaning the library's owner.
`DocumentLastFour` holds at most four characters (a CHECK, and `addDocument` keeps only the last four of whatever
is typed). It syncs with the journal kind, so it can stay on one device. Library format 7.

### December 16: Budget and Taxes (commons 1.22.1)

Accounts, Transactions, Budgets, BudgetLines, TaxReturns and TaxDocuments, adapted as usual (Key, TrashedAt,
millisecond times, STRICT). `Accounts.LastFour` holds at most four characters (a CHECK, and the form keeps only the
last four digits of whatever is typed). `PersonID` on the tax tables may be empty, meaning the library's owner.
`Transactions.BudgetLineID` files a transaction under a spending line (a commons column since 1.23.0; commons also
matches spending by `CategoryID`, but Seymour's Categories file what you follow, so spending can't share them). The
link columns commons adds when these tables arrive (`RecurringTransactions.AccountID`, and `TransactionID` on
Appointments, FuelLogs, MaintenanceLogs and ServiceRecords) are in the schema, unused by screens so far. Asked of
commons: a way to file transactions under budget lines without Categories (done in 1.23.0). Library format 23.

### December 16: Devices and Websites (commons 1.22.1)

HardwareCategories, HardwareModels, HardwareItems, OnlineAccounts, Domains and Websites, adapted as usual.
HardwareCategories is seeded in schema.sql with stable IDs (Laptop to Other, db/v2/devices.js) and never syncs, like
DocumentRenewalRules, so `HardwareModels.HardwareCategoryID` is sent as it is. A model is keyed
`model:<maker>:<model>`, so the same model typed on two devices is one row and its `EndOfSupportDate` holds for every
device of it. `HardwareItems.HardwareModelID` is a sync group rather than fixed, so a mistyped model can be
corrected. `Websites.URL` and `Domains.Name` aren't UNIQUE in Seymour (rows match by Key; a UNIQUE on another column
could stop sync when two devices add the same site). A device's release feed is a RecordLinks row (HardwareItems to
Feeds, Related). Site checks are kept on the device that ran them (localStorage, a week), not in the library: commons
has no uptime table, and none is needed. Library format 24.

### December 16: Gifts and Notebook (commons 1.22.1)

Occasions, GiftIdeas, Gifts and Notes, adapted as usual. `Occasions.MonthDay` has a CHECK (MM-DD) and the form asks
for a month and a day (and a year, when known), so a birthday without a year still repeats. Notes are stored as
'Plain Text' (Seymour shows them as written; Markdown would need a sanitizer for no gain yet); `Notes.EntityType`
and `Notes.EntityKey` name the row a note is about (`EntityID` isn't used: IDs differ by device). The module is
called Notebook because Saved already has Notes (the moments you keep from what you read). Library format 25.

### December 16: Books and Games (commons 1.22.1)

WorkCredits and BookEditions, adapted as usual, beside the Works and PersonWorks Watchlist already has. A credit
holds only `CreditedAs` (the author's name as the book gives it): a `People` row per author would fill the
people pickers of Gifts and Contacts with strangers. `PersonWorks.Platform` (where you play a game) is a commons
column since 1.23.0. Book details come from Open Library's
search, from the device (it allows any site), never stored beyond the fields the person keeps. Library format 26.

### December 16: Trips and Flights (commons 1.22.1)

Trips, Reservations, ItineraryItems, PackingItems, Airports and FlightSegments, adapted as usual (STRICT, Key, TrashedAt,
millisecond times). `Reservations.ConfirmationCode` is checked to four characters at most (the last four only, as every
number Seymour keeps). Airports has a `Key` (`airport:<code>`) and syncs its rows, which are made from the static airports
file when a flight first uses them, instead of loading the standard list into every library. Trip destinations
(TripDestinations, with Localities) and travelers aren't copied yet: a trip's name says where. Library format 27.

### December 16: commons 1.23.0

Applied by editing `db/v2/schema.sql` (library format 28): `CollectibleItems.Status` takes `Wanted` (Collections'
Wanted tab), `HealthMeasurements.ReadingGroupKey`, `PersonMedications.LastFilledDate` and `DaysSupply` (with both and
no Refill by, the form works out Refill by), and the new rules as CHECKs, since every device starts a fresh library:
`PersonWorks.Platform` at most 60 characters, and a `WorkCredits` row names a person, an organization or only
`CreditedAs`, never both a person and an organization. `NextRefillDate`, `BudgetLineID` and `Platform` are commons
columns now, so none of Seymour's tables has a column of its own beside commons'. Workouts and SleepLog already let
`PersonID` be empty. `GamingPlatformID` is left out until GamingPlatforms is copied, and PostalCodeDistricts isn't
copied: Places reads districts from the places API.

### December 16: Career (Jobs and Résumé, commons 1.23.0)

Interviews, InterviewParticipants, InterviewQuestions, InterviewQuestionsAsked, WorkReferences,
ApplicationReferences, Resumes, ResumeItems, CoverLetters, Industries, PersonEmails and PersonPhones, adapted as
usual. Industries isn't seeded into every library: the NAICS list ships as a static file (`core/industries.json`,
made by `scripts/industries.mjs` from commons' seed) and a row keyed `industry:<code>` is made the first time an
organization picks one. `PersonCertifications.CredentialID` keeps its last four characters only. Commons 1.24.0
added the columns Seymour asked for: `JobApplications.ExperienceLevel` and `Schedule`, `InterviewQuestions.AskedBy`,
`PersonOrganizations.SupervisorPersonID` and `ReasonForLeaving`, and `Organizations.EmployeeCountRange` (LinkedIn's
size bands). Seymour keeps their option lists as CHECKs, its length rules and "a supervisor isn't the person" as
CHECKs, and `ON DELETE SET NULL` on the supervisor; `OrganizationType` stays unchecked, as in commons. Library format 30.

### December 16: Education (Schools and Courses, commons 1.24.0)

Subjects, PersonEducationSubjects, Exams and PersonExams, adapted as usual, and `Courses.SubjectID`. Subjects isn't
seeded into every library: the CIP 2020 list ships as a static file (`core/subjects.json`, made by
`scripts/subjects.mjs` from commons' seed) and a row keyed `subject:<code>` is made the first time a school's major
or minor, or a course, picks one; a subject the list doesn't have is a row keyed by its name. A school's major and
minor are PersonEducationSubjects rows keyed `<entry>><subject>><type>`. `PersonEducation.Credential` keeps commons'
options as a CHECK. `PersonExams.AddressID` is left out (Seymour has no addresses for test centers). Library format 31.


### December 16: Career's Network (Round 2)

No new tables: Network shows Contacts, Interactions and WorkReferences, already copied. `Contacts.Relationship` takes
two options of Seymour's own, Mentor and Recruiter, asked of commons; the CHECK lists them. Where someone in your
network works now is a `PersonOrganizations` row for that person (`PersonOrganizations.PersonID` set), keyed
`work:<person key>`, so Jobs can say who you know at a company. Library format 32.

### December 16: Medical's Doctors and Places of care (Round 2)

`commons add Doctors MedicalFacilities` brought `Establishments` with them; Appointments, PersonMedications and
MedicalConditions take back the doctor and place columns they had left out (`DoctorID`, `EstablishmentID`,
`PrescribedByDoctorID`, `PharmacyEstablishmentID`, `DiagnosedByDoctorID`). `Establishments.AddressID` is left out (Seymour
reads places from the places API and never copies `Addresses`); `Establishments.Address`, the street address as written,
is Seymour's own column until commons has one (asked). `PatientDoctors` isn't copied: its CHECK wants a person or a pet,
and in Seymour your own rows name neither. Library format 33.

### December 19: Round 3 tables take commons' names (commons 1.25.0 to 1.28.0)

Commons 1.25.0 and 1.26.0 took Seymour's Round 3 tables in, sometimes under other names. Seymour now uses commons'
names for them (library format 50; Adam is the only user, so devices start a fresh library):

- **Same table, commons' column names:** DentalTreatments (`PlannedDate`, `DoneDate`), CopingTools (`ToolType`,
  `HelpfulRating`), PayStubs (`FederalIncomeTax`, `StateIncomeTax`, `SocialSecurityTax`, `MedicareTax`,
  `RetirementContribution`, plus `PeriodStart`, `PeriodEnd`, `LocalIncomeTax`, `HealthInsurance`), CreditReports,
  CreditScores, CreditFreezes, CreditDisputes, FreeOpportunities (`OpportunityType`, `EstimatedValue`, `EndDate`),
  FreeWins, CareProducts (`ProductType`, `BrandName`, `StoreName`, dates), CareRoutines (`Schedule`), GroomingVisits
  (`VisitType`, `PlaceName`, `RepeatEveryWeeks`), LibraryCards, LibraryLoans (plus `ReturnedDate`), CommunityGroups
  (`MeetingSchedule`), LocalServices (plus `LicenseNumber`), LocalRules, Permits (plus `IssuedDate`), HistoricPlaces
  (`NRHPReferenceNumber`), Species (`ConservationStatus`, `INaturalistTaxonID`), Sightings (`Count`), Datasets
  (`PublisherName`, `LastCheckedDate`). Dates end in Date, never On.
- **Renamed table:** LoanTerms is commons' LoanDetails (`StatementBalance`, `StatementDate`, `PaymentDueDay`, plus
  `PayoffDate`).
- **Goals** takes `StartDate`, `MeasureType` and `TargetValue` (`StartsAt` stays Seymour's own); **Establishments**
  takes `AddressText`; **CourseBooks** is recorded in `commons.json` (`adopt`).
- **Options are stored as commons spells them** (Title Case: `Not Frozen`, `Root Canal`, `Annually`); the words
  people see stay in sentence case. Commons' extra options came along, except religious ones (no religion in Seymour).
- **Recorded with `adopt`** at the commons version they match, so `npm run commons -- diff` lists what's left: mostly
  `PersonID` (empty means you, and a Seymour library is one person's), `CurrencyCode` (dollars only today) and links to
  tables Seymour doesn't keep yet (`Nutrients`, so NutritionTargets keeps its `Nutrient` choice).
- **Kept as Seymour's own for now, folded in a later round:** Venues and Attractions (commons: Establishments plus
  PersonEstablishments), Shows and LocalEvents (Events plus PersonEvents), Specials (Works), Candidates (Candidacies)
  and Creators (FollowedCreators). Each is a two-table change to a module that works today, with its own walk test,
  so it waits for the next review round. `PayStubs.SocialSecurityTax` (a dollar amount) and `LocalServices.LicenseNumber` (a contractor's public
  license number) are allowed exceptions to the secret-name rule.
