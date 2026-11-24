# Round 17: diagnostics, the developer log, and What's new (plan)

Written November 23, 2026. Adam will test Seymour himself before anyone else does, so the
app should help him say what went wrong: which version, on what, with what library, and
what Seymour recorded. Settings, Advanced was the last group still saying its settings
were coming (12.15).

## Decided (prototype round 17, approved by me November 23)

- **Diagnostics** (Settings, Advanced): Seymour's version and build date; the browser and
  system, installed or in a tab; storage used of the quota and whether the browser keeps
  it for good; the library's items, sources, tasks, journal entries and open problems;
  sync's cloud, library, last sync and last error; whether Seymour's server answers
  (/api/health, with the time it took, and Ask again); whether an update is waiting.
- **Copy for a report** puts that and the 20 latest warnings and errors on the clipboard
  as plain text; Send feedback starts the usual email. Nothing leaves the device otherwise.
- **The developer log:** the latest 100 entries, newest first, with when, level, area and
  the log catalog's own message (db/log-catalog.js); Only warnings and errors narrows it.
  It loads with Settings, Advanced, so the catalog's messages don't weigh on Settings.
- **What's new:** docs/releases.md made into a help page by scripts/whats-new.mjs, kept in
  step by its test; linked from About, from the help index, from When something goes
  wrong, and beside Reload when a new version is ready. The rebuild's first two slices,
  which changed nothing anyone could see, are left out.
- **Not yet** from 12.15: the relay address, a request time limit and a cap on items kept
  per source, which need care to be safe to change.

## Steps

1. All of it, in one pull request.
