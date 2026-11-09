# 6. Outside services: free keys only, no Reddit or Songkick, no paid search

> **Amended November 8, 2026** by [decision 11](0011-new-direction.md): the rule stands (free keys only, commercial-safe or with permission, shared through the relay with per-device limits). The services for the dropped kinds leave; the social networks, video platforms, forum platforms and Events sources on the Services tab join under the same rule, and every Add sheet says which platforms work and why the others don't. Reddit stays excluded.


Decided October 24, 2026; updated October 25 (below) to make every service safe for
commercial use. The services, their allowances and how each key is set up are in
[docs/api-access.md](../api-access.md).

## Decision

- **Seymour's keys are free and shared.** The relay holds one key per service, as
  Cloudflare secrets, for everyone who uses Seymour: YouTube Data, Podcast Index,
  Ticketmaster, SeatGeek, Stack Exchange and Marginalia Search, with TMDB and IGDB added
  on October 25. Each device gets a fair share, and anyone can add their own key, kept
  on their device, to go past it.
- **Reddit and Songkick are out of v1.** Reddit search, threads and subreddit feeds, and
  Songkick events, move to Not planned. Event search uses Ticketmaster and SeatGeek;
  forum search uses Lemmy, Hacker News and Stack Exchange. A Reddit feed already in a
  library says plainly that Reddit has closed it to outside apps (`feed.closed-to-readers`
  in the [log catalog](../logs.md)), and its posts stay.
- **Blogs and channels are found by name without a paid search service:**
  - **Blogs:** Marginalia Search, an index of the independent web, and the Kagi Small
    Web list of blogs with feeds.
  - **YouTube channels:** the channel's @handle, looked up with Seymour's YouTube key for
    1 unit; the Kagi Small Web list of channels; and YouTube's own search with your own
    key.
  - **Everything else:** paste the site's address, as before.
- **YouTube's larger allowance is requested in Phase 4,** once the YouTube overlay and
  channel history work, not now.

## Why

- **Reddit is closing to outside apps.** Its changelog of October 8, 2026 stops new
  requests for public API access on October 31, ends RSS feeds on November 13, and ends
  the remaining public API access in March 2027. Access granted now would end before
  Seymour launches.
- **Songkick only licenses paid partners,** and isn't approving hobby or educational
  projects. A license fee breaks [decision 1](0001-no-running-costs.md).
- **No general web search service is free for a shared key any more.** Brave replaced
  its free tier with metered billing in February 2026, Google's Custom Search JSON API is
  closed to new customers, and Microsoft retired the Bing Search API in August 2025.
  Marginalia's free key covers non-commercial use, and it indexes the small, independent
  sites a feed reader cares about; the Kagi list is open (MIT license) and needs no key.
- **Google grants more YouTube quota only after auditing the working app** against
  YouTube's terms, so asking before there's anything to show would be refused or delayed.
  Until then, 10,000 units a day lists about 500,000 videos, with caching at the relay
  and users' own keys on top.

## What it costs

- **Marginalia's terms:** non-commercial use only, results under CC BY-NC-SA 4.0, so
  Seymour credits them ("Results from Marginalia Search"). If Seymour ever had a paid
  tier, this and Ticketmaster's terms would need another look first.
- **Fewer ways to find things by name** than a general search engine, for sites outside
  Marginalia's index and the Kagi list. Pasting the address always works, and anyone can
  add their own key for a general search service.
- **Two forum and event sources fewer** than the Feature list first planned.

## Set aside

| Option | Why not |
| --- | --- |
| Applying to Reddit anyway | Any access would end in March 2027, and RSS ends sooner |
| A Songkick partnership | Paid, and closed to projects like Seymour |
| Brave Search with its monthly credit | About 1,000 searches a month for everyone, and a payment card on file |
| Google Custom Search | Closed to new customers; ends January 1, 2027 |
| Only users' own search keys | Most people would never set one up, so finding blogs by name would barely work |
| Requesting YouTube's larger allowance now | The audit needs a working app; Phase 4 has one |

## Update, October 25: commercial-safe services

A paid tier would make Seymour commercial even where a feature stays free
([decision 7](0007-license-and-premium.md)), so every service whose terms forbid that, or
don't say, was replaced by one that allows it. Nothing visible is lost.

| Feature | Was | Now | Why |
| --- | --- | --- | --- |
| 9.1 Look up: synonyms | Datamuse | Open English WordNet (CC BY 4.0), downloaded once and searched on the device | Datamuse is free for non-commercial use only |
| 9.1 Look up: definitions | Free Dictionary API | WordNet, then Wiktionary through Wikimedia's API (CC BY-SA, credited) | No published terms |
| 4.5 Weather | Open-Meteo | MET Norway (CC BY 4.0; under 20 requests a second in total, cached at the relay) and the US National Weather Service (public domain) | Open-Meteo counts any app with subscriptions as commercial |
| 4.4 Holidays | Nager.Date | The date-holidays library (ISC license, data CC BY-SA 3.0): 206 countries, on the device | The public API's terms aren't stated, and self-hosting needs a sponsor's key |
| 3.2.1 Game news | Steam's news API | Each game's public news feed (steamcommunity.com/games/ID/rss) | The API's commercial terms were never confirmed |
| 3.4.1 Listen anywhere | Odesli | MusicBrainz's streaming links (CC0), and search links for each service | No published terms |
| 4.3 Events map | A tile service, to choose | OpenFreeMap: no key or limits, commercial use allowed, credited | Chosen for its terms |
| 3.4 Music | All MusicBrainz data | MusicBrainz's CC0 data only, not tags and ratings (CC BY-NC-SA) | Non-commercial license |

Also from October 25:

- **TheSportsDB uses its public free key** (`123`, 30 requests a minute), so it needs no
  sign-up. Its $9-a-month premium key is a paid service for Premium only.
- **Five services were asked for commercial terms or permission,** and keep their place
  until they answer: TMDB, SponsorBlock and DeArrow, Ticketmaster, Marginalia and Kill
  the Newsletter. Stack Exchange's search terms are still to be checked; its sites' own
  feeds are CC BY-SA and safe either way.
