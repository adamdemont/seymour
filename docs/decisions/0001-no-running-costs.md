# 1. No running costs

Decided October 22, 2026. [Decision 7](0007-license-and-premium.md) adds that, if
Seymour ever has a Premium tier, its revenue may pay for paid services under set rules;
without Premium, this decision stands as written.

## Decision

Seymour costs nothing to run and nothing to use: no subscriptions, paid hosting or paid
services, for the maintainer or for anyone using it.

The domain and app store fees are the only exceptions, decided one at a time:

- **Domain:** seymourfeeds.com, registered at Cloudflare on October 22, 2026, for about
  $10.46 a year. Cloudflare charges the registry's own price, so renewals cost the same
  unless the registry raises it. Accepted.
- **Google Play:** $25, paid once. Accepted.
- **Apple App Store:** $99 a year. Only if the Android app does well, and decided then.

## What this means

- **The web app comes first.** It's the main way to use Seymour, on every device.
- **The relay stays on Cloudflare's free plan** (not Workers Paid), and is built to fit
  it. See below.
- **Android app on Google Play**, built from the same code. Installed apps aren't
  restricted by browser rules, so it fetches feeds straight from each site and never
  uses the relay.
  - Google requires new personal developer accounts to run a closed test with at least
    12 testers, opted in for 14 days in a row, before an app can go public. Plan for it.
- **iPhone:** the web app, unless and until there's an App Store version.
- **Desktop:** the web app, installed from the browser. A separate desktop app would
  need a paid code-signing certificate.
- **Everything else is already free:**
  - each person's own cloud storage for sync
  - Google, Microsoft and Dropbox app approval
  - the free tiers of outside APIs (any service without a usable free tier is left out)
  - hosting the site and relay at seymourfeeds.com (the old
    seymour.adam-demont.workers.dev address keeps working through Phase 1)

## How the web app fits the free plan

The free plan allows 100,000 relay requests a day, shared by everyone and reset at
midnight UTC, and 10 ms of computing per request.

1. **Straight from the site when it allows it.** Some sites let web pages read their
   feeds. The app fetches those itself, with no relay request, and remembers which ones
   they are. Those sites see the person's network address, as they would with any
   installed reader.
2. **Batches for routine checks.** Up to 30 small feeds go in one relay request, and each
   site is asked only for what changed. An unchanged feed costs almost nothing.
3. **Large feeds on their own,** with the site's compression passed straight through. A
   big podcast feed then costs no more computing time than a small one.
4. **Sensible checking.** The app checks only while it's open, and checks less often for
   feeds that rarely change.
5. **A fair daily share per device.** If Seymour's daily allowance runs out, checks
   through the relay pause until it resets (8 pm Eastern in summer, 7 pm in winter).
   - Saved posts stay readable.
   - Feeds the app fetches directly keep updating.
   - The app mentions the Android app.

## Measured (spike 3, October 22)

- Every relay request stayed under 7 ms of computing; the typical one took about 2 ms.
- Checking 25 feeds of all six types took 4 relay requests once the app knew them.
- So the free plan covers about 260 people a day who each have 200 feeds checked hourly
  for 12 hours, and more who use Seymour less.

## If the web app outgrows the free plan

These options keep it free:

- **A "deploy your own relay" button.** Anyone can put a copy of the relay on their own
  free Cloudflare account in a few minutes and get their own daily allowance.
- **The Android app**, and the iPhone app if there is one, use no relay at all.

Spike 3's estimate for Workers Paid stays on record but isn't planned. It was about $5 a
month for roughly 100 heavy users.
