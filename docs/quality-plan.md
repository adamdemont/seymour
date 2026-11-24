# Quality and hardening (plan)

Written November 16, 2026, after R11 completed the rebuild's slices and while the Journal
(R12) is built. It starts after R13, Movies and shows (decided the same day), so it covers
them too. This slice changes little you can see; it makes Seymour dependable on
every device before beta: it opens without a connection, keeps its promises with two
devices and a large library, meets WCAG 2.2 AA, passes a security review, and becomes an
Android app in a closed test. Each step is one pull request, merged at Adam's go-ahead,
with device checks where a step changes how Seymour behaves on a phone. The iPhone and
iPad checks wait until Adam has one to borrow; everything else goes ahead.

## Steps

1. **Opening without a connection.** A service worker that keeps the app's files, so
   Seymour opens offline on every device (today it needs a connection to start); an
   update waits until you choose Reload, never mid-task; favorites' pictures and a kept
   post's media are kept with the text and episodes already kept (R9 waited on this). A
   banner says when you're offline and what still works.
2. **Two devices and a big library.**
   - The randomized two-device tests run against every section's writes added since R2
     (Projects and Tasks, Saved, Home's layouts, People, the Journal), with the same
     edits on two devices at once settling the same on both.
   - The full-size speed check again at 100,000 items with every section filled, on the
     Pixel 3a: each list, Search as you type, Home and the Context panel against their
     budgets, and the first download (now about 197 of 250 KB).
   - Storage: what the browser allows, a warning before it runs out, and Settings,
     Storage showing what each section uses.
3. **Accessibility, WCAG 2.2 AA.** The axe checks run on every screen (one browser test
   opens all of them, each Settings group, the keys sheet, Aa and the playing player, dark
   and light, and on a phone; November 24); this adds
   what they can't see: a keyboard-only pass through every screen and dialog (focus
   order, focus kept visible and not hidden under the bottom bar, Escape and Back),
   screen readers (TalkBack on the phones, NVDA on Windows) on the main tasks, 200% text
   and 320-pixel reflow, reduced motion, target sizes, and Lighthouse's accessibility,
   best practices and performance scores on the phones.
4. **Security review.** The content security policy and Trusted Types on every screen;
   the sanitizer against hostile feeds, posts and Markdown; the relay's limits, allowed
   origins and cache rules; secrets only in Cloudflare; dependencies and GitHub Actions
   pinned; what each outside service sees, checked against the privacy policy line by
   line; written up in docs/security.md.
5. **The Android app.** Seymour wrapped with Capacitor (docs/architecture.md, "The
   Android app"): feeds fetched directly, refreshing with the app closed, notifications
   for reminders and events, the share sheet, its origin allowed by the relay; signed and
   uploaded to Google Play's closed test, with Adam and a few testers.
6. **The device matrix.** Edge on Windows, Chrome and Samsung Internet on the S21, Chrome
   on the Pixel 3a, and the Android app on both phones, each through a written checklist
   of every section; iPhone and iPad (Safari, and the home-screen app) when one is at hand.
7. **Documents caught up.** The release notes for R2 to R12 in plain words;
   docs/architecture.md's module interface rewritten for the sections as built; the help
   pages' outline for beta.

## Done

- **Step 1** (pull requests #227 and #228, November 17): opens offline, updates wait for
  Reload, favorites' pictures kept; offline checks passed on the phones.
- **Step 2** (November 17): the random two-device runs cover every section's writes (400
  runs, docs/sync.md); every screen's query timed at 100,000 items with every section
  filled, and the slow ones fixed (docs/data-model.md, "Every screen's queries");
  Settings, Storage, and a warning on every screen before the browser runs out of room.

- **Step 3** (November 18): beyond axe, two browser tests check every main screen on a
  phone at 320 pixels, a computer at 200% and a computer: nothing wider than the screen;
  every control at least 24 pixels or spaced as WCAG 2.5.8 allows; the first 40 stops Tab
  reaches each show a focus ring and none is hidden under a bar; nothing animates with
  reduced motion; dialogs keep focus inside, Escape closes them and menus, and focus goes
  back to what opened them. Fixed: link-styled buttons, table sort buttons, checkboxes and
  titles in tables were under 24 pixels; a table scrolled sideways now keeps the focused
  row's title in view. Lighthouse on a phone (slow 4G, first visit, compressed as
  Cloudflare serves it): Home and Articles 100 for accessibility, 100 for best practices,
  84 for performance (about 3 s to first paint; later visits open from the device).
  TalkBack and NVDA: Adam's checkpoint.

- **Step 4** (November 18): every main screen and dialog runs under the security policy
  and Trusted Types with nothing refused (a browser test); hostile Markdown comes out
  harmless (a test); the relay's tests pass with its key list cut to what the rebuild
  uses, and the Google API key and project number removed; dependencies pinned exactly
  with nothing in `npm audit` for what's deployed; GitHub Actions pinned to commits and
  read-only; `Strict-Transport-Security`, `SECURITY.md` and `security.txt` added. The
  privacy policy and terms, read line by line against the code, described the first
  build in places (an image proxy, your own keys, fonts, privacy-enhanced modes, backups,
  sync) and are corrected. Two promises weren't kept, and now are: YouTube's details are
  fetched again within 30 days, and Seymour asks the browser to keep its storage once the
  library holds something. Written up in docs/security.md, "The rebuild".

- **Step 7** (November 20): release notes for R2 to R15 and Quality steps 1 to 4 in plain
  words (docs/releases.md); docs/architecture.md caught up for the rebuild, with "The
  sections" in place of the first build's module interface and the stale paths fixed; the
  help pages' outline for beta (docs/help-outline.md).

## Decided here (Adam reviews later)

- **Offline first, Android after:** the Android app reuses the service worker's caching
  and the same storage, so it's built on top of step 1.
- **Updates wait for Reload** rather than arriving on their own, so nothing changes under
  you while you read or write.
- **No new features in this slice.** Anything found that needs one goes to the plan's
  list, for after beta.
- **Speed budgets on the Pixel 3a:** 100 ms for a screen's list, count or search, 300 ms
  for one opened now and then, 1,500 ms in the background. A list counts what it shows up
  to 1,000, then says "1,000+": an exact count of a 16,000-item list cost most of its time
  on every change.
- **Storage warns at 85%** of what the browser allows, on every screen, linking to
  Settings, Storage; there you can ask the browser to keep Seymour's storage (persistent
  storage), which it otherwise may clear when the device runs low. Since step 4 Seymour
  also asks once by itself, the first time a check brings items in.
- **YouTube's 30 days** (step 4): each video is in one of 30 groups by its row number, and
  each device fetches one group's details again a day, catching up days it missed; a
  video YouTube no longer has keeps its title beside your marks and notes, and loses its
  description, picture and length.
- **HTTPS only, not preloaded** (step 4): two years, without subdomains; the preload list
  waits until it's clearly wanted, since it's hard to undo.
- **The policy describes what runs now** (step 4): where the rebuild doesn't have
  something yet (sync, backups, the image proxy), the privacy policy and terms say so,
  rather than describing the design.

- **Help pages are plain pages on seymourfeeds.com** (step 7): `/help/` and one page per
  section and job, built like the privacy policy, no scripts, linked from the ? sheet,
  Needs attention and the log entries; screenshots after beta (docs/help-outline.md).

## Found, for the plan's list

- **Sync and backups have no screen in the rebuild.** The engine is built and tested
  (sync/, the two-device runs), but nothing connects a cloud provider, sets a passphrase
  or makes a backup, so a library lives only in the browser it was made in. Proposed: a
  "Sync and devices" slice before beta (connect a provider, passphrase, this device and
  the others, stop syncing, make and restore a backup), from the first build's design.
  Adam said go on November 18, ahead of step 5: docs/r14-plan.md.
  Built November 19 (R14 steps 1 to 5); device checkpoint 12 passed the same day.
- **"Two devices disagreeing" in Needs attention** (round 1's sync lines): the merge
  settles every conflict (the latest change wins) but doesn't yet say when one a person
  would notice happened, such as a title renamed differently on two devices. Proposed:
  the merge records such conflicts, and Needs attention offers both versions.
  Prototyped in round 8 and approved November 20; built as R16 (docs/r16-plan.md).
- **Firefox's browser test run** (November 21): 80 of the app's browser tests pass in
  Playwright's Firefox, 5 are skipped by name for the test setup (audio, a made-up paste,
  offline page loads, the library's stall below), and a few page loads hang now and then
  under the tests' routing, a different few each run. It runs weekly (firefox.yml) and is
  read for real Firefox problems; it isn't a check on every change until those loads are
  steady.
- **A late "access has expired" after Remove Seymour's folder** (found November 21, with
  automatic backups): when a cloud's sign-in ends and is reconnected moments before the
  folder is removed, a cloud call started before the reconnect can still report the old
  sign-in as ended, and Needs attention shows it after the disconnect. Seen in about one
  test run in three with automatic backups on, never with them off; the sign-in test keeps
  them off. To look into: closing sync problems whatever finishes after a disconnect.
  Fixed November 21: a sync run that comes back after its connection ended (Stop syncing,
  Remove Seymour's folder, or connecting afresh) reports nothing (workers/library-ops.js,
  syncOnce; sync/late.test.js).
- **An open that never answers** (found November 21, running the browser tests in
  Firefox): when SQLite's code doesn't arrive, Firefox leaves the library's start waiting
  instead of failing, so the notice that Seymour can't keep a library never shows and
  screens stay blank. Proposed: a watchdog that says the library is slow to open after
  20 seconds, with Reload, without stopping a slow first open on an old phone. Built
  November 21 (core/library-tab.js, SLOW_OPEN).
- **A flaky browser test:** "Add for Events" (a calendar file adding 2 events) timed out
  once on main after #242 and passed on the rerun and on every run before. To look into
  with the device matrix (step 6).
  "A source's page" did the same once on November 20 (R16's branch: the folded post
  didn't show within 30 seconds after Show all its posts), passing on the rerun of the
  same commit and in every local run.
- **The first download is growing with the catalog** (R15 step 5): 233.5 KB of the 250 KB
  budget, up 4 KB with the Switching from… guides and Take it all out's words, which are
  in the one English catalog every screen loads. Proposed: long help text (the guides,
  the README's words) in a catalog part of its own, loaded with the screen that shows it.
  Done November 20: four parts (settings, imports, takeout, the Switching from… guides,
  app/words.js), and the screen a cloud sign-in returns to loaded when it's opened,
  bring the first download to 222.7 KB.
  Back up to 236.2 KB by November 21 with rounds 9 to 12. Then the page stopped loading
  every query's SQL: it needs only which tables each one reads, to know when to run it
  again, and the SQL runs in the library's worker. vite.config.js now gives the page those
  table lists alone (virtual:query-tables), which brought the first download to 215.6 KB.

- **A polish pass with a realistic library** (November 21): every section at a computer's
  and a phone's width with a library of real-looking sources and items. Fixed then: a
  picture that doesn't arrive (offline, or gone from its site) showed the browser's
  broken-picture mark, now an empty space; on a phone the quick task box wrapped its +
  onto a line of its own, now the box takes the line and its buttons go under it; Today's
  picks said "new to you" on every row of a new library, now only reasons that set a
  source apart; a YouTube video opened offline showed the browser's error page inside the
  player, now a note that it plays when you're online, and the player comes back with the
  connection; an empty Journal said "Nothing written yet" twice.

- **A first sync that couldn't finish** (found November 23, Adam's first Google Drive
  sync): a device's first push gives every change it kept a new stamp and applies it
  again; an old put from when an item was an article landed on it as an episode, and the
  merge emptied the episode's audio, which can't be empty, so every sync stopped there.
  Sync settings said only that Google Drive couldn't be reached. Fixed: a put that leaves
  out a detail column that can't be empty leaves it as it is (sync/merge.js, write); a
  sync stopped by the library on the device says so ('local'), and Sync settings show what
  the cloud or the library said, under the error.

## Waiting on Adam

- Google Play: a developer account for Seymour if there isn't one yet (a one-time fee),
  and the store listing approved before the closed test can open.
- An iPhone to borrow for step 6.
