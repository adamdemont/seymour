# Beta (plan)

Written November 20, 2026, after Quality steps 1 to 4 and 7, R14 and R15. The plan's Beta
row: testers, fixes, the approvals finished, the privacy policy current, help pages.

## What's ready

- **The invite page,** [seymourfeeds.com/beta](../app/public/beta.html): what Seymour is,
  how to start (install, Bring your stuff), what to try, what's known not to work, how to
  tell us, and what we see (nothing, unless you send it). A plain page like the policies.
- **Send feedback,** in every screen's ? sheet and in Settings, About
  ([`core/feedback.js`](../core/feedback.js)): an email from the tester's own email app to
  dev@seymourfeeds.com, with when the build was made, the browser and the screen filled in
  under three questions (what I did, what I expected, what happened instead). Nothing about
  the library goes in it, and nothing is sent until they send it. The privacy policy has a
  section for it ("Feedback you send").
- **The help pages** at [/help/](help-outline.md).
- **The Send feedback sheet** (December 2, 2026; [`app/FeedbackSheet.jsx`](../app/FeedbackSheet.jsx)):
  every Send feedback link (the ? sheet, Settings' About and Advanced, and Go anywhere) now
  opens a sheet with the note, an optional screenshot (added from a file or pasted, shrunk
  to a JPEG under 1.5 MB on the device), an optional reply address, and the details that go
  with it shown line by line, with a switch to leave them out. When the relay is set up to
  pass notes on (below), Send emails it to help@seymourfeeds.com through Cloudflare Email Sending and nothing
  is kept on the way ([`relay/src/feedback.js`](../relay/src/feedback.js)). Until then, or
  if sending fails, it opens the same email in the tester's own email app as before, and
  offers to save the screenshot so they can attach it.

## Feedback by email (on since December 10, 2026)

- Cloudflare **Email Sending** is on for seymourfeeds.com (dashboard: Email Service →
  Email Sending; its SPF and DKIM records are in DNS). Don't turn on **Email Routing** for
  the zone: it replaces the MX records, and mail for the Exchange mailboxes would stop.
- help@seymourfeeds.com (an Exchange shared mailbox) is a verified destination address
  (Email Service → Email Routing → Destination addresses). On the Workers Free plan Email
  Sending only delivers to verified addresses.
- [`wrangler.jsonc`](../wrangler.jsonc) has the `send_email` binding, limited to that
  address, and `FEEDBACK_TO` in its vars. To change the inbox, verify the new address
  first, then change both. Branch previews have neither, so feedback there opens the
  email app instead.

Notes arrive from feedback@seymourfeeds.com, with the tester's address as Reply-To when they
gave one, so Reply answers them. Each device and network address can send 5 a minute.

## Usage counts (opt-in; Adam approved December 2, 2026)

[Decision 5](decisions/0005-security.md) said "No analytics"; Adam approved these opt-in counts
on December 2, 2026, to go on once the privacy policy describes them:

- **Opt-in, per device.** Settings → Privacy → Send usage counts appears only once the relay
  takes counts, and starts off. Nothing is counted or kept while it's off.
- **What's sent:** once a day, a report of the day before: the date, the version, phone,
  tablet or computer, installed or in a browser, the browser's name (Chrome, Edge, Firefox,
  Safari, Samsung Internet, or another), and which sections or screens were opened (names
  like "articles" or "settings", never what's in them). No device number, no network
  address, no time of day, nothing from the library ([`app/usage.js`](../app/usage.js),
  [`core/feedback-check.js`](../core/feedback-check.js)).
- **Where it goes:** to Seymour's relay, which writes one row to Cloudflare Workers
  Analytics Engine (part of the Workers plan Seymour already uses, free at this size).
  Analytics Engine keeps rows three months and answers only in totals; the relay keeps
  nothing.
- **To turn on:** Analytics Engine must first be set up for the Cloudflare account
  (Storage & databases > Analytics Engine > Set up Analytics Engine); without that the
  production deploy fails with "You need to enable Analytics Engine" (code 10089). Then the
  `analytics_engine_datasets` line in `wrangler.jsonc` is on (December 5, 2026). The dataset
  is created by the first write, so there is nothing to create by hand. Reading the totals takes an API token
  with Account Analytics Read, used from Cloudflare's SQL API, for example
  `SELECT blob1 AS day, SUM(_sample_interval) AS devices FROM seymour_usage GROUP BY day`.

## Decided here (Adam reviews later)

- **Feedback by email, not a form.** A form needs somewhere to keep what's sent, and
  Seymour keeps nothing on its servers ([decision 1](decisions/0001-no-running-costs.md)).
  Email reaches Adam's inbox, keeps the tester's words theirs until they send them, and
  lets them attach a screenshot. (December 2: the sheet keeps this. The relay only passes a
  note on as an email, through Cloudflare's free Email Sending, and keeps nothing.)
- **The version is the build's date,** since the app has no version number yet
  (`package.json` has none, so every device reports 0.0.0). Proposed for launch: number
  releases (1.0.0 and up) so sync's "newest version" rules and testers' reports both have
  one to go by.
- **No sign-up.** Testers get the link to /beta from Adam; the page is public but not
  linked from the app or the help pages.

## Waiting on Adam

- Who to invite, and when. Proposed: five to ten people who use a feed reader, a podcast
  app or a task app today, on a mix of Android, iPhone and Windows, for two weeks.
- The Android app (Quality step 5) can join beta later through Google Play's closed test.
