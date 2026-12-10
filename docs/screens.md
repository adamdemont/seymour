# Seymour's screens

Every screen in v1, as decided on the New direction tab of the Seymour Development Plan
([decision 11](decisions/0011-new-direction.md)) and clicked through in the Seymour
Navigation prototype: where it sits, its address, what it holds, and how it changes on a
phone. The core flows through them are in [flows.md](flows.md); the parts they're built
from are in the design system ([decision 10](decisions/0010-design-system.md)). Numbers
in brackets are rows on the Features tab ([features.json](features.json)), and every v1
row has a home below ([Where each feature lives](#where-each-feature-lives)). Where this
document and the prototype disagree, the New direction tab wins and both are fixed.

## At a glance

- **One frame for everything:** the navigation panel on the left, the main area, and the
  player bar at the foot. The panel has three tabs (Sections, Categories, Sources); the
  main area shows one screen at a time; the player bar appears when anything is playing.
- **Thirteen sections, always present:** Home, Search, Saved, Projects, Tasks, Journal,
  Articles, Events, Forums, Social, Podcasts, Videos, Settings. The six content sections
  (Articles to Videos) are tables with their own columns, views and default filter; Home,
  Search and Saved read from them; Projects, Tasks and Journal are yours; Settings holds
  everything else. Journal was added on November 14.
- **One table pattern:** a header with the section's name, count, Views menu, filters,
  search, Add and a columns button; rows that drag onto categories, tags, Saved or Tasks;
  a right-click or long-press menu on every row and column header; an empty state that
  offers the section's Add.
- **Two kinds of detail page:** a source page (a blog, calendar, forum, account, show or
  channel) and an item page (an article in the reader, an event, a thread as a
  conversation, a post, an episode or video in the player).
- **Phone:** the panel becomes a bottom bar (Home, Search, Saved, Tasks, More); More opens
  the panel's three tabs as a sheet; tables become each section's phone view (List,
  Agenda, Timeline, Grid), with their filters folded behind one Filters button (Tasks' lists
  as one menu) so the list starts near the top; the player bar sits above the bottom bar.

## The frame

### The navigation panel

Three tabs at the top of the panel; every list is A to Z unless you drag it into your own
order (Back to A to Z on the menu); gray counts beside entries, with a setting to hide
them; warning color only on Needs attention (0.5.4, 0.6.5, 0.15.1).

- **Sections.** Home, Search, Saved, Projects, Tasks, Journal, Articles, Events, Forums,
  Social, Podcasts, Videos, Settings, in that order until you drag them (Reset to default on the
  menu). Articles through Videos are collapsible; inside each is the list of categories
  with items in that section, each with its count, opening that section's table filtered
  to the category.
- **Categories** (the Taxonomy tab in code). Your categories, each collapsible to its subcategories, each of those to
  the sections that have items filed there, with counts; tags below. Choosing a category
  or tag opens a table of everything filed under it across every section, with a section
  filter at the top. The same tree is what File under uses (0.5.1 to 0.5.4). Filter box,
  collapse and expand, drag to re-nest.
- **Sources.** Every source grouped by section, collapsible, with health and counts; a
  People list; drag a source onto a category to file it (0.10, 0.4.6).
- **The status line** at the foot: sync state, Needs attention, a quick Add.
- **Width** remembered per device; collapses to icons on desktop by a setting and always
  on a tablet.

### The player bar (0.8.1)

At the foot of every screen, above the phone's bottom bar, when anything is in Up next:
play, skip back and forward with your intervals, speed, the chapter name, progress, and
Up next. Tap the title to open the full player. It is one bar for episodes, videos and
read-aloud articles.

### The right-click and long-press menu (0.6.4)

On every section, category, tag, source, table row and column header. The standard
actions on a row are Open, Favorite or Unfavorite, Done, Mark read or unread, File under,
Tag…, Add Task, Share, Copy link, Open on the site, Move to Trash; each section adds its
own (listed on its screen below). On a column header: sort, hide, move, reset columns.

### Keyboard (0.15)

1 to 9 for the first nine panel entries, g then a letter for a section, / for search, ?
for the shortcuts sheet (the current screen's keys first), j and k for next and previous,
Enter opens, r refreshes, s favorites, x selects. The video player keeps j, k and l as
YouTube uses them.

## Addresses

One address per screen, so Back and the browser's history work and a reload lands on the
same screen. The prototype uses hash routes; the app uses the same names as paths.

| Screen | Address |
| --- | --- |
| Home | `/home` |
| Search | `/search`, `/search?q=…` |
| Saved; a tag's or category's favorites; Notes | `/saved`, `/saved/tag/<tag>`, `/saved/cat/<category>`, `/saved/notes` |
| Projects; a project | `/projects`, `/projects/<id>` |
| Tasks; a task | `/tasks`, `/tasks/<id>` |
| Journal; an entry; a day | `/journal`, `/journal/<id>`, `/journal/day/<YYYY-MM-DD>` |
| A section's table | `/articles`, `/events`, `/forums`, `/social`, `/podcasts`, `/videos` |
| A section filtered to a category | `/<section>?cat=<category>` |
| A saved view | `/<section>/view/<id>` |
| A category or tag across sections | `/cat/<category>`, `/tag/<tag>` |
| A source page | `/<section>/source/<id>` |
| An item page | `/<section>/item/<id>` |
| The full player and Up next | `/player`, `/queue` |
| Settings and a group | `/settings`, `/settings/<group>` |
| Following, Needs attention, Trash | `/following`, `/needs-attention`, `/trash` |
| Bring your stuff | `/bring` |
| The panel's three tabs, on a phone | `/more` |

## Home (group 1)

A dashboard of widgets, each answering one question; nothing is recommended. Widgets can
be turned off, dragged into your order and sized one, two or three columns on desktop;
one column on a phone, each collapsing to a header with a count (1.1). Default order:
Needs attention (only when something is wrong), Continue, Today's picks, Up next, Tasks, Coming up,
Section counts, Newest, the per-section widgets (off except Videos and Podcasts), Recent
favorites, By category (off), Stats (off), Quick add (off), I have N minutes, Car mode,
Countdown (off), Bills due (off), Today's briefing (off) (1.1.1 to 1.1.18). Every widget links to the table it summarizes. Today's picks orders
what's new by how often you open each source, from your own library; it brings in nothing
you don't follow. A library with nothing in it shows Welcome with Starter sets (12.20.1)
in place of the widgets (and no Customize), until you follow something or choose Not now.
Welcome is two taps from empty to full: pick an interest (or "Not sure?", which picks News,
Technology and Science), then Follow, which stays at the foot of the screen. On a phone what
each pick brings starts folded under its count; on a wider screen it starts open.

Behavior (1.2): "Updated 2 min ago" with pull-to-refresh on a phone; an offline marker; a
Today line under the title; an optional order by time of day; Catch up with undo; a
pleasant Nothing new state; widgets that take a category, tag or source and can be
duplicated, with a right-click menu (size, move, filter, duplicate, hide); Customize here
and in Settings; a layout per device with Copy to my other devices; an Opening screen
setting; j, k, Enter and r.

## Search (group 2)

One box, large here and in every header (/ focuses it), searching as you type; recent
searches under the empty box; suggestions for matching sources, categories and tags
(2.1). Results in groups: In your library (by section, with counts and filter chips,
matches highlighted with a line of context); your sources, categories, tags, views, Saved
and Tasks that match, as chips; things you could add (feeds found by name through the
relay with Follow and their section; a pasted link recognized at once; a feed already
followed says so); Add Task from the words typed (2.2.1 to 2.2.4). Operators (source:,
tag:, in:videos, before:, after:, is:unread, is:saved, quotes), dates in words, whole
posts including transcripts and your notes, typo tolerance, Save as a view, Open as a
table; a table's own search stays in the table with Search everything beneath it (2.3).
Enter opens the first result; arrows move; results are table rows, so drag and
right-click work; an empty result offers the next step (2.4).

## Saved (group 3)

The front door to your favorites, not a table. Top to bottom (3.1): a header with the
total, how many are Done and storage used; one tile per section with its favorite count,
newest favorite and unread among favorites, opening that section's table filtered to
Favorites; Recent favorites (the last ten, with section badges); By tag and By category
tiles (3.4); Notes, the latest few with Open all (3.5); a Dusty view, off by default. The
panel count is favorites not Done (3.1.1). Menus (3.8): a section tile offers Open, Mark
all done, Export; a tag tile offers Open, Rename, Color, Set a date, Add a note, Share,
Export; drag rows onto tag tiles and onto Saved in the panel.

**Notes** (`/saved/notes`): every Moment in one table (the note or quote, what it is on,
section, kind, when, tags); tap jumps to the moment; Add Task, Copy quote, export as
Markdown (3.5.1, 3.5.2); Look again, a few older ones at a time, a different few each day,
ending with That's all for today (3.5.3), with the ones you're remembering back first as a
question on their own day (3.5.4).

## Projects (group 4)

The Projects table (Project, Area, Open, Progress, Due, Next task, Status; a Cards view;
archived on request; nested projects with rolled-up progress) (4.1). A project's page:
name, area, due, color, status, sections, notes, its tasks by section, Add Task, Save as a
template, Archive, Delete with tasks kept; health as a completions sparkline and a stalled
mark; task defaults per project (4.2). Templates with placeholders (4.3); archive rules
(4.4); Add Project everywhere and Convert to project on any task (4.5). Goals above the
table: why, by when, progress from their projects' tasks, projects put under them, Mark
done (4.6); a project's page has its goal, and can make it a trip, shown day by day with
your events, its tasks and what you wrote (4.7). Panel count: projects with a task due this
week.

## Tasks (group 5)

Quick add at the top (plain words with chips before Enter) (5.2.2). Views: Table, List,
Board, Calendar (beside Events), Timeline, Focus; grouping; smart lists in the Views menu
(Today, Overdue, Upcoming, Anytime, Someday, Waiting, Doing, Completed, From posts);
Today planning; Weekly review (5.4). The task form (5.1.1): title; Complete, Favorite,
Start timer, Focus; status with Waiting on; due with time and Someday; start date;
priority; estimate; project and section; tags; repeats with a sentence reading the rule
back and the next five dates; reminders; Blocked by; checklist; notes; web address;
attachments and links; the linked post; history; Duplicate, Convert to project, Delete.
Right-click (5.5.3) and drag (5.5.2) as designed; Add Task on any post prefilled by kind
(5.2.1). Panel count: due today or overdue.

## Journal (group 14, added November 14)

Entries you write, dated by the day they're about, newest first in a timeline by day, with
Calendar and Table views and filters for status, tag, category, linked section and dates
(14.1, 14.2). An entry: an optional title, the text with formatting, its day, Draft or
Final, a category and tags; Link connects it to any item, person, task, project or source,
and it then shows in that item's Context under Yours (14.1.1). Write about this on any item
starts a draft linked to it, quoting what you highlighted (14.1.2). On this day sits at the
top of the timeline, with highlights and notes made on this day in earlier years (14.2.1). No panel count; Search, Home's optional Today's entry widget,
Markdown export and the Trash cover it (14.3); its settings card holds the starting status,
On this day and where the timeline opens (14.4). How's today?, a one-tap check-in of the
day's mood and energy, sits on a Journal day and Home's Today's entry, and shows beside
each day in the timeline and calendar (14.5). Spec: [modules/journal.md](modules/journal.md).

## Articles (group 6)

The table (6.1): Title, Source, Published, Read time, Author, Category, Tags, Favorite,
Read state, and the hidden columns; badges for newsletters, liveblogs and paywalls.
Views: Table, Rows, Cards, Reader (list left, article right), Magazine, Digest (6.1.1).
Filters: the standard toolbar plus read time bands, author, has images, kind, updated
since read (6.1.2). Right-click adds Open in the reader, Favorite, Listen later,
Highlight, Mark everything above read, Mute this source, Hide posts like this (6.6).

**The reader** (6.2, 0.14): the full article when the feed gives a summary, with Show
original; progress kept and shown; next and previous by key and swipe; a table of
contents in the margin; highlights and notes as Moments; related earlier articles from
your own library; Share, Add Task, Favorite, file, tag, open on the site, print-friendly,
Comments, Listen; export as PDF, Markdown or text; the selection bar on phones; reader
keys j, k, o, s, h, m, f, t, v, l.

**A source page** (6.5): latest posts, health, cadence, category, rename, mute, unfollow,
refresh rate, full text or summary, rules per source; Also by them.

**Add** (0.7): Follow a blog or newsletter (paste any address and pick among the feeds
found; a newsletter gets a Seymour address), or Add one article from a link.

## Events (group 7)

The table (7.1): Title, When, Where, Source, Category, Ends, Duration, Tags, Favorite,
Going, Reminder, Recurring, Cost, Organizer, Status, Added to calendar, Tasks. Views:
Table, Agenda by day (the phone default), Week, Month with dated tasks beside events, Map,
Cards, a year grid and On this day, Free this weekend (7.1.1). Filters (7.1.2) include
Upcoming only by default and Past.

**An event's page** (7.2): a header with a map snippet, directions and a countdown;
Add to calendar; Going, Maybe, No with a note; reminders and leave-by; conflicts and
changes marked; recurring rules with one or all; Prepare for and Travel tasks and Plan
this day; past events with You went; a weather line, off by default; share and .ics.

**A calendar's page** (7.3.1): coming events, how far ahead it publishes, time zone,
default category and reminder, color, rules per calendar. **Add** (7.3): Follow a calendar
(iCal or webcal, a public Google Calendar, Meetup, a venue or library site; Eventbrite
only with your API key; a Facebook event only as its .ics export, and the sheet says so)
or Add one event from a link. Right-click (7.5) adds Going, Maybe, Not going, Add to
calendar, Remind me, Get directions, Prepare for, Open the source's page, Hide this
series.

## Forums (group 8)

One row is one thread, never a reply (8.1): Title, Forum, Replies (42 · 7 new), Last
activity, Started by, Category, Board, Tags, Favorite, Following, Solved, You're in it,
Activity, Muted, Tasks. Views: Table, List (the phone default), By forum with Mark all
read inline; sort by last activity, most new replies, newest thread, most replies
(8.1.1). Filters (8.1.2).

**A thread's page** (8.2): the first post, replies in order, "New replies start here",
read replies folded into one bar, OP marked, quotes collapsed with a jump, nested replies
as an indented tree, the accepted answer copied to the top with Jump to solution; Follow,
Favorite, Mute, Mark read, Add Task from the thread or one reply, Reply on the forum
(opens the site); Summarize new replies on the device. Seymour reads; it never posts.

**A forum's page** (8.5): boards with per-board follow toggles, your member name, an
activity graph, the platform and what it exposes, Search this forum. **Add** (8.6):
Follow a forum (paste any address; the platform is detected and the latest five threads
previewed; all boards, pick boards, or a tag or flair) or Add one thread; a site with no
feed gets "Seymour can't follow this one". Right-click (8.7).

## Social (group 9)

The table (9.2): Post, Account, Network, When, Category, Kind, Boosts, Likes, Replies,
Tags, Favorite, Content warning, Language, Alt text, Hashtags, Tasks. Views: Table,
Timeline (the phone default), Media grid, By account, Conversations (9.2.1). Filters
(9.2.2).

**A post's page** (9.3): full text with the content warning collapsed, media with alt
text, polls, quote posts nested, the conversation as a tree where the network exposes
it, who boosted it in, edit history, Open on the network; Read in Seymour for a link
card, Add to Events for a date, Translate. Read-only unless you connected your account
(Mastodon, Bluesky): then Like, Boost, Bookmark, Follow and Reply work here (9.4).

**An account's page** (9.7): avatar, bio, network and instance, posting rate, lists,
your notes, boosts and replies toggles, daily cap, other accounts of the same person,
latest posts; the same page for hashtags, feeds and lists. **Add** (9.8): Follow an
account, Follow a hashtag, feed or list, Add one post from a link, and More ways
(connect your own Instagram or Facebook Page, an X key with the cost stated, a bridge you
host, import who you follow); the sheet and the empty state list which networks work and
why the others don't (9.1). Right-click (9.9).

## Podcasts (group 10)

The table (10.1): Episode, Show, Published, Length, Category, Progress, Played,
Downloaded, Season and number, Kind, Chapters, Transcript, People, Tags, Favorite,
Explicit, Size, Tasks. Views: Table, List (the phone default), By show, Queue (its slice
of Up next), Grid (10.1.1). Filters (10.1.2).

**The full player** (10.2, 0.8): artwork, tappable chapters, a synced searchable
transcript, show notes, people, speed per show, skip silence, volume boost, sleep timer,
bookmark a moment, Add Task from this moment, share with a timestamp, car mode, smart
resume, headphone controls, ad-skip memory, even out the volume, clips, the transcript
as a primary view.

**A show's page** (10.5): artwork, description, host, website, cadence, counts, seasons
with Listen from the start, your rating and notes, per-show settings, people, a video
version on Videos, a Listened tab, feed health, a storage card, Support this show, Also
follow its blog and channel; most-listened episodes from the open index, off by default
and labeled (10.5.1). **Add** (10.6): Follow a show (paste a feed or an Apple Podcasts,
Spotify or Pocket Casts link, or type a name; choose whether past episodes arrive) or Add
one episode from a link; import and export OPML. Right-click (10.9).

## Videos (group 11)

The table (11.2): Video, Channel, Published, Length, Category, Progress, Watched, Kind,
Platform, Views, Captions, Chapters, Playlist, Tags, Favorite, Quality, Downloaded,
Tasks. Views: Table, Grid (the phone default), List, By channel, Up next (its slice),
Live and upcoming, a Shorts strip off by default (11.2.1). Filters with Shorts hidden by
default (11.2.2).

**The player** (11.3): the platform's embedded player with theater (the desktop default)
and full screen, picture-in-picture where allowed, speeds, frame step, loop a section,
chapters with thumbnails where the platform exposes storyboards, captions, mirror and
zoom, autoplay the next, Listen instead where allowed; SponsorBlock opt-in; hover
previews and a data saver; blocks explained. Live and upcoming (11.4).

**A channel's page** (11.6): banner, description, platform, upload rate and schedule
grid, counts, playlists, live schedule, per-channel settings, people, Also follow, notes
and rating, a Watched tab, a Support link, feed health. **Add** (11.7): Follow a channel
or playlist (any YouTube, PeerTube, Vimeo, Odysee or Twitch link, or a name; Shorts and
lives included or not; only new videos or the latest N) or Add one video from a link;
More ways (YouTube subscriptions from OPML or Takeout, connect Twitch). Transcripts and
notes (11.8); downloads where allowed (11.9); right-click (11.10).

## Settings (group 12)

One screen with groups down the left (stacked on a phone) and a search box that filters
every setting by name. Each group is a card of plain rows with a line of explanation,
per-device settings say so, and each group has Reset to defaults. Groups in order:
General, Appearance, Reading and listening (Reading, Playback), Sections, Notifications,
Connections, Sync and data (Sync and devices, Storage, Import and export), Privacy,
Accessibility and keys (Accessibility, Keyboard), Advanced (collapsed), About (12.2 to
12.15). The fifteen groups of the plan share eleven pages since December 10, 2026
(app/settings-list.js SHOWN and PARTS); each part keeps its own card heading and its own
address, which opens the shared page at that part. Overrides per section and per source show Default
(value) when inherited (12.1). Housekeeping: Changed from default, settings history with
undo, Export and Import settings, Copy to my other devices (12.16). Sections starts with
Sections you use (12.21): a switch for every section but Home, Search, Saved and Settings,
each with what else changes; off is synced, hidden everywhere and quiet, and what's in it
is kept. A section's menu in the panel has Switch off this section too, and an off
section's address shows Switch it on.

Screens of their own, reached from Settings, the status line and right-click menus:

- **Following** (12.17): every source in one table with health, counts, refresh rate and
  rules; filters and smart filters; bulk actions; Refresh all, Check now; the Fix flow;
  export as OPML.
- **Needs attention** (12.18): one line per problem with Look or Fix; Snooze a week;
  Resolved history. Home's widget and the status line read from here.
- **Trash** (12.19): everything moved to Trash across every section and Tasks; Restore;
  Empty; auto-empty after 30 days.
- **Bring your stuff** (12.20): the first-run sheet, also from General: plain cards for a
  reader's OPML, YouTube Takeout, a podcast app's OPML, a calendar link, Mastodon or
  Bluesky follows, a task-app export, a bookmarks service export, a browser bookmarks
  file, or Start empty; a summary when done, then Home. Starter sets (12.20.1), the same
  picker as Home's Welcome and Add's Starter sets: fifteen interests, each a hand-picked
  set to untick from, followed as one import with each interest a category.

## Add (0.7)

Two levels. The Add in every header takes a link, a handle or a name, works out what it
is and opens that section's sheet prefilled (0.4.2). A section's own Add opens its sheet
directly: one sheet, two choices in the section's words (follow a source; add one item,
from a link or typed in yourself where that makes sense, such as an event), the link path
offering to follow the source too.
Added items carry an Added badge and sit under their source or under Added by you
(0.7.2). The phone's share sheet does the same and offers a tag (0.7.3).

## What every screen does

| Screen | Answers | Opens from |
| --- | --- | --- |
| Home | What's new from what I care about, in two minutes | The panel, the opening-screen setting, the app icon |
| Search | Do I have it, and could I follow it | /, every header's box, the panel |
| Saved | What have I kept, by section, tag and category; my notes | The panel, drag targets, the s key's toast |
| Projects, Tasks | What am I doing about what I follow | The panel, Add Task on any post, quick add |
| Articles … Videos | Everything from the sources of that kind, unread first | The panel, a category under the section, a Home widget, a search result |
| A source page | What this source is, how healthy it is, what rules it has | A row's source, the Sources tab, Following |
| An item page | The thing itself, in its own form | A row, a widget, a search result, a notification |
| The player and Up next | What's playing and what's next | The player bar, Continue, Up next |
| Settings and its screens | Everything else | The panel, the status line, right-click menus, Needs attention lines |

## Where each feature lives

Every v1 row on the Features tab, by the screen that holds it. `npm test` checks that
no v1 row is missing from this section.

| Screen | Rows |
| --- | --- |
| The frame: panel, status line, player bar, menus, keyboard, shared behavior | 0.1, 0.1.1, 0.1.2, 0.1.3, 0.1.4, 0.2, 0.2.1, 0.2.2, 0.2.3, 0.2.4, 0.2.5, 0.3, 0.3.1, 0.3.2, 0.3.3, 0.3.4, 0.4, 0.4.1, 0.4.2, 0.4.3, 0.4.4, 0.4.5, 0.4.6, 0.4.7, 0.4.8, 0.5, 0.5.1, 0.5.2, 0.5.3, 0.5.4, 0.6, 0.6.1, 0.6.2, 0.6.3, 0.6.4, 0.6.5, 0.6.6, 0.6.7, 0.6.8, 0.7, 0.7.1, 0.7.2, 0.7.3, 0.8, 0.8.1, 0.8.2, 0.8.3, 0.8.4, 0.8.5, 0.8.6, 0.9, 0.9.1, 0.9.2, 0.9.3, 0.9.4, 0.10, 0.11, 0.11.1, 0.11.2, 0.12, 0.13, 0.14, 0.14.1, 0.14.2, 0.14.3, 0.14.4, 0.14.5, 0.14.6, 0.15, 0.15.1, 0.15.2, 0.16, 0.16.1, 0.16.2, 0.17, 0.18, 0.18.1, 0.18.2, 0.18.3 |
| Home | 1.1, 1.1.1, 1.1.2, 1.1.3, 1.1.4, 1.1.5, 1.1.6, 1.1.7, 1.1.8, 1.1.9, 1.1.10, 1.1.11, 1.1.12, 1.1.13, 1.1.14, 1.1.15, 1.1.16, 1.1.17, 1.1.18, 1.2, 1.2.1, 1.2.2, 1.2.3, 1.2.4, 1.2.5, 1.2.6 |
| Search | 2.1, 2.2, 2.2.1, 2.2.2, 2.2.3, 2.2.4, 2.3, 2.3.1, 2.3.2, 2.3.3, 2.3.4, 2.3.5, 2.4 |
| Saved and Notes | 3.1, 3.1.1, 3.1.2, 3.2, 3.3, 3.4, 3.4.1, 3.4.2, 3.4.3, 3.5, 3.5.1, 3.5.2, 3.5.3, 3.5.4, 3.6, 3.8, 3.9 |
| Projects | 4.1, 4.2, 4.2.1, 4.2.2, 4.2.3, 4.2.4, 4.3, 4.4, 4.5, 4.6, 4.7 |
| Tasks | 5.1, 5.1.1, 5.1.2, 5.2, 5.2.1, 5.2.2, 5.2.3, 5.2.4, 5.2.5, 5.2.6, 5.2.7, 5.3, 5.3.1, 5.3.2, 5.3.3, 5.3.4, 5.3.5, 5.3.6, 5.3.7, 5.4, 5.4.1, 5.4.2, 5.4.3, 5.4.4, 5.5, 5.5.1, 5.5.2, 5.5.3, 5.5.4, 5.6, 5.6.1, 5.6.2, 5.7, 5.8 |
| Articles, the reader, a source page | 6.1, 6.1.1, 6.1.2, 6.1.3, 6.2, 6.2.1, 6.2.2, 6.2.3, 6.2.4, 6.2.5, 6.2.6, 6.2.7, 6.2.8, 6.3, 6.4, 6.4.1, 6.4.2, 6.5, 6.6 |
| Events, an event's page, a calendar's page | 7.1, 7.1.1, 7.1.2, 7.2, 7.2.1, 7.2.2, 7.2.3, 7.2.4, 7.2.5, 7.2.6, 7.2.7, 7.2.8, 7.3, 7.3.1, 7.3.2, 7.3.3, 7.3.4, 7.3.5, 7.4, 7.5, 7.6 |
| Forums, a thread's page, a forum's page | 8.1, 8.1.1, 8.1.2, 8.2, 8.2.1, 8.2.2, 8.3, 8.3.1, 8.3.2, 8.3.3, 8.3.4, 8.4, 8.4.1, 8.4.2, 8.5, 8.6, 8.7, 8.8, 8.9 |
| Social, a post's page, an account's page | 9.1, 9.2, 9.2.1, 9.2.2, 9.3, 9.3.1, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10, 9.11 |
| Podcasts, the player, a show's page | 10.1, 10.1.1, 10.1.2, 10.2, 10.2.1, 10.2.2, 10.2.3, 10.2.4, 10.2.5, 10.2.6, 10.3, 10.4, 10.4.1, 10.5, 10.5.1, 10.6, 10.7, 10.8, 10.9, 10.10, 10.11 |
| Videos, the player, a channel's page | 11.1, 11.2, 11.2.1, 11.2.2, 11.3, 11.3.1, 11.3.2, 11.3.3, 11.3.4, 11.4, 11.5, 11.5.1, 11.5.2, 11.6, 11.7, 11.8, 11.9, 11.10, 11.11, 11.12, 11.14, 11.15, 11.16 |
| Settings, Following, Needs attention, Trash, Bring your stuff | 12.1, 12.2, 12.3, 12.4, 12.4.1, 12.5, 12.6, 12.7, 12.8, 12.8.1, 12.9, 12.10, 12.11, 12.11.1, 12.12, 12.13, 12.14, 12.15, 12.16, 12.17, 12.17.1, 12.18, 12.19, 12.20, 12.20.1, 12.21 |
| Settings → Sync and devices (the storage connectors) | 13.1, 13.2, 13.3, 13.5 (13.4 Box dropped December 3) |
| Journal, an entry, a day | 14.1, 14.1.1, 14.1.2, 14.1.3, 14.1.4, 14.2, 14.2.1, 14.3, 14.4, 14.5 |

Later rows (0.15.3, 0.17.1, 0.19, 0.20, 0.21, 3.7, 6.7, 6.8, 6.9, 6.10, 6.11, 7.7, 7.8, 7.9,
10.2.4, 10.5.1, 10.12, 11.13, 13.6, 13.7, 13.8, 13.9) land on the same screens when they
ship. Those from November 24 came from the Features audit and the earlier ideas kept for
later (docs/feature-audit.md).

## Decided here

- The panel is the only navigation; there is no nav rail, no sidebar per tab, no pinned
  anything. Sections drag to reorder, with Reset to default.
- Every content section is a table first; its other views are the same rows drawn
  differently, and the phone default is the view the New direction names for it.
- Source pages and item pages are two patterns, not twelve: a section adds its own blocks
  to the pattern, never a different layout.
- Add is one sheet per section with two plain choices, and the global Add only routes.
- The reader, the player and the right-click menu are shared; a section adds items to
  them and never replaces them.
- Settings groups are fixed; a section's settings are a card inside the Sections group,
  and a Playback or Reading default can be overridden per section and per source.

## For the prototype

The Seymour Navigation page (a single self-contained HTML file) is the clickable
reference for every screen above, at phone and desktop widths. A screen is clicked there
before it's built, and built to match; a change decided in the app goes back into the
prototype in the same slice.
