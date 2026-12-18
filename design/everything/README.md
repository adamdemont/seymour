# Seymour in depth (December 18, 2026)

The full design of Seymour, worked out one group at a time by each group's expert team, then
connected by a developer pass, and shown as a clickable prototype.

- `specs/` holds the design as data: one file per group (modules > tabs > tables > columns, the
  experts' findings, free programs, data sources, connections, Premium ideas and sample rows for
  a made-up person, Jordan Ellis). `_lib.js` explains the format. `data.js` lists every outside
  data source; `programs.js` lists free help programs; `persona.md` keeps the sample person
  consistent across groups.
- `proto/` is the clickable prototype. It reads the specs, so the design and the prototype can't
  drift apart.
- `tools/check.mjs` checks the specs against the commons tables (and lists what commons lacks),
  and `tools/workbook.py` builds the review workbook.

Nothing here changes the live app. The real build comes after Adam picks the APIs.
