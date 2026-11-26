# Articles

Every post from the sites you follow: blogs, news sites and newsletters (Features group
6). One table, unread by default, newest first; the panel count is unread. Built in
slice R3, the first section on the new frame, so it also lands the shared reader (0.14).

## Table

Columns (default in bold): **Title, Source, Published, Read time**, Author, Category,
Tags, Favorite, Read state, Fetched, Updated, Word count, Has images, Comments, Kind
(post, newsletter issue, liveblog, paywalled); row badges for newsletters, liveblogs and
paywalls (6.1). Views: Table, Rows, Cards, Reader (list left, article right), Magazine,
Digest (6.1.1). Filters beyond the toolbar: read time bands, author, has images, kind,
updated since read (6.1.2). Follow an author across sources as a view (6.1.3).

## Pages

- **The reader** (6.2): full text fetched when the feed gives a summary, with Show
  original and a per-source full text or summary choice; progress kept and shown,
  archive at 80 percent optional; next and previous by key and swipe; a table of contents
  in the margin; highlights and notes as Moments with Save as a note and Copy as quote;
  related earlier articles from your own library only; Share, Add Task, Favorite, file,
  tag, open on the site, print-friendly, Comments, Listen; export as PDF, Markdown or
  text with highlights; reader keys j, k, o, s, h, m, f, t, v, l.
- **A source page** (6.5): latest posts, health, cadence, category, rename, mute,
  unfollow, refresh rate with a cadence hint, full text or summary, rules per source
  (mark read on arrival, skip by words, file under, make tasks); Also by them.

## Add

Follow a blog or newsletter: paste any address and pick among the feeds found; a
newsletter gets a Seymour address (through Kill the Newsletter; no mail server of
Seymour's). Add one article from a link: the text is fetched, Also follow the site is
offered unchecked.

## Uses from the core

Items plus `ArticleDetails` (author, read time, word count, has images, kind, full text
state, comments link); the reader; the table pattern and Views; Favorite and Moments;
muted words (fold to one line, 6.4.1); Also in for duplicates (6.4); the relay's fetch
route for full text; the reading budget through I have N minutes (6.3). Settings →
Sections → Articles: full text default, Older than rule, Mark read on scroll, Count as
read when…; reading stats (6.4.2).

## Checks

- A summary-only feed (NPR) opens as the whole article with Show original toggling back;
  a site that blocks the fetch shows the summary and Open on the site, never an error
  (6.2).
- Progress survives a reload and appears on another device; archive at 80 percent is off
  until turned on (6.2.1).
- The Digest view marks items read as you scroll past them, and only there, and ends with
  That's everything once the whole list is there (6.1.1).
- Two sources carrying the same story show one row with "also in" (6.4).
- A muted word folds the row to one line with the word named; it never hides the row
  (6.4.1).
- An Older than rule hides old unsaved articles from the default view and never a
  favorite (6.4).
- Newsletters issue a Seymour address, and issues arrive with the newsletter badge (6.5).
- Every right-click item in 6.6 does what it says, with undo where it changes state.
- Reading stats count time, sources most and least read, how many days this month you read
  (never a streak), and sources never opened with one-tap unfollow (6.4.2).

## Decided here

- Articles is the first section built because it needs the least from outside and lands
  the reader every other section reuses.
- Read later is the Favorites filter; there is no separate list.
