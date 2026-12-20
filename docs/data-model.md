# Seymour data model

How a Seymour library is stored in schema version 2: every table, what syncs between
devices, how the Context panel finds what connects one item to the rest of your library,
and how counts stay fast. Written in slice R1 (November 11, 2026) for the new direction
([decision 11](decisions/0011-new-direction.md)).

| File | What it is |
| --- | --- |
| [`db/v2/schema.sql`](../db/v2/schema.sql) | The schema, version 2, with a comment on every column |
| [`db/v2/sync-spec.js`](../db/v2/sync-spec.js) | What syncs, table by table, for the one merge engine ([`sync/merge.js`](../sync/merge.js)) |
| [`db/v2/store.js`](../db/v2/store.js) | The write layer: what sources send and what you do, as the changes that sync |
| [`db/v2/from-feed.js`](../db/v2/from-feed.js) | From what the feed reader parsed to what the write layer stores, per section |
| [`db/v2/context.js`](../db/v2/context.js) | The Context panel's queries |
| [`db/v2/opml.js`](../db/v2/opml.js) | OPML in and out: sources by category, each marked with its section |
| [`db/v2/journal.js`](../db/v2/journal.js) | The journal's timeline and On this day |
| [`db/v2/search.js`](../db/v2/search.js) | Searching your library: operators, sections with counts, context lines, notes, tasks and things |
| [`db/v2/muted.js`](../db/v2/muted.js) | Which items in a list a muted word folds |
| [`db/v2/occasions.js`](../db/v2/occasions.js) | Premieres, streams and favorites' anniversaries to offer as events |
| [`db/v2/links.js`](../db/v2/links.js) | How addresses are normalized, so links between items match |
| [`db/v2/people.js`](../db/v2/people.js) | Keys for your answers about people |
| [`db/v2/totals.js`](../db/v2/totals.js) | The running totals counted again from the items |
| [`db/v2/profile.js`](../db/v2/profile.js) | Version 2 for the library worker: what a snapshot leaves out, search, totals |
| [`db/v2/sync.test.js`](../db/v2/sync.test.js) | Version 2 through the whole sync path, a new device starting from a snapshot |
| [`db/v2/simulate.test.js`](../db/v2/simulate.test.js) | Version 2 at random: devices on an unreliable folder, snapshots and a late joiner, ending identical |
| [`db/v2/trash.js`](../db/v2/trash.js) | Restoring with what went alongside, and emptying the Trash (favorites kept) |
| [`db/v2/schema.test.js`](../db/v2/schema.test.js) | Checks everything below (`npm test`) |
| [`db/v2/sample-library.js`](../db/v2/sample-library.js) | A seeded sample library, for the measurements and tests |

## Status and how the app moves onto it

- **Version 2 starts fresh.** Nothing is carried over from the first build's libraries
  (decided November 11). There is no migration from version 1.
- **It is the only version.** Slice R2 rebuilt the frame on version 2 and deleted version 1
  with its screens (November 14); the steps are in [r2-plan.md](r2-plan.md).
- **The engine stays.** The library worker, the sync engine, the Trash, running totals and
  full-text search work as they did, and their own tests (db/, sync/, workers/) run on
  version 2. `sync/simulate.js` mixes every kind of change at random across devices with
  wrong clocks; its first run on version 2 found the two-level category rule stopping a
  merge, now read by `CategoryTree` instead.

## At a glance

- **One library is one SQLite database file** on each device, in the browser's private file
  storage. Anything secret (cloud sign-in tokens, your own keys) lives outside it, in the
  device's [encrypted store](security.md#secrets-on-the-device).
- **Everything a source brings is an item.** `Posts` holds what every section shares (the
  table pattern, counts, favorites, Context); `PostBodies` holds the text; one detail table
  per section holds that section's own columns: `ArticleDetails`, `EventDetails`,
  `ThreadDetails` (with `ThreadPosts`), `PostDetails`, `EpisodeDetails`, `VideoDetails`.
- **The six sections are the only kinds.** `Posts.Section` is Articles, Events, Forums,
  Social, Podcasts or Videos, fixed when the item is made; `Posts.Kind` is the section's own
  kind (a liveblog, a reply, a trailer, a premiere).
- **Cross-section records belong to the core**, never to a section: `People` and
  `PersonIdentities`, `Highlights`, `UpNext`, `SavedViews`, `MutedWords`, favorites with Done,
  and the links between items.
- **Nothing is removed unless you remove it.** Read items are kept for good (decided
  November 11). Deleting moves things to the Trash, which empties after 30 days or when
  you empty it; restoring something brings back what was deleted with it
  (`Feeds.TrashedWith`), and emptying keeps an unfollowed source's favorites.
- **Counts come from running totals** kept by triggers, so the panel never counts every
  item.

```mermaid
erDiagram
  Categories ||--o{ Categories : "contains"
  Categories ||--o{ Sources : "files"
  Categories ||--o{ Items : "files"
  Sources ||--o{ Items : "brings"
  Items ||--|| ItemBodies : "has text"
  Items ||--o| ArticleDetails : "article"
  Items ||--o| EventDetails : "event"
  Items ||--o| ThreadDetails : "thread"
  Items ||--o| PostDetails : "post"
  Items ||--o| EpisodeDetails : "episode"
  Items ||--o| VideoDetails : "video"
  Items ||--o{ ItemOutLinks : "links to"
  Items ||--o{ Highlights : "notes on"
  Items ||--o{ Tasks : "became"
  Items ||--o| UpNext : "queued"
  People ||--o{ PersonIdentities : "appears as"
  Projects ||--o{ Tasks : "holds"
  Tags ||--o{ ItemTags : "tags"
  Items ||--o{ ItemTags : "tagged"
```

## Tables

The column comments in `db/v2/schema.sql` are the reference; this section says what each
table is for and the decisions behind it.

### Settings

`Settings` holds the settings you changed that apply everywhere; `DeviceSettings` holds
this device's own (its layouts, cellular rules, storage threshold). A setting with no row
uses its default from the app.

### Taxonomy

`Categories` is one tree for every section, two levels deep: a category and its
subcategories (0.5.4). The app only offers that, but the schema doesn't refuse a third
level: two devices can each make a move that's fine alone and together nest three deep or
in a circle, and a merge must take both (the randomized sync runs found it on November 14,
when a refusing trigger stopped the sync). The view `CategoryTree` reads the tree the same
way on every device: a category shows under its parent only when that parent has none of
its own, and otherwise at the top. `Tags` are shared by items, sources, tasks and moments
(`PostTags`, `FeedTags`, `TaskTags`, `HighlightTags`); a tag can carry a note and a date for
its page and a clear-after-Done rule (`Tags.ClearAfterDoneDays`, which takes the tag off
favorites Done that long ago and keeps them favorites). `TagItemOrder` (added in R9) holds
your own order for a tag's favorites, for its page's Mixed view. Hashtags are not tags:
they stay in `PostDetails.Hashtags` with their own column and filter (0.5.2).

### Sources

`Feeds` replaces the first build's feeds. A source belongs to one section
(`Feeds.Section`) and has a kind within it (`Feeds.SourceKind`: a site, a newsletter, a
calendar, a forum or one thread, an account or a list, a show, a channel or a playlist).
`Feeds.FeedURL` is what Seymour reads; `Feeds.PreviousAddresses` keeps moves it
followed (0.4.6). Filing a source files its items (`Feeds.CategoryID`), how much it
fetches is `Feeds.FetchScope` (0.4.5), and its per-source overrides and rules are JSON in
`Feeds.Options` and `Feeds.Rules` (0.4.7). Health, fetch times and HTTP validators are
this device's own (`Feeds.Health`, `Feeds.NextFetchAt`).

### Items

- **Who it's by.** `Posts.AuthorName` is the byline, the account, the host, the person who
  started a thread or the channel's name; `Posts.AuthorKey` is the same in lowercase,
  for matching people.
- **Mentions.** `Posts.PostURL` is the item's page and `Posts.URLKey` the same address
  normalized (see Context). `Posts.StoryHash` marks the same story from two sources, or
  cross-posted, so it shows once with "also in" (0.11).
- **Your choices.** Read, played or watched is `Posts.ReadAt`. `Posts.Progress` is seconds
  into an episode or video, or tenths of a percent through an article, with
  `Posts.ProgressAt` so the next device can offer it rather than apply it silently
  (0.2.5). A favorite is `Posts.FavoritedAt`; finishing one sets `Posts.DoneAt`, which
  leaves the default Favorites filter and keeps the favorite (0.9.3). Muting a thread or a
  post sets `Posts.MutedAt`.
- **Filing.** `Posts.CategoryID` holds only filing by you or a rule (`Posts.FiledBy`), and
  syncs. The source's filing is worked out on each device into `Posts.SourceCategoryID`,
  and `Posts.CategoryShown` is yours if you filed it, else the source's: lists, counts and
  Context use it. Copying the source's filing into the synced column let two devices that
  got the same changes in different orders disagree for good (the random runs in
  `db/v2/simulate.test.js` found it), so anything a device works out stays its own.
- **Occasions.** An event made from a post, a premiere, a podcast schedule or a favorite's
  anniversary is an Events item with `Posts.AddedBy` set to Occasion and
  `Posts.OriginItemID` pointing at where it came from (0.13). `db/v2/occasions.js` finds
  what to offer: premieres and streams starting in the next two weeks, and favorites whose
  anniversary falls in the coming week in your time zone; one you've accepted isn't
  offered again. Dates written inside posts come with the Events slice.
- **The Trash and favorites.** `Posts.InTrash` is worked out: in the Trash yourself, or its
  source is (`Posts.SourceTrashed`), unless it's a favorite. Unfollowing never removes a
  favorite (0.9.2), so `Posts.FeedID` empties rather than deleting the item when a source
  is deleted for good; emptying the Trash deletes a source's other items itself.

`PostBodies` holds the text: `PostBodies.Summary`, `PostBodies.Content`,
`PostBodies.FullContent` when the whole article was fetched, `PostBodies.Transcript`, and
`PostBodies.Links`, the normalized addresses the text links to.

### Section details

One row per item, in its own section's table only. They sync as parts of the item, created
only for items of that section (see What syncs).

- `ArticleDetails`: word count (read time), images, comments, paywall, your full text or
  summary choice for that article.
- `EventDetails`: when and where (`EventDetails.StartsAt`, `EventDetails.Place`,
  `EventDetails.Latitude`), cost (`EventDetails.IsFree` is worked out), status with the old
  time kept (`EventDetails.PreviousStartsAt`), repeat rules and series, and yours: Going,
  ticket, reminders, added to calendar. `EventDates` holds every date a repeating event
  happens on, worked out on each device for the range Events shows.
- `ThreadDetails`: forum, board, replies and last activity, solved with the answer's id,
  and yours: replies read (`ThreadDetails.RepliesRead`, for "42 · 7 new"), the last post
  read (`ThreadDetails.LastReadPostID`, for "New replies start here"), followed, and
  whether you're in it. `ThreadPosts` holds a thread's posts as this device fetched them,
  with their reply tree; they don't sync, because each device fetches them and what you'd
  read already syncs.
- `PostDetails`: network, account, who boosted it, the conversation, counts, content
  warning, alt text, hashtags, and whether it mentions you.
- `EpisodeDetails`: length, season and number, the audio, chapters and transcript
  addresses, explicit, and the feed's hosts and guests (`EpisodeDetails.People`).
  `EpisodePeople` holds those hosts and guests as rows on this device, kept by triggers, so
  People and suggestions find a guest without reading every episode.
- `VideoDetails`: platform and its video id for the embedded player, length, the start of
  a premiere or stream (`VideoDetails.StartsAt`), views, captions, chapters, playlist, and
  whether the platform lets it be downloaded.

### People

A person links a byline, a forum handle, social accounts, podcast appearances and a channel
(0.10). Seymour suggests that two of them are the same person and links them only when you
say yes (decided November 11):

- `People` is the person: a name, your note, and Follow (`People.FollowedAt`).
- `PersonIdentities` stores your answers only: Yes (the same person) or No (not them,
  never suggested again), for a byline at one source or anywhere, an account, a guest or
  host, a channel, or a person on TMDB (Movies and shows, R13: Kind TMDB, Value their
  number there; following one keeps their credits in this device's TitleCache, and their
  new titles come up in Coming soon and Events). Its key is derived from what the answer is about
  (`db/v2/people.js`), so two devices answering about the same byline write one row.
- `ItemPeople` is a view: the items by or with each person, from the identities you
  confirmed.
- `PersonSuggestions` is a view: bylines and guests that match a person's name, or one of
  their confirmed identities, somewhere you haven't answered about. Suggestions are worked
  out on each device and never stored, so they never conflict.

### Highlights (moments)

A highlight, a timestamped bookmark, an item note, an event note, an account note and a
"Why I saved it" are one record in `Highlights` (commons, 0.9.4): one Notes table, one search
(`HighlightSearch`), one export, and a task can link to any of them (`Tasks.FromHighlightID`).
`HighlightCards` holds the ones you're remembering (3.5.4, added November 26): when each
comes back in Look again (`HighlightCards.DueAt`), its gap, and how often it was answered and
forgotten; stopping one sets `HighlightCards.PausedAt`.

### Journal

Added November 14 as the thirteenth section, after Projects and Tasks.

- **Entries.** `JournalEntries` holds an entry: an optional title, the text
  (`JournalEntries.Body`, Markdown), the day it's about (`JournalEntries.EntryDate`, as
  written in your time zone, so it never moves with travel), Draft or Final, and a
  category.
- **Tags.** `JournalTags` holds the shared tags on entries.
- **Links.** `JournalLinks` points at an item, a person, a task, a project or a source by
  its key (`JournalLinks.TargetTable`, `JournalLinks.TargetKey`), so one table serves
  them all and a link to something not yet on this device waits for it. Unlinking clears
  `JournalLinks.LinkedAt`. An entry linked to an item shows in that item's Context under
  Yours.
- **Search.** `JournalSearch` covers titles and text.
- **A day's check-in (added November 26).** `DayCheckIns` holds how a day went and your
  energy, each 1 to 5, keyed by the day, so a check-in made on two devices is one row. A
  day without one has no row: nothing counts gaps.
- **Reading.** `db/v2/journal.js` gives the timeline by day and "On this day" from past
  years.
- **"Write about this"** (`writeAbout` in `db/v2/store.js`) starts a draft entry for today,
  linked to the item and quoting what you highlighted.

### Changed on two devices

Added in R16 ([r16-plan.md](r16-plan.md)). `Conflicts` holds a clash: two devices changed
one group of a row (a task's title, an entry's text) before either had seen the other's
change. The later change is in the row, as the merge leaves it; the row keeps the other
(`Conflicts.OtherValues`, as a change carries them) for 30 days, to compare and choose.
Both devices that notice a clash make the same row, keyed by the row, the group and the two
changes' stamps; a choice sets `Conflicts.Resolution` and `Conflicts.ResolvedAt`, which
sync, so it clears everywhere.

### Lists and rules

- `UpNext` is the one queue the player plays from; each section's queue view is a slice of
  it (0.8).
- `SavedViews` (commons) holds a table's filters, sort, columns and layout under a name in its Views
  menu (0.6).
- `MutedWords` holds a phrase with its scope (`MutedWords.Sections`, empty for everywhere)
  and an optional expiry (0.12). Lists ask `db/v2/muted.js` which of the rows they show a
  word folds (title, author and summary, ignoring case and accents, whole words unless
  you ask otherwise), so nothing is stored per item and a word you add or remove applies
  at once.
- `SavedPlaces` (commons, December 15) holds My places: what you call one (`SavedPlaces.Name`),
  where the search found it (`SavedPlaces.Label`), its coordinates to two decimals, about a
  kilometer (`SavedPlaces.Latitude`, `SavedPlaces.Longitude`), its country
  (`SavedPlaces.Country`), which decides whether Weather asks the US National Weather Service
  for warnings, and its key in commons' places data (`SavedPlaces.PlaceKey`:
  `locality:gn4155995` for a town, `postal:US-33901` for a ZIP code). Removing one deletes it.
- `Watches` and `WatchHits` (commons, December 15) hold "tell me when": its type
  (`Watches.WatchType`: Weather's warnings for a place, or Search for new titles with some
  words), what it watches (`Watches.EntityKey`, `Watches.Query`, `Watches.Rule`), on or paused
  (`Watches.IsActive`), when it last looked (`Watches.LastCheckedAt`), and one `WatchHits` row
  for each thing it found (`WatchHits.DedupeKey`), so each thing is told once on every device.
- `JobBoards` holds the companies whose open jobs you follow in Jobs (added December 11):
  the company's name (`JobBoards.Company`), its public board's kind (`JobBoards.Ats`:
  greenhouse, lever or ashby) and its name there (`JobBoards.Org`).
- `JobSearches` holds "tell me about new jobs like these" (added December 11): its name
  (`JobSearches.Name`), the search (`JobSearches.Query`), and what it has told you about
  (`JobSearches.Seen`, `JobSearches.Hits`, `JobSearches.CheckedAt`).
- `JobApplications` holds the jobs you're going for (added December 11; commons' shape since
  December 15, all of commons' columns December 16): the job (`JobApplications.JobTitle`, its
  organization `JobApplications.OrganizationID`, `JobApplications.Location`, `JobApplications.WorkArrangement`,
  `JobApplications.EmploymentType`, `JobApplications.JobURL`, `JobApplications.JobDescription`), Seymour's own
  `JobApplications.ExperienceLevel` and `JobApplications.Schedule` (from Adam's postings sheet; asked of commons),
  pay as a range (`JobApplications.SalaryMin`, `JobApplications.SalaryMax`, `JobApplications.SalaryPeriod`), where you
  found it (`JobApplications.Source`, the board job `JobApplications.BoardJob`), what you sent
  (`JobApplications.ResumeID`, `JobApplications.CoverLetterID`), where it stands (`JobApplications.Status`,
  `JobApplications.StatusAt`, `JobApplications.Priority`, `JobApplications.ApplicationDeadline`,
  `JobApplications.AppliedDate`, `JobApplications.ClosedDate`, `JobApplications.ClosedReason`), your next step
  (`JobApplications.NextStep`, `JobApplications.NextAt`) and notes (`JobApplications.Notes`). The references you gave
  are `ApplicationReferences` (`ApplicationReferences.WorkReferenceID`, keyed "<application>><reference>").
- Interviews (commons, December 16): `Interviews` (`Interviews.JobApplicationID`, `Interviews.InterviewType`,
  `Interviews.Status`, `Interviews.ScheduledAt`, `Interviews.DurationMinutes`, `Interviews.MeetingURL`,
  `Interviews.ThankYouSentAt`, `Interviews.SelfRating`), who was there in `InterviewParticipants`
  (`InterviewParticipants.PersonID`), the question bank `InterviewQuestions` (`InterviewQuestions.Question`,
  `InterviewQuestions.QuestionType`, `InterviewQuestions.PreparedAnswer`, `InterviewQuestions.AskedBy` (commons 1.24.0):
  an interviewer, or you) and which were asked in `InterviewQuestionsAsked`. References are `WorkReferences`
  (`WorkReferences.ReferencePersonID`, `WorkReferences.Relationship`, `WorkReferences.PermissionDate`,
  `WorkReferences.IsActive`), reached by `PersonEmails` (`PersonEmails.Email`) and `PersonPhones`
  (`PersonPhones.Phone`). `Industries` is commons' NAICS list (`Industries.Code`, `Industries.Name`); a row is made
  the first time an organization picks it (`Organizations.IndustryID`), from core/industries.json.
- Résumé versions (commons, December 16): `Resumes` (`Resumes.Name`, `Resumes.Summary`, `Resumes.IsDefault`), the
  entries on each in `ResumeItems` (one of `ResumeItems.PersonOrganizationID`, `ResumeItems.AchievementID`,
  `ResumeItems.PersonSkillID`, `ResumeItems.PersonCertificationID`, `ResumeItems.PersonEducationID`; keyed
  "<résumé>><entry>"), and `CoverLetters` (`CoverLetters.Name`, `CoverLetters.Content` with blanks each application
  fills in). A job also keeps (commons 1.24.0) `PersonOrganizations.SupervisorPersonID` and
  `PersonOrganizations.ReasonForLeaving`, and a person `People.LinkedInSlug`.
- `ApplicationStatusHistory` holds each status a tracked job reached, one row each (commons'
  table, [commons.md](commons.md)): `ApplicationStatusHistory.Status` and
  `ApplicationStatusHistory.ChangedAt`, keyed by the job and the moment.
- `Products` holds the things you track prices for (added December 11; commons' shape since
  December 15): the page (`Products.ProductURL`), what it last said (`Products.Name`,
  `Products.Store`, `Products.ImageURL`, `Products.Price`, `Products.CurrencyCode`,
  `Products.InStock`), the lowest (`Products.LowestPrice`, `Products.LowestPriceAt`), the price
  to tell you under (`Products.TargetPrice`, `Products.TargetToldAt`), commons'
  `Products.PurchaseType`, `Products.Status` and `Products.Notes`, and the last check
  (`Products.CheckedAt`, `Products.Problem`).
- `ProductPrices` holds each price a product's page gave, one row each (commons' table,
  [commons.md](commons.md)): `ProductPrices.Price`, `ProductPrices.CurrencyCode`,
  `ProductPrices.InStock`, `ProductPrices.SourceURL`, the day (`ProductPrices.PriceDate`) and
  the moment (`ProductPrices.CreatedAt`), keyed by the product and the moment.

- `RecordLinks` links any two records (commons 1.16.0, [commons.md](commons.md)): each end is a
  table and a key (`RecordLinks.FromEntityType`, `RecordLinks.FromEntityKey`, `RecordLinks.ToEntityType`,
  `RecordLinks.ToEntityKey`), with `RecordLinks.RelationType` (Related, Part Of, About, From, At Company,
  Mentions, Same As, Other) and a `RecordLinks.Note`. A job's company and its feed are linked this way.
- `RecordTopics` files any record under a category (commons 1.16.0): `RecordTopics.EntityType`,
  `RecordTopics.EntityKey`, `RecordTopics.CategoryID` and `RecordTopics.IsPrimary`.
- `Interests` holds what you want gathered (commons 1.16.0): `Interests.Name`, `Interests.Keywords`
  (comma-separated), `Interests.CategoryID`, `Interests.IsFollowing` and `Interests.SortOrder`.
- `PersonDocuments` holds government-issued documents (commons 1.17.0): `PersonDocuments.Category` (ID,
  License or Permit, Record), `PersonDocuments.DocumentType`, `PersonDocuments.Name`, the issuing place as a
  places-API key (`PersonDocuments.IssuingPlaceKey`, such as `state:US-FL`), `PersonDocuments.DocumentLastFour`
  (never more than four characters), `PersonDocuments.IssueDate`, `PersonDocuments.ExpirationDate`,
  `PersonDocuments.RenewalLeadDays`, `PersonDocuments.RenewalURL`, where the paper is kept
  (`PersonDocuments.KeptAt`), `PersonDocuments.Status` and `PersonDocuments.Notes`. An empty
  `PersonDocuments.PersonID` means the library's owner. Scans would go in commons' Attachments (not in Seymour
  yet); a trip links to a document with `RecordLinks`. It syncs with the journal kind, so it can stay on one device.
  `PersonDocuments.RenewalRuleID` is the commons rule it was matched to, when there is one.
- `DocumentRenewalRules` is commons' standard list (1.18.1) of how long a document lasts and how to renew it, per
  `DocumentRenewalRules.DocumentType`, `DocumentRenewalRules.IssuingPlaceKey` and `DocumentRenewalRules.Variant`
  (the Trusted Traveler program): `DocumentRenewalRules.SuggestedLeadDays`, `DocumentRenewalRules.RenewEarliestMonths`,
  `DocumentRenewalRules.RenewalURL`, `DocumentRenewalRules.Notes` and when its official source
  (`DocumentRenewalRules.SourceURL`) was last confirmed (`DocumentRenewalRules.CheckedAt`). Its rows are seeded in
  the schema, identical on every device, so it never syncs and its IDs mean the same rule everywhere. Empty means
  the source doesn't say; Seymour never fills in a guess.
- `Lists` and `ListItems` are commons' lists (Lists module): `Lists.Name`, `Lists.ListType` (Checklist, Wishlist,
  Reading List and the rest) and `Lists.IsOrdered` for a ranking; each item is plain `ListItems.Text`, or points at
  a row by `ListItems.EntityType` and `ListItems.EntityKey`, with `ListItems.SortOrder` and `ListItems.IsChecked`.
  A list goes to the Trash with its items; they sync with the tasks kind.
- Career and education (Résumé and Schools) use commons 1.18.1's tables, with an empty `PersonID` meaning you:
  `Organizations` (any organization, keyed by its name, `Organizations.Name`, with `Organizations.WebsiteURL` and the
  rest of commons' columns), jobs held in `PersonOrganizations` (`PersonOrganizations.JobTitle`,
  `PersonOrganizations.OrganizationID`, `PersonOrganizations.EmploymentType`, `PersonOrganizations.StartDate`,
  `PersonOrganizations.EndDate`, `PersonOrganizations.Description`, `PersonOrganizations.Location`,
  `PersonOrganizations.PlaceKey` and `PersonOrganizations.WorkArrangement`; remote work keeps PlaceKey empty), `Skills` and `PersonSkills` (`PersonSkills.Proficiency`,
  `PersonSkills.YearsOfExperience`), `Achievements` (`Achievements.AchievementType`, `Achievements.Name`, linked to a
  job or school), `Certifications` and `PersonCertifications` (`PersonCertifications.Status`,
  `PersonCertifications.IssueDate`, `PersonCertifications.ExpirationDate`; a renewal is a new row), and schools in
  `PersonEducation` (`PersonEducation.Credential`, `PersonEducation.OrganizationID`, `PersonEducation.StartDate`,
  `PersonEducation.EndDate`, `PersonEducation.Location`, `PersonEducation.PlaceKey`, `PersonEducation.WorkArrangement`). They sync with the journal kind.
- `Courses` (commons, offered by an organization: `Courses.Name`, `Courses.CourseURL`, `Courses.DurationHours`) and the
  ones you take in `PersonCourses` (`PersonCourses.Status`, `PersonCourses.StartDate`, `PersonCourses.CompletedDate`,
  `PersonCourses.ProgressPercent` and `PersonCourses.NextStep`), with the course's field of study in `Courses.SubjectID`.
- `Subjects` (commons, the CIP 2020 fields of study: `Subjects.Code`, `Subjects.Name`), a row made the first time one is
  picked, keyed `subject:<code>`; a school's major and minor in `PersonEducationSubjects`
  (`PersonEducationSubjects.PersonEducationID`, `PersonEducationSubjects.SubjectID`, `PersonEducationSubjects.SubjectType`).
- `Exams` (commons: `Exams.Name`, `Exams.Code`, `Exams.OrganizationID` who runs it, `Exams.CertificationID` the
  certification it leads to, `Exams.PassingScore`, `Exams.MaxScore`) and each sitting in `PersonExams`
  (`PersonExams.Status`, `PersonExams.ScheduledAt`, `PersonExams.Score`; a retake is a new row).
- `RecurringTransactions` (commons, Bills) holds the bills and subscriptions you pay (`RecurringTransactions.PayeeName`,
  `RecurringTransactions.Amount` signed with money out negative, `RecurringTransactions.Frequency`,
  `RecurringTransactions.NextDueDate`, `RecurringTransactions.IsAutoPay`, `RecurringTransactions.IsActive`), with
  `RecurringTransactions.RecurringType`, `RecurringTransactions.Notes`, `RecurringTransactions.NewAmount` and
  `RecurringTransactions.NewAmountDate` (set together). Marking one paid moves `NextDueDate` on.
- Maintenance (commons): `Homes` (`Homes.Name`, `Homes.HomeType`, `Homes.Ownership`, `Homes.YearBuilt`, `Homes.PlaceKey`), `Appliances`
  (`Appliances.ApplianceType`, `Appliances.FilterSize`, `Appliances.ManualURL`), `MaintenanceSchedules` (`MaintenanceSchedules.Name`,
  `MaintenanceSchedules.IntervalDays`, `MaintenanceSchedules.DueMonth`, `MaintenanceSchedules.DueDay`, `MaintenanceSchedules.LastDoneDate`, `MaintenanceSchedules.NextDueDate`) and
  `MaintenanceLogs` (`MaintenanceLogs.Description`, `MaintenanceLogs.DoneDate`, `MaintenanceLogs.Cost`,
  `MaintenanceLogs.ProviderOrganizationID`). Doing a job logs it and sets its next due date.
- Watchlist (commons): `Works` (`Works.WorkType`, `Works.Name`, `Works.ReleaseDate`, `Works.WikidataID`, `Works.IMDbSlug`), keyed by
  their source (`tvmaze:<show>`, `wikidata:<Q id>`); `WorkParts` (`WorkParts.ParentWorkID`, `WorkParts.ChildWorkID`, `WorkParts.Position`)
  tie a series to a season to an episode; `PersonWorks` (`PersonWorks.Status`, `PersonWorks.Rating`, `PersonWorks.ProgressWorkID`,
  `PersonWorks.TimesCompleted`) is what you watch and how far you've got; `MovieDetails` (`MovieDetails.RuntimeMinutes`),
  `TVSeriesDetails` (`TVSeriesDetails.Status`, `TVSeriesDetails.LastAirDate`), `TVEpisodeDetails` (`TVEpisodeDetails.AirDate`),
  `WorkReleases` (`WorkReleases.ReleaseDate`, `WorkReleases.CountryCode`, `WorkReleases.IsPrimary`, from Wikidata) and
  `WorkAvailability` (`WorkAvailability.OrganizationID`, `WorkAvailability.AvailabilityType`: where you watch it, as you noted).
  `WorkCache` keeps a show's whole episode list from TVmaze on each device only.
- Vehicles (commons): `VehicleMakes` and `VehicleModels` (`VehicleModels.VehicleType`), keyed by name; `Vehicles`
  (`Vehicles.ModelYear`, `Vehicles.Trim`, `Vehicles.Nickname`, `Vehicles.FuelType`, `Vehicles.LicensePlate`, `Vehicles.Status`);
  and, with each vehicle, `OdometerReadings` (`OdometerReadings.Odometer`), `ServiceRecords` (`ServiceRecords.ServiceType`,
  `ServiceRecords.ServiceDate`, `ServiceRecords.Cost`), `ServiceReminders` (`ServiceReminders.IntervalMiles`,
  `ServiceReminders.IntervalMonths`, `ServiceReminders.LastDoneDate`), `FuelLogs` (`FuelLogs.Gallons`, `FuelLogs.TotalCost`,
  `FuelLogs.IsFullTank`) and `VehicleRegistrations` (`VehicleRegistrations.RegistrationType`,
  `VehicleRegistrations.ExpirationDate`). Mileage and the next service are worked out, never stored.
- Recalls (commons): `Brands` (`Brands.Name`, `Brands.OrganizationID`), keyed by name (`brand:<name>`); `Belongings`
  (`Belongings.Name`, `Belongings.Category`, `Belongings.BrandID`, `Belongings.ModelNumber`, `Belongings.PurchaseDate`), the things
  you own to check (no serial number is asked for); and `Recalls` (`Recalls.Source`, `Recalls.CampaignNumber`, `Recalls.Component`,
  `Recalls.Summary`, `Recalls.IssuedDate`, `Recalls.Hazard`, `Recalls.Remedy`, `Recalls.URL`, `Recalls.Status`, `Recalls.RepairedDate`)
  for a vehicle (`Recalls.VehicleID`, from NHTSA, kept as found) or a thing (`Recalls.BelongingID`, from CPSC, kept only once you say
  whether it's yours), keyed `recall:<source>:<campaign>:<vehicle or thing key>`. `Appliances.BrandID` and `Appliances.BelongingID`
  are commons links not used yet. What CPSC offers for a brand is kept on each device only, until the next day's check.
- Records modules (December 16) write their tables through one checked layer (`db/v2/records.js`, fields listed in
  `db/v2/record-tables.js`) and share one screen (`app/RecordsScreen.jsx`). Pets (commons): `Pets` (`Pets.Name`,
  `Pets.Species`, `Pets.Breed`, `Pets.Birthdate`, `Pets.DeathDate`, `Pets.MicrochipID`); `Vaccinations` (`Vaccinations.VaccineName`,
  `Vaccinations.DateGiven`, `Vaccinations.NextDueDate`) and `Appointments` (`Appointments.AppointmentType`, `Appointments.Status`,
  `Appointments.ScheduledAt`) belong to a pet (`Vaccinations.PetID`, `Appointments.PetID`), a person (`Vaccinations.PersonID`), or,
  with neither, to you (commons wants exactly one; Seymour's one person has no `People` row). A vaccine's next due date is its
  latest dose's. Collections (commons): `Collections` (`Collections.Name`, keyed `collection:<name>`) hold `CollectibleItems`
  (`CollectibleItems.CollectionID`, `CollectibleItems.Status`: Keeping, For Sale, Listed, or gone as Sold, Gifted, Lost;
  `CollectibleItems.BrandID` is not used yet). Garden (commons): `Plantings` join a `Gardens` row (keyed `garden:<name>`) and a
  `PlantSpecies` row (keyed `species:<common name>`), both fixed once added; `PlantCareSchedules` (`PlantCareSchedules.IntervalDays`,
  `PlantCareSchedules.NextDueDate`) and `PlantCareLogs` (`PlantCareLogs.DoneAt`; a job done from its schedule is keyed
  `<schedule key>@<day>`) belong to a planting. Typing a new name for a ref makes that row (`create` in `app/RecordsScreen.jsx`).
  Medical (commons): `PersonMedications` (`PersonMedications.Dosage`, `PersonMedications.Frequency`, `PersonMedications.Status`,
  Seymour's own `PersonMedications.NextRefillDate` until commons has it) name a `Medications` row (`Medications.Name`,
  `Medications.MedicationType`, keyed `medicine:<name>`); `MedicationDoses` (`MedicationDoses.TakenAt`, keyed `<medicine key>@<ms>`)
  log what was taken; `MedicalConditions` (`MedicalConditions.ConditionType`, allergies included) and `HealthMeasurements`
  (`HealthMeasurements.MeasurementType`, `HealthMeasurements.Value`, `HealthMeasurements.Unit`, `HealthMeasurements.MeasuredAt`; a
  blood pressure reading's diastolic row is keyed `<systolic key>:dia`). Your own appointments are `Appointments` with no pet.
  Doctors and places of care (commons, Round 2, library format 33): `Doctors` (`Doctors.PersonID`, `Doctors.Specialty`, `Doctors.NPI`,
  keyed `doctor:<person key>`) work at an `Establishments` row (`Establishments.Name`, `Establishments.AddressText` (commons 1.25.0; it was Seymour's own `Address`
  until December 19), `Establishments.Phone`, keyed `place:<name>`), run by an `Organizations` row (`Establishments.OrganizationID`; an
  office known only by its address is keyed `office:<street>` and isn't offered as a company). `MedicalFacilities`
  (`MedicalFacilities.FacilityType`, keyed `<place key>>care`) makes a place a place of care. `Appointments.DoctorID`,
  `Appointments.EstablishmentID`, `PersonMedications.PrescribedByDoctorID`, `PersonMedications.PharmacyEstablishmentID` and
  `MedicalConditions.DiagnosedByDoctorID` tie your records to them. Names, numbers and addresses come from the public provider
  registry (NPPES) only when you look one up.
  Insurance and Investments (commons, Round 2, library format 34): `InsurancePolicies` (`InsurancePolicies.PolicyType`,
  `InsurancePolicies.ProviderOrganizationID`, `InsurancePolicies.Premium`, `InsurancePolicies.PremiumFrequency`, `InsurancePolicies.RenewalDate`,
  only `InsurancePolicies.LastFour` of a policy number) cover people (`InsuredPeople`, family from Contacts), pets (`InsuredPets`) and
  `Assets` (`InsuredAssets`), each keyed `<policy key>><what it covers>`. `Assets` (`Assets.AssetType`, `Assets.PurchasePrice`,
  `Assets.LoanAccountID`) are worth their newest `AssetValuations` row (`AssetValuations.Value`, keyed `<asset key>@<date>`); a vehicle,
  home, belonging or collectible points to its asset (`Vehicles.AssetID`, `Homes.AssetID`, `Belongings.AssetID`,
  `CollectibleItems.AssetID`, the asset keyed `asset:<its key>`). `Investments` (`Investments.Symbol`, `Investments.Quantity`,
  `Investments.CostBasis`, `Investments.CurrentPrice`, `Investments.PriceAsOf`, keyed `<account key>><symbol>`) sit in `Accounts`;
  `AccountBalances` (`AccountBalances.BalanceDate`, `AccountBalances.Balance`, keyed `<account key>@<date>`) are statement balances, and
  `SavingsGoals` (`SavingsGoals.TargetAmount`, `SavingsGoals.AccountID`) follow an account. `Appointments.InsurancePolicyID` is the plan a
  visit was billed to; `Transactions.InvestmentID` waits for buy and sell rows.
  Textbooks (Seymour's own, Round 2, library format 37): `CourseBooks` puts a book (`CourseBooks.WorkID`, a `Works` row as in
  Books) on a course (`CourseBooks.CourseID`), keyed `<course key>><book key>`, with `CourseBooks.Requirement`,
  `CourseBooks.HaveStatus`, `CourseBooks.ISBN13` (always 13 digits), `CourseBooks.Price`, `CourseBooks.ReturnBy` for a rental, and
  `CourseBooks.Notes`.
  Fitness (commons): `Workouts` (`Workouts.WorkoutType`, `Workouts.StartedAt`, `Workouts.DurationMinutes`, `Workouts.DistanceMiles`)
  and `SleepLog` (`SleepLog.SleepStart`, `SleepLog.SleepEnd`, `SleepLog.Quality`). Rows with no `PersonID` (and no `PetID`) are yours.
  Recipes, Groceries and Meals (commons): `Recipes` (`Recipes.Name`, `Recipes.Instructions`) keep their ingredients as
  `RecipeIngredients`, one row a line as written (`RecipeIngredients.Name`, `RecipeIngredients.SortOrder`, keyed `<recipe key>#<line>`);
  `PlannedMeals` (`PlannedMeals.MealDate`, `PlannedMeals.MealType`, `PlannedMeals.RecipeID` or `PlannedMeals.Name`) sit in a
  `MealPlans` row for their year (keyed `mealplan:<year>`). One `ShoppingLists` row (keyed `shopping:list`) holds
  `ShoppingListItems` (`ShoppingListItems.IsChecked`, `ShoppingListItems.Aisle`); checked items put away become `PantryItems`
  (`PantryItems.ExpirationDate`, `PantryItems.LowStockThreshold`). `FoodLog` (`FoodLog.Name`, `FoodLog.EatenAt`, `FoodLog.RecipeID`)
  is what you ate; a planned meal eaten is keyed `<planned meal key>@ate`.
  Foods, Cuisines and Restaurants (commons, Round 2, library format 35): `Foods` (`Foods.Name`, `Foods.FoodType` Food or Beverage,
  `Foods.BrandID`, `Foods.UPC`, `Foods.ServingDescription`, `Foods.Description` for its Nutri-Score and NOVA group) are packaged foods
  looked up on Open Food Facts, keyed `food:<barcode>`, with their `Brands` (keyed `brand:<name>`, run by an `Organizations` row);
  `ShoppingListItems.FoodID`, `PantryItems.FoodID`, `FoodLog.FoodID`, `PlannedMeals.FoodID`, `RecipeIngredients.FoodID` and
  `MedicalConditions.FoodID` (a food allergy) point to one. `Cuisines` (`Cuisines.Name`, `Cuisines.ParentID`, keyed `cuisine:<name>`)
  are shared by `Recipes.CuisineID` and restaurants: a restaurant is an `Establishments` row whose `Establishments.EstablishmentType`
  is Restaurant (keyed `place:<name>`), its cuisine an `EstablishmentCuisines` row keyed `<place key>><cuisine key>`. A visit is a
  `Reviews` row (`Reviews.EntityType` Establishments, `Reviews.EntityKey` the restaurant's key, `Reviews.Rating` one to five,
  `Reviews.Title` what you had, `Reviews.Body`, `Reviews.ReviewedAt`); `Reviews.EntityID` and `Reviews.IsVerified` wait for other uses.
  Budget and Taxes (commons): `Accounts` (`Accounts.AccountType`, `Accounts.LastFour`, never a whole number;
  `Accounts.OpeningBalance`) hold `Transactions` (`Transactions.TransactionDate`, `Transactions.Amount`, negative for spending as a
  bank shows it; `Transactions.PayeeName`, `Transactions.IsTaxDeductible`). A bank file's rows are keyed
  `tx:<account>:<date>:<cents>:<payee>:<n>` (or by the bank's `Transactions.ExternalID`), so importing a file twice adds only what's new.
  One `Budgets` row, keyed `budget:monthly`, repeats every month; its `BudgetLines` (`BudgetLines.Name`, `BudgetLines.PlannedAmount`,
  negative, `BudgetLines.RollsOver`) are the spending lines, and Seymour's own `Transactions.BudgetLineID` files a transaction
  under one (Seymour's `Categories` file what you follow). `TaxDocuments` (`TaxDocuments.TaxYear`, `TaxDocuments.DocumentType`,
  `TaxDocuments.IssuerOrganizationID`, `TaxDocuments.ReceivedDate`) and `TaxReturns` (`TaxReturns.Jurisdiction`,
  `TaxReturns.Status`, `TaxReturns.RefundOrAmountOwed`) with no `PersonID` are yours.
  Devices and Websites (commons): `HardwareItems` (`HardwareItems.Status`, `HardwareItems.WarrantyEndDate`,
  `HardwareItems.SerialNumber`) are your devices, each on a `HardwareModels` row keyed `model:<maker>:<model>`
  (`HardwareModels.ManufacturerOrganizationID`, `HardwareModels.EndOfSupportDate`, when updates stop, said once for every device
  of that model). `HardwareCategories` is a standard list seeded the same on every device, so it never syncs. A device's release
  feed is a `RecordLinks` row to a `Feeds` row. `OnlineAccounts` (`OnlineAccounts.MFAEnabled`, `OnlineAccounts.PasswordManagerEntry`)
  never hold a password. `Websites` (`Websites.URL`, `Websites.Status`) and `Domains` (`Domains.ExpirationDate`,
  `Domains.IsAutoRenew`); whether a site answers is kept on the device that asked, not in the library.
  Gifts (commons): `Occasions` (`Occasions.OccasionType`, `Occasions.MonthDay` for a yearly one, `Occasions.OccasionDate` when it
  began, `Occasions.PersonID`); `GiftIdeas` (`GiftIdeas.ForPersonID`, `GiftIdeas.EstimatedPrice`, `GiftIdeas.Status`); `Gifts`
  (`Gifts.Direction`, `Gifts.Description`, `Gifts.ThankYouSentAt`); an idea given becomes the gift keyed `<idea key>@given`.
  Notebook: `Notes` (commons; `Notes.Content` as plain text, `Notes.IsPinned`, `Notes.IsArchived`), each maybe about one row named by
  `Notes.EntityType` (its table) and `Notes.EntityKey` (its Key).
  Books and Games (commons): a book or game is a `Works` row (`Works.WorkType` 'Book' or 'Video Game'; a book found on Open
  Library is keyed `book:ol-<work id>`, else by its title and first author), and you and it a `PersonWorks` row
  (`PersonWorks.Status`, `PersonWorks.ProgressValue` as the page you're on or minutes played, `PersonWorks.Rating` 1-10 shown
  as five stars, `PersonWorks.Platform`, Seymour's own column). A book's authors are `WorkCredits` with only `WorkCredits.CreditedAs`
  (no `People` row, so authors never mix with your contacts), and your copy is one `BookEditions` row keyed `<work key>>copy`
  (`BookEditions.Format`, `BookEditions.PageCount`).
  Music (commons): an artist you follow is an `Interests` row keyed `artist:mb-<MusicBrainz id>` (else by its name), with
  `Interests.Name` and its name again in `Interests.Keywords`; an album is a `Works` row (`Works.WorkType` 'Album', keyed
  `album:mb-<release group id>`) with `Works.ReleaseDate`, its artists as `WorkCredits` (role Primary Artist, `CreditedAs` only), and
  you and it a `PersonWorks` row (Want to hear is `Status` 'Want To', Heard is 'Completed'). The artists' album lists from
  MusicBrainz aren't stored in the library: each device keeps them a day in localStorage (`seymour.music`).
  Trips and Flights (commons): a `Trips` row with `Trips.StartDate` and `Trips.EndDate` (whole days) and `Trips.Status`; its
  plans are `ItineraryItems`, its bookings `Reservations` (`Reservations.ConfirmationCode` keeps the last four characters only,
  `Reservations.CancellationDeadline` shows in Dates ahead), and what to pack `PackingItems` (`PackingItems.IsPacked`). A flight is
  a `Reservations` row of type Flight with one `FlightSegments` row per leg; `FlightSegments.DepartureAt` and `ArrivalAt` are UTC
  milliseconds worked out from the airports' own clocks, each airport an `Airports` row keyed `airport:<IATA code>`, made from
  `core/airports.json` the first time a flight uses it, with its `Airports.TimeZone`.
- `Contacts` (commons) marks a `People` row as someone you keep in touch with: `Contacts.Relationship` and
  `Contacts.ReachOutEveryDays`; `Interactions` logs each time you were in touch (`Interactions.InteractionType`,
  `Interactions.InteractionDate`, `Interactions.Notes`, `Interactions.ContactPersonID`). Career's Network (Round 2) shows
  the contacts whose `Contacts.Relationship` is Coworker, Client, Mentor or Recruiter (the last two Seymour's own options),
  each talk's `Interactions.OrganizationID` and `Interactions.JobApplicationID`, and the references (`WorkReferences`). Where
  someone works now is their `PersonOrganizations` row keyed `work:<person key>` (`PersonOrganizations.PersonID` set, never
  you), which Jobs counts as the people you know at an organization.

### Projects and Tasks

`Projects` and `Tasks` are new, as designed in [projects-tasks.md](modules/projects-tasks.md).

- **What a task holds.** Status with a waiting-on note, due with or without a time, a start
  date, someday, priority, estimate, project and project section, repeat rule, reminders,
  and web links.
- **Subtasks.** These are tasks with `Tasks.ParentTaskID`.
- **Where it came from.** `Tasks.FromItemID`, `Tasks.FromHighlightID` and
  `Tasks.FromSourceID` link back to the post, the moment or the source rule that made it,
  so the post can show the task's status (5.2.1).
- **Blocked by.** `TaskDependencies` (commons) holds which tasks block which (5.1.2).
- **Search.** `TaskSearch` covers titles and notes.
- **Projects inside projects, defaults and templates (added in R8).** `ProjectOptions` holds
  the project a project sits inside and the defaults its new tasks start with;
  `TaskTemplates` and `TaskTemplateItems` (commons) hold templates, their tasks dated from the day one is used.
- **Goals (added November 26).** `Goals` holds what your projects add up to: a name, why,
  an area, by when, and Active, Paused or Done. `ProjectGoals` holds the goal a project is
  under, one at most. A goal's progress is counted from its projects' tasks, never stored.
  Since the Goals module (Round 2, December 16, library format 36), `Goals.MeasureType` says what a
  goal counts instead: Tasks (its projects'), Books finished, Workouts, Miles, Journal days,
  Courses completed or Restaurants tried for the first time, from `Goals.StartDate` (the day,
  for rows dated as written) and `Goals.StartsAt` (that day's start where you are, for rows
  timed in milliseconds) up to `Goals.TargetValue`; `Goals.CompletedAt` is when it was marked Done.
  The count is worked out from those modules' rows, never stored.
- **Trips (added November 26).** `ProjectTrips` makes a project a trip: its first and last
  day (`ProjectTrips.StartsOn`, `ProjectTrips.EndsOn`) and where (`ProjectTrips.Place`).
  The trip's day-by-day view is worked out from events, tasks, journal entries and
  check-ins on those days; nothing is copied.
- **Amounts (added November 26).** `TaskAmounts` holds what a task costs, a bill, a
  subscription or a renewal: `TaskAmounts.Amount` in the currency's smallest unit (cents)
  and `TaskAmounts.Currency`. A repeat carries it to the next task, so the ones done are
  the payments made.
- **Habits (added November 26).** `TaskHabits` makes a task a habit, so many times a week
  (`TaskHabits.PerWeek`), with `TaskHabits.PausedAt` for a break and `TaskHabits.ResumedAt` for coming back (its
  weeks count from there); `HabitDays` holds each
  day marked Done, Skip or Rest, keyed by the task and the day (`HabitDays.Day`,
  `HabitDays.Kind`). How it's going is worked out from them, never stored.
- **Favorites and history (added in R8).** `Tasks.IsFavorite` and `FavoritedAt` (commons, December 15) mark the tasks you favorited.
  `TaskEvents` records what happened to each task (made, done, reopened, dropped,
  waiting, doing, a repeat completed, time logged), each event written once, for its
  history and the Done log.

### This device only

`TitleCache` keeps what TMDB sent this device about a movie, a show, one of its seasons or
a person (R13, Movies and shows): its details, cast and crew, and where to watch it in one
country, as the relay trimmed them. Each device asks for itself and asks again when an
entry is old; nothing is kept longer than six months, as TMDB's terms ask.

`OfflineCopies` lists what this device keeps: a favorite's text and images, a thread as
read so far, a post's media, audio, and video where the platform allows (0.3). `Problems`,
`Logs` and `Requests` are the logs as [logs.md](logs.md) designs them, with sources in
place of feeds. `UndoRows` holds what the last undoable actions changed (0.1.2);
`AppliedRequests` makes a write sent twice apply once (spike 6). `Imports` lists what each
import brought in on this device (R15): the keys of the rows it made, by table, so Undo
can put exactly those in the Trash; it keeps 30 days.

## What syncs

Everything you choose syncs; what each device fetches or works out doesn't. The rules are
the first build's ([sync.md](sync.md)): each synced row has a key that is the same on every
device; its columns are fixed (sent with the row) or in groups that keep their newest
deliberate change; links travel as keys. Version 2 adds one rule:

- **Optional parts.** An item's detail table is a part of the item, created only for items
  of that section. `Posts.Section` is fixed, so an item never needs another section's
  details, and a change carrying another section's columns doesn't create one.

| Table | Groups that change on their own |
| --- | --- |
| `Settings` | value |
| `Categories` | name, color, position, parent, trash |
| `Tags` | name, color, note, clear after Done, position, trash |
| `Feeds` | name, about, address, filing, status, fetch, options, rules, trash |
| `Posts` | title, filing, read, progress (coalesced: one per sync), favorite, done, mute, full text, full text choice, transcript, going, ticket, reminders, calendar, read point, follow, you're in, trash |
| `PostTags`, `FeedTags`, `HighlightTags`, `TaskTags`, `TaskDependencies` | switched on and off |
| `TaskAmounts` | amount and currency together, switched on and off |
| `TaskHabits` | times a week; on a break and back together; switched on and off |
| `HabitDays` | Done, Skip or Rest (its day is fixed) |
| `TagItemOrder` | position, switched on and off |
| `UpNext` | position, switched on and off |
| `People` | name, note, follow, trash |
| `PersonIdentities` | person, answer |
| `Highlights` | text, anchor, color, trash |
| `SavedPlaces` | name; where (label, coordinates, country and time zone together); places key; icon; position; default; trash |
| `Watches` | name; target; how often; last check; on or paused; position; trash (its type is fixed) |
| `WatchHits` | notified; dismissed; trash (what it found is fixed) |
| `JobBoards` | company; position (which board is fixed) |
| `Products` | about (title, store, picture); price (with stock, lowest, history, when checked and any problem, together); target; position (its page is fixed) |
| `ProductPrices` | nothing: each is written once |
| `JobSearches` | name; what it told you (seen, hits and when, together) (its search is fixed) |
| `JobApplications` | the job (title, company, where, page and pay together); stage (with when, applied and history); next step; contact; notes |
| `ApplicationStatusHistory` | nothing: each is written once |
| `HighlightCards` | review (gap, due, answers and lapses together), stopped, switched on and off |
| `SavedViews` | name, definition (filters, sort and columns), default, position, trash |
| `MutedWords` | phrase, scope, expiry, trash |
| `Projects` | name, area, notes, status, due, color, sections, position, trash |
| `Tasks` | title, notes, status, dates, priority, estimate, project, parent, position, repeat, reminders, links, trash |
| `JournalEntries` | title, body, date, status, filing, trash |
| `JournalLinks` | linked |
| `DayCheckIns` | mood, energy (its day is fixed) |
| `JournalTags` | switched on and off |
| `TaskEvents` | none: each event is written once |
| `ProjectOptions` | parent, defaults, switched on and off |
| `TaskTemplates` | name, about, active, sections, trash |
| `TaskTemplateItems` | task, order, trash |
| `Goals` | name, why, area, due, status (with completed), position, trash, measure (measure, target, starts) |
| `ProjectGoals` | goal, switched on and off |
| `ProjectTrips` | days (first and last together), place, switched on and off |
| `Conflicts` | resolved (its versions are fixed) |

Not synced: `DeviceSettings`, `ThreadPosts`, `EventDates`, `ItemOutLinks`, `EpisodePeople`,
`OfflineCopies`, `WorkCache`, the logs, the running totals, and the sync bookkeeping tables
(`SyncClock`, `SyncHeld`, `SyncWaiting`, `SyncApplied`, `SyncSeen`, `SyncOutbox`, `SyncState`,
`SyncHeldIn`, which keeps what other devices sent to a kind this device keeps to itself), which
work as [sync.md](sync.md) describes. A test checks that every column of a synced table
either has a rule or is listed as the device's own, so a new column can't be forgotten.

## Writing

Everything goes in through the write layer (`db/v2/store.js`). Its functions are pure: each
turns what a source sent, or what you did, into the changes the library worker applies
through the merge and sends to your other devices (`{ o: put | set | del, t, k | ks, v }`,
links as keys). Slice R2 hands them to the worker unchanged.

- **What a source sends** (`storeFetched`) is one put: the item, its text and its section's
  details. Its key comes from the source and the item's id there, so two devices that fetch
  it make one item. Worked out on the way in: `Posts.URLKey`, `PostBodies.Links` and
  `Posts.StoryHash`. Sent again when the source changes it, the put replaces what the source sent and
  keeps what you chose; a column the source didn't send takes the schema's default.
- **From a feed to an item** (`db/v2/from-feed.js`): one mapping per section from what
  the feed reader parsed. An episode's audio, season, number, kind, people, transcript and
  chapters; a video's platform and id from the feed or its address, and Shorts; an event's
  start, end, time zone, place and repeats, and "free" only when it says so; an article's
  word count, images and comments; a thread's board and replies; a post's account and
  hashtags. An entry a section can't use (an episode with no audio) gives nothing, and the
  caller logs it. Each section slice adds what its own fetcher learns.
- **What you do** is a set to its own group: read (one change for many items), progress
  (coalesced), favorite and Done, mute, filing, Going, a thread's read point and follow,
  tags and Up next (link rows switched on and off), the Trash, answers about people,
  moments and tasks.
- **Emptying the Trash** runs on one device (`db/v2/trash.js`) and sends deletes; the
  others delete the same rows, and favorites stay everywhere.
- **A backup** (0.1.4) is the library worker's dump of the synced tables, links as keys;
  reading one is every row as a put, parents first (`backupBatches` in
  `core/backup-tables.js`, given version 2's rules and `ORDER`). Into an empty library it
  gives the same library; into a full one it adds what's missing and undoes nothing.

## Context

The Context panel at the end of every item shows what connects it to the rest of your
library (`contextFor` in `db/v2/context.js`). Everything comes from your own library;
nothing is fetched or guessed for it. Each group leaves out what an earlier group showed,
so an item appears once.

| Group | Where it comes from |
| --- | --- |
| People | `ItemPeople` for this item, then each person's other items with a count per section; suggestions about this item's own byline or guests appear as "Maybe by", with Yes and No |
| Mentions | `ItemLinks` both ways: what this item links to, and what links here |
| Also in | Other items with the same `Posts.StoryHash` |
| Same subject | Other sections' items with the same subcategory, then the same category, then a shared tag, each with its reason |
| Yours | Tasks made from it and its notes and highlights |

A source page's **Also by them** (0.11.2, `alsoByThem`) starts from the source instead: the
people behind its items, from the identities you confirmed, each with the other sources
their work comes from and whether you still follow each (for Also follow), and the
sources that carry the same stories.

**How mentions are found.** When an item is stored, its page address is normalized into
`Posts.URLKey` and the links in its text into `PostBodies.Links` (`db/v2/links.js`).
Normalizing drops what doesn't name the page: http or https, "www.", a default port, the
#fragment, tracking parameters, a trailing slash and the order of the query; YouTube's
short, Shorts, live and embed forms become one. A trigger keeps one `ItemOutLinks` row per
link, and the `ItemLinks` view joins them to `Posts.URLKey`. The match is a join, so an
item that arrives after the one linking to it is found with no work on arrival.

## Running totals

`TotalsSection`, `TotalsSource`, `TotalsCategory` and `TotalsTag` hold the panel's counts:
items, unread, favorites and open favorites, per section where the panel shows categories
and tags under sections. Each trigger takes an item's old share off where it was and adds
its new share where it is now, so any mix of changes in one update adds up. Items in the
Trash aren't counted. A bulk change puts a row in `TotalsPaused` and recounts in the same
transaction (`rebuildTotals`); the tests run 2,000 random changes and compare the totals to
a full recount.

## Search

`ItemSearch` covers titles, authors, summaries, text and transcripts, ignoring accents; it
holds only the words. `ItemSearchVocab` (added in R10) lists those words, for Search's Did
you mean. `HighlightSearch` covers notes and quotes, `TaskSearch` task titles and
notes, and `JournalSearch` journal entries. Search runs all four (`searchLibrary` in `db/v2/search.js`): items newest
first with counts per section and a line of context, the operators `source:`, `tag:`,
`in:`, `before:`, `after:`, `is:unread`, `is:saved` and quoted phrases, the last word
matching as a prefix as you type, and your sources, categories, tags and views as chips.

## Keys

As the first build ([`db/keys.js`](../db/keys.js)): a source's key is derived from the
address it was first added with, an item's from its source's key and its id there, a
category's from its parent and name, a tag's from its name, and an answer about a person
from what it's about. Everything else gets a random key. Deleting for good is final: a
deleted key can't come back, and resubscribing moves to the next key.

## Measured at full size

`npm run measure:v2` builds a library of 1,000 sources and 100,000 items across the six
sections, with tags, people, notes, tasks and links between items, and times what the
app does most. Measured November 11, 2026, in Node with SQLite's WebAssembly build (the
app's); the Pixel 3a has measured about 5 times slower.

| What | Here | Pixel 3a, estimated |
| --- | ---: | ---: |
| The panel: every section, source, category and tag count | 1.7 ms | 9 ms |
| A section's newest 50, unread or all | 0.3 ms | 2 ms |
| A source, a subcategory, a tag or the open favorites: newest 50 | 0.02 to 0.06 ms | under 1 ms |
| Search, newest 50 | 0.35 ms | 2 ms |
| The Context panel for one item, typical (median of 39) | 3 ms | 15 ms |
| The Context panel, slowest of 40 items | 8.5 ms | 42 ms |
| Marking 500 items read | 14 ms | 68 ms |
| Emptying the Trash (1,000 items) | 2 ms | 10 ms |
| Items arriving, prepared statements | 5,400 a second | about 1,100 a second |

What the first measurement found, and what changed:

- **The Context panel took 36 ms here** (an estimated 180 ms on the phone) because it
  joined whole-library views. Each group now starts from the one item and follows
  indexes: a person's items are found one confirmed identity at a time, the same subject
  is a few newest-first lookups per section, and guests are rows (`EpisodePeople`)
  instead of every episode's JSON.
- **Items arriving at half speed.** The source-filing trigger updated every new item a
  second time. It now runs only for items from a filed or trashed source and writes a
  device-only column. Setting the source's filing on the way in was faster still (7,300 a
  second) but let devices disagree, so correctness won.
- **A subcategory's list sorted all its items:** `ItemsCategory` now ends with the date.
- **Every same-person suggestion** (for a People page) read every item; it now starts from
  your people's names. About 15 ms here at 30,000 items; an estimated 250 ms on the phone
  at 100,000, so that page shows its list as it arrives.

Known and accepted: marking a whole section read at once (25,000 items) takes about 0.5 s
here, an estimated 2.5 s on the phone. It runs in the library worker with the totals
paused and recounted, so the screen and Undo respond at once.

### Every screen's queries (Quality step 2)

`npm run measure:screens` fills every section built since (projects and tasks, a
journal of three years, followed people, 30 shows of 40 episodes, 500 movies) beside the
100,000 items, gathers the planner's statistics as the library does when it opens, and
times all 165 named queries the way the page runs them. Budgets on the Pixel 3a: 100 ms
for a screen's list, count or search; 300 ms for one opened now and then (statistics,
People, Following, the Trash); 1,500 ms in the background, for a file or for Mark all read.
Measured November 17, 2026: every screen query is within budget; the slowest are below.

| Query | Here | Pixel 3a, estimated | Budget |
| --- | ---: | ---: | ---: |
| Same person? suggestions for People (background) | 341 ms | 1.7 s | 1.5 s |
| Mark all read's keys at 16,000 unread articles | 102 ms | 0.5 s | 1.5 s |
| Articles' statistics by source | 56 ms | 280 ms | 300 ms |
| Social's network and account filters | 52 ms | 262 ms | 300 ms |
| Following, every source with its counts | 31 ms | 155 ms | 300 ms |
| Events, the list | 16 ms | 82 ms | 100 ms |
| Forums, the list | 14 ms | 70 ms | 100 ms |
| Social, the list | 12 ms | 58 ms | 100 ms |

What it found, and what changed:

- **No statistics for the planner.** Without them SQLite read every item for lists an
  index answers at once (Saved, Movies and shows, Home). The library now runs
  `PRAGMA optimize` when it opens (7 ms at 100,000 items), and keeps them current.
- **Counting every row a list shows** took most of Articles', Social's and Podcasts'
  time (a 16,000-article list: 106 ms of 120 here). They count up to 1,000 and say
  "1,000+" past it (`LIST_CAP`).
- **Indexes for what was read whole:** Movies and shows' few items (`ItemsScreen`), TMDB's
  numbers (`VideoDetailsTmdb`), Newest across sections (`ItemsWhen`), what arrived and
  what you read lately (`ItemsArrived`, `ItemsReadWhen`).
- **People from their identities outward:** Home's From people you follow, a person's
  items and the People list ran the whole library through `ItemPeople` (a view); they now
  start from the people's identities, as the Context panel does.
- **Smaller things:** the week's events counted from their dates; Up next and Continue
  from their own few items; Home's section widgets in index order; Social's header counts
  from the running totals; the shows' list counted once, not per show; Articles' bylines
  counted only while More filters is open.

Known: Same person? suggestions (People) read every byline in the library: 1.7 s on the
phone, estimated, at 100,000 items, past their background budget. People shows its other
parts first; keeping the suggestions as they change, rather than finding them each time,
is the next step if the real phone agrees.

## Changing the schema later

Version 2 is created fresh. Once libraries exist on it, a change adds a numbered migration
run by the library worker on open, and raises `PRAGMA user_version`; a column only a newer
version uses is ignored by older ones, and sync never fails on a value it doesn't know,
since option lists are checked by the app, not the database.

- Credit (Finances, Round 3, December 17): `CreditScores` (A credit score you saw: the score, its model and bureau, where and when (Seymour’s own until commons has one)); `CreditReports` (A credit report you pulled: the bureau, when, where from, and what was wrong (Seymour’s own until commons has one)); `CreditFreezes` (A credit freeze at one bureau: frozen, thawed (until when) or not; never its PIN (Seymour’s own until commons has one)); `CreditDisputes` (A dispute you sent a bureau: what, when, when its answer is due, and how it ended (Seymour’s own until commons has one)).

- Free Stuff (Finances, Round 3, December 17): `FreeOpportunities` (Something free you could get: money owed to you, a settlement, a help program, a giveaway, sweepstakes, contest, sample, rebate or birthday freebie, with its link, worth, how often you can enter, deadline and who can (Seymour’s own until commons has one)); `FreeWins` (Something you won or got free: when, its worth, and the tax form to expect (Seymour’s own until commons has one)).

- Income (Finances, Round 3, December 17): `IncomeSources` (Where money comes from: a job, gig, benefits, pension, rent or interest, with its usual amount, how often, and its tax form (Seymour’s own until commons has one)); `PayStubs` (A pay stub: gross, taxes and deductions withheld, and take-home (Seymour’s own until commons has one)).

- Liabilities (Finances, Round 3, December 17): `LoanDetails` (What a debt costs: its kind, balance and when, minimum payment and due day, what was borrowed over what term, and the servicer (Seymour’s own until commons has one; the account itself is Accounts)).

- Nutrition (Food, Round 3, December 17): `NutritionTargets` (A daily nutrition target: which nutrient, at least, at most or about, and how much (Seymour’s own until commons has one)).

- Sides (Food, Round 3, December 17): no new tables.

- Snacks (Food, Round 3, December 17): no new tables.

- Beverages (Food, Round 3, December 17): no new tables.

- Dental (Health, Round 3, December 17): `DentalTreatments` (A dental treatment planned or done: which, the tooth, status, dates, cost and what insurance pays (Seymour’s own until commons has one)).

- Hygiene (Health, Round 3, December 17): `CareRoutines` (A personal care routine (skin, hair, teeth, nails, shaving): when, its steps, and when you last did it (Seymour’s own until commons has one)); `CareProducts` (A personal care product you use: kind, brand, when opened, when to replace it, price and where you buy it (Seymour’s own until commons has one)); `GroomingVisits` (A grooming visit: haircut, barber, nails and more, where, when, cost and tip, and how often (Seymour’s own until commons has one)).

- Mental (Health, Round 3, December 17): `CopingTools` (Something that helps you through a hard time, in a personal coping and safety plan: warning signs, calming steps, people and lines to reach (Seymour’s own until commons has one)).

- Institutions (Government, Round 3, December 17): `GovernmentBodies` (A government body (legislature, department, agency, court or commission): its branch, level, where, website and what it does for you. Commons’ GovernmentBodies, with a place’s name where commons links Countries, States, Counties and Localities (Seymour’s own shape until it uses the places tables)).

- Laws (Government, Round 3, December 17): `Laws` (A law, bill, regulation, order or ballot measure you follow: its number, where, status and dates, a plain summary and the full text. Commons’ Laws, with the body’s name where commons links GovernmentBodies); `Rights` (A right you have, in plain words: what it’s about, where it applies and its source (Seymour’s own; a commons gap)); `CourtCases` (A court case you follow: the court, docket and citation, status, dates, outcome and opinion. Commons’ CourtCases, with the court’s name where commons links GovernmentBodies).

- Elections (Government, Round 3, December 17): `Elections` (An election where you vote: its day, level and place, and the deadlines to register, ask for a mail ballot and vote early. Commons’ Elections, with a place’s name where commons links Countries, States, Counties and Localities); `Candidates` (A candidate you follow: the election, office, party, whether they hold it now, and the outcome (Seymour’s own until it uses commons’ Candidacies with People and Offices)).

- Knowledge (Education, Round 3, December 17): `Attractions` (A museum, park, landmark or other place to visit: its kind, where, cost and free days, whether you’ve been, and its website (Seymour’s own; commons’ Establishments has no museum, park or attraction kinds yet)); `LibraryCards` (A library card: the library, the card’s last four only, where, when it expires, what the library lends free, and its site and catalog (Seymour’s own; commons’ Memberships is shaped for paid plans)); `LibraryLoans` (Something borrowed from a library, or on hold: title, library, format, status, borrowed and due dates and renewals (Seymour’s own until commons has one)); `Datasets` (A public dataset you use or follow: who publishes it, topic, format, how often it’s updated, its license, page, and when you last looked (Seymour’s own until commons has one)).

- Movies (Entertainment, Round 3, December 17): `Venues` (A place for shows: a cinema, comedy club, theater, concert hall or arena, where it is, its site and what’s-on page (Seymour’s own; commons’ Establishments has no cinema or comedy club kinds)); `Creators` (A person or company behind what you watch and hear that you follow: an actor, director, comedian, host, playwright, studio, network or theater company (Seymour’s own; commons credits them on Works through WorkCredits)).

- Radio (Entertainment, Round 3, December 17): `RadioStations` (A radio station you listen to, on air or online: call letters, band and frequency, where, what it plays, and its stream and site (Seymour’s own; a commons gap)).

- Stand-up (Entertainment, Round 3, December 17): `Shows` (A live show you want to see or have tickets for: a comedy show, play, musical, opera or dance, who’s in it, the venue, when, the run’s end, status, price and seats (Seymour’s own; commons’ Events with an EventType)); `Specials` (A stand-up special to watch or that you’ve watched: the comic, year, where to watch, your stars (Seymour’s own until it uses commons’ Works of the kind Stand-up Special)).

- Television (Entertainment, Round 3, December 17): no new tables.

- Theater (Entertainment, Round 3, December 17): no new tables.

- Regulations (Local, Round 3, December 17): `LocalRules` (A local rule to remember: what it’s about, whose rule (HOA, city, county, state, landlord), where, what it says, the penalty and its source (Seymour’s own; a commons gap)); `Permits` (A permit or license you need or have: what for, kind, who issues it, its number, status, dates and fee (Seymour’s own; a commons gap)).

- Locals (Local, Round 3, December 17): `LocalServices` (A local business or person you rely on: plumber, mechanic, sitter and more, who to ask for, phone, when you last used them, your stars and whether you checked their license (Seymour’s own; commons’ Establishments with Reviews)); `CommunityGroups` (A community group near you: neighborhood association, food bank, mutual aid, club, volunteer or support group, when it meets, how to reach it and whether you’re part of it (Seymour’s own; commons’ Organizations)).

- History (Local, Round 3, December 17): `HistoricPlaces` (A historic place near you or that you’ve been to: its kind, where, when it’s from, its National Register number, whether you’ve visited, a page about it and its story (Seymour’s own; a commons gap)); `HistoryNotes` (A piece of local history you found or were told: where, when, the story and its source (Seymour’s own until commons has one)).

- Attractions (Local, Round 3, December 17): `LocalEvents` (A local event you might go to: a festival, market, parade, meeting or class, where and when, cost, and whether you’re going (Seymour’s own; commons’ Events with a place)).

- Fauna (Nature, Round 3, December 17): `Species` (A species you follow, have seen or want to: common and scientific names, kingdom and group, whether it’s native or invasive where you are, its conservation status, any danger, your list, and its iNaturalist number and page (Seymour’s own; a commons gap)); `Sightings` (Something living you saw: which species, when, where, how many, your notes and a link to your iNaturalist or eBird record (Seymour’s own; a commons gap)).

- Flora (Nature, Round 3, December 17): no new tables.

- Fungi (Nature, Round 3, December 17): no new tables.

- Microbes (Nature, Round 3, December 17): no new tables.

- Sources (Personal, Round 3, December 17): `Bookmarks` (A site or page you keep, with or without a feed: its name, address, what it’s for, whether it’s a favorite or read, and your notes (commons Bookmarks, without the user, organization, author, post and image links Seymour doesn’t use yet)).

- Apps (Technology, Round 3, December 17): `SoftwareProducts` (An operating system, app or other software you use or are looking at: its name, kind, who makes it, what it costs, its license, website and source code, and what you use it for (commons SoftwareProducts, without its image)); `SoftwareLicenses` (A license or subscription for an app: which app, its kind, the last four characters of its key (never the whole key), seats, when it was bought and renews or ends, what it costs and how often, and notes (commons SoftwareLicenses, without the user and vendor)).

- Systems (Technology, Round 3, December 17): `SoftwareVersions` (A version of an operating system: which system, its version, channel, when it came out and when its security updates end (from endoflife.date when looked up), whether it is long-term support, and its release notes (commons SoftwareVersions)); `SoftwareInstallations` (Which device runs which system version: the device, the version, when it was put on, and whether it updates itself (commons SoftwareInstallations, without its license)).

<!-- BEGIN spec tables (scripts/spec-app.mjs; do not edit by hand) -->

## The in-depth design's tables (December 19)

Each new module of the design (design/everything/specs) keeps its rows in tables of its own, written by
`scripts/spec-app.mjs`. Every one has Key, RowTab (the tab a row was added from, when tables are shared), TrashedAt,
CreatedAt and UpdatedAt.

- Organizations (Core): no new tables.
- Files (Core): `Attachments` (Every file in one place with type, person, date and what it's attached to; text in scans is searchable (read on the device)).
- Clients and time (Business): `Clients` (Each client with contact, payment terms and status); `BillableTime` (Hours worked per client with a timer; unbilled time rolls into the next invoice); `ServiceRates` (Your hourly, flat and per-unit rates).
- Invoices (Business): `Invoices` (Each invoice from draft to paid); `Estimates` (Quotes that become invoices when accepted); `InvoicePayments` (Money received against invoices; links to the deposit in Banking).
- Inventory (Business): `InventoryItems` (What you make or resell, with cost, stock and reorder point); `ItemSales` (Each sale with marketplace fees and shipping, so profit is real).
- Operations (Business): `BusinessRegistrations` (Business name (DBA or LLC), state registration, EIN (last four), sales tax permit and local license, with renewals).
- Profile (Career): `PersonOccupations` (The titles you go by now, went by, and want next, matched to standard occupations so pay and skills data can be found); `PersonLanguages` (Languages you speak, read or sign, and how well).
- Work (Career): `WorkBenefits` (Health, dental, vision, retirement match, HSA or FSA, life and disability, tuition help, EAP, with your elections and what each is worth); `WorkTimeOff` (Vacation, sick and personal days taken and planned, with balances (from your pay stub)); `WorkReviews` (Each review with rating, feedback, goals and the raise or promotion that came with it).
- Household (Family): `Chores` (Chores with who, how often, when last done and points (for kids' allowance)); `AllowanceLedger` (Kids' allowance and chore points turned into money, with saving and giving jars).
- Parenting (Family): `Pregnancies` (Due date, week by week, visits and tests on the usual timeline, and the hospital bag list); `ChildMilestones` (Firsts and CDC developmental milestones by age, with a note to bring to the doctor); `ChildCareProviders` (Daycare, preschool, sitters and camps: license, hours, cost, who may pick up).
- Caregiving (Family): `CareLogs` (Visits, symptoms, calls with doctors and what was decided, shared with other caregivers); `CalendarEvents` (Appointments, visits and who covers which day).
- Family tree (Family): `PersonRelationships` (Your family tree: people, how they're related, life events and the sources that prove them. Import or export GEDCOM); `GenealogySources` (Census pages, certificates, obituaries and records behind your family tree); `FamilyTrees` (One or more trees; living people stay private); `DNAMatches` (Matches you choose to record from your DNA test site (never raw DNA files), with shared centimorgans).
- Retirement (Finances): no new tables.
- Giving (Finances): `Donations` (Each gift with charity, amount, method, receipt and whether it's tax-deductible); `VolunteerShifts` (Hours volunteered (miles driven for charity are deductible; time is not)).
- Politics (Government): `Events` (Upcoming and past debates for races on your ballot, with where to watch and full transcripts); `Ideologies` (Political ideologies explained neutrally, with their history and parties that identify with them); `PoliticalParties` (Parties with ballot access in your state, their platforms (linked, not summarized by Seymour) and how to contact them).
- Benefits (Government): `BenefitCases` (Each program with case number (last four), office, caseworker, amount and renewal date).
- Military and veterans (Government): `MilitaryService` (Branch, dates, job (MOS, rating or AFSC), rank, discharge and where the DD-214 is kept); `VAClaims` (Disability claims and ratings, education and home loan benefits, with status and decision dates).
- Medicines (Health): `PersonEstablishments` (Your pharmacies with hours and which prescriptions are at each).
- Eyes and ears (Health): `VisionPrescriptions` (Glasses and contact lens prescriptions (yours to take anywhere) with expiration).
- Recovery (Health): `Habits` (What you're quitting or cutting back, since when, and money and time saved); `MoodLog` (When cravings hit, what triggered them and what helped).
- Reproductive health (Health): `CycleLog` (Period days, flow and symptoms, with predictions made on the device. Never synced unless you turn it on).
- Access needs (Health): `AccessNeeds` (What helps you at work, school, the doctor and when traveling, written once to share).
- Crafts and DIY (Hobbies): `CraftProjects` (Each project with craft, pattern, materials, progress and photos); `SupplyStash` (Yarn, fabric, wood, filament and other supplies with amount, color and where it's stored).
- Photography (Hobbies): no new tables.
- Creative work (Hobbies): `PracticeSessions` (Minutes practiced or written, by skill, with notes); `CreativeSubmissions` (Where you sent work or applied to perform, with status and fees (like job applications)).
- Homes (Home): `Leases` (Your lease or HOA: rent, deposit, renewal and notice dates, rules, and move-in photos for getting your deposit back); `Rooms` (Rooms with size and paint color, so inventory, chores and projects can say where); `SmartDevices` (Thermostats, cameras, locks, plugs and hubs: where they are and their firmware (never their passwords)).
- Upkeep (Home): `HomeProjects` (Ideas to finished projects with budget, contractor and permit).
- Utilities (Home): `ServiceSubscriptions` (Your internet and phone plans, speed you pay for versus what you get, and cheaper options); `UtilityAccounts` (Electric, gas, water, trash, internet and phone for each home, linked to their bills); `MeterReadings` (Monthly use and cost from your bills (typed or imported from the utility's Green Button download)).
- Belongings (Home): `TransactionItems` (Recent purchases with their return-by date; a reminder comes a week before).
- Wardrobe (Home): `Outfits` (Combinations you like, for work, interviews and events); `PersonSizes` (Clothing and shoe sizes for you and family (for gifts, kids growing out of things, online orders)).
- Mail (Home): `MailItems` (Every package with carrier and tracking link; delivered packages become belongings or returns); `OptOuts` (Free official ways to stop junk mail, prescreened credit offers, telemarketing and catalogs).
- Moving (Home): `MovingBoxes` (Numbered boxes with room and contents, so unpacking (and finding the coffee maker) is easy).
- House hunting (Home): `HomeSearches` (What you're looking for: rent or buy, where, budget, bedrooms, must-haves); `PropertyListings` (Places you're considering (paste the listing link), with your notes and facts Seymour looks up).
- Legal matters (Legal): `LegalMatters` (Each legal problem: what kind, court and case number, your lawyer or legal aid, and status); `MatterDeadlines` (Every date that matters: answer due, hearing, appeal window, payment due; reminders at 14, 7 and 2 days); `LegalMatterDocuments` (Filings, letters, evidence and agreements for each matter, with dates).
- Contracts (Legal): `Contracts` (Every agreement with its type, dates, auto-renew and the last day to cancel); `ContractObligations` (What each side agreed to do, and by when).
- Estate (Legal): `EstateDocuments` (The documents everyone should have, whether you have each one, where the original is, and when it was last reviewed); `Beneficiaries` (Who receives each account and policy. These override a will, so they must be current).
- Immigration (Legal): `ImmigrationCases` (Each USCIS, State Department or immigration court case with its receipt number and status); `TravelDocuments` (Visa, green card, work permit and I-94 with expiration dates (last four only)).
- Getting around (Local): `TransitPasses` (Transit passes, bike-share memberships, toll tags and parking permits with balance and renewal); `SavedRoutes` (Trips you make often, with each way to get there and how long it takes).
- Outdoors (Nature): `Outings` (Hikes, camping trips, paddles and rides with distance, people and photos).
- Habits (Productivity): `HabitCheckIns` (Each time you did a habit, with how much); `HabitChallenges` (30-day and custom challenges built on a habit).
- Memories (Productivity): `MediaFiles` (Photos and videos from your libraries (read on the device from a folder or an export), with people and places); `MediaAlbums` (Albums by event, year or person; shareable as a file).
- Preparedness (Safety): `EmergencyPlans` (Meeting places, an out-of-area contact, evacuation routes, and who picks up kids and pets).
- Alerts (Safety): no new tables.
- Scams (Safety): `ScamChecks` (Paste a message, email or describe a call; Seymour checks it against the warning signs on the device and says what to do).
- Neighborhood (Safety): no new tables.
- Friends (Social): no new tables.
- Dating (Social): `Dates` (Who, where and when, with a safety check-in sent to a friend you choose).
- Gatherings (Social): `GatheringGuests` (Invitations, RSVPs, plus-ones, dietary needs and what they're bringing).
- Security and privacy (Technology): no new tables.
- Digital life (Technology): `DataExports` (When you last downloaded your data from Google, Apple, Meta, Microsoft, Amazon and others, and where the file is); `ScreenTime` (Weekly screen time you type or import from your phone's report, with your own targets).
- Names the new tables point at, kept for picking: `DNATests`, `ITServices`, `VolunteerOpportunities`.

### Tabs on the app's own tables

Some tabs of the design keep their rows in a table the app already had (`APP_TABS` in
`scripts/spec-app-map.js`). Columns the tab needs that the table lacked are added to it (marked `-- spec column`
in db/v2/schema.sql, never required); a tab that shares the table with other tabs sets RowTab, or a value such
as AccountType, on the rows it adds and shows only those.

- `business.invoices.expenses`: `Transactions`, rows with RowTab business.invoices.expenses, Status Pending; adds `ScheduleCLine`, `Category`, `PaymentMethod`, `BusinessPercent`.
- `business.operations.insurance`: `InsurancePolicies`, rows with RowTab business.operations.insurance, Status Active; adds `InsurerOrganizationID`, `PolicyLastFour`, `BillingFrequency`, `AgentPhone`.
- `career.profile.certifications`: `PersonCertifications`, rows with RowTab career.profile.certifications; adds `CEHoursRequired`.
- `career.profile.contact`: `People`, rows with RowTab career.profile.contact; adds `KnownBy`, `Pronouns`, `WebsiteURL`, `WorkAuthorization`, `ClearanceLevel`, `ClearanceStatus`, `VeteranPreference`, `FederalStatus`, `IsWillingToRelocate`, `EarliestStartDate`.
- `career.profile.experience`: `PersonOrganizations`, every row; adds `PlaceName`, `JobTitleID`, `MilitaryBranch`, `MilitaryCode`, `HoursPerWeek`, `FederalSeries`, `FederalGrade`, `EndingPay`, `PayPeriod`, `MayContactSupervisor`.
- `career.profile.licenses`: `PersonCertifications`, rows with RowTab career.profile.licenses; adds `JurisdictionPlaceKey`, `JurisdictionName`, `CEHoursRequired`, `RenewalFee`.
- `career.profile.skills`: `PersonSkills`, every row; adds `LastUsedYear`.
- `career.work.job`: `PersonOrganizations`, every row; adds `Department`, `EmployeeIDLastFour`, `HRPhone`.
- `career.work.oneonones`: `Notes`, rows with RowTab career.work.oneonones, Format Plain Text; adds `MeetingDate`, `WithPersonID`, `ActionItems`, `NextMeetingDate`.
- `career.work.wins`: `Achievements`, rows with RowTab career.work.wins.
- `core.organizations.all`: `Organizations`, every row; adds `Phone`, `Email`, `AddressText`, `AccountLastFour`, `CustomerSince`, `Notes`.
- `family.caregiving.recipients`: `People`, rows with RowTab family.caregiving.recipients; adds `Birthdate`, `Allergies`, `Relationship`, `Phone`, `AddressText`, `LivingSituation`, `Conditions`, `Mobility`, `Diet`, `DecisionMakerPersonID`, `HasAdvanceDirective`, `EmergencyNotes`.
- `family.parenting.activities`: `PersonEducation`, rows with RowTab family.parenting.activities; adds `GradeLevel`, `SupportPlan`, `TeacherPersonID`, `SchoolYear`, `Activity`, `Schedule`, `Cost`.
- `family.parenting.checkups`: `Appointments`, rows with AppointmentType Checkup, RowTab family.parenting.checkups; adds `VisitAge`, `WeightLb`, `HeightInches`.
- `family.parenting.kids`: `People`, rows with RowTab family.parenting.kids; adds `KnownBy`, `Pronouns`, `Birthdate`, `Allergies`, `MedicalNotes`, `BloodType`, `ShirtSize`, `ShoeSize`.
- `finances.giving.charities`: `Organizations`, rows with OrganizationType Nonprofit; adds `EIN`, `Cause`.
- `finances.retirement.pensions`: `IncomeSources`, rows with IncomeType Pension; adds `PayerOrganizationID`, `PensionType`, `SurvivorPercent`, `HasCOLA`, `Phone`.
- `finances.retirement.retirement`: `Accounts`, rows with AccountType Retirement; adds `RetirementPlanType`, `ContributionPercent`, `EmployerMatch`, `VestedDate`, `MonthlyBenefitEstimate`, `Beneficiaries`, `BeneficiariesCheckedDate`, `Balance`, `BalanceDate`, `ContributionType`, `YearToDate`, `InvestedIn`, `ExpenseRatio`, `AccountLastFour`.
- `finances.retirement.ssa`: `IncomeSources`, rows with IncomeType Benefits; adds `ClaimAge`, `AmountAt62`, `AmountAtFRA`, `AmountAt70`, `StatementDate`.
- `government.benefits.papers`: `Tasks`, rows with RowTab government.benefits.papers; adds `PaperKind`, `SendTo`, `SentDate`, `SentHow`.
- `government.politics.policies`: `Interests`, rows with RowTab government.politics.policies; adds `ExplainerURL`, `CostEstimateURL`, `MyView`, `Topic`.
- `government.politics.rights`: `Rights`, every row; adds `PlaceKey`, `WhereToComplainURL`, `CheckedDate`.
- `health.access.equipment`: `Belongings`, rows with RowTab health.access.equipment; adds `EquipmentKind`, `SupplierName`, `CoveredBy`, `ServiceDue`.
- `health.access.requests`: `Tasks`, rows with RowTab health.access.requests; adds `SentDate`, `RelatedOrganizationID`.
- `health.medicines.conditions`: `MedicalConditions`, every row; adds `IsServiceConnected`, `TreatingDoctorID`.
- `health.medicines.doses`: `MedicationDoses`, every row.
- `health.medicines.medicines`: `PersonMedications`, every row; adds `Strength`, `Form`, `Route`, `Reason`, `RxLastFour`, `Quantity`.
- `health.medicines.vaccines`: `Vaccinations`, every row; adds `EstablishmentID`, `Manufacturer`, `Site`, `ProofURL`.
- `health.recovery.meetings`: `CommunityGroups`, rows with GroupType Support Group; adds `Format`, `MeetingURL`, `Program`.
- `health.reproductive.contraception`: `PersonMedications`, rows with RowTab health.reproductive.contraception, Status Active; adds `MethodKind`, `ReplaceBy`.
- `health.reproductive.screenings`: `Appointments`, rows with RowTab health.reproductive.screenings; adds `Result`, `NextDue`.
- `health.vision.aids`: `Belongings`, rows with RowTab health.vision.aids; adds `AidKind`, `StoreName`.
- `health.vision.exams`: `Appointments`, rows with RowTab health.vision.exams; adds `IsRxCopyReceived`, `Copay`.
- `hobbies.creative.works`: `Works`, rows with RowTab hobbies.creative.works; adds `CreativeStatus`, `WordCount`, `FileURL`, `Genre`, `StartedDate`, `TargetWordCount`, `Notes`.
- `hobbies.photography.gear`: `Belongings`, rows with RowTab hobbies.photography.gear; adds `GearKind`.
- `hobbies.photography.spots`: `SavedPlaces`, rows with RowTab hobbies.photography.spots; adds `PlaceName`, `BestTime`, `SpotKind`, `Notes`.
- `home.belongings.items`: `Belongings`, every row; adds `StoreName`, `RoomID`, `Condition`.
- `home.homes.homes`: `Homes`, every row; adds `PlaceName`, `LandlordPersonID`, `PurchasePrice`, `ParcelNumber`.
- `home.moving.movers`: `LocalServices`, rows with ServiceType Mover, RowTab home.moving.movers; adds `USDOTNumber`, `QuoteAmount`, `QuoteType`, `MCNumber`, `Email`, `MoveDate`, `Deposit`, `InventoryURL`.
- `home.upkeep.appliances`: `Appliances`, every row; adds `SerialLastFour`, `RoomID`, `PurchasePrice`, `WarrantyEndDate`, `ExpectedLifeYears`.
- `home.upkeep.log`: `MaintenanceLogs`, every row; adds `Kind`, `WarrantyUntil`, `ReceiptURL`.
- `home.upkeep.upkeep`: `MaintenanceSchedules`, every row; adds `Season`, `DoneBy`, `EstimatedCost`.
- `home.wardrobe.closet`: `Belongings`, rows with Category Clothing; adds `ClothingType`, `Seasons`, `Color`, `Size`, `LastWornDate`, `Material`, `CareInstructions`, `Occasion`.
- `legal.estate.digital`: `OnlineAccounts`, rows with Status Active; adds `LegacySetting`, `LegacyWish`, `LegacyPersonID`.
- `nature.outdoors.gear`: `Belongings`, rows with RowTab nature.outdoors.gear; adds `OutdoorGearKind`, `WeightOunces`.
- `nature.outdoors.plans`: `Trips`, rows with RowTab nature.outdoors.plans, Status Planning; adds `EmergencyPersonID`, `TripKind`, `TrailheadName`, `ReturnBy`, `PermitNumber`.
- `safety.alerts.settings`: `Watches`, every row.
- `safety.neighborhood.checklist`: `Tasks`, rows with RowTab safety.neighborhood.checklist; adds `SafetyArea`.
- `safety.preparedness.alarms`: `Belongings`, rows with RowTab safety.preparedness.alarms; adds `RoomID`, `LastTestedDate`, `ManufacturedDate`, `AlarmKind`, `BatteryChangedDate`.
- `safety.preparedness.kits`: `PantryItems`, rows with RowTab safety.preparedness.kits; adds `KitName`, `Category`.
- `safety.preparedness.prepare`: `PantryItems`, rows with RowTab safety.preparedness.prepare; adds `KeptAt`, `ForHazards`, `IsReady`.
- `safety.scams.recovery`: `Tasks`, rows with RowTab safety.scams.recovery; adds `Reference`, `DoneDate`.
- `social.dating.ideas`: `ListItems`, rows with RowTab social.dating.ideas; adds `PriceLevel`, `Source`.
- `social.friends.circles`: `Contacts`, rows with Relationship Friend; adds `Circles`, `WhatsNew`, `HowWeMet`, `Birthday`, `Interests`.
- `social.gatherings.timeline`: `Tasks`, rows with RowTab social.gatherings.timeline; adds `OwnerPersonID`.
- `technology.digitallife.social`: `OnlineAccounts`, rows with RowTab technology.digitallife.social; adds `PrivacyCheckedDate`, `ProfileURL`, `Visibility`, `LastPostDate`.
- `technology.security.accounts`: `OnlineAccounts`, every row; adds `AccountType`, `HasPasskey`, `RecoveryPhoneLastFour`.

<!-- END spec tables -->
