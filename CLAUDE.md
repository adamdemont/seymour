<!-- commons:start -->
## Database: commons

This app's tables come from Adam's shared library, **commons** (github.com/adamdemont/commons), and are the app's
own copies. Run commons with `npm run commons -- <command>` (it uses `npx -y github:adamdemont/commons`; never add commons to package.json
dependencies, because CI and Cloudflare builds can't fetch the private repo).

- **Commons first.** Before writing a new table, search: `npm run commons -- list <word>` and `show <Table>`.
  Copy with `add <Table>` (it brings only required tables; optional links arrive when their tables do).
  Only tables that are truly unique to this app are written by hand, following the same conventions.
- **Migrations are append-only.** Commons writes numbered files into `migrations/`. Edit a new file before it's
  applied if the app needs something different; after that, change tables only with new migrations.
- **Stay current.** `npm run commons -- diff` shows what commons improved since the app copied its tables;
  `upgrade` writes the migration. `commons.json` records what came from commons; don't edit it by hand.
- **Standard lists** (languages, currencies, units, topics, NAICS industries, SOC job titles, CIP subjects, genres,
  airports) load with their tables; `seed <Table>` loads one into a table the app already has. Row IDs never change.
- **Categories:** `categories career education …` fills Categories from the standard topic lists.
- **Places** (countries, states, counties, cities, ZIP codes, metro areas, time zones, holidays) come from the API at
  https://data.adamdemont.com (`/places/search`, `/places/resolve` with up to 1,000 refs per POST, `/places/near`,
  `/places/holidays`). Don't build place lists; `places-client` writes a typed client.
- **Conventions:** PascalCase tables and columns; ID, CreatedAt, UpdatedAt on every table; UTC DATETIMEs; IANA time
  zones; imperial units; codes as TEXT; DATE columns hold 1985, 1985-09 or 1985-09-09; under 100 columns per table.
  Never store secrets (passwords, full card, account or ID numbers, keys): last four characters only.
- After changing migrations: `npm run db:types` (typed rows) and `npm run db:check` (conventions).
<!-- commons:end -->

## Seymour

Seymour has no server database: each device keeps its library in SQLite, created from `db/v2/schema.sql`, and
devices sync changes by table and column name. So a table's columns never change once on devices; new data goes
in new tables beside the old ones. How commons fits that (adapting `add`, the `migrations/` copy, `commons.json`
and the `db:check` exceptions): [docs/commons.md](docs/commons.md). The rest of the project's rules are in
`docs/` (start with `docs/data-model.md`).
