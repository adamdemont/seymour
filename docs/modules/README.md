# Section specs

One short spec per section, and one for the core, each with the acceptance checks its
slice must pass. They follow the New direction tab ([decision 11](../decisions/0011-new-direction.md))
and the Seymour Navigation prototype; nothing here repeats the Features tab
([../features.json](../features.json)): a spec names rows by number and says how to tell
they work. A spec is finished in the slice that builds its section (Plan tab, roadmap).

| File | What it covers | Slice |
| --- | --- | --- |
| [core.md](core.md) | Group 0: the library, sync, offline, following and fetching, the taxonomy, tables and views, Add, the player and Up next, favorites and Moments, People, Also in, muted words, Occasions, the reader, keyboard, appearance and accessibility, language, security | R1, R2 |
| [home.md](home.md) | Home's widgets and behavior (group 1) | R10 |
| [search.md](search.md) | Search's box, result groups, operators and behavior (group 2) | R10 |
| [saved.md](saved.md) | The Saved front door, Favorites per section, Done, By tag and By category, Notes, import and export (group 3) | R9 |
| [projects-tasks.md](projects-tasks.md) | Projects and Tasks (groups 4 and 5) | R8 |
| [journal.md](journal.md) | Journal (group 14, added November 14) | With R8 |
| [articles.md](articles.md) | Articles: the table, the reader, sources, the Add sheet (group 6) | R3 |
| [events.md](events.md) | Events: the table and views, an event's page, calendars, Occasions, the Add sheet (group 7) | R5 |
| [forums.md](forums.md) | Forums: threads as conversations, platforms, following and noise, the Add sheet (group 8) | R6 |
| [social.md](social.md) | Social: the networks, the table, a post's page, connected accounts, People, the Add sheet (group 9) | R7 |
| [podcasts.md](podcasts.md) | Podcasts: the table, the full player, shows, downloads, the Add sheet (group 10) | R4 |
| [videos.md](videos.md) | Videos: the platforms, the table, the player, live and upcoming, channels, the Add sheet (group 11) | R4 |
| [settings.md](settings.md) | Settings' groups, Following, Needs attention, Trash, Bring your stuff (group 12), and the storage connectors (group 13) | R2 |

## What a spec is for

- **The build has a finish line.** Each check is something a person or a test can do and
  see pass or fail; "works well" isn't a check, "a 10 MB feed is read in under 2 seconds
  on the Pixel 3a" is.
- **Integration is decided before code.** A section spec says which core services it
  uses (the Items table and its detail table, the reader, the player, the Add sheet, the
  right-click menu, Views, muted words, People, Moments), which relay routes and
  settings it adds, and what the core must already do for it. A section never reaches
  into another section; what two sections share lives in the core.
- **The tests come from the checks.** A check that can be automated becomes a test in
  the section's folder; the rest go on the slice's manual checklist, run on the Galaxy
  S21, the Pixel 3a and Edge on Windows before the slice deploys.
- **The prototype is the picture.** A spec describes behavior; what a screen looks like
  is the prototype, and the design system dresses it.

## Template

```
# <Section>

What it holds, in one paragraph, and its default filter and count.

## Table
Columns (default in bold), views (and the phone default), filters, sort.

## Pages
The source page and the item page: what each adds to the shared pattern.

## Add
The two cards of the sheet, what is shown before confirming, what the sheet says can't
be followed.

## Uses from the core
Items and the detail table, reader or player, menus, Views, Occasions, People, Moments,
muted words; relay routes; settings rows it adds to Settings → Sections.

## Checks
One line per check, naming the Features rows it proves.

## Decided here
Choices made while specifying, with the date.
```
