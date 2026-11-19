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
