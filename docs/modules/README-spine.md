# Modules and the spine (December 15)

Seymour is a spine plus modules (plan: "Seymour as connected modules", approved by Adam on
December 15; design round 1, choices C1 to C7).

- **The spine** is what every module leans on: the library and sync, Today (`/home`), What
  changed (`/changed`, app/changed.js), Search, Watches, Places, Settings and the Modules screen
  (`/modules`, `/modules/<id>` for About this module).
- **Modules** never import each other. They meet through the spine: a module tells What
  changed by writing where its queries read (`changed.*` in db/v2/queries.js: WatchHits for
  any watch, Products' new lowest price, JobApplications' status, new Posts by section).
- **The registry** is app/modules/registry.js: one entry per module with its module group,
  its section (when it's built), its commons tables and the outside services it reads. Its
  words are in app/catalog/en-modules.js (`frame.mod.<id>.name`, `.what`; `frame.mod.need.<id>`).
- **Module groups** (Career, Education, Entertainment, Finances, Food, Government, Health, Home,
  Local, News, Personal, Planning, Technology, Travel: one word each, alphabetical; Adam, December 15)
  sort the panel, What changed and the Modules
  screen. Each has a hue (`.fr-g-<group>` in app/frame.css), always shown with its name.

## Adding a module

1. Search commons first (`npm run commons -- list <word>`); copy its tables into
   db/v2/schema.sql as docs/commons.md says.
2. Add its entry to app/modules/registry.js and its words to app/catalog/en-modules.js.
   It now shows on the Modules screen as Coming.
3. When it has screens, give it a section in app/sections.js (route, icon, switch; OPT_IN if
   it starts off) and set `section` in its entry: it appears in the panel under its group.
4. If it notices things, write them where a `changed.*` query reads (a WatchHits row is the
   simplest), and What changed and Today show them.
5. Every module is free; `paid` in the registry is a stub until the income decision lands.
