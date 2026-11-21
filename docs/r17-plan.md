# Round 10: the first minute (plan)

Written November 21, 2026, after round 9 went live, under Adam's standing go-ahead of that
day: keep adding what makes Seymour worth coming back to, prototype and approve rounds
myself, merge when every check passes. Two things a new person meets before anything
else: an empty Home, and nothing that says why to open Seymour again tomorrow.

## What we saw

A brand-new library opened on Home showed eight widgets that each said "Nothing…", 0 new
items and "Nothing new. You're caught up everywhere." Adding the first source meant
knowing a site's name or address already. Seymour starts empty on purpose (Bring your
stuff, R10), but someone with nothing to bring had nowhere to start.

## Decided (prototype round 10, approved by me November 21)

- **Welcome on an empty Home.** While the library has nothing in it (no sources, items,
  tasks, projects or journal entries), Home shows Welcome in place of the widgets: what
  Seymour is in one line, fifteen interests to pick, Bring in from another app, Add your
  own and Not now. Not now puts it away on every device (a synced setting); something in
  the library puts it away by itself.
- **Starter sets.** Fifteen interests (News, Technology, Science, Space, Cooking, Sports,
  Movies and TV, Gaming, Design, Money, Health, Travel, Home and DIY, Books, Music), each
  a set of two to eight sources picked by hand ([`app/starters.js`](../app/starters.js)):
  sites that publish most days, shows and channels still going, and forums Seymour reads
  (Stack Exchange, Lemmy, Hacker News; never Reddit, decision 6). News is mixed across
  points of view. Picking an interest lists every source with its section, ticked; untick
  any. Follow these follows them as one import: each interest becomes a category (one
  that's here already is used as it is), Undo is in the toast and in Recent imports, and
  their items are checked at once.
- **Nothing is followed until you choose,** so Seymour still starts empty, and nothing
  about the choice leaves the device.
- **The same picker elsewhere:** Add (Browse starter sets, under the box), Bring your
  stuff (a Starter sets card), and an empty Articles, Podcasts, Videos or Forums screen,
  where it shows only that section's sources and the interests that have some. Sources
  you follow already show Following and are left out.
- **Every starter source is checked from the open internet** weekly and on every change to
  the sets ([`.github/workflows/starters.yml`](../.github/workflows/starters.yml),
  [`scripts/check-starters.mjs`](../scripts/check-starters.mjs)): it fails when one stops
  answering with a feed or goes four months without publishing, so a dead one is swapped
  before a new person meets it. The first runs replaced eight of the first choices (a
  stale Wall Street Journal feed, a YouTube channel that answered 404, a site that refused
  feed readers, ESPN's feed that has become a web page, two moved or broken feeds, a
  podcast feed that moved, a travel blog that posts every few months).
- **Today's picks,** a Home widget, on in the first layout: the newest unread from each
  source in the last three days, one per source, ordered by each source's share over the
  last 60 days, (2 × begun or kept + read + 1) / (arrived + 4), so a new source starts in
  the middle, one you open often rises and one you skip sinks. A short reason shows when
  there is one: you often open these, you read most of these, new to you. Worked out on
  the device from the library; Events stay out (they go by date, in Coming up).

- **A count on Seymour's icon** (the Badging API), once installed, chosen per device in
  Settings, Notifications: new since you last looked (the default; nothing while you're
  looking, counting from when you leave), everything unread (not Events, which go by
  date), tasks due today, or none. A reason to come back that costs nothing to run.

- **Save from any page:** with Pocket gone, Saved is a read-later list for many people.
  On a phone the installed app's share sheet already sends a page to Share; on a computer,
  a Save to Seymour bookmark (Saved, Bring and take) to drag to the bookmarks bar opens the
  same Share on whatever page it's clicked on.

## Steps

1. Starter sets, Welcome, Add's and Bring's Starter sets, the weekly check (#269).
2. Today's picks, in the same pull request.
3. The count on Seymour's icon and Save from any page (#271).

## As built

Both in #269. Browser tests: "Starter sets: an empty Home welcomes you…", "Starter sets:
Not now puts Welcome away…" and "Today's picks: the newest unread from each source…".
