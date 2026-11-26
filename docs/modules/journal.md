# Journal

Entries you write, dated by the day they're about, linked to anything you've captured so
each shows in the Context of what it's about (Features group 14, 7 v1 rows). Added on
November 14, 2026, as the thirteenth section, after Projects and Tasks. Its data is in
schema version 2 ([data-model.md](../data-model.md), "Journal"); its screens are built
after Adam approves its prototype (round 4).

## An entry (14.1)

- An optional title; the text with formatting (Markdown, edited as you'd write it).
- The day it's about: today unless you pick another, stored as the day you chose, so
  traveling never moves it to another date.
- Draft or Final (new entries start as the Journal setting says).
- A category and tags from the shared taxonomy.
- **Links (14.1.1).** Type to link inline, or use Link: an article, an event, a thread, a
  post, an episode, a video, a person, a task, a project or a source. A linked entry shows
  in that item's Context panel under Yours, newest day first.
- **Write about this (14.1.2).** On any item (the reader, the player, an event's page, the
  right-click menu), and on any note in Notes and Look again, it starts a draft for today,
  linked to the item and opening with the words you highlighted (or the note) as a quote.
- **From your day (14.1.3).** Under the links, what you did on the entry's day, each with
  Link and together with Link all: what you read, heard or watched with some progress
  made (marking a list read in one go isn't reading it), favorites and notes made that
  day, events you're going to, and tasks done. It's read from your library on the device;
  private categories stay out, and what you opened while history was paused left no trace.
- **Prompts on a blank entry (14.1.4).** While an entry is empty, a gentle question to
  start from ("What surprised you today?"), one of 32 that are part of Seymour, so nothing
  is fetched or sent. Each entry starts on its own; Another shows a different one; Use it
  puts the question at the top as a quote and the cursor on the line after. Nothing asks
  how much you did, and nothing assumes a good or a bad day. Off in Settings → Sections.
  Research: blank-page friction is the most-named reason people stop journaling (the
  Seymour Module Research doc, Journal and routines).

## Views (14.2)

Timeline by day (the default, newest first, each day a heading with its entries); Calendar
with a dot on each day you wrote; Table with Title, Day, Status, Category, Tags, Links,
Words. Filters: Draft or Final, tag, category, linked section, date range; a search box
inside the journal. **On this day (14.2.1)** at the top of the timeline: entries from the
same day in earlier years, each with how many years ago, then highlights and notes you
made on this day in earlier years (up to five, the nearest year first), each a tap back to
its paragraph or time. Made on this day means by the day here, not in UTC; a February 29
is looked for only in leap years; anything on a trashed item or in a private category
stays out. Home's On this day shows the same, and appears when either has something.
Research: Journal and Knowledge Manager quick wins in the Seymour Module Research doc.

## How's today? (14.5)

A check-in for the day, one tap: how it went, Rough, Low, Okay, Good or Great, and your
energy, Drained, Low, Okay, Good or Full, if you like. On a Journal day's page and on
Home's Today's entry (energy shows there once you've tapped a mood). Tap another to change
it, the same one to clear it. Rough gets a kind word back. The timeline shows the mood
beside each day's date; the calendar tints the day, in five calm colors, never red, and a
day with only a check-in opens too. Kept by the day in `DayCheckIns`, so a check-in from
two devices is one. A day without one stays blank: no streak, no reminder, no gaps counted.
Research: Health top idea 1 in the Seymour Module Research doc, which ranks a low-effort
check-in that tolerates gaps first, with a one-tap rough day.

## Everywhere else (14.3, 14.4)

- **Search** covers entries.
- **Home** gets an optional Today's entry widget (and On this day). Its box adds a line to
  today's latest entry, as a paragraph of its own at the end, or starts today's entry when
  there's none, without leaving Home; the toast offers Open (the module research, Journal
  quick wins).
- **No unread count** in the panel.
- **Export** all entries or a selection as Markdown with their links.
- **The Trash.** Entries go to the Trash and come back with their links.
- **Settings → Sections → Journal:** the status new entries start as, On this day on or
  off, From your day on or off, How's today? on or off, and whether the timeline opens at
  today or at the newest entry.

## Checks

- An entry made on the phone appears on the computer with its links, and an edit on each
  at once settles the same on both (14.1).
- Linking an entry to an event shows it in the event's Context under Yours; unlinking
  removes it there (14.1.1).
- Write about this from the reader with text highlighted opens a draft dated today, linked
  to the article, starting with the quote (14.1.2).
- An entry dated a year ago today shows in On this day with "1 year ago" (14.2.1), and so
  does a highlight made a year ago today, on Home even with no entry for the day.
- Searching a word from an entry finds it under Journal in Search's results (14.3).
