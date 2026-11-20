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

## Decided here (Adam reviews later)

- **Feedback by email, not a form.** A form needs somewhere to keep what's sent, and
  Seymour keeps nothing on its servers ([decision 1](decisions/0001-no-running-costs.md)).
  Email reaches Adam's inbox, keeps the tester's words theirs until they send them, and
  lets them attach a screenshot.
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
