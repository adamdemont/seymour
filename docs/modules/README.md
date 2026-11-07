# Module specs

One short spec per module, and one for the core, each with the acceptance checks its
release must pass. A spec is written when the module's build starts (Phase 5), from the
template below, against the extension points in
[docs/architecture.md](../architecture.md#the-module-interface); the core's spec is
written now, because Phase 3 builds it. Nothing here repeats the Features tab: a spec
names features by number and says how to tell they work.

| File | What it covers |
| --- | --- |
| [core.md](core.md) | The core, 0.1 to 0.15: 132 features, with a check for each area and the slice that builds it |
| [1.1-blogs.md](1.1-blogs.md) | Blogs and the Article type, v0.1 |
| [2.1-social.md](2.1-social.md) | Social: Bluesky, Mastodon and Micro.blog accounts as a timeline, with reposts, replies, pictures, content warnings and threads, and handles in Add, v0.12 |
| [2.2-forums.md](2.2-forums.md) | Forums: Hacker News, Lobsters, Lemmy, Discourse, Stack Exchange and a dozen kinds of forum software, each thread's whole conversation indented and downloadable, a forum's history, v0.14 |
| [2.3-images.md](2.3-images.md) | Images: Pixelfed, Flickr, photo blogs and webcomics as a gallery, with a full-screen viewer, v0.11 |
| [3.0-entertainment.md](3.0-entertainment.md) | Entertainment: the tab where titles are followed by name, on lists worded for each section, rated in half stars, with notes, categories and tags, v0.15 |
| [3.1-books.md](3.1-books.md) | Books: found by title, author or ISBN with covers from Open Library, and LibriVox's free audiobooks as feeds played in the podcast player, v0.15 |
| [3.4-music.md](3.4-music.md) | Music: artists, albums and songs from MusicBrainz with album covers, and an artist followed for its new releases, which arrive in Calendars, v0.16 |
| [3.5-podcasts.md](3.5-podcasts.md) | Podcasts and the Episode type, with the shared player it plugs into, v0.4 |
| [3.10-video.md](3.10-video.md) | Video and YouTube's overlay player, with SponsorBlock and DeArrow, v0.4 |
| [4.1-calendars.md](4.1-calendars.md) | Calendars: calendar files and event sites as an agenda, repeating events on each date, in your time zone, with a map and Add to calendar, v0.13 |
| [4.6-alerts.md](4.6-alerts.md) | Agencies' weather and emergency alerts and the Alert item type, v0.10 |
| [5.1-software.md](5.1-software.md) | Releases and the Software type, with each project's whole history from GitHub, GitLab, Forgejo and PyPI, and software found by name, v0.7 |
| [5.5-status.md](5.5-status.md) | Status pages' incidents, as Alerts, v0.10 |
| [6.1-papers.md](6.1-papers.md) | Papers from arXiv, bioRxiv, medRxiv and journals, with citations as BibTeX or RIS, v0.8 |
| [7.1-recipes.md](7.1-recipes.md) | Recipes as recipe cards, with servings that scale, units that convert and cook mode, v0.9 |
| `<number>-<name>.md` | One module, written as its build starts (`3.5-podcasts.md`, `13.1-google-drive.md`) |
| [../features.json](../features.json) | The Features tab as data: id, name, description, release. `npm test` checks every v1 feature has a home in screens.md and, for the core, a check here |

## What a spec is for

- **The build has a finish line.** Each check is something a person or a test can do and
  see pass or fail; "works well" isn't a check, "a 10 MB feed is read in under 2 seconds
  on the Pixel 3a" is.
- **Integration is decided before code.** The spec says which extension points the
  module uses, what it relies on, which relay route and settings it adds, and what the
  core must already do for it, so a module never reaches into the core or another module.
- **The tests come from the checks.** A check that can be automated becomes a test in the
  module's folder; the rest go on the release's manual checklist, run on the Galaxy S21,
  the Pixel 3a and Edge on Windows.

## Rules

- A spec is under two pages. It links to the Features tab, screens.md, flows.md and the
  data model instead of repeating them.
- Every v1 feature in the module appears in its checks by number; `npm test` fails if a
  feature is left out of the core's.
- A check names its level: **test** (automated, runs on every pull request), **device**
  (on the manual checklist for the release), or **measure** (a number against the
  Requirements' targets).
- A spec changes only through a pull request that also changes the code or docs it
  affects; when a check turns out wrong, the spec is corrected, not the test.
- New words a module needs go in the catalog; new log entries go in docs/logs.md's
  catalog with their fixes; new settings go on the Requirements tab's Default settings
  with a default. The spec lists each of these so nothing is added quietly.

## Template

```markdown
# <number> <Name>

<One sentence: what the module adds, for whom.> Features <first> to <last> on the
Features tab; released as v0.<n>.

## Plugs in through

| Extension point | What this module adds |
| --- | --- |
| Feed types | <type, its item type, detection signals and the reason shown> |
| Item types | <how its items look in lists and the reader; the "later" wording> |
| Readers, platforms, search | <formats it reads, platforms it fetches history from, search sources> |
| Settings | <its section, or the core section it adds to; each setting's default is on the Requirements tab> |
| Relay routes | </api/svc/<service>: Seymour's key, the per-device limit, the cache time> |
| Widgets, rules, setup | <what it adds, or none> |
| Queries, tables | <named queries; any tables of its own, created by the schema's migrations> |

Relies on: <modules by number, or none>. Services: <from the Services tab>. Premium: no.

## What the core must already do

- <A core feature this module needs, by number, and what it needs from it>

## Checks

| # | Check | Level |
| --- | --- | --- |
| <feature> | <what a person or test does, and what they see> | test, device or measure |

## Words, log entries and settings it adds

- Catalog: <the keys>
- Log catalog: <codes, each with its fix>
- Settings: <names, on the Requirements tab>

## Decided here

- <Anything settled while writing the spec, so it isn't re-decided>
```
