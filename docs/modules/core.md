# The core

What every section shares (Features group 0, 78 v1 rows): the library and its data
shape, sync through the person's own cloud, offline and storage, following and fetching,
the taxonomy, the table pattern and Views, Add, one player and one Up next, favorites and
Moments, People, Also in and Also by them, muted words, Occasions, the reader, keyboard,
appearance and accessibility, language, security. Built in slices R1 (data) and R2 (the
frame) on the engine the first build proved; the sections plug into it and never into
each other.

## What it provides to the sections

| Service | What a section gets |
| --- | --- |
| Items and a detail table | One row per item in `Posts` (id, section, kind, source, title, when, state, favorite, done, category, tags) and the section's own columns in its detail table; running totals for the panel's counts |
| The table pattern | Columns, sort, filters, search, Views, bulk actions, drag targets, the right-click menu, the empty state with the section's Add |
| The reader | The shared reading view with typography, images, links, Listen, Translate and the selection bar; a section adds blocks, never a second reader |
| The player and Up next | One queue and one bar; a section's queue view is a slice of it; Count as finished when… with the section's default |
| Add | The global Add's detection and routing; the one-sheet pattern with two cards; Added badges and Added by you |
| Favorites and Moments | The heart column, the Favorites filter, Done, the offline rule per section; highlights, bookmarks and notes as one record |
| People, Also in, Also by them, Occasions, muted words | Cross-section records and rules a section reads and writes through the core, never on its own |
| Settings | A card inside Settings → Sections, overrides per section and per source, the Connections list, the privacy-policy test |

## Checks

Each line is something a test or a person can see pass or fail; the row numbers it proves
are in brackets. `npm test` checks that every group 0 row appears here.

### 0.1 Library (R1)

- Everything opens, reads, plays and searches with the network off; the installed app
  opens from the home screen offline (0.1, 0.1.1).
- Unfollow, delete, complete, a bulk edit and Empty Trash each show a toast with Undo
  for the set duration, and Undo restores exactly what was changed (0.1.2).
- One Trash holds items, sources, tasks and taxonomy entries across every section, with
  Restore, Empty and auto-empty after 30 days (0.1.3, and 12.19 in settings.md).
- OPML and a full backup export and restore from Settings → Import and export (0.1.4).

### 0.2 Sync (R1)

- No account exists anywhere; sync is only through a connected cloud folder (0.2).
- Each of favorites, read and played states, positions, Up next, tasks, taxonomy,
  settings and layouts is a switch, and turning one off stops that kind of change from
  leaving the device (0.2.1).
- Two devices changing the same thing end identical, latest wins, and Needs attention
  shows one line about it (0.2.2).
- Cellular rules (on, Wi-Fi only, favorites and tasks only), device-only mode and the
  passphrase each do what they say in a two-device test (0.2.3).
- The device list names each device, removes one, shows last sync, and Copy to my other
  devices carries per-device settings and layouts (0.2.4).
- A position partway through an episode or video is offered on the next device, asked,
  not applied silently (0.2.5).

### 0.3 Offline and storage (R1, R2)

- Favoriting keeps an article's text and images, a thread as read so far, a post and its
  media, an event with its address, audio where downloads are allowed, and a video only
  where its platform allows; the storage screen shows what favorites take (0.3, 0.3.1).
- Per-source download rules (newest N, Wi-Fi only, delete when finished, favorites kept)
  and the Downloaded filter work for shows and channels (0.3.2).
- Below the threshold downloads pause, favorites stay, a warning shows, and favorites
  sync first (0.3.3).
- Every quality target on the Requirements tab passes on the Pixel 3a (0.3.4).

### 0.4 Following and fetching (R1, R2)

- Pasting a site, a feed, a YouTube handle, a podcast's name, a calendar link, a forum
  address and a social handle each opens the right section's sheet prefilled, with what
  was found shown before confirming (0.4, 0.4.2).
- RSS, Atom, JSON Feed, podcast and private feeds, iCal and webcal, the video platforms'
  feeds, forum board and thread feeds, and the social networks' feeds all parse (0.4.1).
- The refresh schedule, its cellular and quiet-hours rules, and a per-source rate with a
  cadence hint are honored, visible in Following's last-checked column (0.4.3).
- Feeds go through the relay with no cookies, referrer or network address, and the relay
  address can be changed under Advanced (0.4.4).
- Following a source with "everything" fetches its back catalog through archive links,
  page addresses and sitemaps; "only new" and "the latest N" fetch exactly that (0.4.5).
- A moved feed is followed and reported once; health shows fine, slow, broken, paused,
  quiet or moved; the Fix flow offers alternatives found on the site (0.4.6).
- Per-source rules (mark read on arrival, skip by words, file under, make a task from
  each new post) run on the next refresh (0.4.7).
- A service paused by the relay's switch stops being called and shows one Needs
  attention line, with no app update (0.4.8).

### 0.5 Taxonomy (R1, R2)

- One tree serves the Taxonomy tab and File under; a source dragged onto a category is
  filed, and its items inherit it unless changed per item (0.5, 0.5.1).
- A tag made on a task appears on posts and vice versa; hashtags sit in their own column
  and filter (0.5.2).
- Choosing a category or tag opens a cross-section table with a section filter at the top
  (0.5.3).
- Collapse, expand, filter and drag to re-nest work in the panel; no third level can be
  created (0.5.4).

### 0.6 Tables and views (R2)

- Every column sorts, filters, hides and drags, and each section opens with its default
  set (0.6, 0.6.1).
- Articles, Forums, Social, Podcasts and Videos open unread; Events upcoming; Tasks not
  completed; Projects open (0.6.2).
- A saved search, smart list, author, series or collection appears in the Views menu
  with its count, opens as a table, and can be added as a Home widget (0.6.3).
- The right-click and long-press menu opens on every section, category, tag, source,
  row and column header with the standard actions plus the section's own (0.6.4).
- Rows drag onto categories, tags, Saved and Tasks; sources onto categories; columns to
  reorder; panel entries into your order with Back to A to Z (0.6.5).
- Selecting many rows and acting once works with undo (0.6.6). Built in round 15 for the
  five content sections' lists, with each row's menu (docs/r22-plan.md).
- An empty table shows the section's Add and a line on what the section is for (0.6.7).
- Whenever there's something unread (never by a count), a content section offers Clear the
  pile: one at a time, read, keep for
  later, skip, open, undo or mark the rest read, by button, key or swipe (0.6.8). Podcasts
  and Videos offer it as Sort the new ones whenever there's something new, with Up next
  (Q) as well; what's in Up next is out of the pile, and it ends All caught up (the module
  research, Feed: media top idea 2, as Castro's and Unwatched's inbox).

### 0.7 Add (R2)

- The header's Add routes a pasted link, handle or name to its section's sheet; a
  section's own Add opens its sheet directly (0.7).
- Every sheet has two cards in the section's words, follow a source and add one item; adding
  one is from a link, or typed in yourself where that makes sense (an event). There's no
  module for bookmarks or things added by hand: adding is part of each section (0.7.1).
- Added items carry the badge and sit under their source or Added by you; the link path
  offers Also follow, unchecked (0.7.2).
- The phone's share sheet favorites the item, places it, and offers a tag (0.7.3).

### 0.8 One player, one Up next (R4)

- An episode, a video and a read-aloud article sit in one Up next in order; Podcasts'
  and Videos' queue views show their slices (0.8).
- The bar sits at the foot of every screen, above the phone's bottom bar, with play,
  skips, speed, chapter, progress and Up next (0.8.1).
- Play all, add to top or bottom, drag to reorder, total time, per-source auto-queue and
  Continue first work; autoplay moves down the list across media (0.8.2).
- I have N minutes assembles a mix across sections that fits the time, and each section's
  Fits in is its slice (0.8.3).
- Continue shows whatever is partway with time left, on Home and in each section (0.8.4).
- Count as finished when… exists once per section with the New direction's default and
  the same wording everywhere (0.8.5).
- Playback carries on across screens and with the app closed; the lock screen and
  headphones control it (0.8.6).

### 0.9 Favorites and Moments (R1, R9)

- Favorite works from the heart column, the reader, the player, the right-click menu, the
  s key, a drag onto Saved and the share sheet, with undo (0.9, 0.9.1).
- An Older-than rule, an archive rule and unfollowing never remove a favorite (0.9.2).
- Done leaves the default Favorites filter and keeps the favorite; Show done brings it
  back (0.9.3).
- A highlight, a timestamped bookmark, an item note, an event note and an account note
  are one record with one Notes view, one search index and one Markdown export; a task
  links to any of them (0.9.4).

### 0.10 to 0.13 Cross-section records (R1 and the section slices)

- A person record links a byline, a forum handle, social accounts, podcast appearances
  and a channel with one Follow; People lists under Sources; their work surfaces in
  every section (0.10). Add a person yourself in People (a name, and a note): Seymour
  then asks when their name turns up, as it does for anyone you have. A person's page has
  their dates and keeping in touch: a birthday, an anniversary or another date is an
  all-day event repeating every year (in Events, Coming up and Countdown, its page linking
  back to them), tied to them by its ExternalID, "person:<their key>:…"; a date given with
  the year they were born starts this year, since a repeat is worked out for twenty years
  from its first date (core/yearly.js). Reach out every two weeks, month, three or six
  months, or year is a repeating task counted from when it's done, carrying a link to
  their page (marked with their key) that each repeat keeps; their page shows when it's
  next and when you last did; Not set drops it. The module research, Contacts top idea 4.
- The same item from two sources, or cross-posted, shows once with "also in" in every
  section; every source page has an Also by them block with Also follow (0.11, 0.11.1,
  0.11.2).
- A muted word has a scope and an optional expiry, and matching items fold to one line in
  every section (0.12). As you type one, Settings says how many of your latest 300 items it
  would hide, with up to three of their titles, matching as the lists do (title, author,
  first lines; whole words unless you untick it), so a word that catches too much is seen
  before it's added (the module research, Feed Manager quick wins).
- A date in a post, a premiere or stream, a podcast schedule and an anniversary of a
  favorite can each become an event, switched in Events (0.13).

### 0.14 Reader (R3)

- Typography and reader theme settings apply at once and separately from the app's
  (0.14, 0.14.1).
- Pictures load always, not on mobile data, or when tapped (Settings, Reading, per
  device); a description that says something shows as a caption; any picture opens whole,
  with zoom and the item's other pictures a swipe away (0.14.2; round 14, November 23).
- Links open in Seymour's preview, the reader or the browser per the setting and the
  per-domain list (0.14.3).
- Listen reads any text aloud in the player bar; Listen later queues it (0.14.4).
- Translate uses the device's translation and sends nothing to Seymour's servers (0.14.5).
- The selection bar offers Highlight, Note, Copy quote, Search Seymour and Add Task on a
  phone (0.14.6).

### 0.15 Keyboard (R2)

- 1 to 9, g then a letter, /, j and k, Enter, r, s and x work on every table and the
  panel; ? shows the current screen's keys first (0.15, 0.15.1).
- The video player keeps j, k and l as YouTube uses them, plus space, arrows, f, t, p and
  c (0.15.2).
- Any single key of the frame, the lists and the reader changes in Settings, Keyboard; one
  already used where it works, or kept for something else, is refused; the ? sheet follows
  (0.15.3).

### 0.16 Appearance and accessibility (R2)

- Light, dark and system themes, the accent, density, base text size and animations
  apply at once and per device (0.16, 0.16.1).
- axe-core passes WCAG 2.2 AA on every build; reduced motion, high contrast, large
  controls, labels on icons, the focus ring, tap target size, long-press duration,
  screen-reader hints and the three text sizes each do what they say (0.16.2).

### 0.17 Language (R2)

- The spelling test passes on every string; date, time and number formats follow the
  device or the chosen format (0.17).

### 0.18 Security and privacy (R1)

- Every item is sanitized before display behind the strict Content Security Policy and
  Trusted Types; the hostile-items test passes (0.18).
- Tracking parameters and pixels are stripped and counted (0.18.1).
- Counts off per section: Hide this count, in a section's menu in the panel, turns that
  section's gray numbers off beside it, its categories and its sources, and leaves it out
  of the icon's count; it follows you to your other devices (panel.quietCounts), and Show
  this count brings them back. So a section you dip into never reads as a debt (the module
  research, Podcasts and Videos quick wins).
- What leaves your device lists every outside call, and the requests log records the last
  100 when on (0.18.2).
- Your own keys and private feed tokens are stored encrypted and shown masked (0.18.3).

### 0.19 Privacy options (November 24)

- Lock Seymour: a passcode set in Settings, Privacy (this device's alone, only a hash of
  it kept) is asked for when Seymour opens and after it's been away for the time chosen;
  the app behind the lock screen can't be reached and the tab's title says only Seymour;
  wrong tries in a row make it wait; Lock now; notifications say only that something's
  new while a passcode is set (0.19).
- Private categories, chosen in Settings, Privacy and synced: what's filed in one, or in a
  category under it, is kept off Home's widgets, blurred in the lists until you point at
  it or move to it, its notifications say only that something's new, and calendar feeds
  show its events only as Busy (0.19).
- Pause history, on this device: what you open isn't marked read, played, watched or seen
  by itself, and where you stop isn't kept; every screen says it's paused, with Resume
  (0.19).

### 0.20 A pop-out player (November 24)

- Where the browser has Document Picture-in-Picture, Pop out opens what's playing in its
  own small window in Seymour's look; its controls are the player's, a second press brings
  it forward, and closing it changes nothing; without it there's no button (0.20).

### 0.21 Category suggestions (November 24)

- A source not filed yet is offered the category its words share most with the sources
  filed there, learned on the device; nothing is offered without a clear winner, and one
  press files it (0.21).

## Decided here

- The core owns every cross-section record (People, Moments, Occasions, Also in, muted
  words, Up next, favorites); a section reads and writes them through the core's
  services and never keeps its own copy.
- Group 0 rows are built in R1 (data) and R2 (frame) except the reader (R3) and the
  player (R4), which land with the first sections that need them; a check above says
  which.
