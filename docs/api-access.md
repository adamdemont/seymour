# Seymour's API access

The outside services Seymour uses with its own keys: what each is for, what it allows
for free, and how to set it up. Checked October 25, 2026. The keys live only on the relay
(Cloudflare secrets) and are shared by everyone who uses Seymour; nothing here costs
money ([decision 1](decisions/0001-no-running-costs.md)). Which services, and why, is
[decision 6](decisions/0006-outside-services.md).

## At a glance

| Service | Used for | Free allowance | Status |
| --- | --- | --- | --- |
| YouTube Data API | A channel's full history, video lengths, finding a channel by its @handle | 10,000 units a day; listing 50 videos or looking up a handle costs 1 unit | Set up; more requested in Phase 4 |
| Podcast Index | Podcast search and history | Free; limits not published | Set up |
| Ticketmaster Discovery | Event search | 5,000 calls a day, up to 5 a second | Set up |
| SeatGeek | Event search | Free; limits not published | Set up |
| Stack Exchange | Forum search and threads | 10,000 calls a day with a key (300 without) | Set up |
| Marginalia Search | Finding blogs by name | Free key for non-commercial use, by email | Set up October 30 |
| TMDB | Movies, TV and stand-up: details, posters, where to watch | Free key for non-commercial use; the commercial plan is $149 a month | Key not set yet; asked by email on October 25 whether a free public app qualifies |
| IGDB, through Twitch | Games: details and covers | Free with a Twitch app; 4 requests a second | Set up |
| Box | Sync to Box, like Google Drive and OneDrive | Free app registration | Set up October 27; used when Box sync is built |
| Kagi Small Web | Finding blogs and YouTube channels by name | An open list, MIT license, no key | Nothing to do |

Services that need no key (Apple Podcasts, Lemmy, Hacker News, GitHub, npm, PyPI, the
Wayback Machine, oEmbed, SponsorBlock, DeArrow, MET Norway, the National Weather Service,
OpenFreeMap) need nothing here, and neither does TheSportsDB, whose free key (`123`) is
public.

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
  own key, which stays on your device.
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

## Before you start

- **Use one email for every sign-up:** the shared mailbox `dev@seymourfeeds.com`, rather
  than your own address. Shared mailboxes need no license and show up in your Outlook.
- **Where each key goes:** Cloudflare dashboard → **Workers & Pages** → **seymour** →
  **Settings** → **Variables and Secrets** → **Add**. Type **Secret**, the name exactly
  as given below, the key as the value, then **Deploy**. Never paste a key into a chat.
- **Public ids aren't added there:** `DROPBOX_APP_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_API_KEY`,
  `GOOGLE_PROJECT_NUMBER` and `MICROSOFT_CLIENT_ID` are public, so they live in
  `wrangler.jsonc` and every deploy sets them.
- **To check:** open https://seymourfeeds.com/api/health. Under `keys`, each service you've
  set up shows `true`. It shows only whether a key is there, never the key.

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

### 4. SeatGeek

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

### 7. TMDB

1. Sign in at https://www.themoviedb.org with the Seymour address, or create an account
   with it.
2. Open **Settings → API → Create**. TMDB first asks whether the use is personal: "No"
   leads to the $149-a-month commercial subscription, and "Yes" asks you to certify the
   use is exclusively personal. Development, with you as the only user, is personal; a
   public app needs TMDB's answer to the email sent on October 25.
3. Copy the **API Read Access Token** (the long one) into Cloudflare as
   **`TMDB_READ_TOKEN`**. The shorter API key isn't needed.

### 8. IGDB, through Twitch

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

1. Sign in at https://www.box.com with the Seymour address (a free account works), then
   open https://app.box.com/developers/console.
2. Create a new app with **user authentication (OAuth 2.0)**, named `Seymour`.
3. On its **Configuration** tab:
   - OAuth 2.0 Redirect URI: `https://seymourfeeds.com/02-sync/callback.html` for now; the
     app's own address is added when it's built
   - Application Scopes: **Read and write all files and folders stored in Box**
   - CORS Domains: `https://seymourfeeds.com`
   - **Save Changes**
4. Copy the **Client ID** and **Client Secret** into Cloudflare as **`BOX_CLIENT_ID`** and
   **`BOX_CLIENT_SECRET`**.

## What comes after

The relay routes that use these keys are built with the features themselves in Phase 3 and
4, each with its per-device limit and short cache, and each tested against its service.
Phase 4, which builds the YouTube player, sends the YouTube audit and quota request. The
privacy policy, drafted in Phase 7, covers what Ticketmaster asks for, and the About
screen carries TMDB's logo and notice.

## Sources

- [Reddit Help: Changelog, October 8, 2026](https://support.reddithelp.com/hc/en-us/articles/54353370049684-Changelog-October-8-2026)
- [Songkick: Developer](https://www.songkick.com/developer)
- [YouTube Data API: Quota and Compliance Audits](https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits)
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
