# Demo mode

Adam, December 20, 2026: "a Demo Mode in Seymour, where there is sample data in every nook and cranny,
so the user can explore how things work before they start entering data of their own. Since we will
continuously develop Seymour, it is important to have this update dynamically." And: seed it with pop
culture references, popular to obscure, mostly science fiction, horror and fantasy, with The Twilight
Zone throughout.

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

1. **The design's sample rows.** Every tab in `design/everything/specs` has `rows`; pop culture rows
   for Demo Mode, and rows for tabs the design left without any, are in `specs/samples.js`.
   `node scripts/demo-rows.mjs` copies them into `app/demo/design-rows.js` with the app's column names.
2. **The modules as the app has them.** `app/demo/build.js` walks every records module (`app/records`,
   found by its shape) and every design module (`app/spec/manifest.js` through `specModule`). For each
   tab with no rows it saves three, exactly as the tab's own form would (`app/record-save.js`): the
   tab's defaults, the design's rows, then a value for every other column from its kind and name
   (`app/demo/values.js`, pop culture banks). Typed names make the rows they name; required picks make
   the row first; a tab that still shows nothing is tried with other statuses and dates until it does.
3. **The core rows** (`app/demo/core.js`): sources and what they sent in every content section, tasks,
   projects, journal, people, lists, places, documents, bills, a car, shows, movies and teams, made with
   the same store functions the screens use.

A new module, tab or column needs nothing written for Demo Mode: it's filled on the next open after the
update (only tabs with no rows are filled, so a person's changes to the demo stay).

## Checks

- `scripts/demo.test.js`: every column of every records table gets a value its own check keeps; the
  banks are religion-free; the core rows go in through the same checks as a person's changes; every
  design tab has sample rows and `design-rows.js` is current (fails with the tabs to add rows for).
- `app/frame.test.js`, "Demo mode (December 20)": turns the demo on from Settings, checks no tab was
  left empty, opens every screen in the panel and every one of its tabs (no empty state anywhere),
  checks nothing was fetched from outside, and leaves to the person's own library.

When the design gains a tab, add its sample rows (in the group's file, or `samples.js`) and run
`node scripts/demo-rows.mjs`.
