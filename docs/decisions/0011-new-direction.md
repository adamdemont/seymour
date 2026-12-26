# 11. The new direction

> **History since December 22, 2026.** This describes the older app at seymourfeeds.com. The new version, with 12 groupings
> and 71 modules, is being built in `next/` on its own branch.

Decided November 8, 2026, by Adam deMont, on the New direction tab of the Seymour
Development Plan, which is the only source of truth for what Seymour is and does. This
record is the summary the code follows; the tab has the detail for every section. It
supersedes every earlier record where they disagree, and the first build (v0.1 to v0.17,
October 25 to November 7) is replaced slice by slice on the engine it proved.

## Decision

- **Twelve sections, always present, in this order:** Home, Search, Saved, Projects,
  Tasks, Articles, Events, Forums, Social, Podcasts, Videos, Settings. Articles through
  Videos are the six content sections; each has its own table with its own columns,
  views, default filter and count. Nothing else ever enters the navigation panel.
  Amended November 14: Journal joined as the thirteenth, after Tasks (Features group 14);
  Movies and shows came later as a part of Videos, not a section of its own.
- **Dropped kinds:** Software releases, Recipes, Alerts and status pages, Images, Books,
  Music, the Entertainment tab and its lists, Papers and Collections, Shopping. They don't
  fit the new direction and are not folded into other sections; their modules, settings,
  tests and keys are removed in slice R11 and they are on the Excluded tab.
- **The panel:** three tabs, Sections, Taxonomy and Sources; one kind of child per level;
  A to Z unless dragged into your own order; gray unread counts with a setting to hide
  them; collapse to icons on desktop, always on a tablet; a bottom bar on a phone (Home,
  Search, Saved, Tasks, More) with the player bar above it. No pins anywhere.
- **Taxonomy:** Category › Subcategory plus tags, one tree seen two ways (the Taxonomy tab
  and File under). No third level, no Split. Tags are shared with Tasks; hashtags are a
  source's metadata and a separate column.
- **One verb, Favorite.** It replaces star, save, Keep offline, Read later, Listen later
  and Watch later. A favorite is kept offline within its section's media rules, is never
  auto-archived or deleted by a rule, and can be marked Done. Saved is a front door of
  tiles, not a table; saved views live in each section's Views menu.
- **One player and one Up next** for episodes, videos and read-aloud articles; Podcasts'
  and Videos' queue views are slices of it. "Count as finished when…" is the one name for
  the finished rule in every section, each with its own default (read at the end or on
  scroll; played at 95%; watched at 90%; a thread when you reach the last reply).
- **Projects and Tasks** are sections, with a full task manager; Add Task and Add Project
  are the labels everywhere; a task can be made from any post or moment and keeps its
  link back.
- **Add** has two levels: the Add in every header takes a link, a handle or a name, works
  out what it is and opens that section's sheet prefilled; a section's own Add opens its
  sheet directly, with two choices in the section's words (follow a source; add one item
  from a link). Added items carry an Added badge. (November 26, 2026: an earlier line here,
  "No write-it-yourself option", is withdrawn. Adam asked for no separate Bookmarks or
  manual-additions module, never for no manual additions; adding things yourself belongs
  in each section, starting with typing in an event.)
- **Home** is a dashboard of widgets that read only from what you follow, your tasks and
  your taxonomy. **Search** searches everything in the library and, in a separate group,
  finds things you could add. Nothing is recommended from outside, with one labeled
  exception: a show's most-listened episodes from the open podcast index, off by default.
- **Cross-section records:** People (one record across bylines, forum handles, accounts,
  hosts and channels), Moments (highlights, bookmarks and notes as one thing), Occasions
  (anything with a date can become an event; Events owns the switches), Also in (one label
  for duplicates and cross-posts), Also by them (related sources on every source page),
  muted words (one list with scope and expiry; matches fold to one line).
- **Settings** is one screen with groups and a search box; Following, Needs attention and
  Trash are screens of their own; Bring your stuff replaces the guided setup; Needs
  attention replaces the Logs tab, with a developer log under Advanced. The module
  manager and the settings section per feed type are gone.
- **Honest platform lists.** Social and Videos say in the Add sheet which networks and
  platforms work and why the others don't; Seymour never scrapes. Reddit is not a Forums
  platform (its feeds end November 13, 2026; decision 6).
- **Data shape:** one core Items table shared by Search, Saved, the taxonomy, Tasks and
  Home, plus a detail table per section, so each table grows on its own and the
  cross-section features are joins (slice R1; [data-model.md](../data-model.md) is
  rewritten there).
- **Nothing in the live app changes until Adam says begin** (said November 9); each slice
  deploys only after his device test of the previous one.

## What it changes in earlier records

- [Decision 3](0003-logs.md): the Logs tab becomes Needs attention plus a developer log
  under Settings → Advanced; the catalog of problems and fixes stays.
- [Decision 6](0006-outside-services.md): the services for the dropped kinds leave; the
  social networks, video platforms, forum platforms and Events sources on the Services
  tab join, each under the same rule (free, commercial-safe or with permission).
- [Decision 8](0008-trash-types-resubscribing.md): an item's type becomes its section plus
  a kind within the section; the Trash and resubscribing rules stand.
- [Decision 10](0010-design-system.md): the design system stays; the screens it dresses
  are the prototype's (the Seymour Navigation page), not the first build's.

## Options weighed

Keeping the first build and adding to it (rejected: the navigation, the home screen, the
layouts, setup, settings and the words were the problem, not any one feature); folding the
dropped kinds into the remaining sections (rejected by Adam on November 8: nothing is
shoe-horned in); keeping Collections on Saved (rejected: tags, shared with Tasks, do the
same job); keeping the third taxonomy level (rejected with the panel design: two levels
plus tags keep the panel readable).

## Consequences

The Plan tab's roadmap (slices R0 to R11) rebuilds the screens and sections on the proven
engine: library, sync, relay, security, player, Trash. [screens.md](../screens.md),
[flows.md](../flows.md) and the specs in [modules/](../modules/README.md) are rewritten to
the New direction in R0; [architecture.md](../architecture.md) and
[data-model.md](../data-model.md) in R1; [logs.md](../logs.md) when Needs attention is
built in R2.
