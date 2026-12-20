# Demo mode

Adam, December 20, 2026: "a Demo Mode in Seymour, where there is sample data in every nook and cranny,
so the user can explore how things work before they start entering data of their own. Since we will
continuously develop Seymour, it is important to have this update dynamically." And: seed it with pop
culture references, popular to obscure, mostly science fiction, horror and fantasy, including The
Twilight Zone.

Later that day, after the first version: too much Twilight Zone, forced where it made no sense, and too
little thought per tab. "The whole point was to give users a little something to possibly recognize,
find humorous, find interesting." Variety please, and characters' names make good People rows (Henry
Bemis, Ernest P. Worrell, Tina Belcher). So every tab's rows are now picked by hand, one tab at a time:
each row is a small joke or in-joke that fits what the tab is for (a recipe from a fictional diner, a
famous movie car, a job at a famous fictional company), from all over pop culture, with only a few
Twilight Zone nods.

## What a person sees

- **Ways in:** Setup's first screen (Try the demo) and Settings > Help > Demo mode.
- **While it's on:** a dashed banner at the top of every screen says it's the demo, with **Start over**
  (puts the sample data back as it started) and **Leave demo**. The first time, the banner says how far
  along filling the demo is (about 20 seconds on a computer).
- **Leaving** reopens the person's own library exactly as they left it.

## How it's kept apart

- `app/demo-mode.js` (in the first download, tiny): a flag in this device's local storage. While it's
  on, the page opens the library file `demo` under its own lock and channel (`seymour-library-v2-demo`),
  never `default`. The demo has its own settings, since settings live in the library. Turning it on or
  off reloads every Seymour tab on the device, so no tab talks to the other library.
- `app/main.jsx` starts no fetching, syncing, notifications, reminders, offline copies, usage counts or
  watches in demo mode. Sources in the demo are on example domains anyway.
- `workers/library-host.js` reserves storage-pool room beside the files already there, so the demo's
  file never crowds the person's.
- Nothing is written anywhere but the browser's own storage: no D1, no server, $0.

## Where the sample data comes from (so it keeps up with the app)

1. **Hand-picked rows, by tab** (`app/demo/rows/part1.js` to `part5.js`, joined in `rows/index.js`):
   `'<module>.<tab>': [rows]`, each row a few of the tab's own form columns and a `_ref` naming where the
   reference is from (`'Ghostbusters (Venkman)'`: the franchise, then the detail). Rows on sensitive
   tabs (a cycle log, a benefits case) are kept plain on purpose, with `_ref: 'plain'`.
2. **The modules as the app has them.** `app/demo/build.js` walks every records module (`app/records`,
   found by its shape) and every design module (`app/spec/manifest.js` through `specModule`). For each
   tab with no rows it saves its hand-picked rows exactly as the tab's own form would
   (`app/record-save.js`): the tab's defaults, the row's values, then a plain value for any other
   column the form needs (`app/demo/values.js`: neutral names, nearby Ohio places, sensible amounts and
   dates; optional columns stay empty). Typed names make the rows they name; required picks make the
   row first; a tab that still shows nothing is tried with other statuses and dates until it does.
3. **The core rows** (`app/demo/core.js`): sources and what they sent in every content section, tasks,
   projects, journal, people, lists, places, documents, bills, a car, shows, movies and teams, made with
   the same store functions the screens use. `CORE_REFS` there lists their references.

A new module, tab or column still gets rows on the next open after an update (plain ones, from its
columns), and the browser test then fails until the tab has hand-picked rows. Only tabs with no rows are
filled, so a person's changes to the demo stay.

## Writing rows for a new tab

- Pick something a person might recognize and smile at, that fits the tab (Garden: Audrey III, the
  Venus flytrap; Pets: Eddie from Frasier). Famous to obscure; film, TV, books, games, comics, animation.
- Every value must be realistic for its field (choices exactly as the form offers them, real units).
- A franchise may appear in two modules at most; The Twilight Zone in three rows at most.
- Never real private people, and nothing religious (the no-religion scan covers these files).

## Checks

- `scripts/demo.test.js`: every required column gets a plain value its own check keeps; the plain banks
  and every hand-picked row are religion-free; no franchise is in more than two modules (core rows
  count too), The Twilight Zone is in one to three rows, and no row name repeats across modules; the
  core rows go in through the same checks as a person's changes.
- `app/frame.test.js`, "Demo mode (December 20)": turns the demo on from Settings, checks no tab was
  left empty and none was filled without hand-picked rows (`plain`), opens every screen in the panel
  and every one of its tabs (no empty state anywhere), checks nothing was fetched from outside, and
  leaves to the person's own library.
