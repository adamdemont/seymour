# Seymour's screens

Every screen in v1: where it sits, its address, what it holds, and how it changes on a
phone. The core flows through them are in [flows.md](flows.md); the parts they're built
from are in the design system ([decision 10](decisions/0010-design-system.md)). The
numbers in brackets are features on the Features tab, and every v1 feature has a home
below ([Where each feature lives](#where-each-feature-lives)).

## At a glance

- **One frame for everything:** the nav rail, a sidebar for the current tab, the main
  area, and on wide screens the reader beside the list.
- **Six tabs:** Dashboard, Items, Feeds, Entertainment, Organize and Logs. Settings, the
  Trash and Help are in the menu in the top corner.
- **Every screen has an address,** so it can be bookmarked, shared to, and reopened after
  a phone discards the tab ([architecture](architecture.md#the-screens)).
- **Three things float over any screen:** the Add dialog, the command palette, and the
  players. Notices rise from the bottom; banners sit across the top.
- **Phones get the same screens,** rearranged: the rail becomes a bottom bar, the sidebar
  a drawer, the reader and dialogs full screen.

## The frame

```
┌───────┬────────────────┬──────────────────────────────┬──────────────────────────────┐
│ Menu  │ Items          │ Search  Filters  Layout      │ Synced   Check now   + Add   │
├───────┼────────────────┼──────────────────────────────┼──────────────────────────────┤
│ Dash  │ Unread   1,204 │ ● Episode 214: Carnivorous…  │ Episode 214: Carnivorous     │
│ Items │ All items      │ ● Repotting a highland Ne…   │ plants of Borneo             │
│ Feeds │ Today          │ ● Release 0.20.0             │ The Plant Hour, 12 min ago   │
│ Ent.  │ Favorites   38 │ ○ What I learned moving m…   │ ▶ ━━━━━━○──────── 31:04      │
│ Org.  │ Saved       12 │ ○ Flood watch for the riv…   │ Category, tags, notes        │
│ Logs  │ Categories     │                              │ Transcript                   │
├───────┴────────────────┴──────────────────────────────┴──────────────────────────────┤
│ Moved The Verge to the Trash with its 310 items                             Undo   ✕ │
└──────────────────────────────────────────────────────────────────────────────────────┘
```

| Part | What it holds | On a phone |
| --- | --- | --- |
| **Menu button** (top corner) | Settings, Trash, Storage, Check for update, Help, About | The same, at the top left |
| **Nav rail** | Dashboard, Items, Feeds, Entertainment, Organize, Logs, as icons with their names on hover (0.8.2). Logs shows how many problems need attention | A bottom bar with names under the icons |
| **Sidebar** | The current tab's lists, with unread counts and category colors (0.8.3, 0.8.10) | A drawer from the left edge |
| **Toolbar** | Search, Filters, the layout and sort, Mark all read, Select; on the right the sync status, Check now and **Add** | Search and Add stay; the rest move into a menu |
| **Main area** | The tab's screen | Full width |
| **Reader** | The open item, beside the list on wide screens; drag its edge to resize, double-click to reset (0.7.3) | Full screen, with Back |
| **Players** | The audio player docked at the bottom once something plays (0.7.27, 3.5.3); YouTube's overlay player, which shrinks to a corner mini-player (3.10.5) | A bar above the bottom bar, giving way while the reader shows the same episode; video goes full width |
| **Notices** | What just happened, with Undo (0.1.3) | Above the bottom bar |
| **Banners** | Offline, Reconnect, an update ready (0.2.3, 0.3.1, 0.3.6) | Under the top bar |
| **Paused services** | A notice when Seymour's server pauses a service in use, once per pause, with Connections (0.11.3); the problem stays in Logs under Worked around until it ends | Above the bottom bar |

**The sync status** shows Synced, Syncing, Offline with how many changes are waiting, or
a problem; selecting it opens Sync and data (0.3.6).

**Columns drop away** as the window narrows, in order of importance, so nothing scrolls
sideways (0.7.22); below 600 pixels the list switches to the List layout (0.7.1, 0.8.4).

## The map

```mermaid
flowchart TB
  rail([Nav rail]) --> dash[Dashboard] & items[Items] & feeds[Feeds] & ent[Entertainment] & org[Organize] & logs[Logs]
  items --> reader[The reader]
  feeds --> feed[A feed] & health[Feed health]
  ent --> title[A title]
  org --> cats[Categories] & tags[Tags] & rules[Rules]
  logs --> problem[A problem]
  menu([Menu, top corner]) --> settings[Settings] & trash[Trash] & help[Help and About]
  settings --> storage[Storage and offline]
  addb([Add, over any screen]) --> afeed[A feed] & aitem[An item] & atitle[A title] & aimport[Import]
  setup([Setup, the first time]) --> items
```

## Addresses

| Address | Screen |
| --- | --- |
| `/` | Whatever Open Seymour to says (Unread items by default) |
| `/setup`, `/setup/<step>` | Setup |
| `/dashboard` | Dashboard |
| `/items/unread`, `/items/all`, `/items/today`, `/items/favorites`, `/items/saved`, `/items/half-finished`, `/items/uncategorized`, `/items/offline` | Items: the quick views |
| `/items/type/<type>` | Items of one type (`episodes`, `events`…) |
| `/items/category/<key>`, `/items/tag/<key>`, `/items/search/<key>`, `/items/feed/<key>` | Items in a category, subcategory or topic; a tag; a saved search; one feed |
| `/items/<view>/<item key>` | The same list with that item open in the reader |
| `?q=…&filter=…` on any items address | A search and filters over that list |
| `/feeds`, `/feeds/favorites`, `/feeds/unsubscribed`, `/feeds/type/<type>`, `/feeds/category/<key>`, `/feeds/tag/<key>` | Feeds |
| `/feeds/health` | Feed health |
| `/feeds/<key>`, `/feeds/<key>/settings` | A feed |
| `/entertainment/<section>`, `/entertainment/<section>/<list>` | Entertainment: a section, a list (Want to Watch…) |
| `/entertainment/<section>/title/<key>` | A title |
| `/organize/categories`, `/organize/tags`, `/organize/rules`, `/organize/rules/<key>` | Organize |
| `/logs`, `/logs/problem/<key>` | Logs; one problem |
| `/settings/<section>` | Settings (`general`, `appearance`, `storage`…) |
| `/trash` | Trash |
| `/add`, `/add?url=…` | Add, over the screen it was opened from |
| `/share?url=…&title=…` | Something shared to Seymour from another app |
| `/connect/done` | Where a cloud provider's sign-in page sends you back; it finishes signing in and opens Settings → Sync and data |

## Dashboard

`/dashboard`, opened from the rail or set as the screen Seymour opens to.

- **Sidebar:** Overview; Recent problems; time range (7, 30 or 90 days, a year, all
  time); jumps to Unread, Half finished and Failing feeds (0.9.5).
- **Main:** a one-sentence summary ("37 new items today, 1,204 unread; 2 feeds need
  attention"), then the widgets: publishing and reading activity, items by category,
  busiest subcategories, most active feeds, the weekday and hour heatmap, reading
  progress, item types, frequent authors, feeds needing attention, recently favorited and
  recent problems (0.9.1). Modules add theirs (Podcasts' listening time).
- **Filters:** the time range and a category apply to every widget; selecting a chart
  segment opens the matching items (0.9.2).
- **Customize:** show, hide and reorder widgets (0.9.3); **New chart** picks a measure and
  a grouping, drawn as bars, a line, a doughnut or a table (0.9.4).
- **Empty:** "Your dashboard fills in as items arrive", with Add a feed.
- **Phone:** one column of widgets; the sidebar's jumps become a row of buttons.

## Items

The heart of Seymour: every item from every feed, in one list.

### The sidebar

- **Quick views:** Unread, All items, Today, Favorites, Saved, Half finished, Uncategorized
  and Offline, with counts (0.7.5, 0.3.5, 0.7.28). Saved holds everything put aside for
  later; inside a type its name follows the type: Read later, Listen later, Watch later
  (0.7.6).
- **Types,** alphabetical, each with its icon and color: Alerts, Articles, Books…
  (0.8.3). Episodes' and Videos' entries open to show their five newest half-finished
  items, each with its resume marker; selecting one opens it and plays from where it
  stopped (0.7.28). The entry's button closes and opens the list.
- **Categories,** as a tree of subcategories and topics with their color threads (0.5.8),
  then **Tags** with counts (0.5.10), then **Saved searches** (0.5.15).
- **Trash** at the bottom, with its count.

### The list

- **Layouts:** Table (the default), List, Cards and Magazine (0.7.1), chosen per type if
  you like (0.7.2): cards for videos, a gallery for images (2.3.1), a timeline for social
  posts, each post whole, which its module draws (2.1.1), lists for discussions. Events open as an agenda, each date under its day, a
  repeating event on every one, past ones hidden unless asked (4.1.1).
- **Table columns:** the category thread, unread dot, type, title, feed, date, length or
  reading time, offline badge, star; every column sorts both ways, resizes, and can be
  shown or hidden (0.7.18, 0.7.20, 0.7.21). Seven sort orders, newest first by default
  (0.7.10).
- **Search** over titles and content, with "quoted phrases", -excluded words and prefix
  matching (0.6.1). **Filters:** category, subcategory, topic, feed, tag, type,
  favorites, saved, has notes, date range, author and website (0.5.14); **Save search**
  keeps them in the sidebar.
- **View options:** show images, show summaries, reading-time estimates (0.7.11);
  duplicates collapsed into one item with its sources (0.7.12); sensitive images blurred
  (0.7.13); thumbnails and lengths for videos (3.10.1, 3.10.4), with DeArrow's titles and
  thumbnails (3.10.8); a resume marker on part-played episodes and videos, and an
  episode's length (0.7.27, 3.5.1).
- **Selecting:** a checkbox per row and Select all (0.7.19); then mark read or unread,
  favorite, save, set category, topic or type, tag, keep offline, or move to the Trash
  (0.7.8). Right-click or long-press opens the row's menu (0.7.14), which also has Keep
  offline or Remove the offline copy. **Mark all read** asks first (0.7.7).
- **The offline badge** (0.3.5): after the title of every item kept offline, in every
  layout; while it saves, its progress instead ("34%"), as the tab in charge downloads it;
  a warning sign if it couldn't be saved. The recent-reading cache isn't shown, since it's
  automatic. **Offline** in the sidebar lists the items kept, newest first, with their
  count; empty, it explains Keep offline and links to Storage.
- **Loading more:** automatically while scrolling, a Load more button, or numbered pages;
  200 at a time (0.7.9).
- **Export the current view** as CSV or JSON from the toolbar's menu (0.2.9).
- **Empty:** a new library explains what a feed is and offers Add a feed, Add an item and
  Import; Unread with nothing left says "Nothing unread." with Check now and Browse all
  items; a filtered list names its filters and offers Clear filters (0.10.7).
- **Phone:** the List layout, two lines per row; swipe left to mark read, right to save
  (0.7.15).

### The reader

`/items/<view>/<item key>`. Above the text, what the item's type needs; then the text,
sanitized (0.15.1); then the item's own details.

- **Always there:** star, later, category, subcategory and topic (cascading, with "Add a…"
  at the bottom of each, 0.5.1, 0.5.4), tags, notes with formatting (0.7.4), keep offline
  (0.3.2), download (0.3.13), share (0.7.23), read aloud (0.7.24), copy link, open the
  original, and the item's type, which can be changed here (0.4.18). Links follow
  Seymour's link rules (0.7.25).
- **Next and previous** with the keyboard or by swiping; opening an item marks it read
  unless Reading settings say otherwise (0.7.7).
- **Focus mode** hides everything but the text (0.8.8). **Reading aids:** the reading
  guide, two lines across the text at the pointer or finger, and words highlighted as
  they're read aloud, once read aloud is built (0.8.16).
- **A dead link** offers the Wayback Machine's saved copy, and any page can be archived
  there (10.1.2).

| Item type | Above the text | Its own parts |
| --- | --- | --- |
| Article | Author, date, reading time | Fetch the whole article (1.1.1, 1.1.2) |
| Post | Who reposted it, the author and handle, whom it replies to, the content warning folded until opened; the post itself is the reader's text (its title only for screen readers) | The account's whole thread, in order, this post marked; pictures blurred while sensitive (0.7.13); downloads as the thread (2.1.1) |
| Discussion | Thread title | Its whole conversation from Hacker News, Lobsters, Lemmy or Discourse, how many replies, Refresh; each reply indented under what it answers, folded past a depth with a button saying how many (2.2.1, 2.2.6); downloads as the thread with its conversation, read again first (2.2.7) |
| Image | The gallery | Full-screen viewer with captions and image descriptions (2.3.1) |
| Episode | The player: play and pause, skips, speed, the position with its time, the current chapter; Resume at its place or Start from the beginning, and its length (0.7.27) | Add to Up Next and Play next; the chapters, each playing from its start; the transcript beside the player, a part per line with its time (3.5.1, 3.5.4) |
| Video | Its poster with its length and kind (Short, Live stream, Premiere): selecting it plays it in the overlay player, from where it stopped or the start | SponsorBlock skips sponsor segments (3.10.7); Open on YouTube; YouTube's own title when DeArrow's shows (3.10.8). Vimeo and PeerTube videos open on their own sites |
| Event | When, start to end, in the zone Settings → Calendars picks, and in its own zone when that differs; All day; a repeating event's next date and the three after it; where, with Map (the phone's maps app on a phone, OpenStreetMap elsewhere) | Add to calendar (the event's calendar file, repeats included), Google Calendar and Outlook links (4.1.1, 4.1.5) |
| Alert | Severity, area, when it started and expires; faded once expired | (4.6.1) |
| Incident | Open or resolved, the service affected | The incident's history (5.5.1) |
| Release | The version number | Pre-release label (5.1.1) |
| Paper | Authors, abstract, DOI, PDF link | Export the citation as BibTeX or RIS (6.1.1) |
| Recipe | Times and servings | Ingredients that scale with servings; cook mode keeps the screen on (7.1.1) |
| Book | Cover, author | The EPUB download, once Ebooks (3.1.2, Later) brings OPDS catalogs; LibriVox audiobooks (3.1.4) arrive as episodes and play in the podcast player |

**Keep offline** (0.3.2) is a button in the reader's bar, pressed once kept (pressing it
again removes just the copy). Under the byline a line says what's kept and its size, the
progress while it saves ("Saving for offline: 55 MB of 160 MB (34%)" with a bar), Waiting
for Wi-Fi under data saver, Paused when the connection dropped, Not enough space with Free
up space, or what went wrong, with Try again. An episode that won't fit asks first (0.3.9).

**Download** opens a small dialog: the formats the type allows (an episode: The episode as
published, then the documents; an event: Calendar file first; anything with text: Word
document, PDF, Web page, Markdown, Plain text), and where it goes: Keep in Seymour, the
device's Downloads folder, or both (0.3.14), ticked as Storage settings say. What's
already kept in Seymour is listed in it, each with Save to this device and Remove. Keeping
it checks space first (0.3.9). The audio formats (converted on the device, 10.2.1) come
later; As published is the only one for now.

**Not enough space** (0.3.9) rises over the screen: what's needed, what's free and what
downloads leave spare; the largest offline items, each with a checkbox, and a running total
saying when it's enough; then Delete them and go on (deleted for good: the items stay),
Save to the device instead, or Cancel.

### The players

- **The audio player** (the core's, 0.7.27): docked at the bottom of every screen once
  something plays, and back after a reload, paused at its place. Artwork, the title (which
  opens the episode) and the podcast; the current chapter with the steps to the one
  before and after; play and pause, back and forward by the Skip setting, the position
  (a slider read as "12 minutes 41 seconds of 58 minutes"), the speed from 50% to 300%;
  Close. The Podcasts module adds the sleep timer and Up Next, a panel above the bar with
  Play, Move up, Move down and Remove for each episode (3.5.4). Lock-screen controls and
  media keys play, pause, skip, seek and go to the next chapter or episode. Small (a
  setting) is one row without artwork or chapters. Playback carries on across every screen
  change. "Finished" and "Playing the next episode" are announced; the position only when
  asked.
- **What plays next** when one ends, if Play the next episode is on: Up Next first, then
  the podcast's next episode after it. Playback settings come from Playback, or the
  podcast's own (3.5.5).
- **YouTube overlay player:** next and previous through the list, sizes, a corner
  mini-player, copy link and Open on YouTube; Ctrl, Cmd or Shift-click opens YouTube
  instead (3.10.5). Built in v0.4: YouTube's own player in a frame, over the reader in a
  dialog at the size chosen (Small, Medium, Large; the full width on a phone), with the
  video's title, Previous video, Next video, Player size, Copy link, Open on YouTube, Mini
  player and Close. Escape, or leaving the item, makes it the mini player in the corner
  (above the docked bar), which keeps playing as screens change, with Play or Pause, Make
  the player bigger and Close. A video that can't be embedded says so, with Open on
  YouTube. Playing a video pauses the episode playing, and an episode pauses the video.

## Feeds

### The Feeds table

`/feeds`.

- **Sidebar:** All, Favorites, Unsubscribed, feed types, categories and tags (0.8.3), and
  **Feed health** with how many need attention.
- **Columns:** name, type, category, status (a badge in the level's color when it's
  failing, 0.4.12), unread, last new item, check interval, favorite. The table has its
  own search, type, status, category and favorite filters, a result count and Clear
  (0.7.18).
- **Selecting:** check now, set category or type, favorite, unsubscribe, move to the Trash.
- **Empty:** explains what a feed is, with Add a feed and Import.

### A feed

`/feeds/<key>`: the feed's items, with its details beside them.

- **Details:** name, address, type with the reason it was detected (0.4.8), category,
  notes, favorite (0.4.15), the trackers stripped so far (0.15.1).
- **Actions:** Check now, Fetch older items (10.1.1; full history for forums, YouTube and
  software, 2.2.5, 3.10.3, 5.1.3), Change type (0.4.18), Change category (0.5.7),
  Unsubscribe (0.4.16), Move to Trash.
- **Settings:** check interval, quiet hours and notices (0.4.14), whole articles
  (1.1.2), keep new items offline (0.3.3), and its type's own: for a podcast, its speed,
  seconds skipped at the start and end, and whether the next episode plays, each "As in
  Playback settings" until set (3.5.5).
- **Activity:** the feed's problems, its timeline entries and the last week's requests
  ([logs](logs.md#everywhere-else)).
- **An unsubscribed feed** shows its kept items and **Resubscribe**, which asks how
  (0.4.17).

### Feed health

`/feeds/health` (0.4.13): every broken and quiet feed, each with its fix (Find its new
address, Check now, Unsubscribe), the same entries the Logs tab and the Dashboard show.

## Add

`/add`, from the toolbar's **Add** on every screen, opens over the current screen; a
bottom sheet on phones. It keeps one box at the top that takes an address, a handle, an
ID or a name.

- **A feed** (0.4.1): paste a site or feed address, a YouTube channel, playlist, ID or
  @handle (3.10.2), a Mastodon or Bluesky handle, a Substack, GitHub or podcast-app link
  (0.4.3), or a calendar address (4.1.2). Seymour finds the feeds, shows each with its
  type and the reason (0.4.6, 0.4.7, 0.4.8), and flags any you already follow. Feed
  formats are RSS, Atom, JSON Feed and iCalendar (0.4.2); calendars on known platforms and
  pages with event markup are read their best way (4.1.3, 4.1.4); forums are recognized by
  site or platform (2.2.3, 2.2.4).
- **Search by name** when the box holds words: Podcasts (Apple Podcasts and Podcast
  Index, 3.5.2), Blogs and channels (Marginalia, Kagi Small Web, Wikidata, YouTube, 0.4.5),
  Forums (2.2.2), Software (5.1.2), Audiobooks (LibriVox, 3.1.4) and Events (4.2.1). Each
  source is a tab (arrow keys move between them) with its count, shown only when its
  module and connection are on; each result shows its artwork, maker and episodes, and
  **Find its feed** finds it as an address would. v0.4 has the two podcast sources. v0.7
  adds Software's five (GitHub, GitLab, Codeberg, npm, and Packages through ecosyste.ms,
  credited under its results), each asked only once its tab is chosen, so words typed for
  a podcast never reach them; a project's stars or a package's registry and latest
  version show on its result, and no pictures are fetched for them.
- **An item** (0.4.19): save a page that isn't from a feed, with Fill from the page.
- **A title:** Find a title, when Entertainment is on (3.0.2): a tab in Add (v0.15) with
  the words to find and, when there are several, the section; Find opens the section with
  them found.
- **Import:** a Seymour backup, OPML, or a file from Feedly, Inoreader, NetNewsWire or
  Pocket (8.1.1, 8.1.2). Saved articles (v0.6, `core/saved-files.js`): Pocket's CSV or
  older HTML page, Instapaper's CSV, or Omnivore's ZIP, each read on the device; it says
  how many are new and how many are read, and imports them as items added by hand.
- **Shared to Seymour** (`/share`, 0.4.4): a link from another app opens here, asking
  whether to subscribe to the site or save the page for later.

The step by step is in [flows.md](flows.md#subscribing).

## Entertainment

`/entertainment/<section>` (3.0.1): what you read, watch, listen to and play, followed by
title rather than by feed.

- **Sidebar:** the sections, each with its lists: Books (3.1, 3.1.1), Games (3.2),
  Movies (3.3), Music (3.4), Podcasts (3.5), Sports (3.7, 3.7.1), Stand-up (3.8), TV
  (3.9) and Video (3.10). Lists are Want to, In progress, On hold, Done and Dropped,
  worded for each section: Want to Watch, Watching, Watched (3.0.3).
- **Main:** the section's titles as a table or covers, with rating, status and the next
  release; Find a title at the top (3.0.2).
- **A title** (`/entertainment/<section>/title/<key>`): its details from the source,
  status, your rating in half stars and notes, with categories and tags (3.0.4); Follow,
  which adds a calendar feed of its new episodes, releases, specials or matches (3.0.5);
  and Where to watch for movies and shows (3.0.6).
- **Podcasts and Video** list the shows and channels you follow; their episodes and videos
  are items, in Items.
- **Empty:** explains following a title, with Find a title.

v0.15 builds the tab with Books (docs/modules/3.0-entertainment.md, 3.1-books.md): the
sidebar lists each section with its five lists and their counts; the main part shows covers
(a shelf, two or three across on a phone) or a table, sorted by Last moved, Date added,
Title, Author or maker, Your rating or Release date, and Find a title opens above it,
each result with Add to and the list it's on. A title's page has its cover, maker, year,
description, its list with when it was started and finished and Finished again, your
rating (a slider of five stars, a half at a time), Favorite, Refresh, Move to the Trash,
notes, category and tags, its section's part (a book's pages, editions, ISBN, subjects and
free audiobook) and a link to it at the source. Follow (3.0.5) and Where to watch (3.0.6)
come with the sections that need them. With Entertainment off in Modules, the rail's tab
goes and its addresses say how to turn it on again.

v0.16 adds Music (docs/modules/3.4-music.md) and Follow (3.0.5): an artist's page has Follow
new releases, then Following with Its feed and Stop following, and its releases coming and
lately, each opening its event; a followed title's next release shows under its cover
("Next: Nov 28") and in the table's Next release column. An artist's page lists its albums
and EPs, when asked, each with Add to.

v0.17 adds Podcasts and Video: the podcasts and channels you follow, each a title as the tab
opens, with its feed's name, picture and description; a title's page links to its feed and
its website. Podcasts' Find a title asks Apple Podcasts and follows a podcast as it's added;
Video has no Find a title, and its empty section says to follow a channel in Add.

## Organize

`/organize/...` (0.5.3).

- **Categories:** the tree of categories, subcategories and topics (0.5.2), each with its
  color, counts and Add, rename, recolor and drag to reorder, with arrow keys as the
  alternative (0.5.3). **Split** moves chosen items and feeds into a new one, with quick
  picks (0.5.5). Every change that spreads asks first, with counts (0.5.6).
- **Tags:** colored and ordered (0.5.10).
- **Rules:** the list, then the rule editor: match title, content, author, link, feed,
  type, length, event date or version; set category, topic, tag, favorite, keep offline
  or fetch the whole article; a live preview of matching items, and Apply to existing
  items (0.5.11, 0.5.12). **Watch and mute lists** are rules made simple: words to
  highlight or hide (0.5.13).
- **Phone:** one column; the tree's rows open into their own screen.

The step by step is in [flows.md](flows.md#organizing).

## Logs

`/logs` (0.14.1), as designed in [logs.md](logs.md#what-you-see).

- **Sidebar:** Needs attention, Worked around, Timeline; then levels (Normal, Debug,
  Warnings, Errors) and areas (Feeds, Items, Organize, Offline and storage, Sync,
  Downloads, Connections, Data, App).
- **Main:** Needs attention as ProblemCards with their fixes (0.14.2), Worked around
  collapsed, then the timeline by day. Search, filters, Export and Clear above it.
- **A problem** (`/logs/problem/<key>`): its details, last five requests and Copy details.
- **Empty:** "Nothing needs attention."

## Settings

`/settings/<section>`, from the menu. A list of sections on the left (a list screen of
its own on a phone), the section's settings on the right, each with a control and a line
of help (0.10.1, 0.10.2). Search at the top finds any setting.

| Section | What's in it |
| --- | --- |
| General | Language and formats (0.12.2): Language (American English, alone so far) and Dates, times and numbers, following the device or your own clock, first day of the week and date order, with a line showing how they look; tooltips: On, Slower or Off (0.8.11), Open Seymour to; Use recommended settings and Reset to defaults (0.10.3, 0.10.4), each asking first, with Undo; rerun setup |
| Appearance | Theme and the day and night schedule (0.8.5); fonts for the interface and the reading text, Google Fonts included, each with the built-in font that stands in, and keeping them on the device (0.8.7); text size, spacing, line spacing, table rows, corners, reading width, title weight, thumbnails and sidebar width (0.8.9); display options (0.8.10); high contrast and reduced motion, each Follow the device, On or Off (0.8.13); then Your themes: New theme opens the custom theme editor, and each theme has Edit, Export and Delete, with Import a theme (0.8.6). The accent is a custom theme's for now |
| Accessibility | Following the device (0.8.14); the vision options: larger targets, the stronger focus outline, underlined links, shapes as well as colors, reduced transparency, wider spacing, Atkinson Hyperlegible (0.8.15); reading and listening aids: captions always on, the reading guide, no autoplay anywhere (0.8.16); motor and attention aids: how long notices and Undo stay, announcements for screen readers (0.8.17). A link to Appearance for high contrast and reduced motion |
| Reading | Layouts, marking read, what selecting does, swipe actions, where links open (0.7.26), duplicates, sensitive content |
| Playback | Remember where I stopped, Only resume after (seconds), Mark as read when finished, Audio speed, Skip buttons jump, Lock-screen controls, Play the next episode automatically |
| Updates | Checking feeds and when (0.4.10, 0.4.11), failing feeds (0.4.12), notices and unread counts (0.9.6) |
| Storage and offline | The Storage screen first (below), then cleanup and the Trash, the recent-reading cache (0.3.4), data saver (0.3.12), where downloads go (0.3.14), and the meter's levels and the stop-downloads level (0.3.8, 0.3.9) |
| Sync and data | Cloud storage and the library (0.2.1, 13.1 to 13.5), the passphrase (0.2.2), reconnect and disconnect (0.2.3), media files (0.2.4), settings that follow you (0.2.8), backups (0.2.5, 0.2.6), settings files (0.2.7), import and export with OPML (8.1.1, 8.1.2) |
| Connections | A card per outside service in use, the core's and those of the modules that are on: what it's for, its state (on, off, paused by Seymour, not set up, on with your own key), its switch, Test with what it found, and your own key where it takes one, shown masked, with Replace and Remove (0.11.1, 0.11.2, 0.11.3). The image proxy (0.4.21), oEmbed (0.4.20), Apple Podcasts, Podcast Index, YouTube, SponsorBlock, DeArrow, and Connect your YouTube account (3.10.9), listed as not yet available; GitHub (with your own token), GitLab, Forgejo and Gitea (Codeberg among them), and PyPI for release histories, and npm and ecosyste.ms for finding software by name (v0.7). `#<service>` opens at its card |
| Logs | What to record (Errors only, Warnings and errors, Normal, Everything), Keep log entries for, Keep request details for (0.14.3) |
| Dashboard | Widgets and the time range |
| Shortcuts | Keyboard shortcuts on or off, single-key shortcuts on or off, and each single key with Change and Put every key back (0.7.16, 0.8.17); the full list is the ? sheet |
| Modules | Each module with what it adds, the outside services it needs, the modules it relies on and those that rely on it, and its switch; Blogs, the base type, is always on (0.13.1) |
| Privacy | Crash reports (nothing sent until you say yes), tracker stripping, the referrer, reading history and recent searches, with defaults on the Requirements tab |
| Entertainment, and one per feed type | Blogs, Social, Forums, Images, Books, Podcasts, YouTube, Calendars, Alerts, Software, Status, Papers, Recipes: each type's own settings, from the Requirements tab (3.10.6 for YouTube). Podcasts (v0.4): Privacy-enhanced mode, Start playing immediately, Player size, Mark podcast episodes read when played, Default download format, Sleep timer, Chapters. YouTube (v0.4): Privacy-enhanced mode, Start playing immediately, Player size, Captions, Mute, Mark videos read when played, Shorts, SponsorBlock, DeArrow; links to YouTube's Terms of Service and Google's Privacy Policy. Software (v0.7): Include pre-releases, Show the version above the notes, Default download format. Papers (v0.8): Abstract in the list, Open the PDF, Citation format, Author names (Keep PDFs offline comes with saving PDFs). Recipes (v0.9): Units, Open a recipe as, Cook mode keeps the screen on, Keep opened recipes offline. Alerts (v0.10): Expired alerts, Severity as a color band on the item, Notice for Severe and Extreme alerts, Alerts in the unread count, Group updates to the same alert. Status pages (v0.10): Open incidents first, Resolved incidents, Updates to one incident, Notice for new incidents, Scheduled maintenance. Images (v0.11): Layout for image feeds, Thumbnail size, Full-size images, Captions and image descriptions below the image, Mark read when viewed full screen (Keep gallery images offline comes with keeping a gallery's pictures). Social (v0.12): Timeline layout, Boosts and reposts, Replies to people you don't follow, Images in posts, Mark posts read when scrolled past, Keep content warnings folded until opened. Calendars (v0.13): Show past events, Show events up to, Sort events by, Time zone, Default download format. Forums (v0.14): Group messages into conversations, Collapse replies deeper than, Order within a conversation, Fetch the whole thread before downloading, Default download format. Entertainment (v0.15): Layout, Sort by, Show dropped titles in a section's All |
| About | The version, licenses, the privacy policy, terms and help |

**The ? key** opens the shortcut sheet anywhere (0.7.16); **Ctrl or Cmd-K** opens the
command palette, which jumps to any feed, category, setting or action (0.7.17).

### Storage

The top of Storage and offline (0.3.7):

- **The StorageMeter:** Seymour's use of this device, added up from its own files (the
  library's file and each offline copy's, recounted as the screen opens), against the space
  the browser says is left, as Plenty of space (green), Getting low (orange) or Under 1 GB
  free (red), at the levels set below (0.3.8). Under 1 GB free a warning says new
  downloads stop at the stop level and what frees space fastest.
- **What it's made of:** the library (items, those in the Trash, log entries), what's kept
  offline, the recent-reading cache, and the offline copies the Trash holds, with Free it
  now. Then Clean up now, and protected storage.
- **Every offline item** with what's kept (text, images, episode, a document's format), when
  it was saved and its real size: sort by largest, smallest, newest, oldest, name or feed;
  quick picks (over 100 MB, already read, older than a month, from a feed) and checkboxes;
  then Remove the copies (to the Trash, keeping the item and its filing) or Remove the items
  too (to the Trash with their copies); each notice says the space (0.3.10).
- **Protect Seymour's storage** asks the browser to keep it (it's asked once on its own,
  the first time something is kept offline); refused, it says installing usually helps,
  with Ask again; on iPhone it asks you to install first (0.3.11).

## Trash

`/trash` (0.1.1), from the menu and the bottom of the Items sidebar.

- **Tabs** for items, feeds, categories and tags, rules, titles and offline copies, each
  with its count and when it went in. Offline copies (v0.4) show each item's size; deleting
  them for good says the space freed.
- **Restore** or **Delete for good**, one, several or all (Empty Trash); deleting for good
  asks first, says it can't be undone, and waits out the Undo period (0.1.2).
- Empty the Trash automatically is a setting in Storage and offline.

## Setup

`/setup` (0.10.5), the first time Seymour opens, and again from General settings. On a
black background, one step a screen, each skippable, with Back and a step count:

1. **Welcome**, with the logo.
2. **Install**, with the steps for this device (one tap on Android; Share, then Add to
   Home Screen on iPhone). Offered first because an installed app keeps offline items
   safe (0.3.11).
3. **Cloud storage:** Google Drive, Dropbox, OneDrive, Box, a folder on this computer, or
   this device only (13.1 to 13.5).
4. **Bring your library:** a Seymour backup, then OPML or another reader's file (8.1).
5. **Recommended settings,** with live theme previews and Google Fonts (0.10.3).
6. **Categories, tags and dashboard widgets,** with checkboxes: Select all, Select none
   and Categories only (0.5.9, 0.9.3).
7. **Accessibility,** pre-ticked to match the device: reduced motion, high contrast, a dark
   theme and larger text, then the other options unticked. Each tick applies at once.
8. **Connections,** optional.
9. **Done:** Items opens, empty, explaining what to add first (0.10.6, 0.10.7).

Modules add their own steps (a storage connector's sign-in). The step by step is in
[flows.md](flows.md#first-launch).

## What every screen does

- **Loads from the library in under a second,** online or offline; nothing waits on the
  network to draw.
- **Explains itself when empty** (0.10.7), and when filtered to nothing.
- **Works offline:** anything that needs the network says so in place, and changes queue
  (0.3.6).
- **Follows the modules:** a module that's off takes its tab, sidebar entries, settings,
  setup step and Add sources with it (0.13.1).
- **Keyboard first:** every control reachable, named and with a tooltip (0.8.11, 0.8.12).
- **Stays current in every tab** of the same library (0.1.4).
- **Says the same words everywhere** (0.12.1): Move to Trash, Delete for good, Read later.

## Where each feature lives

Every v1 feature on the Features tab, by number, and the screen it's on.

| Screen | Features |
| --- | --- |
| The frame | 0.1.3 Undo, 0.1.4 several tabs, 0.2.3 the Reconnect banner, 0.3.1 opens offline, 0.3.6 changes made offline, 0.4.9 new items unread, 0.4.10 Check now, 0.7.16 shortcuts, 0.7.17 command palette, 0.8.1 logo, 0.8.2 sidebar tabs, 0.8.3 sidebars, 0.8.4 responsive layout, 0.8.11 tooltips, 0.8.12 accessibility, 0.9.6 notices and counts, 0.10.7 empty states, 0.11.3 paused services, 0.12.1 American English |
| Dashboard | 0.9.1, 0.9.2, 0.9.3, 0.9.4, 0.9.5 |
| Items: sidebar and list | 0.2.9, 0.3.5, 0.5.14, 0.5.15, 0.6.1, 0.7.1, 0.7.2, 0.7.5, 0.7.6, 0.7.7, 0.7.8, 0.7.9, 0.7.10, 0.7.11, 0.7.12, 0.7.13, 0.7.14, 0.7.15, 0.7.18, 0.7.19, 0.7.20, 0.7.21, 0.7.22, 0.7.28, 2.1.1, 3.10.1, 3.10.4, 3.10.8 |
| The reader | 0.3.2, 0.3.13, 0.3.14, 0.4.18, 0.5.1, 0.5.4, 0.7.3, 0.7.4, 0.7.23, 0.7.24, 0.7.25, 0.7.27, 0.8.8, 0.8.16, 0.15.1, 1.1.1, 1.1.2, 2.2.1, 2.2.6, 2.2.7, 2.3.1, 3.5.1, 3.10.7, 4.1.1, 4.1.5, 4.6.1, 5.1.1, 5.5.1, 6.1.1, 7.1.1, 10.1.2, 10.2.1 |
| The players | 3.1.4, 3.5.3, 3.5.4, 3.10.5 |
| Feeds, a feed and Feed health | 0.1.2, 0.3.3, 0.4.12, 0.4.13, 0.4.14, 0.4.15, 0.4.16, 0.4.17, 0.5.7, 2.2.5, 3.5.5, 3.10.3, 5.1.3, 10.1.1 |
| Add | 0.4.1, 0.4.2, 0.4.3, 0.4.4, 0.4.5, 0.4.6, 0.4.7, 0.4.8, 0.4.19, 2.2.2, 2.2.3, 2.2.4, 3.5.2, 3.10.2, 4.1.2, 4.1.3, 4.1.4, 4.2.1, 5.1.2 |
| Entertainment | 3.0.1, 3.0.2, 3.0.3, 3.0.4, 3.0.5, 3.0.6, 3.1.1, 3.7.1, and the Books, Games, Movies, Music, Podcasts, Sports, Stand-up, TV and Video sections (3.1 to 3.10) |
| Organize | 0.5.2, 0.5.3, 0.5.5, 0.5.6, 0.5.8, 0.5.10, 0.5.11, 0.5.12, 0.5.13 |
| Logs | 0.14.1, 0.14.2 |
| Settings | 0.2.1, 0.2.2, 0.2.4, 0.2.5, 0.2.6, 0.2.7, 0.2.8, 0.3.4, 0.3.12, 0.4.11, 0.4.20, 0.4.21, 0.7.26, 0.8.5, 0.8.6, 0.8.7, 0.8.9, 0.8.10, 0.8.13, 0.8.14, 0.8.15, 0.8.17, 0.10.1, 0.10.2, 0.10.3, 0.10.4, 0.11.1, 0.11.2, 0.12.2, 0.13.1, 0.14.3, 3.10.6, 3.10.9, 8.1.1, 8.1.2 |
| Storage | 0.3.7, 0.3.8, 0.3.9, 0.3.10, 0.3.11 |
| Trash | 0.1.1 |
| Setup | 0.5.9, 0.10.5, 0.10.6, and the storage connectors 13.1 to 13.5 |

## Decided here

- **The privacy policy and terms are pages of their own** (v0.5, `app/public/privacy.html`,
  `terms.html`), at /privacy and /terms: plain HTML with no script, under the same
  security headers, readable by anyone without the app, as Google's verification and
  YouTube's review need. The router and the service worker leave them to the browser.
  About, setup's first step, every sidebar's menu and Settings' sidebar link them, and
  YouTube's settings link YouTube's Terms of Service and Google's Privacy Policy (a
  module's `links`). Their text is the Privacy and terms tab's, which changes first.
  `app/legal.test.js` fails when a service on the Connections screen isn't named in the
  policy, so a new service can't reach you before the policy says so.
- **Six tabs on the rail,** Entertainment included; Settings, Trash, Storage, Help and
  About in the menu.
- **Add is one dialog for everything:** feeds, items, titles and imports, with one box
  that takes an address, a handle or a name.
- **Rules live in Organize,** with categories and tags, since that's what they do.
- **Feed health is a Feeds sidebar entry,** and the same problems show in Logs and on the
  Dashboard.
- **The Storage screen opens Storage and offline settings,** so the space and the
  settings that free it are together.
- **The Trash is one screen for everything,** with a tab per kind.
- **Addresses as listed above,** for the router in Phase 3.

## For the mockups

- Draw each screen at 360 and 1440 pixels wide, in Midnight and Daylight, from the design
  system's components; add components the design system lacks (the reader's header for
  each type, the players, dashboard widgets, the filter panel, the tree, the setup steps)
  to it as they're drawn.
- Check the gate's scope against [Where each feature lives](#where-each-feature-lives):
  every row there should appear in a mockup.
