# R13: Movies and shows (plan)

> **Superseded December 16:** Adam chose no TMDB. Movies and television are the Watchlist
> module (TVmaze and Wikidata through the relay, `relay/src/titles.js`); this plan is kept
> as history.

Written November 16, 2026, after Adam approved prototype round 5 and decided that movies
and shows come before beta, inside Videos (the plan's New direction tab, November 16).
Data comes from TMDB through the relay, credited; where to watch from JustWatch through
TMDB. Each step is one pull request, merged at Adam's go-ahead; device checkpoint 11
follows the last.

## How it fits the library

Nothing new for sync to learn: a show is a source and a movie is an item, so favorites,
Done, the Trash, categories, tags, Context, Search and sync already work.

- **A show you follow** is a source in Videos (kind Series, platform TMDB). Its episodes
  arrive as items (kind Episode) once they've aired; the next one to air is in Coming soon
  until then. Watched is read, as for any video.
- **A movie or a stand-up special** is an item in Videos you added (kind Movie or
  Special), keyed by its TMDB id so two devices adding it make one. The watchlist is
  Favorites; Watched is read, and Done when it was a favorite. Its page's Watched on
  changes the day (kept at noon that day here, never after today), so the Watched view is
  a diary that's right (November 26; the module research, Library quick wins).
- **A person you follow** (an actor, a director, a comedian) is a person in People with a
  TMDB identity (step 4b changed this from a source in Videos: People already links one
  person across bylines, podcasts and accounts, and Follow is already there). Their
  titles still to come out are in Coming soon and Events, from this device's cache of
  their credits.
- **What TMDB knows** (seasons, cast and crew, posters, where to watch) is kept on each
  device in a cache it fetches again (`TitleCache`, this device only), so nothing TMDB
  sends is synced or kept longer than its terms allow.
- Videos' own lists (Channels) leave these kinds out; Movies and shows lists only them.

## Steps

1. **TMDB through the relay.** `/api/svc/tmdb/` search (as you type), find (an IMDb id),
   title (a movie's or show's details, credits, where to watch for a country), season
   and person, with Seymour's key, cached, trimmed to what Seymour shows; `/api/config`
   says whether it's set. The device's TitleCache and the calls that fill it.
2. **Following and adding.** Follow a show (where you are: from the start, caught up, or
   an episode you pick), its episodes kept current by the checker; add a movie or a
   special; Watched, a whole season, the watchlist; the queries behind every view.
3. **The screens.** Videos' Channels and Movies and shows; Next to watch, Watchlist,
   Coming soon, Watched, Everything; a show's page (seasons, what's next and coming,
   where to watch, cast and crew, Context); a movie's page; Add, as you type or from a
   link.
4. **Everywhere else.** People (follow a person, their credits, Same person?); air dates
   and releases in Events; Home's Next to watch and Coming soon; the settings (your
   country, air dates in Events, hiding what's ahead, a new season); imports from
   Letterboxd, IMDb and Trakt; TMDB's credit and the privacy policy's row.

## Decided here (Adam reviews later)

- **Following a show asks where you are**, so a long show doesn't arrive as hundreds of
  unwatched episodes: from the start, caught up (everything aired counts as watched), or
  an episode you pick.
- **Episodes count as unwatched in Videos** once they've aired, like any video; an
  episode still to air doesn't.
- **TMDB's key is for development** until TMDB answers about a free public app; beta waits
  on that answer (docs/api-access.md).
- **People from TMDB join People** (above): following one whose name someone in People
  already has asks Same person? first, as People does everywhere else.
- **A new season: Tell me or Just let it appear.** The prototype's third choice, its first
  episode in Up next, is left out: Up next plays things, and Seymour can't play a TMDB
  episode.
- **Air dates and releases in Events** are all-day occasions, 30 days ahead, like
  premieres: moved when TMDB's date moves, gone when no longer coming unless you answered
  them.
- **Imports**: a rated IMDb series is followed as caught up; one on the IMDb watchlist
  from the start; a Trakt show from the start with the episodes you watched ticked. IMDb's
  episodes, games and the like are left out (and counted). Watched wins over the watchlist,
  as in the apps themselves. Titles are looked up at the relay's pace (30 a minute).
- **TMDB's logo**: TMDB asks apps to show it with the credit (Settings, About). It's left
  for the beta list with TMDB's answer, as its files come from TMDB's site.

