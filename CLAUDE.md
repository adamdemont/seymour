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
  Apply with `wrangler d1 migrations apply`; without a Wrangler config (Pages), use `console --since NNNN` and paste
  the lines into the D1 dashboard Console (one line per migration, no comments, recorded in d1_migrations).
- **Stay current.** `npm run commons -- diff` shows what commons improved since the app copied its tables;
  `upgrade` writes the migration. `commons.json` records what came from commons (tables copied before it existed:
  `adopt <Table>`). Edit it by hand only to add `exceptions` for rules this app breaks on purpose (see db:check).
- **Per-app options** (in commons.json `defaults`, applied to every later add): `--keys` (Key for matching rows
  across devices), `--trash` (TrashedAt soft delete), `--ms-times` (INTEGER UTC milliseconds). See commons CONVENTIONS.
- **Changing tables you have:** `rebuild <Table>` (commons copy → current definition, rows kept), `switch <Table>`
  (own table → commons table of the same name), `merge-date` (year/month columns → partial date).
- **Standard lists** (languages, currencies, units, topics, NAICS industries, SOC job titles, CIP subjects, genres,
  airports) load with their tables; `seed <Table>` loads one into a table the app already has. Row IDs never change.
- **Categories:** `categories career education …` fills Categories from the standard topic lists.
- **Places** (countries, states, counties, cities, ZIP codes, metro areas, time zones, holidays) come from the API at
  https://data.adamdemont.com (`/places/search`, `/places/resolve` with up to 1,000 refs per POST, `/places/near`,
  `/places/holidays`). Don't build place lists; `places-client` writes a typed client.
- **Conventions:** PascalCase tables and columns; ID, CreatedAt, UpdatedAt on every table; UTC DATETIMEs; IANA time
  zones; imperial units; codes as TEXT; DATE columns hold 1985, 1985-09 or 1985-09-09; under 100 columns per table.
  Never store secrets (passwords, full card, account or ID numbers, keys): last four characters only.
- After changing migrations: `npm run db:types` (typed rows) and `npm run db:check` (conventions). An intended break
  goes in commons.json `exceptions` ({ table, rule, reason }); `db:check -- --ci` fails only on breaks not listed there.
<!-- commons:end -->

## Read first

Adam's settled rules, the current plan and the decision log are in the Seymour project's files, not here, because this
repository is public: `/mnt/project-files/plan/charter.md`, `plan.md` and `log.md`. Read them before starting, and update them when a
change makes them out of date. They win over older pages. Never copy their private parts (money, open security work, Adam's
tasks) into this repository. Which pages here are current: [docs/README.md](docs/README.md). The new app is `next/`, served
at `/next/`; `app/` is the older one, live on the home page.

## Cost rules (Adam, December 15, after a ~$200 D1 bill from reloading data)

- Dev, tests and CI use local resources only (`wrangler dev`, `--local`), never `--remote`.
- Never bulk-import or reload tables in a live D1. Places come from the https://data.adamdemont.com API (static
  files) or the commons release's places.sqlite; places-d1.sql.gz is no longer published.
- Before applying any migration remotely, or adding anything that could cost money (a paid plan, a binding, a
  service, extra writes or storage), tell Adam what it writes (tables and rough row counts) and the estimated
  cost, and wait for his OK.
- Seymour has no D1 today: each device's SQLite is created from `db/v2/schema.sql`.

## The older app (`app/`, live now)

Seymour has no server database: each device keeps its library in SQLite, created from `db/v2/schema.sql`, and
devices sync changes by table and column name. Adam is the only user so far (December 15), so tables change
freely to match commons, with no backward compatibility: change `db/v2/schema.sql` and raise its
`PRAGMA user_version` (the library format), and every device starts a fresh library on update.
How commons fits that (adapting `add`, the `migrations/` copy, `commons.json`
and the `db:check` exceptions): [docs/commons.md](docs/commons.md). The rest of the project's rules are in
`docs/` (start with `docs/data-model.md`).

## The new app: `next/`

`next/` is the approved prototype (December 25) becoming the real app, served at `/next/` (unlisted: don't link to it) until Adam says it replaces the home page. It shares nothing with
`app/` but the relay, the headers and the build. Start with `next/README.md`. The library is encrypted (`next/library/`), and rows save by table and Key.
Check: `node --test "next/tests/*.mjs" "next/library/*.test.mjs"`, `node next/tools/ui-check.mjs`, then `npm run build` and
`node next/browser/library.mjs chromium` (add `phone`); `.github/workflows/next.yml` runs the same in Firefox and WebKit.
