# R10: Home, Search and People (plan)

Written November 16, 2026, after device checkpoint 8. R10 builds Home, Search, People and
the Context panel from the approved prototype (rounds 1 to 3) and
[modules/home.md](modules/home.md), [modules/search.md](modules/search.md) and the core's
People and Context ([modules/core.md](modules/core.md)). It reads from every section built
before it. It builds on what the engine has: the full-text indexes (`ItemSearch`,
`MomentSearch`, `TaskSearch`), `SavedViews`, `People` and `PersonIdentities` with the
items each person is in, the Context panel's queries (db/v2/context.js), the running
totals, Up next, Needs attention, the name search the main Add uses, and Tasks' quick add.
Each step is one pull request, merged at Adam's go-ahead. Device checkpoint 9 comes after
step 5, and nothing else merges while he tests.

## Steps

0. **Room to grow.** Each screen loads when it's first opened (and all of them in the
   background a few seconds after the app opens), so the first download, at 246 of its
   250 KB, has room for Home, Search and People.
1. **Search your library.** One box, large on the Search screen and in every header (`/`
   goes to it), searching as you type:
   - results grouped by section, newest first, each with its words highlighted in a line
     of context, with counts and a chip per section;
   - your own sources, categories, tags and views that match, as chips;
   - recent searches under the empty box, each removable, kept on this device only, with
     a switch in Settings, Privacy that turns them off and clears them;
   - operators: `source:`, `tag:`, `in:videos`, `is:unread`, `is:saved`, `before:` and
     `after:` (dates, and words like "last week" or "in October"), and quotes;
   - a hit in a transcript or a chapter opens the episode or video at that moment.
2. **Search to add, and Views.**
   - Things you could follow, found by name as the main Add finds them, each with Follow
     and its section; one you follow already says so. A pasted link is recognized at once.
   - Add Task from the words typed (Shift+Enter), read as quick add reads them.
   - Save a search as a view: in Search's Views menu with its count, and Open as a table.
   - A section's own search offers Search everything for this.
   - Did you mean, from the words in your library.
3. **Home's widgets**, each answering one question and opening the table it summarizes:
   Needs attention (only when something's wrong), Continue, Up next, Tasks, Coming up,
   Section counts, Newest, Per section, Recent favorites, By tag, Notes, By category, Stats,
   Quick add, I have N minutes, Car mode.
4. **Customizing Home.** Turn widgets off, drag them into order, size each to one to three
   columns on a computer; on a phone one column, each collapsing to a header with a count.
   The Today line, Updated 2 min ago, Catch up with Undo, an optional order by time of day,
   a layout per device with Copy to my other devices, and a widget that takes a category,
   tag or source (duplicated, each with its own).
5. **People and Context.**
   - People: everyone you've linked, with Same person? questions to answer; a person's
     page with where they appear and what of theirs is in your library; Follow, so their
     new work comes to Home.
   - The Context panel on every item: Also in, Also by them, Mentions, the same subject,
     and Yours (tasks and notes). Beside the item on a computer; behind a Context button on
     a phone.

## Decided here (Adam reviews later)

- **The Context panel comes with People** (R10): people show up mostly through it, and its
  queries are built and measured.
- **Did you mean is worked out on the device**, from the words in your own library. No
  outside service sees what you search.
- **Recent searches stay on the device** and never sync; Settings, Privacy turns them off
  and clears them.
- **Home's layout is per device.** Copy to my other devices offers it to the others, and
  each one says yes or no.
- **Car mode is the player made large**: play, skip back and forward, next, and the time
  left. Nothing new beyond the player.
- **Stats** reuses Articles' reading stats, with time listened and watched from the player.
- **Same person? is asked only when one name turns up in two places** (a byline and a
  podcast guest, a forum handle and an account), never from a name alone.

## Waiting

- The Journal (after Adam approves prototype round 4), with its own checkpoint.
- The phone's home-screen widgets need the Android app (Prove).

## As built

- **Step 0** (#208): every screen is loaded on first use through `lazyScreen` (app/lazy.js),
  and all of them a few seconds after the app opens. The first download went from 246 KB
  to about 191 KB, and is about 193 KB with all of R10.
- **Step 1** (#209): Search reads your library in the worker (db/v2/search.js, one
  `search` call); dates in words come from `parseQuery`, a transcript hit carries its
  second. Recent searches are a device preference (`search.recent`); Settings, Privacy has
  the switch.
- **Step 2** (#210): Did you mean comes from the library's own words (`ItemSearchVocab`,
  an fts5vocab table) by edit distance. Shift+Enter makes a task through Tasks' quick add.
  A section's search offers Search everything; a search is saved as a view.
- **Step 3** (#211): Home's widgets read small queries (`home.*`), each opening its table;
  Car mode is `/car`.
- **Step 4** (#212): the layout is per device (`home.layout`); Copy to my other devices
  writes a synced copy that each device offers once. The phone folds widgets to their
  headers (`home.collapsed`).
- **Step 5**: People (`/people`) lists everyone you've linked, with Same person? at the
  top: a person you have whose name turns up somewhere new, and a name that turns up in
  two places (a byline at two sites, a byline and a podcast guest), never a generic byline
  such as Staff. Saying yes to a name makes the person and links both places; no remembers
  both answers. A person's page has a note, where they appear (each place unlinkable),
  and their things in your library. Follow brings their work to Home's From people you
  follow, which shows only once there is some. The Context panel sits beside every item at
  1280 pixels and wider, and behind a Context button with its count on anything narrower;
  it reads one `context` call, and answers to Maybe by are given right there.
