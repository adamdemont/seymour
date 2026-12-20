# Seymour's API access

The outside services Seymour uses with its own keys: what each is for, what it allows
for free, and how to set it up. Checked October 25, 2026. The keys live only on the relay
(Cloudflare secrets) and are shared by everyone who uses Seymour; nothing here costs
money ([decision 1](decisions/0001-no-running-costs.md)). Which services, and why, is
[decision 6](decisions/0006-outside-services.md).

## At a glance

| Service | Used for | Free allowance | Status |
| --- | --- | --- | --- |
| YouTube Data API | A channel's full history, video lengths, finding a channel by its @handle | 10,000 units a day; listing 50 videos or looking up a handle costs 1 unit | Set up; used from v0.4 (3.10); the quota request goes with the privacy policy (Phase 7) |
| Podcast Index | Podcast search and history | Free; limits not published | Set up |
| Ticketmaster Discovery | Event search | 5,000 calls a day, up to 5 a second | Not used by the rebuild; its key stays in Cloudflare until Ticketmaster answers whether event search comes back |
| SeatGeek | Event search | Free; limits not published | Dropped from the rebuild; its key was removed from Cloudflare November 18 |
| Stack Exchange | Forum search and threads | 10,000 calls a day with a key (300 without) | Set up |
| Marginalia Search | Finding blogs by name | Free key for non-commercial use, by email | Set up October 30 |
| TMDB | Movies, TV and stand-up details | Commercial plan $149 a month | Dropped (Adam, December 15: no TMDB). Nothing in Seymour reads it: `TMDB_READ_TOKEN` can be deleted from Cloudflare, and the TMDB app from its settings |
| IGDB, through Twitch | Games: details and covers | Free with a Twitch app; 4 requests a second | Dropped from the rebuild; its keys were removed from Cloudflare November 18 |
| Box | Sync to Box, like Google Drive and OneDrive | Free app registration | Dropped December 3, 2026, before launch: `BOX_CLIENT_ID` and `BOX_CLIENT_SECRET` can be deleted from Cloudflare, and the Box app from Box's developer console |
| Kagi Small Web | Finding blogs and YouTube channels by name | An open list, MIT license, no key | Nothing to do |
| Wikidata | A city's, library's or venue's official website, for finding its calendar by name | No key; CC0; Wikimedia asks for an app that says who it is | Nothing to do |
| OpenStreetMap Nominatim | Finding a library, venue, park or city by name in Events, for its website and then its calendar; and an event's place on the map from its address, for the weather line and the map (`/api/svc/places/locate`) | No key; its usage policy asks for a named app, light use (at most one request a second) and cached answers, credited "© OpenStreetMap contributors" | Nothing to do; the relay names Seymour, caches each search for a week (each address for a month) and limits each device |
| MET Norway Locationforecast | The weather line on an event's page (7.2.8, off by default; `/api/svc/weather`) | No key; CC BY 4.0, commercial use allowed; asks for a named app, answers kept until they expire, and coordinates to four decimals at most | Nothing to do; the relay names Seymour, sends two decimals, and keeps each answer until it expires (half an hour to six hours) |

Services that need no key (Apple Podcasts, Lemmy, Hacker News, SponsorBlock, MET Norway,
OpenFreeMap) need nothing here. DeArrow joins them when Later row 11.13 is built.

## What changed since the Requirements

Decided October 24 ([decision 6](decisions/0006-outside-services.md)); the Requirements
and Feature list now match.

- **Reddit is out of v1.** Its changelog of October 8, 2026 says new requests for public
  API access stop on October 31, RSS feeds stop on November 13 (with "no replacement"
  outside communities you moderate), and the remaining public API access ends in March
  2027. Apps are to move to Reddit's own Developer Platform, which runs inside Reddit and
  can't serve a reader like Seymour. Reddit search, threads and subreddit feeds are Not
  planned, and a Reddit feed already in a library says plainly that it can't be followed
  any more (`feed.closed-to-readers` in the [log catalog](logs.md)).
- **Songkick is out of v1.** Its developer page says it isn't approving requests for
  "student projects, educational purposes or hobbyist purposes"; others must sign a
  partnership agreement and pay a license fee. Event search uses Ticketmaster and
  SeatGeek.
- **Blogs and channels are found by name without a paid search service.** No general web
  search service is free for a shared key any more: Brave replaced its free tier with $5
  of monthly credit (about 1,000 searches, card required) in February 2026; Google's
  Custom Search JSON API is closed to new customers and ends on January 1, 2027;
  Microsoft retired the Bing Search API in August 2025. Instead, at no cost:
  - **Blogs by name:** Marginalia Search, whose free key covers non-commercial use and
    indexes the independent web that feed readers care about, plus the Kagi Small Web
    list (open, MIT license) of blogs with feeds.
  - **YouTube channels by name:** the @handle, looked up with Seymour's YouTube key for 1
    unit; the Kagi Small Web list of YouTube channels; and YouTube's own search with your
    own key, as already planned.
  - **Everything else:** paste the site's address, as now. Anyone who wants general web
    search can add their own key for a service such as Brave.
- **The YouTube quota increase is requested in Phase 4.** Google grants more quota only
  after an audit of the app's use of YouTube's data against its terms and policies, so
  the request goes in once Seymour's YouTube features can be shown, months before launch.
  Until then, 10,000 units a day covers listing about 500,000 videos.

## How the shared keys are shared

- **Only the relay holds them.** They're Cloudflare secrets, never sent to a browser, and
  never in the repository or a chat.
- **Each device gets a fair share** per minute, as with feeds, and popular answers (a big
  channel's video list) are cached briefly at Cloudflare, so people adding the same
  channel around the same time share one lookup.
- **When an allowance runs out,** the feature says so and when it resets, and offers your
  own key, which stays on your device ([Your own keys](#your-own-keys)).
- **Seymour's keys never reach a page.** No route's answer, error or header carries one,
  even when a service repeats it in its own error (`relay/test/connections.test.js` looks
  for every secret in every route's answer).
- **Keeping each service's terms:**
  - Ticketmaster forbids making money from its data and limits apps that call it mostly
    without a person asking, so event search runs only when you search. Its terms also ask
    for a privacy policy and removing an event within 24 hours if asked.
  - Marginalia's free key is for non-commercial use, with results under CC BY-NC-SA 4.0,
    so they're credited ("Results from Marginalia Search").
  - YouTube's terms and developer policies apply to everything shown from it; the audit
    checks them.
  - TMDB's free key is for non-commercial use, with TMDB's logo and its notice ("This
    application uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise
    approved by TMDB"), JustWatch credited for where to watch, and nothing cached longer
    than 6 months. Its key request asks you to certify the use is personal, so the free
    key is used for development only until TMDB confirms a free public app qualifies.
  - If Seymour ever had a paid tier, TMDB's terms count charging for an app that uses TMDB
    as commercial, even if TMDB features stayed free, so its commercial plan comes first.
    Ticketmaster's and Marginalia's terms would need another look too; all three have been
    asked. Marginalia's reply sent the free key without answering, so that question is asked
    again if Premium goes ahead.

## Your own keys

Settings → Connections takes your own free key for a service that has one (0.11.2): YouTube
and Podcast Index so far. Its allowance is yours alone, so the shared one and the relay's
per-device limit for that service don't apply to you. Each key stays on the device where
you add it, encrypted (docs/security.md, "Secrets on the device"), and never syncs.

| Service | What you add | Where it goes |
| --- | --- | --- |
| YouTube Data API | A key from Google Cloud: **APIs & Services → Library → YouTube Data API v3 → Enable**, then **Credentials → Create credentials → API key**. Restrict it to YouTube Data API v3; leave **Application restrictions** at None, since Seymour sends no referrer | Straight from the device to YouTube, which answers web pages. Seymour's server never sees it |
| Podcast Index | Your API key and secret, from https://api.podcastindex.org/signup | The device signs each search itself, with your key, your secret and the time, and asks Podcast Index directly where it answers web pages. Otherwise the signature goes through the relay (`x-seymour-auth-key`, `x-seymour-auth-date`, `x-seymour-auth`), which passes it on for that search and keeps nothing. The secret never leaves the device, and a signature is good for a few minutes |

Test, in each service's card, asks it one cheap question with your key, so a key that was
copied wrong says so at once (`connection.key-rejected`). When your own key's day is used
up, `connection.own-limit` says until when; removing the key goes back to the shared one.

## Pausing a service

To stop every copy of Seymour using a service (it's down, its terms changed, a shared key
was withdrawn, or it costs too much), add a plain-text variable in Cloudflare: **Workers &
Pages → seymour → Settings → Variables and Secrets → Add**, type **Text** (not Secret),
name **`PAUSED_SERVICES`**, then **Deploy**. Its value lists services and why, separated
by commas:

```
youtube=down, podcastIndex=limit until 2026-11-06T08:00Z
```

- **down:** the service isn't working. **closed:** Seymour has stopped using it for now.
  **limit:** Seymour's shared allowance is used up; your own key still works.
- **until** and a time (UTC) ends it by itself; without one it lasts until you remove it.
- The names are the ones `/api/config` uses: `youtube`, `podcastIndex`, `sponsorBlock`,
  `deArrow`, `applePodcasts`, `oembed`, `imageProxy`.

Within about 10 minutes every open copy pauses it, with a plain notice and an entry in
Logs, and no update; the relay's routes for it answer `paused` at once. Removing the entry
(or the variable) brings it back the same way. https://seymourfeeds.com/api/config shows
what's paused under `paused`. `keep_vars` in `wrangler.jsonc` keeps the variable across
deploys; don't put it in that file, or each deploy would overwrite it. YouTube's own
used-up day is added by the relay without any of this.

## Before you start

- **Use one email for every sign-up:** the shared mailbox `dev@seymourfeeds.com`, rather
  than your own address. Shared mailboxes need no license and show up in your Outlook.
- **Where each key goes:** Cloudflare dashboard → **Workers & Pages** → **seymour** →
  **Settings** → **Variables and Secrets** → **Add**. Type **Secret**, the name exactly
  as given below, the key as the value, then **Deploy**. Never paste a key into a chat.
- **Public ids aren't added there:** `DROPBOX_APP_KEY`, `GOOGLE_CLIENT_ID` and
  `MICROSOFT_CLIENT_ID` are public, so they live in `wrangler.jsonc` and every deploy sets
  them. (`GOOGLE_API_KEY` and `GOOGLE_PROJECT_NUMBER` were only for Google's folder
  picker, which was dropped; Quality step 4 removed them.)
- **To check:** open https://seymourfeeds.com/api/health. Under `keys`, each service you've
  set up shows `true`. It shows only whether a key is there, never the key. For the cloud
  storage sign-ins, https://seymourfeeds.com/api/config shows `"ready": true` under
  `google`, `microsoft`, `dropbox` and `box` for each one Seymour can sign in to; Settings
  offers only those.

## Setting up each service

### 1. YouTube Data API

1. Open https://console.cloud.google.com and choose Seymour's project (the one used for
   Google Drive sign-in, project number 881834065620).
2. Go to **APIs & Services → Library**, search for **YouTube Data API v3**, and select
   **Enable**.
3. Go to **APIs & Services → Credentials → Create credentials → API key**.
4. Select the new key to edit it:
   - Name: `Seymour relay: YouTube`
   - Application restrictions: **None** (the relay calls from Cloudflare, whose addresses
     change, and the key never leaves it)
   - API restrictions: **Restrict key**, and tick only **YouTube Data API v3**
   - **Save**
5. Copy the key into Cloudflare as **`YOUTUBE_API_KEY`**.

Don't reuse the existing Google key in `wrangler.jsonc`: it's restricted to the website
and the Drive folder picker, which the security design dropped.

### 2. Podcast Index

1. Open https://api.podcastindex.org/signup and sign up with the Seymour email.
2. You'll receive an API key and an API secret.
3. Add them to Cloudflare as **`PODCASTINDEX_KEY`** and **`PODCASTINDEX_SECRET`**.

### 3. Ticketmaster Discovery

1. Create an account at https://developer-account.ticketmaster.com/user/register (tick the
   Terms of Use box), then sign in.
2. Select your name at the top right → **My Apps** → **Add a new app**. Name it `Seymour`
   and leave the callback address empty.
3. Open the app. On **Credentials**, copy the **Consumer Key**: that's the API key.
4. Add it to Cloudflare as **`TICKETMASTER_API_KEY`**. The Consumer Secret isn't needed.

### 4. SeatGeek (dropped)

Not used by the rebuild; kept here as a record of how it was set up.


1. Sign in or create an account at https://seatgeek.com, then open
   https://seatgeek.com/account/develop.
2. Create an app named `Seymour`, with the website https://seymourfeeds.com.
3. Copy the **Client ID** into Cloudflare as **`SEATGEEK_CLIENT_ID`**, and the Client
   Secret, if one is shown, as **`SEATGEEK_CLIENT_SECRET`**.

If SeatGeek asks for a partnership, an approval or a fee instead, stop there and tell me;
event search then starts with Ticketmaster alone.

### 5. Stack Exchange

1. Sign in to Stack Exchange (any account), then open
   https://stackapps.com/apps/oauth/register.
2. Fill in:
   - Application Name: `Seymour`
   - Description: `A free feed reader. Searches and shows Stack Exchange questions and answers for people who follow them.`
   - OAuth Domain: `seymourfeeds.com`
   - Application Website: `https://seymourfeeds.com`
   - Leave **Enable Client Side OAuth Flow** unticked.
3. Register, then copy the **Key** (not the Client Secret) into Cloudflare as
   **`STACKEXCHANGE_KEY`**.

### 6. Marginalia Search

Marginalia gives free non-commercial keys by email. Send this from the Seymour address to
contact@marginalia-search.com:

> **Subject:** Free non-commercial API key for Seymour, a feed reader
>
> Hello,
>
> I'm building Seymour (https://seymourfeeds.com), a free, ad-free feed reader that runs
> in the browser and will be open source (AGPL). I'd like a free non-commercial API key so
> people can find independent blogs by name and follow their feeds.
>
> Searches would come from Seymour's small relay on Cloudflare, only when someone
> searches, limited per device, and results would credit Marginalia Search under its
> license. Use will be light at first, and I'll keep within any limits you set.
>
> Thank you,
> Adam de Mont

When the key arrives, add it to Cloudflare as **`MARGINALIA_API_KEY`**. Done October 30:
Marginalia sent the key by email, and `/api/health` shows `marginalia: true`.

### 7. TMDB (dropped)

Dropped December 15, 2026 (no TMDB in Seymour). What follows is kept as a record.

1. Sign in at https://www.themoviedb.org with the Seymour address, or create an account
   with it.
2. Open **Settings → API → Create**. TMDB first asks whether the use is personal: "No"
   leads to the $149-a-month commercial subscription, and "Yes" asks you to certify the
   use is exclusively personal. Development, with you as the only user, is personal; a
   public app needs TMDB's answer to the email sent on October 25.
3. Copy the **API Read Access Token** (the long one) into Cloudflare as
   **`TMDB_READ_TOKEN`**. The shorter API key isn't needed.

### 8. IGDB, through Twitch (dropped)

Not used by the rebuild; kept here as a record of how it was set up.


1. Sign in at https://www.twitch.tv with an account on the Seymour address, and turn on
   two-factor authentication (**Settings → Security and Privacy**); Twitch requires it
   before you can register an app.
2. Open https://dev.twitch.tv/console and choose **Register Your Application**:
   - Name: `Seymour` (names must be unique; if saving does nothing, try `Seymour Feeds`)
   - OAuth Redirect URLs: `http://localhost`
   - Category: **Application Integration**; Client Type: **Confidential**
3. Choose **Manage**, copy the **Client ID**, then choose **New Secret** and copy that too.
4. Add them to Cloudflare as **`IGDB_CLIENT_ID`** and **`IGDB_CLIENT_SECRET`**.

### 9. Box

Dropped December 3, 2026, before launch (Box offers no permission narrower than all your
files). Delete `BOX_CLIENT_ID` and `BOX_CLIENT_SECRET` from Cloudflare, and the Seymour app
in https://app.box.com/developers/console.

### 10. Open government data for the in-depth tools (December 19, 2026)

Six free keys, each a Cloudflare secret on the Worker. Until one is added, its tool says plainly that
it waits for the key (the relay answers `not_set_up`, and `/api/config` lists `open.<service>.ready`).
Answers are cut to what the tool shows and kept in Cloudflare's edge cache, so there is no cost.

| Secret | Tool | Where to get it |
| --- | --- | --- |
| `FMCSA_WEBKEY` | Moving > Check a mover | Sign in with Login.gov at https://mobile.fmcsa.dot.gov/QCDevsite/login, then My WebKeys > Get a new WebKey |
| `NREL_API_KEY` | Utilities > Solar estimate (PVWatts v8) | https://developer.nlr.gov/signup/ (developer.nrel.gov stopped working May 29, 2026) |
| `NASA_FIRMS_MAP_KEY` | Alerts > Earthquakes and fires near you | https://firms.modaps.eosdis.nasa.gov/api/map_key/ |
| `NPS_API_KEY` | Outdoors > Before you go (park alerts) | https://www.nps.gov/subjects/developer/get-started.htm |
| `CENSUS_API_KEY` | House hunting > Compare places (Census figures for a ZIP code) | https://api.census.gov/data/key_signup.html (added December 19, 2026: the Census Data API now refuses calls without a key) |
| `HUD_API_TOKEN` | Homes > Look up this address and House hunting > Compare places (fair market rent) | https://www.huduser.gov/hudapi/public/register (datasets: Fair Market Rent, USPS ZIP Code Crosswalk, Income Limits; added December 19, 2026) |

CISA's Known Exploited Vulnerabilities catalog (Security > Vulnerability watch) needs no key.

These need no key either (added late December 19, 2026):

| Route | Tool | Source | What is sent |
| --- | --- | --- | --- |
| `/api/svc/water?city=&state=` | Utilities > Check my water | EPA's Safe Drinking Water Information System, through the Envirofacts data service (`data.epa.gov/dmapservice/sdwis.*`) | The town and state |
| `/api/svc/flood?lat=&lon=` | Homes > Look up this address | FEMA's National Flood Hazard Layer (`hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28`) | A point rounded to three places (about 100 yards) |
| `/api/svc/bikes?lat=&lon=` | Transit > Bikes near me | Each bike-share system's own GBFS feed (CC BY 4.0), from the list in `core/lists/gbfs.js` (Mobility Database). Only those systems, and only addresses on their own feed's host | A point rounded to three places; it is never sent on (the feeds are whole-system lists) |

The water answer lists the town's active community water systems (up to four), each with its violations
in the last ten years (health-based, other, and not yet resolved). Operators' names and phone numbers
are left out. Both answers are kept at the edge (water a week, flood zones 30 days).

The two keyed routes send only a five-digit ZIP code: `/api/svc/area?zip=` asks the Census for the ZIP code
area's 2020-2024 American Community Survey medians (rent, home value, household income, year built, people,
share of homes rented), and `/api/svc/rent?zip=` finds the ZIP code's county in HUD's USPS crosswalk, then
that county's fair market rents (the ZIP code's own row where HUD sets rents by ZIP, else the area's). Both
are kept at the edge for 30 days. The Census asks every product to say: "This product uses the Census Bureau
Data API but is not endorsed or certified by the Census Bureau." Compare places shows it.

## Return addresses for cloud storage

Signing in to Google Drive, OneDrive and Dropbox sends you to the provider's own page,
which sends you back to Seymour at its return address. A provider only sends you back to
an address its console lists, so each lists the app's own,
**`https://seymourfeeds.com/connect/done`**, beside spike 2's,
`https://seymourfeeds.com/02-sync/callback.html`, which stays so the spike keeps working.
Paste the address exactly: `https`, no `www`, no slash at the end. Nothing else changes:
the client ids are already in `wrangler.jsonc`, and the secrets already in Cloudflare.

### Google Drive

1. Open https://console.cloud.google.com and choose Seymour's project (project number
   881834065620).
2. Go to **APIs & Services → Credentials** (or **Google Auth Platform → Clients**). Under
   **OAuth 2.0 Client IDs**, open the web client whose id begins
   `881834065620-v4ar1emcs8e6ja7iv6522d8hcrjd2n44`.
3. Under **Authorized redirect URIs**, select **Add URI** and paste
   `https://seymourfeeds.com/connect/done`. Keep the spike's address there.
4. **Save.** Google says a change can take from five minutes to a few hours to apply.
5. Nothing is needed under **Authorized JavaScript origins**: no Google script runs in
   Seymour.

### OneDrive (Microsoft)

1. Open https://entra.microsoft.com, signed in with the account that owns Seymour's app
   registration (or https://portal.azure.com → **Microsoft Entra ID**).
2. Go to **App registrations → All applications** and open Seymour (Application (client)
   ID `150f56bf-734d-4efa-a46b-7edc9cbd0f6e`).
3. Under **Manage**, select **Authentication**. The spike's address is listed under the
   **Web** platform; add the new one there too: **Add URI** in the Web platform's
   **Redirect URIs** (or, on the **Redirect URI configuration** tab, **Add Redirect URI →
   Web**), paste `https://seymourfeeds.com/connect/done`, then **Configure** or **Save**.
4. It must be **Web**, not **Single-page application**: the relay swaps the code with
   Seymour's secret, and Microsoft only accepts that for a Web address. Microsoft says a
   change takes three to five minutes.

### Dropbox

1. Open https://www.dropbox.com/developers/apps and choose Seymour (app key
   `3nc39jija7iqier`).
2. On the **Settings** tab, under **OAuth 2 → Redirect URIs**, paste
   `https://seymourfeeds.com/connect/done` and select **Add**. Keep the spike's address.
3. On the same tab, **Allow public clients (Implicit Grant & PKCE)** stays **Allow**:
   Seymour swaps Dropbox's code from the page, with PKCE and no secret.
4. For calendar feeds (R15 step 6): on the **Permissions** tab, tick **sharing.write**
   and select **Submit**. Seymour's normal sign-in doesn't ask for it; turning on the first
   calendar feed signs in to Dropbox once more asking for that one permission with the
   ones already given (`scope=sharing.write`, `include_granted_scopes=user`). Until it's
   ticked, Dropbox refuses that sign-in, and the feed can't be turned on.

## What comes after

The relay routes that use these keys are built with the features themselves in Phase 3 and
4, each with its per-device limit and short cache, and each tested against its service.

Built so far:

| Route | Service | Per device | Kept | Notes |
| --- | --- | --- | --- | --- |
| `GET /api/svc/podcastIndex/search?q=` | Podcast Index (v0.4, 3.5.2) | 30 a minute (`LIMIT_SERVICE`, apart from the feed limits); none with your own key | An hour at Cloudflare, by the words asked | Each request signed with `PODCASTINDEX_KEY`, `PODCASTINDEX_SECRET` and the time, or with your own key's signature from the device (v0.5, [Your own keys](#your-own-keys)); only name, address, author, artwork, episodes, language and last update go to the page. `/api/config` says `podcastIndex.ready`; without either key, Add searches Apple Podcasts alone |
| `GET /api/svc/youtube/channel?handle=` (or `user=`, `video=`) | YouTube (v0.4, 3.10.2) | 30 a minute across the three YouTube routes | A day, by the handle (any case), username or video | 1 unit: `channels.list` with `forHandle` or `forUsername`, or `videos.list` for a video's channel. Only the channel's id, name and picture go to the page |
| `GET /api/svc/youtube/list?playlist=&page=` | YouTube (v0.4, 3.10.3) | The same | 6 hours a page; the newest page 15 minutes | 2 units: a page of 50 from `playlistItems.list` (a channel's uploads are its `UU` playlist), with each video's length from `videos.list`. Private and deleted videos are left out |
| `GET /api/svc/youtube/videos?ids=[&full=1]` | YouTube (v0.4, 3.10.4) | The same | An hour, by the ids in any order | 1 unit for up to 50: each video's length, and Live or Premiere from its stream details; with `full` (v0.5), its title, description, picture and channel too, for fetching them again before 30 days. A video that's gone isn't in the answer |
| `GET /api/svc/sponsorblock/segments?prefix=` | SponsorBlock (v0.4, 3.10.7) | The relay's own limits only (no key) | 30 minutes, by the prefix | A 4-character hash prefix, never a video's id; sponsor segments to skip. 404 from SponsorBlock is an answer (none) |
| `GET /api/svc/dearrow/branding?prefixes=` | DeArrow (v0.4, 3.10.8) | The same | An hour, each prefix on its own | Up to 12 prefixes a question; one that fails is left out, so the device asks again |

All three add `YOUTUBE_API_KEY` at the relay and return none of YouTube's own words, so
neither the key nor the address it went to can reach a page or a log. When YouTube says
the day's units are used up (`quotaExceeded`), the relay answers `over_limit` with the
next midnight in California, when they come back, and stops asking YouTube until then;
the app logs `connection.shared-limit` with that time in yours. A rejected key reads as
not set up. `/api/config` says `youtube.ready`.

**What YouTube costs.** Subscribing to a channel costs 1 unit for its handle (if typed),
1 for the lengths of the feed's 15 videos, and 2 per 50 videos of its history: a channel
with 2,000 videos costs about 82 units once, and its new videos about 1 unit a check
when there are any. Cloudflare's cache shares each answer between everyone following the
same channel. 10,000 units a day covers the testers comfortably, not a public launch. The
quota request below waits for Seymour's privacy policy and terms (Phase 7): YouTube's
Developer Policies (III.A) ask every API client to link YouTube's Terms of Service, to have
its own terms say using it means agreeing to them, and to have a privacy policy that links
Google's and says access can be revoked in Google's security settings, and the audit
checks them. The player can be shown now; those can't yet.

### Keeping what YouTube gives

YouTube's Developer Policies (III.E.4) let an app keep what it fetched with its own key
(Non-Authorized Data) for at most 30 days; then it must fetch it again or delete it, keep
it consistent with YouTube's, and show the newest it has. In Seymour that's every
video's length and kind, and, for videos from a channel's history, their title, channel,
description and picture. Built in v0.5
([`core/platform-refresh.js`](../core/platform-refresh.js)): once a day, with
housekeeping in the tab in charge, everything that came from YouTube more than 20 days ago
is fetched again, 50 videos to a 1-unit request with 3 seconds between, at most 5,000
videos a day, and written as the items' puts sent again, so other devices take the fresh
details instead of fetching them too. When it was fetched is kept in
`PostBodies.Details` (`platformAt`). A video that's gone from YouTube (deleted, or private
now) loses all of it: its title becomes its address, and only your own marks, notes, tags
and place in it stay; if it comes back, the next refresh brings its details back too.
It runs with Video switched off too (0.13.1), since its videos stay in the library.
That costs a library 1 unit per 50 YouTube videos every 20 days: 40 units for 2,000
videos. The relay's own cache keeps answers for at most a day.

Two other parts of III.E.4 need nothing more: Seymour derives no metrics from YouTube's
data, and it has no tracking of anyone to turn off for videos made for kids, so the
player's privacy-enhanced mode is the only setting that changes what YouTube sees.

SponsorBlock and DeArrow need no key. The device asks the relay
(`/api/svc/sponsorblock/segments`, `/api/svc/dearrow/branding`) by the first 4 characters
of the SHA-256 of the video's id, never the id, and the relay keeps each prefix's answer
for everyone, as the permission email to their author said it would (docs/security.md).
He gave permission on November 5, 2026, Premium included: commercial use, with its fee
waived while Seymour is a small project. Ask him again before Seymour grows past that or
charges for anything.

Apple Podcasts' search needs no key: the device asks `itunes.apple.com` itself, or the
relay's `/api/fetch` when Apple doesn't let the page read the answer.
Once the privacy policy and terms are up (Phase 7, above), send the YouTube audit and
quota request: the Audit and Quota Extension Form, linked from YouTube's
Quota and Compliance Audits guide (Sources, below), with the project above,
how Seymour uses each endpoint (the routes table), that what it keeps from YouTube is
fetched again before 30 days ("Keeping what YouTube gives", above) and the relay caches
answers for at most a day, and a screen recording of
Add, the overlay player and Fetch older items. The
privacy policy, drafted in Phase 7, covers what Ticketmaster asks for, and the About
screen carries TMDB's logo and notice.

## Sources

- [Reddit Help: Changelog, October 8, 2026](https://support.reddithelp.com/hc/en-us/articles/54353370049684-Changelog-October-8-2026)
- [Songkick: Developer](https://www.songkick.com/developer)
- [YouTube Data API: Quota and Compliance Audits](https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits)
- [YouTube API Services: Developer Policies](https://developers.google.com/youtube/terms/developer-policies) (III.A, terms and privacy policy; III.E.4, keeping and refreshing API data)
- [YouTube Data API: Channels: list](https://developers.google.com/youtube/v3/docs/channels/list) (1 unit; `forHandle`)
- [Ticketmaster: Getting started](https://developer.ticketmaster.com/products-and-docs/apis/getting-started/) (5,000 a day, 5 a second)
- [Ticketmaster: Terms of Use](https://developer.ticketmaster.com/support/terms-of-use/)
- [Marginalia Search: API](https://about.marginalia-search.com/article/api)
- [TMDB: FAQ](https://developer.themoviedb.org/docs/faq) and API Terms of Use (last updated October 20, 2023; section 2, commercial use; section 3, attribution)
- [Twitch: discussion of IGDB commercial use](https://discuss.dev.twitch.com/t/commercial-use-of-igdb-api/23567)
- [Kagi Small Web](https://github.com/kagisearch/smallweb) (MIT license)
- [Brave drops its free Search API tier](https://www.implicator.ai/brave-drops-free-search-api-tier-puts-all-developers-on-metered-billing/)
- [The best free web search APIs in 2026](https://parallel.ai/articles/best-free-web-search-api) (Google Custom Search and Bing status)
- [Stack Exchange API limits](https://apis.io/rate-limits/stackexchange/stackexchange-rate-limits/) (third-party summary; Stack Exchange's own pages couldn't be opened here)
