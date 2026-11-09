# The core flows

The things everyone does in Seymour, step by step, as decided on the New direction tab
([decision 11](decisions/0011-new-direction.md)): first launch, following a source,
adding one item, reading, listening and watching, keeping things, making tasks from what
you follow, organizing, searching, fixing what's broken, working offline and connecting
cloud storage. Each says where it starts, what you see at each step, what can go wrong
and what Seymour says then, and the checks its slice must pass. The screens are in
[screens.md](screens.md); numbers in brackets are Features rows.

Three of the Requirements tab's rules shape every flow: nothing you saved disappears on
its own; nothing is recommended from outside; everything destructive has undo.

## First launch: Bring your stuff (12.20)

Starts the first time Seymour opens, and again from Settings → General.

1. A sheet of plain cards, each saying what it brings and where it lands: a reader's OPML
   (sources into their sections), YouTube Takeout (channels into Videos; watch history
   marks videos watched), a podcast app's OPML, a calendar link, Mastodon or Bluesky
   follows, a task-app export, a bookmarks service export (favorites under Added by you),
   a browser bookmarks file, or Start empty.
2. Pick any number; each import shows its count as it lands and files sources under the
   categories the file names, or Unfiled.
3. The accessibility switches that the device's own settings ask for are on already
   (0.16.2); cloud storage can be connected here or later (0.2).
4. A summary of what came in, then Home. No preloaded data; an empty Home says what to
   do next.

Can go wrong: a file Seymour can't read ("This isn't an OPML file; it looks like …");
a Takeout archive without the subscriptions file (names the file to look for). Checks:
every card imports a real export of its kind; Start empty reaches Home in one tap; the
sheet is rerunnable without duplicating sources.

## Following a source (0.4, 0.7)

Starts from the Add in any header, a section's own Add, the Sources tab, a search
result, or the share sheet.

1. Paste a link, a handle or a name. Seymour works out what it is (a site, a feed, a
   YouTube handle, a podcast's name, a calendar link, a forum address, a social handle)
   and opens that section's sheet prefilled (0.4.2).
2. The sheet shows what it found before you confirm: the feeds a site publishes, a
   channel's upload rate and latest videos, a show's artwork and frequency, a forum's
   platform and boards, an account's profile and posting rate. Each section's own
   choices sit here (past episodes or only new; Shorts and lives; boosts and replies;
   all boards or some).
3. Follow. The source appears in the Sources tab under its section, its items arrive
   unread, and a notice says how many, with Open.
4. Default rules apply from Settings → Sections (category, refresh rate) and can be
   changed on the source page.

Can go wrong: no feed found ("Seymour can't follow this one", with the reason: no feed,
a closed platform, Reddit); already followed (says so, with Open); a network that needs
your own key or login (the More ways list, with the cost stated for X). Checks: the
same pasted address lands in the same section every time; every Add sheet lists what
works and what doesn't; nothing is marked read on arrival.

## Adding one item from a link (0.7.1, 0.7.2)

1. From the same sheet, choose the section's second card: add one article, event, thread,
   post, episode or video from a link.
2. Seymour fetches what it can (the article's text, the event's details, the thread and
   its replies, the episode's audio) and offers to follow the source too, unchecked.
3. The item carries an Added badge and sits under its source, or under Added by you when
   none is named. A thread keeps tracking new replies without following the forum.

Checks: an added item behaves like any other row (favorite, task, tags); Also follow the
source never defaults on.

## Reading an article (6.2, 0.14)

1. Open a row from the Articles table, Home or Search; the reader opens beside the list
   on desktop and takes the screen on a phone.
2. The full article is fetched when the feed gave a summary, with Show original; reading
   progress is kept; a table of contents sits in the margin for long articles.
3. Highlight, Note, Copy quote, Search Seymour and Add Task from any selection; Listen
   sends it to Up next read aloud.
4. Count as read when… follows the Articles default (opened in the reader) or your
   setting; next and previous by key and swipe; related earlier articles from your own
   library at the end.

Checks: a paywalled or blocked site shows the summary with Open on the site, never an
error; progress survives a reload and syncs; the reader keys work with the panel closed.

## Listening and watching (0.8, 10.2, 11.3)

1. Play from any row, Continue or Up next; the player bar appears at the foot of every
   screen, above the phone's bottom bar.
2. Playback carries on across screens and with Seymour closed; the lock screen and
   headphones control it; the position is saved at least every five seconds.
3. The full player: chapters, a synced transcript where the platform publishes one,
   speed, skip silence, sleep timer, bookmark a moment, Add Task from this moment, share
   with a timestamp. A video plays in its platform's embedded player and follows that
   platform's rules; picture-in-picture where allowed.
4. Count as finished when… marks played at 95% and watched at 90% by default; autoplay
   moves down Up next whatever the medium.

Can go wrong: a platform block (region, age, embedding) is explained with Open on the
platform; a download refused for space says how to free some. Checks: one queue holds an
episode, a video and a read-aloud article in order; a position set on one device is
offered on the next, asked, not silent (0.2.5).

## Keeping things: Favorite and Done (0.9, 3)

1. Favorite from any row (the heart column), reader or player, the right-click menu, the
   s key, dragging onto Saved, or the share sheet. Unfavorite has undo.
2. The favorite is kept offline within its section's rules (0.3.1) and is never
   auto-archived, hidden by an Older-than rule, or deleted when its source goes.
3. Saved shows it on its section's tile, in Recent favorites, and under any tag or
   category it carries; the section's table shows it under the Favorites filter.
4. Mark it Done when finished (offered once when you reach the end, per section
   setting); Done favorites leave the default filter but stay favorites.

Checks: a tag gathers favorites across sections on one Saved tile; storage shows what
favorites take; unfollowing a source leaves its favorites in place.

## Making a task from what you follow (5.2)

1. Add Task on any post, from the row menu, the reader, the player or a selection. The
   task is prefilled by kind: Read (with the estimate from its length), Watch, Listen,
   Read the thread, Look at, Prepare for (due the day before an event).
2. Edit the chips (due, priority, project, tags, estimate) or type plain words; Enter
   saves.
3. The task keeps its link back; the post shows the task's status with Add another; the
   link stays live when the post updates or moves.
4. Finishing Read offers to mark the article read or favorite it.

Checks: a task from a transcript line or chapter keeps the quote and timestamp; a task
from an event moves when the event moves; quick add parses every chip in the example on
the New direction tab.

## Organizing (0.5)

1. File under from a row, the reader, a source page or by dragging onto a category in the
   panel; a source's category is inherited by its items and changeable per item.
2. Tags from the same menus; tags are shared with Tasks and gather favorites on Saved.
3. The Taxonomy tab shows categories, subcategories and the sections that have items
   filed there; drag to re-nest; renames, moves and deletes say how many items are
   affected and default to the least destructive choice.
4. Muted words (0.12) are one list with scope and expiry; matching items fold to one line
   rather than vanish.

Checks: one tree serves the panel and File under; a category chosen in the panel opens a
cross-section table with a section filter; no third level can be made.

## Searching (2)

1. Type in any header's box or press /; results appear as you type, grouped: In your
   library by section, your things as chips, things you could add, Add Task from the
   words.
2. Operators and dates in words narrow it; a table's own search stays in the table with
   Search everything beneath it.
3. Enter opens the first result; results are table rows, so drag and right-click work;
   save a search as a view, which is also Open as a table.

Checks: 300 ms at 50,000 items including transcripts and notes; a followed feed in the
"could add" group says so instead of offering Follow.

## Fixing what's broken (12.18, 0.4.6)

1. Needs attention lists one line per problem with Look or Fix: a feed that can't be
   read, a moved feed, a paused service, an expired connection, a quota reached, sync
   stuck, two devices disagreeing, storage nearly full, a quiet show or channel. Home's
   widget and the status line read from it.
2. Fix opens the flow for that problem: alternatives found on the site, mark as moved,
   pause, unfollow; Reconnect; free space; pick which device's change wins.
3. Snooze a week, or let it resolve itself when the thing works again; Resolved history
   keeps what happened.

Checks: a problem is one line however often it recurs; every line has an action that goes
to the right place; nothing here is a red badge.

## Offline (0.1.1, 0.3)

1. With no connection, every section opens to what is on the device: favorites in full,
   downloaded episodes and videos where allowed, the latest text; an offline marker shows
   on Home.
2. Favorite, Done, read states, tasks and notes made offline queue on the device and sync
   when the connection returns; the latest change wins, with a Needs attention note when
   two devices disagree.
3. Downloads check space first; low space pauses downloads, keeps favorites and warns.

Checks: 100 changes made offline all arrive after reconnecting; the installed app opens
with the network off.

## Connecting cloud storage (0.2, 13)

1. Settings → Sync and devices, or the card in Bring your stuff: pick Google Drive,
   Dropbox, OneDrive, Box, or a folder your own app keeps in sync; sign in; Seymour asks
   for the narrowest permission the provider offers and says what it is.
2. Optionally set a passphrase; Seymour says plainly that a lost passphrase means a lost
   cloud copy.
3. Choose what syncs (favorites, states, positions, Up next, tasks, taxonomy, settings;
   layouts per device with Copy to my other devices) and when (cellular rules).
4. A second device connected to the same place opens the whole library within seconds
   from the snapshot, then stays in step within a minute.

Can go wrong: a provider that refuses the sign-in (the relay's message names the
provider); two devices disagreeing (latest wins, noted). Checks: the two-device test per
connector; Disconnect offers to keep or clear this device's copy; Disconnect the cloud
and remove Seymour's folder there works from Privacy.

## Accessibility through each flow (0.16.2)

Every step above works by keyboard alone and with VoiceOver, TalkBack and NVDA; every
control has a visible label or an accessible name and a tooltip; focus is visible when
the setting says so; reduced motion stops animations and hover previews; the reader,
the app and transcripts have separate text sizes; large controls, high contrast and
screen-reader hints are switches; the player's keys are announced in the ? sheet. axe-core
runs on every build and a manual pass on each release.

## Decided here

- First launch is importing, never configuring: Bring your stuff asks only what to bring.
- Following and adding are the same sheet with two choices, in each section's own words;
  the global Add only routes.
- The reader, the player and the task form are shared across sections; a section adds its
  own kind-specific blocks and never a second reader, player or form.
- Problems are lines with actions in Needs attention, not entries in a log.
- Sync is through the person's own cloud; there is no Seymour account anywhere in these
  flows.
