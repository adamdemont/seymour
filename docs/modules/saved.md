# Saved

The front door to your favorites, not a table (Features group 3). Tiles, one per
section, open that section's own table filtered to Favorites with that table's columns
and views. Favorite is the one verb everywhere (0.9); Saved means kept offline within
each section's rules (0.3.1). Built in slice R9.

## The screen (3.1)

Top to bottom: a header with the total, how many are Done and storage used; section
tiles with count, newest favorite and unread among favorites; Recent favorites (the last
ten, with section badges); By tag and By category tiles (3.4); Notes, the latest few
with Open all (3.5); a Dusty view, off by default: favorites untouched for 90 days with
Done or Unfavorite in one tap (3.1.2). The panel count is favorites not Done; a setting
switches to all (3.1.1).

## Favorites per section (3.2) and Done (3.3)

Each table has a Favorite column and a Favorites filter; Articles' reading list is its
Favorites filter. Done leaves the default filter and keeps the favorite; Show done, a Done
column and a Done on date; finishing something offers Done once, per section setting.

## By tag and By category (3.4)

No Collections: a hand-picked set across sections is a tag on favorites, since tags are
shared with Tasks. Tag tiles show count and section mix and open that tag's favorites
across sections (3.4.1). Tags gain, lightly: an optional note and date on the tag's page,
drag order within a tag's favorites, Share and Export a tag's favorites as a unit, an
optional clear-30-days-after-Done rule per tag (3.4.2). Category tiles (3.4.3).

## Notes (3.5)

Every Moment in one table: the note or quote, what it is on, section, kind, when, tags.
Tap jumps to the moment; Search covers them; Add Task and Write about this from any note;
Copy quote; a Why I saved it note on any favorite (3.5.1). Export all or a selection as Markdown with links
back (3.5.2).

**Look again (3.5.3).** A few of your older highlights and notes, one at a time: 5 a day
by default (3, 10 or 15, or Off, in Settings → Sections). Older means made before today,
so what you mark this evening comes back from tomorrow; bookmarks with only a time and
anything on a trashed item or in a private category stay out. The few are shuffled by the
day on this device, so they're the same all day and different tomorrow. Next and Back
(→ and ←, or N and P), Go to it (the paragraph or the time), Add Task and Write about
this. It ends with "That's all for today", never a count of what's left, and keeps
nothing about you: no streak, no missed days, no reminders, nothing in the panel. It opens
from Notes and from Home's Notes widget, which shows the first of the day's few as From
your notes when it isn't one of the latest. Research: highlights are rarely revisited,
and review backlogs make people quit (the Seymour Module Research doc, Knowledge Manager).

**Remember this (3.5.4).** Any of Look again's few can be remembered (`MomentCards`). It
comes back the next day as a question, its own note as the hint; Show it, then Forgot,
Hard, Got it or Easy, each saying when it's back: Forgot tomorrow (its gap starts over),
Hard a little longer, Got it about two and a half times, Easy four times; a first Got it
is three days and a first Easy a week; never past a year (core/recall.js, plain spacing on
this device's days rather than a fitted model). Those due come first, at most 10 a day
(5, 20 or 40 in Settings → Sections), longest waiting first; the rest wait without being
counted. Stop remembering this, with Undo. Keys: Space shows it, 1 to 4 answer.
Later: Less often and Not useful for a moment, which need a record of their own.

## Import and export (3.6)

Import a browser bookmarks file or a Pocket, Instapaper, Raindrop or Omnivore export,
each link a favorite under Added by you with the section guessed; export favorites, a
section's or a tag's as an HTML bookmarks file, Markdown, CSV or JSON; print a tag's
favorites.

## Menus and drag (3.8)

Section tile: Open, Mark all done, Export. Tag tile: Open, Rename, Color, Set a date,
Add a note, Share, Export. Any row anywhere: Favorite or Unfavorite, Done, Tag…, Add a
note. Drag rows onto tag tiles and onto Saved in the panel.

## Uses from the core

Favorites, Done and the offline rule on Items; Moments; tags; running totals per section
and tag; the share sheet (0.7.3). Settings → Sections → Saved (3.9): Keep offline rules
per section, show Done by default, offer Done when finished, what the badge counts, the
share-sheet default.

## Checks

- A favorite from every section shows on its tile, in Recent favorites and under its
  tags, and opens that section's table at the Favorites filter with that table's columns
  (3.1, 3.2).
- Done hides a favorite from the default filter and Show done brings it back; the Done on
  date is kept (3.3).
- A tag on an article, an event and a task gathers them on one tile with the section mix
  shown (3.4.1).
- The clear-30-days-after-Done rule removes the tag, never the favorite (3.4.2).
- Each import format lands its links under Added by you with a guessed section; each
  export format opens in the app it's for (3.6).
- The Dusty view lists only favorites untouched for 90 days and stays off by default
  (3.1.2).
- The panel count switches between favorites not Done and all (3.1.1).
