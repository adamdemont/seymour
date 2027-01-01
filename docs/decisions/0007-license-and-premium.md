# 7. License and Premium: AGPL, server-run extras only, designed in now

**January 1, 2027: there is no paid tier.** Adam took the wording out of the terms and About, so only the
license part below still applies. The rest is kept as a record.

Decided October 25, 2026. Premium itself isn't decided: this records what's settled now
so the architecture allows it, and what a paid tier would have to follow.

## Decision

- **The license stays the AGPL** (AGPL-3.0-only, as in `LICENSE` and `package.json`).
  - Anyone who contributes code signs a contributor agreement first, so the license can
    still change for later versions. It's added before the first outside contribution.
  - A lawyer confirms the license before beta, alongside the review of the logo, name and
    slogan.
- **Premium stays an option.** If Seymour ever has a paid tier:
  - It sells only extras that run on Seymour's servers. Reading, sync, privacy and
    accessibility are never paid.
  - Payment is proven by a signed pass that the device checks without contacting anyone.
    The pass holds a random ID, the plan and when it ends: no email address (changed
    December 15; see the update below).
- **The hooks are designed in now and built only if Premium is chosen.** The architecture
  document includes a Premium flag on the module switch (0.13), the license key's format
  and offline check, and a paid tier on the relay.
- **Seymour's servers hold user data only for Premium features you turn on** (Requirements
  rule 10): only what each feature needs, encrypted where it can be, deleted when you
  turn the feature off, and listed in the privacy policy.
- **Seymour is commercial-safe from the start.** Services whose terms forbid commercial
  use were replaced on October 25 ([decision 6](0006-outside-services.md)). Five services
  were asked for commercial terms or permission the same day: TMDB, SponsorBlock and
  DeArrow, Ticketmaster, Marginalia and Kill the Newsletter. A Premium decision depends
  only on their answers.
- **Paid services are paid for only by Premium revenue,** under five rules:
  1. Nothing is committed before revenue covers it: pay-as-you-go or small flat fees
     only.
  2. Spending is capped each month at the relay, from revenue already received; at the
     cap, a feature falls back to its free source.
  3. Every free feature keeps a free, commercial-safe source. A paid service can improve
     it but never becomes required, so fewer subscribers never takes anything away.
  4. Costs that grow with content can serve free users once covered, since the relay
     caches each result once. Costs that grow with each person's use stay Premium.
  5. Remote service switches (0.11.3) turn any paid service off without an app update.

  Subscribers needed to break even = monthly cost ÷ each subscriber's payment after fees.
- **[Decision 1](0001-no-running-costs.md) holds while there's no Premium.** With
  Premium, its revenue pays for the paid services above, under these rules, and for
  Cloudflare's paid plan if Premium needs it.

## Update, December 15 and 16, 2026: the income plan, and its hooks

Adam approved an income plan on December 15 (Supporter, pay what you want, for thanks and
small touches; Seymour Plus for server-run extras; GitHub Sponsors and grants) and then
parked it until the redesigned app is working and he has tested it. Only these hooks,
invisible and cheapest to add now (M15), are in the app:

- **A plus flag per module** (`app/modules/registry.js`). Every module is free; none has it.
- **The pass check** (`core/pass.js`): a pass is what it says (`v`, a random `id`, `plan`,
  `iat`, `exp`) and Seymour's ECDSA P-256 signature, checked offline with Web Crypto. A pass
  carrying anything more is refused, so nothing personal can ride along. It gives its plan
  until it ends and for 14 days after, while a renewal goes through. No public key is
  published yet, so no pass checks out. The relay will check the same pass for Plus.
- **One settings file** (`core/plans.js`): plans, prices (yearly first), perks and the grace
  days, each plan `offered: false`.

The TMDB cost above no longer applies: Watchlist uses TVmaze and Wikidata, with no TMDB key
(December 15).

## Why

- **The AGPL earns the most trust** for a privacy-first app: anyone can audit it. Every
  library Seymour uses (SQLite, DOMPurify, hash-wasm) has a permissive license, so none
  limits the choice.
- **Only server-run extras can be sold under the AGPL,** since anyone can build the app
  without a premium check. What costs money to run on Seymour's servers is also what's
  fair to charge for.
- **A contributor agreement keeps open core possible later** without asking every past
  contributor.
- **Designing the hooks now is cheap,** a few pages of the architecture document; adding
  them after the data model and module interface are built would mean restructuring.
- **Replacing non-commercial services now loses nothing.** Most of the replacements work
  offline and send nothing anywhere, and the choice of Premium no longer depends on
  them.
- **The paid-service rules mean spending can't outrun revenue,** and a free feature is
  never taken away.

## What it costs

- **No device-side premium features.** A check in the app can't be enforced when anyone
  can build it.
- **Some people avoid contributor agreements,** so a few contributions may not come.
- **TMDB becomes a cost from the day Premium launches.** Section 2 of its API terms counts
  "charging users a fee for Your Application… that includes some form of integration
  with… TMDB" as commercial, even if TMDB features stay free. Its commercial plan is $149
  a month for companies under $500,000 in revenue and 500,000 monthly users: about 60
  subscribers at $2.50 a month after fees. Separately, TMDB's free key asks you to certify
  the use is personal; whether a free public app qualifies was asked on October 25. If
  not, movies, TV and stand-up move to TVmaze (TV) and Wikidata (movies and specials),
  without movie posters or where to watch.

## Set aside

| Option | Why not |
| --- | --- |
| Open core now | Two codebases to manage, and some people avoid open-core apps; the contributor agreement keeps it possible later |
| A source-available license (such as the Functional Source License) | Not open source by the usual definition, which costs trust |
| Closed source | Least trust for a privacy-first app, and no outside review or contributions |
| Paying for services before Premium revenue exists | Breaks decision 1 |
| Keeping non-commercial services until Premium is decided | Premium would then depend on replacing them later, under time pressure |
