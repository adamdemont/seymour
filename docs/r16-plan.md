# R16: Changed on two devices (plan)

Written November 20, 2026, the evening Adam approved prototype round 8 with all its
proposals. When two devices change the same thing before either has seen the other's
change, the later change is kept, as now; Seymour shows the other for 30 days, to compare
and choose. Each step is one pull request, merged at Adam's go-ahead; device checkpoint 14
follows the last. The found item it closes is in [quality-plan.md](quality-plan.md) ("Two
devices disagreeing").

## Decided (round 8, approved November 20)

- **What counts:** names and titles you gave (categories, tags, sources, projects, tasks,
  people, saved views, items you added), what you wrote (journal entries, notes on
  highlights and bookmarks, task and project notes, a tag's note), a task's or project's
  dates, and which project a task is in. Read, played and favorite marks, Done, positions
  and settings aren't counted: the later change keeps winning quietly.
- **Nothing waits on you:** the later change is kept, as the merge always has; sync never
  stops to ask.
- **Needs attention** gets a group, Changed on two devices, with both versions, which
  device made each and when, Compare and Keep it as is. The status line counts it.
- **The thing itself** (a task, a project, a journal entry, a source) shows a one-line note
  with Compare.
- **Compare:** both side by side (stacked on a phone), the differences marked, Keep this
  one on either; for long text (a journal entry, task and project notes) Keep both too: the
  other becomes a draft entry beside it, or is added under the notes.
- **It clears** when you choose, choose Keep it as is, change the thing again, or after 30
  days, and the choice syncs, so it clears on every device.
- **A switch** in Sync and devices, "Tell me when two devices change the same thing", on by
  default.

## How the engine knows (step 1)

Only a true clash is shown: a change made by a device that hadn't yet seen the other one,
never a later decision. Each device detects clashes between its own changes and another
device's, as it applies that device's log:

- **Every log file says what its writer had seen** (new, optional header fields, which
  older versions ignore): `seen`, the newest change it had applied from each other device,
  and `seqs`, each change's number (numbers can skip, when a change is replaced before it
  was sent). A device keeps the newest change it has applied from each device in
  `SyncSeen`, which also travels inside snapshots.
- **Applying another device's change** to a counted group whose newest change is this
  device's own, with different values:
  - if the incoming change is older (by the hybrid clock) and new to this device, the two
    were made without either seeing the other: a clash, this device's change kept;
  - if it's newer and its file's `seen` says its writer hadn't yet seen this device's
    change: a clash, the incoming change kept.
  Otherwise it's a later decision, or a change applied before (a re-sent file), and
  nothing is shown.
- **A clash is a synced row** in `Conflicts`, keyed by the table, the row, the group and
  the two changes' stamps, so the two devices that each notice it make one row. It holds
  both versions' values (as a change carries them, links as keys), which device made each
  and when. Its `resolved` group (Resolution, ResolvedAt) is what Keep, Keep it as is and
  changing the thing again set, so a choice clears it everywhere.
- **Keep the other** is an ordinary change of the row back to the other's values, made now,
  so it wins everywhere and syncs like any edit.

## Steps

1. **The engine.** `Conflicts` and `SyncSeen` in the schema, `Conflicts` in what syncs;
   `seen` and `seqs` in each log file's header; clashes found as logs are applied; Keep
   this one, Keep it as is, Keep both and changing it again in the write layer; the queries
   (the open ones for Needs attention and the count, one row's for a page). Tests: two
   devices renaming one task at once (one clash, the same on both, cleared on both by one
   choice), a later rename after seeing the first (none), a re-sent file (none), the same
   new name on both (none), a group that doesn't count (none), Keep both, 30 days.
2. **The screens.** Needs attention's group; Compare with the differences marked, word by
   word; the note on a task, a project, a journal entry and a source; the status line's
   count; the switch in Sync and devices; the help pages (Sync and devices, When something
   goes wrong). A browser test with a clash in the library: Needs attention, Compare, Keep
   this one instead, the note gone.
3. **Documents.** docs/sync.md ("Changed on two devices"), data-model.md, the release
   notes, quality-plan.md's found item closed; device checkpoint 14 on the Waiting on you
   tab: rename one task on the phone and the computer with sync paused on one, then sync.

## Not in this slice

- Clashes between two other devices are found by those devices, not by a third; with every
  device syncing, each clash is still found once and shown everywhere.
- Folding round 8 into the main navigation prototype waits until that file is split by
  section (approved November 20).
