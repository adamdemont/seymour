# R15: Bring and take (plan)

Written November 19, 2026, after R14 and device checkpoint 12. Adam decided the scope that
day (the plan doc's roadmap, R15) and approved prototype round 7 the same afternoon. Each
step is one pull request, merged at Adam's go-ahead; device checkpoint 13 follows the
last.

## What's approved (prototype round 7, November 19)

- **One drop zone** in Settings → Import and export and in Bring your stuff: any export
  file, from any app. Seymour works out what it is; the row of import buttons goes.
- **What lands where, before anything changes:** which app made the file; where each part
  goes and how many; the history that comes along; what's already here and is skipped;
  the first few rows; optional parts with Bring or Leave out. A file Seymour can't place
  asks what it holds, then matches its columns.
- **Undo a whole import:** everything that import brought, and nothing else, from Recent
  imports, for 30 days.
- **Switching from…** guides for the popular apps: how to export there, what comes
  along, what doesn't yet.
- **Take it all out:** one zip readable without Seymour (README.html, sources.opml, notes
  and the journal as Markdown, tasks as CSV and JSON, projects as Markdown checklists,
  events.ics, favorites.html, history.csv); downloads only if ticked; never sign-ins.
- **Calendar feeds:** dated tasks and events you're going to, as calendar files Seymour
  keeps in the cloud folder at every sync, subscribed to by link; without a cloud, a
  one-off calendar file.

## Decided (Adam, November 19, with round 7)

- New formats, in this order: OPML export of your sources; journals from Day One,
  Journey, Daylio and a Markdown folder (Obsidian daily notes); projects from Trello,
  Asana, Notion, ClickUp and Jira; tasks from Google Tasks and Any.do; podcast history from
  Overcast, Pocket Casts and AntennaPod; starred articles from Inoreader and Feedbin.
  Journal photos later.
- Undo stays available for 30 days per import.
- Something already here (a source you follow, an item, a task with the same title and
  date in the same project) is skipped and counted, never doubled.
- Completed tasks come in done with their days; Trello's archived cards, offered sources
  and notes that aren't daily notes stay out unless asked for.
- A calendar feed's link is one the cloud makes, so turning the first one on asks the
  cloud for that one extra permission; anyone with the link can see those dates.

## Steps

1. **The drop zone, the preview and Undo.** One reader registry (`core/imports/`): each
   reader recognizes its files and returns a plan (what lands where, history, duplicates,
   the first rows, optional parts) and the changes for the options chosen. Today's readers
   move into it: OPML, task files (Todoist, TickTick, CSV, iCalendar), saved links
   (Pocket, Instapaper, Raindrop, Omnivore, browser bookmarks), movie and show history
   (Letterboxd, IMDb, Trakt), YouTube Takeout, Mastodon follows; a Seymour backup opens
   Restore. The preview sheet; Bring it in; a ledger of what each import made (a table
   kept on this device) with Undo; Recent imports. Settings → Import and export and Bring
   your stuff get the drop zone; Take things out gathers today's exports, starting with
   the OPML of every source.
2. **History for feeds and podcasts.** Starred articles from Inoreader and Feedbin (their
   text kept); Pocket Casts, Overcast and AntennaPod: shows, played episodes, where you
   stopped, Up next.
3. **Tasks and projects.** Google Tasks, Any.do, Trello (lists as sections, checklists,
   labels, archived cards optional), Asana, Notion, ClickUp and Jira; completed tasks with
   their days.
4. **Journals.** Day One, Journey, Daylio and a Markdown folder; zip files read in the
   browser (`core/zip.js`). Photos are named in the preview as coming later.
5. **Take it all out, and Switching from….** The zip, written in the browser, and its
   README; the guides.
6. **Calendar feeds.** The two calendar files kept in the cloud folder, and each cloud's
   share link with its extra permission (checked against each provider's documentation in
   that step); a one-off file without a cloud. The privacy policy and terms say what the
   link shares.

Each step runs its readers against real export files from each app where they can be
had (or files built from each app's documented format), and the browser tests run the
drop zone, the preview and Undo.

## As built

- **Step 1** (November 19): Settings → Import and export has Bring things in (the drop
  zone, Recent imports with Undo), Take things out (your sources as OPML) and Backup;
  Bring your stuff has the drop zone in place of its OPML card. The readers so far
  (app/imports.js): OPML from any reader or podcast app (named when its file says which);
  Todoist, TickTick, Seymour's own and iCalendar to-do files; Pocket, Instapaper, Raindrop,
  Omnivore and browser bookmarks; a plain table Seymour can read as tasks or as favorites
  asks which. A Seymour backup goes on to Restore; Letterboxd, IMDb and Trakt history to
  Movies and shows, which match each title first. The preview shows what lands where,
  the history that comes along, what's here already and skipped, the first few rows, and
  Bring or Leave out for optional parts (completed tasks so far). Every import goes
  through the library's ledger (`importRun`, the `Imports` table on this device), Tasks'
  and Saved's own imports included, so Recent imports can undo any of them for 30 days:
  Undo puts what that import made in the Trash and nothing else.
- **Step 2** (November 19): Overcast's "All data" OPML and AntennaPod's database export
  bring their shows (followed), played episodes (on the day played), where you stopped,
  and AntennaPod's queue as Up next. Each show's feed is read as it comes in, so an
  episode is stored as the checker would store it (the same key, never twice), matched by
  its id, its audio's address (past any token) or its title; one the feed no longer lists
  comes in from the export. AntennaPod's file is SQLite, read in the library worker in
  memory, hardened and read-only, by its own table names (no triggers or views run).
  Inoreader's and Feedbin's starred articles come in as favorites with their text, when
  you starred them, tags and notes; Inoreader's feeds are offered to follow, left out
  unless brought. **Pocket Casts has no export of listening history** (its support pages
  say so: OPML subscriptions only, and the database export is for their support team), so
  Pocket Casts comes in as any podcast OPML does: its shows, and new episodes only, so
  nothing old floods in. The Switching from… guide (step 5) says so.
- **Step 3** (November 19): tasks and projects from Google Tasks (Takeout's `Tasks.json`,
  the zip itself or the file), Trello (a board's JSON, which any member can export: the
  board a project, its lists its sections in their order, checklist items as subtasks,
  labels as tags, comments in the notes; a card is done when its due date is marked
  complete or it's in a list called Done), Asana's project CSV (Section/Column, or older
  exports' section rows), ClickUp's CSV (closed statuses done, its Unix dates, Checklists
  as subtasks, Comments in the notes), Jira's CSV (resolved issues done on the day
  resolved, Won't Do and the like dropped, each Labels and Comment column), and Notion's
  database CSV (the database its project, relations without their addresses, Notion's
  dates and ranges; in a zip, the `_all` file is read over its view's, and a zip inside the
  zip is opened). Completed tasks come in done on the day they were; subtasks under their
  task; sections join a project's own. A task here already (the same title, due day,
  project and parent task) is skipped and counted, and what comes in under it goes under
  it. Trello's archived cards are an option, left out unless brought (they come in
  dropped, or done if they were). Tasks' own Import now opens the same preview. Trello's
  board export holds the board's last 1,000 actions, so a busy board's oldest comments
  can be missing; the preview says so. **Any.do can't export open tasks**: its support
  pages offer a CSV of archived (completed) tasks only, emailed as a zip, and print or PDF
  for lists and boards. That CSV comes in through the plain-table reader (a title column,
  and a completion date when it has one); its exact columns aren't documented, so the
  reader is checked against a real file when one can be had.
- **Step 4** (November 20): journals from Day One (its JSON export's zip: each entry on
  the day it was written in its own time zone, a first-line heading as its title, tags,
  Starred as a tag, its place at the end; with more than one journal, each entry tagged
  with its journal's name), Journey (its zip, an entry a JSON file: HTML text as Markdown,
  tags, its place), Daylio (its CSV: the mood opens each entry, activities become tags;
  days with a mood and no words are an option, brought by default) and a folder of
  Markdown notes as a zip (Obsidian's daily notes and the like: a note named for its day,
  or whose front matter gives its date, is a daily note; any other note is an option,
  left out unless brought, dated by its front matter or the file's own date). Each comes
  in Final, with the time it was written as when it was made. An entry here already (the
  same day, title and opening words) is skipped and counted. Photos are counted in the
  preview, which says they come later; Day One's photo references are taken out of the
  text. The Journal's Export menu is now Export and import, with Import from another app.
  Day One's Plain Text export isn't read (it has no dates Seymour can rely on): its JSON
  export is the one to use, and Day One says the web and Windows apps can make an empty
  JSON zip, so the Switching from… guide (step 5) points to the phone or Mac app.
- **Step 5** (November 20): **Take it all out**, in Settings → Import and export → Take
  things out: one zip, made in the browser (`core/zip-write.js`: text deflated with the
  browser's own CompressionStream, audio stored as it is and read in pieces, Zip64 past 4
  GB or 65,535 files, UTF-8 names; checked against Seymour's reader and Python's
  zipfile). It holds README.html (what each file is, how many things, what opens it; no
  scripts), sources.opml, notes/ (a Markdown file for each thing your notes are on),
  journal/<year>/ (an entry a file, named for its day, its facts in front matter, which
  Seymour's Markdown reader reads back), tasks.csv and tasks.json, projects/ (a Markdown
  checklist each), events.ics (events you're going to or might), favorites.html (a
  bookmarks file) and history.csv (what you read, played and watched, and when).
  Downloaded episodes come along, by show, only when ticked; sign-ins and passwords never.
  The sheet shows each part's count before anything is made; the writer loads only when
  it's wanted. **Switching from another app…**, under the drop zone: 26 guides in six
  kinds (feed readers, podcasts, tasks and projects, journals, read later and bookmarks,
  movies and shows), each with how to export there, what comes along and what doesn't
  yet, and its own Choose the file… that goes to the preview. Each guide was checked
  against the app's own help pages that night: Feedly's OPML is web only and leaves out
  Boards and Read Later; Pocket Casts exports shows only; Overcast's export is on the web
  (Account → Export Your Data); Any.do exports archived tasks only; Trello's JSON holds a
  board's last 1,000 actions; Google Tasks keeps due days without times; Day One's web
  and Windows apps can make an empty zip; Daylio's CSV export is free. Todoist's reader
  now keeps a project's sections and reads a backup's zip (each project's file, its
  number left off its name).
- **Step 6** (November 20, built; waiting on Adam's review before it's merged, since it
  asks a cloud for a new permission and changes the privacy policy and terms): **Calendar
  feeds**, in Settings → Import and export → Take things out. Two feeds, Dated tasks
  (each open task with a due date, as an event on its day or at its time for its
  estimate, linking back to the task: calendar apps that subscribe read events, not
  to-dos) and Events you're going to (Going or Maybe, each date of one that repeats).
  Turning one on writes its calendar file to calendar/ in the library's cloud folder
  (beside the library's own folders, which syncing never lists) and asks the cloud for a
  link, shown with Copy and Add to Google Calendar, Apple Calendar (webcal) and Outlook.
  After each sync, a feed that's on is written again when what's in it changed (on any
  device; the time it was written left out of the comparison), and one turned off on
  another device is deleted. Turning a feed off deletes its file, which ends its link. The
  links, checked against each provider's documentation: **Google Drive** makes the file
  readable by anyone with the link (permissions.create, type anyone, which drive.file
  allows for a file Seymour made) and the link is the file's download address;
  **Dropbox** makes a public shared link (sharing/create_shared_link_with_settings, its
  raw form giving the file itself), which needs **sharing.write**: the first time, Seymour
  signs in to Dropbox again asking for that one permission with the ones already given,
  and Dropbox's app console needs it ticked first (docs/api-access.md); **Box** makes an
  open shared link that allows downloads, whose download address is the file; **OneDrive**
  can't, since createLink needs Files.ReadWrite (all of a person's files) and Seymour has
  the app folder only, so it's not offered there, nor for a folder on this computer: those,
  and a library that doesn't sync, get a calendar file to download, which doesn't update.
  A feed isn't encrypted, even with a passphrase; the sheet, the privacy policy and the
  terms say anyone with a link can read it. To check on devices (checkpoint 13): that
  Google Calendar, Apple Calendar and Outlook each subscribe to a Drive, Dropbox and Box
  link (Drive's download address is the one most likely to need another form).
