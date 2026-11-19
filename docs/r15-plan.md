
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
