# Keeping Seymour's data current

Seymour ships its reference data as plain files inside the app: states, countries, languages,
currencies, units, job titles, industries, school subjects, genres, airports and topic words. Forms
read them for their dropdowns, what they fill in, and the links they show. They are never put in
a database, so refreshing them costs nothing and writes nothing to Cloudflare.

## Every month, by itself

The **Data refresh** workflow (`.github/workflows/data.yml`) runs on the 5th of each month. Commons
refreshes its standard lists from the official sources on the 4th. The workflow then:

1. reads commons and runs `scripts/refresh-data.mjs`, which runs each importer and takes
   religion out (`core/no-religion.js`);
2. opens a pull request named "Data refresh YYYY-MM" if any file changed. You review it, the checks
   run, and you merge it. Nothing is merged or deployed on its own.

It costs $0: the repository is public, so its runs are free, and a run takes about two minutes.

**One-time setup (Adam):** create a fine-grained GitHub token that can only read
`adamdemont/commons` (Settings > Developer settings > Fine-grained tokens. Choose
"Only select repositories: commons" and give it the permission "Contents: Read-only").
Add it to the seymour repository as the Actions secret `COMMONS_READ_TOKEN`. Until you add it,
each run leaves a note and stops.

The repository also has to let GitHub Actions open pull requests (Settings > Actions > General >
Workflow permissions > "Allow GitHub Actions to create and approve pull requests"). Without it the run
fails and says so; the new files wait on the branch `data/refresh-YYYY-MM`.

To refresh by hand: `node scripts/refresh-data.mjs ../commons`, with a commons checkout beside
this one.

| List | File | From |
| --- | --- | --- |
| Airports | `core/airports.json` | commons Airports (airportsdata, MIT) |
| Industries | `core/industries.json` | commons Industries (NAICS, U.S. Census Bureau) |
| School subjects | `core/subjects.json` | commons Subjects (CIP, NCES) |
| Topic words | `core/topic-words.json` | commons topics (IPTC CC BY 4.0, IAB CC BY 3.0) |
| Countries, languages, currencies, units, job titles, genres | `core/lists/*.json` | commons standard lists (ISO, CLDR, SOC 2018) |
| Bike-share and scooter systems (Bikes near me) | `core/lists/gbfs.js` | The Mobility Database catalog (`files.mobilitydatabase.org/feeds_v2.csv`): active US systems whose GBFS feed is CC BY 4.0. Systems under their own data agreements (Bird, Lime, Bolt) stay out until their terms are read |

## Once a year: home prices by ZIP code

Look up this address and Compare places show how home prices moved in a ZIP code, from FHFA's House
Price Index for five-digit ZIP codes (public domain; FHFA calls these indexes developmental). The app
reads them from static files, `app/public/data/hpi/<first three digits>.json` (19,024 ZIP codes,
2010-2025, about 2 MB), so a lookup costs nothing. FHFA updates the file each spring:

```
curl -LO https://www.fhfa.gov/hpi/download/annual/hpi_at_zip5.xlsx
python3 -m pip install openpyxl && python3 scripts/hpi-zip.py hpi_at_zip5.xlsx
```

Then run the tests and commit the folder.

## Never, unless CDC publishes new charts: growth charts

Parenting > Growth chart works out percentiles on the device from the L, M and S tables in
`app/spec/growth-lms.js` (about 70 KB, loaded only when the tool opens): the WHO Child Growth
Standards from birth to 24 months (CDC serves them from ftp.cdc.gov) and the CDC growth charts from
2 to 20 years, with the 2022 Extended BMI-for-age table above the 95th percentile. These are fixed
reference tables (WHO 2006, CDC 2000 and 2022), so nothing refreshes them. If CDC ever replaces a
file, run `node scripts/growth-charts.mjs` (it downloads them; behind a proxy, add
`NODE_USE_ENV_PROXY=1`), then `node --test app/spec/growth.test.js`, which checks the math against
CDC's own worked examples.

## Lists you gather yourself

Some useful lists have no download, such as each state's job bank, DMV or unemployment page. Gather
them with your own script, save them in the format below, and bring them in:

```
node scripts/import-list.mjs stateLinks state-links.csv
```

Each row is checked. A row that doesn't pass is listed and left out; nothing is guessed or filled
in. The list's file is replaced whole, so running it again with the same file changes nothing.
Then run `npm test` and commit the file.

### stateLinks: official state pages

A CSV with this header (or a JSON array of objects with the same names):

| Column | What goes in it |
| --- | --- |
| State | Two-letter code: `OH` |
| Kind | One of `jobBank`, `unemployment`, `dmv`, `medicaid`, `snap`, `tax`, `courts`, `consumerProtection`, `businessSearch`, `elections`, `unclaimedProperty`, `licensing`, `housing`, `emergency`, `parks`, `health`, `education`, `veterans`, `childSupport`, `utilities` |
| Name | What the page calls itself: `OhioMeansJobs` |
| URL | The page, `https://` only |
| Source | The page you found it on, such as CareerOneStop's state job banks or USA.gov's state pages |
| CheckedOn | The date you checked that it answers, `YYYY-MM-DD` |

Forms that name a state then show that state's own pages next to the national ones. Career forms
show the job bank, unemployment and licensing pages; Government forms show benefits, elections and
veterans pages; Legal forms show courts and consumer protection; and so on
(`app/spec/form-rules.js`, `STATE_KINDS`).

Good places to gather them: CareerOneStop's state job banks
(https://www.careeronestop.org/JobSearch/FindJobs/state-job-banks.aspx) and its unemployment benefits
finder, USA.gov's state government pages, and each state's own portal.

To add a new kind of list, add it to `LOCAL_LISTS` in `scripts/import-list.mjs` with its columns
and checks, then have the forms that need it read its file.
