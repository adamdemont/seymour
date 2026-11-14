# R3: Articles, and the reader every section shares (plan)

Written November 14, 2026, while device checkpoint 1 was out. R3 builds the Articles section
from the approved prototype (round 1) and [modules/articles.md](modules/articles.md), on
schema version 2. All seven steps merged November 14 (#145 to #151); device checkpoint 2 passed.

## Steps

Each step is one pull request, built so the one before it is useful on its own.

1. **The Articles screen.** `/articles` shows every post from the sites you follow, unread
   first by default, newest first, as a table (Title, Source, Published, Read time) or rows
   with an excerpt. The toolbar has search inside Articles, Unread only, Favorites, and a
   source picker; a column header sorts. Mark all as read marks what the list shows and offers Undo. A
   row opens the reader at `/articles/item/:key`. The query is `articles.list`; sorting is
   from a fixed list, never the page's text.
2. **The reader.** The article's text through the sanitizer's `seymour-item` policy (the
   one place the app sets HTML), with its title, source, author, date and read time.
   Opening it marks it read; Favorite, Mark unread, Open on the site; next and previous by
   button, by j and k, and by swiping on a phone; o, s and m as in the prototype. Progress
   is kept in tenths of a percent as you scroll and shown in the list. When the feed gives
   only a summary, the whole article is fetched through the relay and extracted with
   Readability (the first build's way, rewritten for version 2), with Show original
   toggling back; a site that blocks it shows the summary and Open on the site, never an
   error. Show original is kept for the article and syncs; the source's own choice is
   read here and set on the source page (step 6); the Reading setting Whole articles is
   the default for everything else.
3. **Add, for Articles.** Articles' Add asks first: follow a blog or newsletter (R2's find
   and follow), or add one article from a link. For one article the page is fetched, the
   article extracted and stored as yours (`AddedBy` You, no source); you can change the
   title and author, file it, keep it as a favorite or mark it read, and Also follow its
   blog is offered, unticked, when the page names a feed. An article already in your
   library opens instead of being added twice, and a blog you then follow doesn't bring it
   in again. Anywhere in Add, a page with no feed offers Add this one article instead.

Device checkpoint 2 comes after step 3: the list, the reader and Add on the three devices.

4. **The other views.** Cards, Reader (list left, article right), Magazine and Digest, from
   the prototype; Digest marks read as you scroll past, and only Digest does.
5. **Columns and filters.** The column picker (every column in modules/articles.md), read
   time bands, author, kind and has images; Also in for the same story from two sources;
   muted words folding a row to one line (`db/v2/muted.js`); the Older than rule, which
   never hides a favorite.
6. **The source page.** `/articles/source/:key`: latest posts, health, cadence, category,
   rename, mute, unfollow, refresh rate, the full text choice, and the rules Mark read on
   arrival and words that fold its posts. Also by them waits for People, and Make a task
   from each new post waits for Tasks.
7. **Reading extras.** I have N minutes (the reading budget), Listen (the browser's own
   speech), highlights and notes as Moments, export as Markdown or text, reading stats,
   and the Reading setting Count an article as read (when opened, at the end, by hand).

## What it reuses

- `db/v2/store.js` for every write (markRead, favorite, progress, storeFetched), and
  `db/v2/from-feed.js`'s `articleFrom` for what a feed sends.
- `core/clean.js` and `security/sanitize.js`: items are cleaned when stored and again when
  shown.
- The relay's `/api/fetch` for pages, through the fetch worker (`app/checker.js`
  `fetchPage`).
- `db/v2/muted.js`, `db/v2/search.js` (`parseQuery`, `ftsQuery`) and `db/v2/context.js`
  for later steps.

## Decided here (Adam reviews later)

- The list loads 200 rows and Show more adds 200; a library of thousands stays quick.
- Search inside Articles uses the library's full-text index (titles, authors and text), the
  same one Search will use, rather than matching titles only.
- Mark all as read is undone from the note it leaves (`app/toast.jsx`, the frame's first
  Undo) rather than asking first.
- Table or rows is this device's choice; until you choose, a computer shows the table and a
  phone shows rows.
- A feed's text under 300 words is taken for a summary, and only then is the whole article
  fetched without being asked; Fetch the whole article is always there for the rest.
- The fetched article syncs (it's in the item's `fullText` part), so your other devices
  don't fetch it again.
- An article you add from a link starts as a favorite (Read later is the Favorites
  filter); untick it to keep it as an ordinary article. Tags come with the tag picker.
- The Reader view needs a wide screen: a phone doesn't offer it, and one set to it shows
  rows. The article showing beside the list counts as opened, so it's marked read.
- Digest counts an article read once its bottom has scrolled above the top of the screen.
- Columns are this device's choice, like the view. Read time bands are under 5 minutes, 5
  to 15, and over 15 at 230 words a minute; an article with no word count is in none.
- Also in folds the same page from two sources (the cleaned address's story hash) to the
  earliest copy, unless that one is read and a later one isn't. Opening it, or Mark all as
  read, reads every copy.
- Older than (Settings > Sections) leaves out old articles that aren't favorites, except in
  a search. Muted words are kept in Settings > Reading, whole words by default, for good,
  a week or a month.
- A source's name in the list opens its page (as in the prototype); the Source picker
  and the page's Show all its posts filter the list to it.
- Check it offers every 30 minutes, every hour (the usual), every 6 hours or once a day,
  with a hint from how often it has posted over eight weeks. Unfollow leaves Undo.
- Highlights are painted with the browser's Custom Highlight API, so the sanitized text is
  never changed; a browser without it still keeps and lists them.
- Listen reads paragraph by paragraph with the device's own voice; sending it to Up next
  waits for the player (Podcasts).
- I have N minutes picks unread articles shortest first until the time is used, from the
  list as filtered. Reading stats count the week from Monday, and time reading from the
  words of what you read.
- Opening an article marks it read at once, as the first build did; the Count as read when…
  setting comes with step 7's reading settings.
