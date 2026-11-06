# 0 The core

What every copy of Seymour does with no module switched on: the library, sync, offline,
subscribing, organizing, search, the reader and lists, appearance, the dashboard,
settings, connections, language, modules and logs. Features 0.1.1 to 0.15.1 on the
Features tab (132 in v1); built across Phase 3 (v0.1) and Phase 4 (v0.2 to v0.5). The
modules plug into it through the extension points in
[docs/architecture.md](../architecture.md#the-module-interface); it never depends on
any of them.

## Where each area lands

| Release | Areas | Why in this order |
| --- | --- | --- |
| v0.1, Phase 3 | The library (0.1), opens offline (0.3.1), subscribing and fetching for one type (0.4), the reader and the Table layout (0.7), the frame and Appearance (0.8), settings basics (0.10), logs underneath (0.14) | Everything later flows through the library worker, the catalog and the merge; a blog you can read proves them end to end |
| v0.2 | Organizing and search (0.5, 0.6), the Trash and Undo in full (0.1.1 to 0.1.3), the other layouts and bulk actions (0.7) | Reading is only useful once you can file and find |
| v0.3 | Cloud sync and data (0.2), guided setup (0.10.5), the Reconnect banner, changes made offline (0.3.6) | Needs the library and the organizing data to sync; starts the Google and Microsoft approvals |
| v0.4 | The players (0.7.27, 0.7.28) first, with Podcasts (3.5); then offline and storage (0.3) and download by type (0.3.13, 0.3.14) | The player needs only the library; downloads need sync's file handling and spike 4's download worker |
| v0.5 | The Dashboard (0.9), the Logs screen (0.14), Connections (0.11), notices (0.9.6), the rest of Accessibility (0.8.13 to 0.8.17), Modules (0.13), language (0.12) | Reads everything the earlier releases wrote |

## What it provides to modules

- A feed's type and its items' types (0.4.6 to 0.4.8, 0.4.18), filled from the modules'
  detection rules with the reason shown.
- The reader and the four layouts (0.7.1 to 0.7.3) with a slot per item type; the
  "later" wording per type (0.7.6); download by type (0.3.13).
- Named queries, the catalog, settings sections with defaults (0.10.1 to 0.10.3), the
  Connections panel and per-device limits for a module's relay route (0.11.1, 0.11.2),
  the remote switches (0.11.3), and the module switch itself (0.13.1).
- The logbook and the Logs screen (0.14): a module reports by code and gets the display,
  the fix links and the retention for free.
- Rules fields and actions (0.5.11, 0.5.12), dashboard widgets (0.9.3, 0.9.4), setup
  steps (0.10.5) and the Storage screen's accounting (0.3.7).

## Checks

Levels: **test** runs on every pull request; **device** is on the release's manual
checklist (Galaxy S21, Pixel 3a, Edge on Windows); **measure** is a number against the
Requirements' targets, run by the measurement scripts.

### 0.1 The library (v0.1 and v0.2)

| # | Check | Level |
| --- | --- | --- |
| 0.1.1 | Deleting an item, feed, category, tag, rule or offline item moves it to the Trash; Restore puts it back where it was with its filing; Delete for good and Empty Trash ask first, and the Storage screen counts what the Trash holds | test, device |
| 0.1.2 | A deleted item doesn't return when its feed refreshes, nor after the Trash is emptied; resubscribing with "bring deleted items back" is the only way back | test |
| 0.1.3 | Every delete and bulk action shows Undo for the Undo period; Undo restores exactly what changed; a delete reaches the outbox only after the period | test, device |
| 0.1.4 | Two tabs of one library: a change in one appears in the other within a second; closing the tab in charge hands over with nothing lost or doubled (spike 6's 21 checks, as a Playwright test); something starting to play in one pauses what plays in another (v0.5) | test, device |

### 0.2 Sync and data (v0.3)

| # | Check | Level |
| --- | --- | --- |
| 0.2.1 | Two devices on Google Drive, Dropbox, OneDrive, Box or a folder: reads, favorites, filing and deletes made on each end identical on both; the most recent change wins (docs/sync.md's randomized runs, plus one real pair per provider) | test, device |
| 0.2.2 | With a passphrase, the cloud folder holds no readable text; a wrong passphrase is refused; the setup and Sync settings say a lost passphrase means lost data | test, device |
| 0.2.3 | When a provider's access expires, a Reconnect banner appears and nothing else breaks; Disconnect asks whether to keep this device's copy and does what was chosen | device |
| 0.2.4 | Media files sync only when the setting is on; it's off by default and says why | test |
| 0.2.5 | A backup exports with a checkbox per table; ticking Items ticks Feeds and Categories with a label; importing one into an empty library gives the same counts | test |
| 0.2.6 | Automatic backups are off by default; turned on, a file lands in the cloud folder or on the device on the chosen schedule | device |
| 0.2.7 | Settings export to their own file and import back, library untouched | test |
| 0.2.8 | Display settings stay per device unless their section is ticked to follow you; a ticked section's change appears on the second device | test, device |
| 0.2.9 | Export the current view gives a CSV and a JSON with exactly the rows and columns on screen | test |

### 0.3 Offline and storage (v0.1, v0.3 and v0.4)

| # | Check | Level |
| --- | --- | --- |
| 0.3.1 | In airplane mode the installed app opens to the last view in under a second; a new version waits until every tab can take it, then asks to reload | device |
| 0.3.2 | Keep offline saves an item's text, images, media file or whole thread; the item opens and plays in airplane mode | device |
| 0.3.3 | A feed marked Keep offline saves each new item as it arrives | test |
| 0.3.4 | The text of the newest 200 unread items is kept automatically; the number is adjustable, and off is honored | test |
| 0.3.5 | Every saved item shows the badge, and the Offline sidebar entry lists them with the right count | test |
| 0.3.6 | Changes made offline queue with a status indicator and sync when the connection returns; a conflict resolves most recent first | test, device |
| 0.3.7 | The Storage screen shows Seymour's own use (adding up its files, not the browser's estimate), every offline item with its real size, sorting, quick picks and multi-delete | device |
| 0.3.8 | Thresholds you set color the meter green, orange and red; under 1 GB free shows the warning | test |
| 0.3.9 | A download that won't fit says what's needed and free, lists the largest items with a running total, and offers saving to the device instead | device |
| 0.3.10 | Removing just the copy keeps the item and its filing; removing the item too moves it to the Trash; bulk removal states the space freed | test |
| 0.3.11 | Protect Seymour's storage asks the browser once; on iPhone it asks to install first | device |
| 0.3.12 | With data saver on and no Wi-Fi, images and media wait, images load smaller, and nothing autoplays | device |
| 0.3.13 | An article downloads as Word, PDF, web page, Markdown or text; an event as .ics; an episode as published | test |
| 0.3.14 | Keep in Seymour, save to Downloads, or both: the first is listed and sized on the Storage screen, the second isn't | device |

### 0.4 Subscribing and fetching (v0.1)

| # | Check | Level |
| --- | --- | --- |
| 0.4.1 | Pasting a site address finds its feeds (file, link tags, well-known paths) and lists them with a checkbox each; a feed already followed is offered as Open, never added twice; a site with no feed file is followed by its pages | test, device |
| 0.4.2 | RSS, Atom, RDF, JSON Feed and iCalendar files are read with the same item fields | test |
| 0.4.3 | Bluesky, Mastodon (including @name@server), Substack, GitHub and podcast-app links resolve to the right feed | test |
| 0.4.4 | Seymour appears in the phone's share sheet; a shared site subscribes, a shared page saves to Read later | device |
| 0.4.5 | Words in the Add box search by name with one tab per source, with Load more where a source pages | test, device |
| 0.4.6 | A feed's type sets its items' type; an item with an audio file in an article feed becomes an episode | test |
| 0.4.7 | The detected type fills the dropdown as soon as an address is pasted; a type you pick stops re-detection | test |
| 0.4.8 | Every detected type shows its reason in plain words, from the module's rules | test |
| 0.4.9 | Subscribing marks nothing read, whatever the setting "Mark what's already there as read" is turned off to | test |
| 0.4.10 | Feeds check on opening, every 60 minutes while open, and on Check now; unchanged feeds are skipped by ETag and Last-Modified; only new items are processed | test |
| 0.4.11 | With the installed app closed on Android (Chrome), due feeds are fetched and their items are in the library the next time Seymour opens | device |
| 0.4.12 | A feed gives up after 30 seconds; four feeds check at once; a failing feed shows its error on the feed and, optionally, checks less often | test |
| 0.4.13 | Feed health lists broken and quiet feeds; Find the new address finds a moved feed in one tap | test, device |
| 0.4.14 | A per-feed interval from 15 minutes to daily or paused is honored; quiet hours send no notices and run no background checks; notices come only from feeds set to send them | test |
| 0.4.15 | Favorites, notes, name, category, full-text and checks on or off are set per feed and survive a refresh | test |
| 0.4.16 | Unsubscribe asks whether to keep its items; kept items stay readable | test |
| 0.4.17 | Resubscribing picks up where the feed left off, or also restores its deleted items, or starts fresh, as chosen | test |
| 0.4.18 | Changing a feed's type moves all, only new, or chosen items; a single item's type changes from the reader | test |
| 0.4.19 | Add an item by hand saves something from no feed; Fill from the page fills title, summary and author | test |
| 0.4.20 | A bare video or audio link gets its title and thumbnail through oEmbed | test |
| 0.4.21 | With the image proxy on, item images load through the relay and no request goes to the image's site from the page; off, they load directly with no referrer | test |

### 0.5 and 0.6 Organizing and search (v0.2)

| # | Check | Level |
| --- | --- | --- |
| 0.5.1 | Category, subcategory and topic dropdowns cascade; picking a lower level fills the ones above; a mismatched set can't be saved | test |
| 0.5.2 | A topic belongs to one subcategory; the same name can sit under several; none exist by default | test |
| 0.5.3 | Organize adds, renames, recolors and reorders by drag and by arrow keys, at every level | test, device |
| 0.5.4 | Every category dropdown ends with "Add a…", which creates it and applies it to that row | test |
| 0.5.5 | Split moves chosen items and feeds into a new category, with quick picks by feed, date range and title text | test |
| 0.5.6 | Recoloring, moving and deleting ask what happens underneath, with counts, and the least destructive choice picked by default | test, device |
| 0.5.7 | Changing a feed's category applies to all, only new, or chosen items | test |
| 0.5.8 | A subcategory with no color takes a lighter shade of its parent; the color thread shows down the sidebar and rows | test |
| 0.5.9 | Setup offers the 9 categories, 70 subcategories and 5 tags with their colors, all ticked, with Select all, Select none and Categories only | test |
| 0.5.10 | Tags are colored, ordered and counted in the sidebar | test |
| 0.5.11 | A rule on title, content, author, link or feed, with every operator, files, tags, marks and saves as it says, and shows a live match count and preview before saving | test |
| 0.5.12 | Rules match item type, length, event date and version, and can keep offline or fetch the full article | test |
| 0.5.13 | Watch and mute lists highlight or hide items with the chosen words | test |
| 0.5.14 | Every filter in the panel narrows the list and the count, alone and combined | test |
| 0.5.15 | A saved search appears in the sidebar and reopens the same filters | test |
| 0.6.1 | Search ignores accents, honors "quoted phrases", -excluded words and prefixes, can be limited to titles, and answers in under 300 ms at 100,000 items on the Pixel 3a | test, measure |

### 0.7 Reader, lists and players (v0.1, v0.2 and v0.4)

| # | Check | Level |
| --- | --- | --- |
| 0.7.1 | Table, list, cards and magazine draw the same items; under 600 pixels the list is used | test, device |
| 0.7.2 | A layout per type is remembered and used when that type is shown | test |
| 0.7.3 | The reader drags to any width (remembered; double-click resets), fills a phone's screen, and carries star, later, category, tags, topic, notes, copy link and the original's link | test, device |
| 0.7.4 | Notes keep bold, italic, headings, lists, quotes, links, colors and fonts, and drop anything unsafe (the sanitizer corpus) | test |
| 0.7.5 | Unread, All, Today, Favorites, Saved, Half finished, Uncategorized and Offline each show the right items and counts | test |
| 0.7.6 | Read, Listen and Watch later are worded by the item's type, in the reader and the sidebar | test |
| 0.7.7 | Marking read happens when opened, when the original opens, or when an episode or video finishes, as set; marking everything read asks first | test |
| 0.7.8 | Select all, then mark read or unread, favorite, save, set category, topic, type or tag, or delete, each with Undo; marking the view read is one action | test |
| 0.7.9 | Pages, Load more or scrolling load the next 200 (the setting is honored) | test |
| 0.7.10 | Seven sort orders, each reversible, each using an index (every list opens in under 10 ms at 100,000 items) | test, measure |
| 0.7.11 | Images, summaries and reading times at your reading speed show and hide as set | test |
| 0.7.12 | The same story from several feeds collapses into one item listing its sources | test |
| 0.7.13 | Sensitive images are blurred until tapped, shown, or their items hidden, as set | test |
| 0.7.14 | Right-click or long-press opens the row's actions, or the bulk actions when several are selected | device |
| 0.7.15 | Swiping a row on a phone marks read, favorites or saves, as set | device |
| 0.7.16 | Every shortcut in the ? sheet does what it says; single-key shortcuts can be turned off | test |
| 0.7.17 | Ctrl or Cmd-K jumps to any feed, category, setting or action | test |
| 0.7.18 | Every table column sorts both ways; the Feeds table's search and filters narrow it with a count | test |
| 0.7.19 | Select all works on every table with row checkboxes, including rows not yet drawn | test |
| 0.7.20 | Dragging a divider widens one column and narrows its neighbors; double-click fits; widths are saved per table | device |
| 0.7.21 | Columns show and hide from the header menu and the Columns button; title and checkbox always show; hidden-for-room columns say so | test |
| 0.7.22 | At every width from 360 pixels up, nothing scrolls sideways; columns drop in order of importance | test, device |
| 0.7.23 | Share sends the item's title and link to the device's share sheet | device |
| 0.7.24 | Read aloud uses the device's voices with speed and voice choice, and makes no network request | device |
| 0.7.25 | Outside links open in a new tab; YouTube links, embedded videos and media links play in Seymour's player | test |
| 0.7.26 | The same-tab setting is honored | test |
| 0.7.27 | An episode or video resumes where it stopped after 15 seconds of play, with Start from the beginning, and a marker in lists | test, device |
| 0.7.28 | Podcasts and Videos in the sidebar open to show part-played items; selecting one resumes it | test |

### 0.8 Appearance, layout and accessibility (v0.1 and v0.5)

| # | Check | Level |
| --- | --- | --- |
| 0.8.1 | The logo, favicon and app icons are the ones in brand/, with the slogan on the Welcome step | test |
| 0.8.2 | The rail shows the six tabs with names on hover and always on touch; Settings is in the menu | test, device |
| 0.8.3 | Each tab's sidebar lists what 0.8.3 names, with counts from the running totals | test |
| 0.8.4 | At 360 pixels the sidebar is a drawer, the reader fills the screen and dialogs rise from the bottom; at 1440 all three columns show | test, device |
| 0.8.5 | All eight themes apply at once, follow the device, or switch on a day and night schedule | test |
| 0.8.6 | The custom theme editor shows a live contrast check and refuses to save a failing pair; a theme exports and imports | test |
| 0.8.7 | A Google Font chosen for the interface or the reading text previews live, is kept on the device, and loads offline | device |
| 0.8.8 | The dyslexia-friendly font and focus mode apply to the reader | test |
| 0.8.9 | Text size, spacing, line spacing, row style, corners, reading width, title weight, thumbnail size and sidebar width each change the screen as they're moved | test |
| 0.8.10 | Color threads, unread counts, the icon source, relative or exact dates, and the opening view are honored | test |
| 0.8.11 | Every icon, control and setting has a tooltip on hover, focus and long-press, read by screen readers; the delay and off settings work | test |
| 0.8.12 | axe reports no violations on any screen; every control is reachable and operable by keyboard; the WAI-ARIA patterns are followed for menus, dialogs, comboboxes, tabs and trees | test, device |
| 0.8.13 | High contrast and reduced motion apply from Appearance | test |
| 0.8.14 | Reduced motion, high contrast, dark mode and larger text are picked up from the device and shown ticked in setup | device |
| 0.8.15 | Larger targets, the stronger focus outline, underlined links, shapes beside colors and reduced transparency each apply | test |
| 0.8.16 | Captions always on, words highlighted while read aloud, the reading guide, and no autoplay anywhere | device |
| 0.8.17 | Notices and Undo stay longer or until dismissed; single-key shortcuts turn off; shortcuts remap; changes are announced | test |

### 0.9 The Dashboard (v0.5)

| # | Check | Level |
| --- | --- | --- |
| 0.9.1 | The summary sentence and each widget agree with the totals tables for the range; every widget opens in under 50 ms at 100,000 items | test, measure |
| 0.9.2 | The time range and category apply to every widget; selecting a bar or cell opens the matching items | test |
| 0.9.3 | Widgets show, hide and reorder, starting from what setup ticked | test |
| 0.9.4 | A measure and a grouping draw as bars, a line, a doughnut or a table, and the chart survives a reload | test |
| 0.9.5 | The sidebar's jumps open unread, half-finished and failing feeds | test |
| 0.9.6 | A notice says how many new items arrived; the tab title and the app icon carry the unread count; touching and holding the installed app's icon offers Unread, Add and Half finished (the manifest's shortcuts, v0.6) | test, device |

### 0.10 Settings and setup (v0.1 and v0.3)

| # | Check | Level |
| --- | --- | --- |
| 0.10.1 | Every section in screens.md exists, with Entertainment and one per feed type added by their modules | test |
| 0.10.2 | A test lists every setting in the app's catalog and fails if any has no control in its section | test |
| 0.10.3 | A new library has exactly the defaults on the Requirements tab | test |
| 0.10.4 | Use recommended settings confirms, then applies them to an existing library; Reset to defaults removes every override | test |
| 0.10.5 | Setup runs the steps in flows.md in order, each skippable with Back and a step count; a second device skips the library steps | test, device |
| 0.10.6 | A new library holds only what setup showed; every table otherwise starts empty | test |
| 0.10.7 | Every empty screen explains itself, and the Items empty state tells Add a feed from Add an item | test |

### 0.11 Connections (v0.5)

| # | Check | Level |
| --- | --- | --- |
| 0.11.1 | Each outside service turns on or off, shows its options and tests with one button | test |
| 0.11.2 | Seymour's keys never reach the page; your own key is kept encrypted, shown masked, and lifts the per-device limit | test |
| 0.11.3 | A service the relay marks down, closed or over its limit pauses everywhere with a plain notice and no app update | test |

### 0.12 Language (v0.1 and v0.5)

| # | Check | Level |
| --- | --- | --- |
| 0.12.1 | The spelling test passes over the code, the catalog and the docs | test |
| 0.12.2 | The Language setting lists what's translated; dates, times and numbers follow the device or the chosen formats through Intl | test |

### 0.13 Modules (v0.5)

| # | Check | Level |
| --- | --- | --- |
| 0.13.1 | Switching a module off hides its tab, entries, settings, setup step and Add sources, stops its checks and relay calls, and keeps its data; modules that rely on it are named first; the switch syncs | test |

### 0.14 Logs (v0.1 underneath, v0.5 on screen)

| # | Check | Level |
| --- | --- | --- |
| 0.14.1 | Needs attention, Worked around and the timeline show the levels and areas; each problem appears once with how often it recurred; every view opens in under 3 ms | test, measure |
| 0.14.2 | Every problem's fix link opens the screen or runs the action the catalog names (a test walks the catalog) | test |
| 0.14.3 | What to record and how long to keep it are honored, and old entries are removed on schedule | test |

### 0.15 Security (v0.1)

| # | Check | Level |
| --- | --- | --- |
| 0.15.1 | Tracking parameters and pixels are stripped on arrival, with the count on the feed; the 54-item hostile corpus does nothing in the reader under the real headers | test |

## Words, log entries and settings it adds

- Catalog: the app's own words, started in Phase 3 slice 1; the log catalog already in
  [`db/log-catalog.js`](../../db/log-catalog.js). v0.4 adds `player.*`, the Playback
  section's words and `episode.unplayable`.
- Settings: every section's defaults on the Requirements tab, including the eight added
  on November 2. v0.4 adds the Playback section: Remember where I stopped On, Only resume
  after 15 seconds (0 to 120), Mark as read when finished On, Audio speed 100% (50% to
  300%), Skip buttons jump 30 seconds (5 to 120), Lock-screen controls On, Play the next
  episode automatically On; and, on this device only, the episode in its player.
- v0.4's second slice (offline and downloads) adds the words `offline.*`, `download.*`,
  `space.*` and the Storage screen's `storage.*`, and uses the log catalog's existing
  `offline.kept`, `offline.removed`, `storage.low` (an Error below the stop level),
  `storage.not-protected`, `storage.items-cleared`, `download.done`, `download.failed`,
  `download.no-space` and `download.file-changed`, whose fixes the Logs screen now carries
  out (Open Storage, Try again, Download them again, Ask again, Save to device). Its
  settings, in Storage and offline and on this device only: Recent-reading cache the
  newest 200 unread (Off, 50, 100, 200, 500, 1,000); Data saver Off (On mobile data,
  Always); Downloads go to the Downloads folder (Seymour, Both); Plenty of space from 5 GB
  free (2, 5, 10, 20); Running out under 1 GB free (1, 2, 3, 5); Stop downloads with 500 MB
  left (none, 250 MB, 500 MB, 1 GB, 2 GB); and, kept by the app, whether protected storage
  was asked for. A feed's Keep new items offline is `Feeds.KeepOffline`, on its screen.
- v0.5's Appearance and Accessibility slice adds the words `themes.*`, `themeEditor.*`,
  `fonts.*`, `announce.*`, `setup.accessibility.*` and more of `shortcuts.*`, and three
  Settings sections: General, Accessibility and Shortcuts. Its settings, with the
  Requirements tab's defaults:
  - General, following you: Tooltips On (Slower, Off).
  - Appearance, on this device: Interface font and Reading font Ubuntu (the device's
    sans-serif, serif or monospace, or any Google Font); the built-in font for each while
    a web font downloads, sans-serif (serif, monospace); Keep web fonts on this device On;
    Text size 15 pixels (12 to 22); Spacing Compact (Comfortable, Spacious); Line spacing
    Tight (Normal, Relaxed); Table rows Lines (Striped, Plain); Corners Soft (Square,
    Round); Reading width Wide (Narrow, Medium, the whole reader); Title weight Medium
    (Regular, Bold); Thumbnails Small (None, Large); Sidebar width Normal (Narrow, Wide);
    High contrast and Reduce motion, each Follow the device (On, Off).
  - Accessibility, following you: Follow the device's settings On; Larger click and touch
    targets, Stronger focus outline, Underline links, Shapes as well as colors, Reduce
    transparency, Wider letter, word and paragraph spacing, Atkinson Hyperlegible font,
    Captions always on, Reading guide and No autoplay anywhere, each Off; Notices and Undo
    stay For 8 seconds (24 seconds, Until dismissed); Announce changes Off (Brief, With
    names).
  - Shortcuts, following you: Keyboard shortcuts On; Single-key shortcuts On (moved here
    from Reading); Single keys, each action's own key (`shortcut_keys`, none changed).
  - Your themes are rows of `CustomThemes`, which sync; which theme shows is still this
    device's.
- v0.5's Connections, Modules, Language and Logs slice adds the words `general.*`,
  `connection.*`, `connections.*`, `modules.*` and `logs.fix.*`, and the log catalog's
  `connection.paused` and `connection.own-limit`. Its settings: in General, Language
  English (US) and Dates, times and numbers Follow the device (or your own Clock, Weeks
  start on and Date order); in Connections, Image proxy, oEmbed, Apple Podcasts, Podcast
  Index and YouTube, all on (SponsorBlock and DeArrow keep theirs in YouTube); in Logs,
  What to record Everything, Keep log entries for Forever, Keep request details for 7 days;
  and `modules_off`, empty. Your own keys are in the device's encrypted store, not settings.

## Decided here

- **Saved articles from other apps come in as items added by hand** (v0.6, 8.1.2), keyed
  by their link (`keyFor.item('read-later', link)`) and checked against what's here by
  story hash, so an article already in the library, from a feed or an earlier import, is
  left as it is. Their save time is kept as the item's date; unread ones are in Read later,
  finished ones read. The ZIP is read with the browser's own decompressor (`unzip` in
  `core/saved-files.js`), so no library comes with it.
- **A catalog entry's zero form shows for zero** (v0.6), whatever the language's plural
  rules say: English's have no zero form, so "Imported nothing" used to read "Imported 0
  feeds".

- **One tab plays at a time** (v0.5, 0.1.4): an episode or video starting in one tab
  tells the others through a `BroadcastChannel`, and each pauses what it plays, as the
  players within a tab already took turns.
- **A setting can change what's already in the library** (v0.5, `SettingDef.changed`):
  run once, after you change it, on that device (Reset to defaults and Use recommended
  settings too), with what it changes synced like any change. The Shorts setting is the
  first.

- **The core is specified by area, not by screen:** a check names the feature it proves,
  and screens.md says where it's seen.
- **Measures are the Requirements' numbers,** run by the existing measurement scripts at
  100,000 items, not new targets.
- **The device checklist is the same three devices as Phase 1's spikes** until Phase 6
  widens it.
- **The players are the core's** (v0.4): one audio player for every type that has audio,
  docked under every screen and in the reader, with Playback settings every player shares.
  A type's module answers only what the core can't know (docs/modules/3.5-podcasts.md),
  so 0.7.27 and 0.7.28 hold with every module off.
- **A place is kept after listening,** not after reaching a point: 15 seconds actually
  played (the setting), or straight away for an episode that already had one. It's kept
  every 15 seconds while playing and on pause, seek, end and hiding the page; the outbox
  sends the newest one per sync.

### Offline and downloads (v0.4's second slice)

- **Files live under `offline/` in the private file storage, named by their copy's number**
  in `OfflineItems`: `57.media` for an episode, `58/` for an article's images with the
  list the reader finds them by (`manifest.json`), `59.docx` for a document kept in
  Seymour. An item has one copy per kind and format. Text has no file: it's the library's
  own text, so its copy marks it kept (the badge, Offline, housekeeping leaves it) and
  counts its size. Keep offline fetches the whole article first where the feed sends a
  summary (1.1.2's extractor), unless the feed says Never.
- **Only the tab in charge downloads** ([`core/offline-manager.js`](../../core/offline-manager.js),
  loaded when it takes charge), so two tabs never write one file; any tab asks through the
  library's requests. Two lanes: text and images in one, media in the other, so a long
  episode never holds up an article. A tab that hands over stops its downloads where they
  are, and the next carries on from the files.
- **Downloads resume as spike 4 proved** ([`workers/download.js`](../../workers/download.js)):
  a Range request from what's in the file, to the final address after the redirects, only
  once the server's size (and date, when it gives one) shows it's the same file; a file
  that changed starts over, logged as `download.file-changed`. Straight from the host where
  it lets web pages read it, otherwise through the relay. A dropped connection pauses the
  copy, tried again after 2 seconds, 10, a minute, 5 minutes, then every 10, and at once
  when the connection returns.
- **Progress travels to every tab** on a BroadcastChannel as the worker reports it, for the
  row's badge and the reader; the library keeps a copy's size at each change of state and
  every 15 seconds, without making a list run again.
- **Sizes are added up from the files themselves** (spike 4: the browser's figures can't
  be trusted for what's used). A sweep, when the tab takes charge, when the Storage screen
  opens, after the Trash empties and in housekeeping, sets each copy's size from its files,
  removes files no copy owns (an item deleted for good here or on another device, a copy
  left out of a snapshot), and marks copies whose files the browser cleared, logged as
  `storage.items-cleared` with Download them again. A snapshot carries the copies and their
  numbering over, so a new copy never takes the number of a file still waiting for the sweep.
- **Removing a copy puts it in the Trash** (0.1.1), with Undo and Free it now in the notice,
  which says the space; its file goes when it's deleted for good. Removing the item too
  moves the item to the Trash and its copies stay with it, counted as the Trash's. The
  not-enough-space dialog (0.3.9) deletes for good what you tick, since its point is room
  now; it says so.
- **The recent-reading cache is the text the reader would show,** kept ahead: the newest
  unread items' text, and the whole article where the feed or the Reading setting would
  fetch it (so nothing is fetched with the defaults). It isn't what Offline or the badge
  mean; the Storage screen shows it as one line. It moves a few seconds after items arrive
  or are read.
- **The stop level is for media and big files;** an article's images can take what's free.
  Under 1 GB free the meter warns whatever the levels say. The Logs' `storage.low` is raised
  only after Seymour saves something there (so a private window's small allowance isn't a
  problem until it's used), and ends once there's 1 GB free again.
- **Protected storage is asked for once,** on the first Keep offline, and by hand from the
  Storage screen after; on iPhone, Keep offline first suggests installing.
- **Data saver** lets text through and holds images and media downloads until the browser
  says the connection isn't mobile data; images show at the smallest size their `srcset`
  offers; nothing plays on its own (Start playing immediately, and the next episode unless
  it's saved). Chrome and Edge report the connection (`navigator.connection`: its type on
  Android, `saveData` everywhere); Safari and Firefox don't, so there On mobile data does
  nothing and Always is the choice, as its help says.
- **Every format is made on the device with no library:** Word is a small ZIP of
  WordprocessingML ([`core/docx.js`](../../core/docx.js), [`core/zip.js`](../../core/zip.js)),
  PDF is laid out in the built-in Helvetica and Courier ([`core/pdf.js`](../../core/pdf.js)),
  real text where Windows-1252 can spell it and a picture of the text, drawn with the
  device's fonts, where it can't. None is in the first download: the dialog with the text
  formats is 7.4 KB compressed, Word 3.5 KB and PDF 4.6 KB more, loaded when first used; the
  offline manager (3.8 KB) and the download worker (2.2 KB) load in the tab in charge. The
  first download went from 117.0 KB to 127.5 KB of its 250 KB. The audio converter
  (10.2.1) comes later; As published is the episode's own file.
- **An episode as published to the Downloads folder** downloads into Seymour first (with
  progress, resumable), then goes to the folder, and its copy is deleted after unless Keep
  in Seymour was ticked too. If the tab closes first, it stays kept, on the Storage screen.
- **Downloads with the app closed** (Background Fetch) wait for the Android app work; the
  download worker covers Keep offline while Seymour is open.

### Appearance and accessibility (v0.5's slice)

- **A custom theme is your colors over a built-in theme** (0.8.6), a row of `CustomThemes`,
  so it syncs and is in backups; which theme shows stays per device. The editor offers 14
  colors; the soft fills, focus ring and hover are worked out from them as
  `design/build_tokens.py` works them out, and only where yours differ from the base's, and
  the result is what's saved, so the page paints exactly what was checked.
- **One contrast check for every theme:** `design/contrast.js` holds the math and the
  floors, and both `design/tokens.test.js` (the eight themes) and the editor use it; the
  test's own copy is gone. The editor's Save stays off while any pair falls short and it
  names the pairs; Import saves a theme that passes and opens one that doesn't in the
  editor. A theme's file is `{ "seymour": "theme", "version": 1, name, base, colors }`.
- **The accent is a custom theme's for now.** The Requirements' "any accent, with a contrast
  check" needs the tone step on the device (`design/colorlib.py`'s `solve`) to keep every
  theme legible; a custom theme already meets it with a check.
- **Google Fonts come through the relay into Cache Storage** (`seymour.fonts`; not
  `seymour-…`, which the service worker clears on each update), under Seymour's own
  addresses, and reach the page as bytes (`FontFace`). That loads nothing, so the policy's
  `font-src 'self'` is unchanged and nothing loads from Google even without the service
  worker. Latin and Latin Extended, in 400, 500, 700 and italic where the family has them
  (fewer where it doesn't), 2 MB at most. The relay asks for the style sheets with a
  browser's user agent that also names Seymour, because Google sends WOFF2 split by
  alphabet only to browsers, about a tenth of the TrueType it sends otherwise. A preview
  asks for just the sample's letters and isn't kept. With Keep web fonts off, the files go
  and come through the relay each time Seymour opens.
- **Text size is pixels of body text,** 12 to 22, 15 by default as the Requirements say; a
  percentage kept by v0.1 to v0.4 is read as pixels (100% is 15). The app scales from it,
  times the browser's own text size over 16 while Seymour follows the device.
- **Reading width is the text's measure, not the pane:** the reader's dragged width stays
  `reader_width` (0.7.3). Wide is the 68 characters it always had.
- **High contrast and reduced motion are in Appearance** (0.8.13 and the Requirements'
  Appearance table), each Follow the device, On or Off; Accessibility links there. High
  contrast shows the High contrast theme over the one chosen. Reduced motion is an
  attribute the app sets, not the stylesheet's media query, so Off can overrule the device.
- **Following the device is one switch** in Accessibility, on by default: it governs every
  Follow the device choice (reduced motion, high contrast, a theme's light or dark) and the
  browser's larger text. Off, Seymour ignores what the device asks.
- **Accessibility settings follow you,** since they're about you rather than the device;
  so do tooltips (General) and Shortcuts. Appearance stays on the device as before.
- **Tooltips use words controls already have:** a `data-tip` or title, a setting's help
  line, otherwise the control's name, with its shortcut after it (`aria-keyshortcuts`).
  One `role=tooltip` element, placed in its control's landmark or dialog, and linked by
  `aria-describedby` only when it says more than the control's name and description. Hover
  shows it after 0.45 seconds (Slower: 1.4), keyboard focus after 0.25 (not a click's, nor
  a box a screen focuses as it opens), a long press after 0.55, whose tap then does nothing;
  rows keep their long press for their menu (0.7.14). It stays while the pointer is over
  it, but clicks go through it to what's underneath, so it never blocks the next row.
  Escape hides it and still does what it always does. A title becomes its tooltip's words,
  so the browser's own never shows as well. A switch or checkbox, which draws its own box
  around a hidden input, shows its input's tooltip. The Requirements' Delayed is called
  Slower on screen.
- **A setting can be decided by another** (`yields` in `core/settings.js`): No autoplay
  anywhere turns off Podcasts' and YouTube's Start playing immediately and Play the next
  episode (a podcast's own next-episode choice too); Captions always on turns on YouTube's
  Captions; Keyboard shortcuts off turns off single keys. Those controls show the value,
  can't be changed, and say what sets them. The module names the core's setting; the core
  never names a module.
- **Each single-key action can have its own key** (`shortcut_keys`): a key another action
  has is refused with that action's name, and g, ?, Enter, Escape and Ctrl-K stay as they
  are. z undoes the newest notice's change, as docs/flows.md promised.
- **Notices stay 8 seconds, 24, or until dismissed** (the Requirements' Longer notices and
  Undo); Undo lasts as long as its notice.
- **Announce changes** (the Requirements' screen-reader announcements, with less or more
  detail, Off): Brief or With names says sync finishing, and downloads finishing or
  failing, in a polite live region. New items already have their notice, which is read.
- **Shapes as well as colors** (the Requirements' color-blind option): a bar on the
  selected row, an underline on the chosen option, a check before the chosen theme, a
  warning sign on warning notices, stripes on the storage meter's orange and red. The safe
  palette is for later.
- **Left for later:** words highlighted while read aloud wait for read aloud (0.7.24 isn't
  built); Show image descriptions under images and Mono audio come later too.
- **First download:** 133.5 KB before this slice, 145.6 KB after (the catalog's new words
  and the Settings parts); the theme editor (2.1 KB) and font handling (1.8 KB) load when
  first used.

### Connections, Modules, Language and Logs (v0.5)

- **Recommended settings are the defaults.** The Requirements tab's defaults are Seymour's
  recommendations (0.10.3), so Use recommended settings puts every setting shown on the
  Settings screens back to its default, and leaves how you've arranged things (columns,
  layouts per type, the Dashboard's widgets, the reader's width) and the module switches
  alone; Reset to defaults takes those too. Neither touches what the app keeps for itself
  (setup done, the episode in the player, protected storage asked: `SettingDef.kept`).
  Both ask first with Seymour's own dialog, say how many settings change and which, and
  offer Undo. A synced setting is reset as JSON null in the library (sync never deletes a
  setting), so every device follows; this device's own are reset here.
- **Connections is a panel of cards, one per outside service in use:** the core's (the
  image proxy, oEmbed) and those the modules that are on add (`connections` in the
  manifest, docs/architecture.md). Each says what it's for and its state (on, off, paused by
  Seymour, not set up, on with your own key), carries its switch, your own key where it
  takes one, and Test, which asks the cheapest real question (a picture through the
  relay, YouTube's own @handle, a hash prefix for SponsorBlock and DeArrow, the word
  "podcast" in each directory) and says how long it took. `image_proxy` moved from Reading
  to Connections. SponsorBlock's and DeArrow's switches stay in YouTube settings, and show
  in their cards too. Connect your YouTube account (3.10.9) is a card that says it isn't
  available yet, with nothing to press.
- **Every outside service is on by default,** as the Requirements say. New switches:
  `oembed`, `podcasts_apple_search`, `podcasts_index_search` and `youtube_data`, all synced
  and in Connections. Services the Requirements list whose modules aren't built (blog and
  channel search, events, forums, software, the Wayback Machine) appear with their modules.
- **Your own key goes straight from the device to the service where it allows that.**
  YouTube's API answers web pages (its own JavaScript client works that way), so with your
  key the device asks YouTube itself, the same three questions as the relay
  (`relay/src/youtube-data.js`, shared): the key reaches only YouTube, and neither the
  shared units nor the relay's per-device limit apply. Podcast Index doesn't say it answers
  web pages, so the device signs each search itself (sha1 of key, secret and time) and
  tries Podcast Index directly; refused, it sends the signature through the relay, which
  passes it on for that one search, outside the shared allowance, and keeps nothing. The
  secret never leaves the device either way, and a signature lasts minutes. Keys live in
  the device's encrypted store under `ownkey:<service>`, never in the library, so they
  never sync; each device needs its own. Screens show eight dots and the last four
  characters.
- **Pauses come from `/api/config`, which the app asks again every 10 minutes** while it's
  in front, on coming back after a minute away, and at once when a relay route answers
  `paused`. The owner names paused services in the `PAUSED_SERVICES` Cloudflare variable
  (down, closed, or over the limit, optionally until a time); YouTube's used-up day is
  added by the relay itself. A paused service isn't asked anywhere (`serviceState`), its
  Add sources go, each tab shows one plain notice (once per pause on this device), and the
  tab in charge records `connection.paused` in Logs, under Worked around, which ends by
  itself; over the shared limit, your own key carries on. The relay's own routes refuse a
  paused service too, so a copy of Seymour that hasn't heard stops at once. The image
  proxy paused means images load straight from their sites, as with it off.
- **A module that's off keeps its data, and its items stay in the quick views.** Its feed
  and item types, sidebar type entries, settings sections, Add sources and finders,
  platforms (history, lengths), reader and player parts, connections and checks all go;
  its words, queries and settings' definitions stay, so its items read as plain items
  and everything comes back when it's switched on. Taking its items out of every list and
  count, as docs/architecture.md first planned, would need the running totals to know
  about modules; it's left until a module needs it. Blogs is the base type (`base: true`)
  and can't be switched off. The switch is the synced `modules_off` setting.
- **Formats are the language's words with the device's region.** English words on a German
  device read "5 Nov 2026, 20:30" and "1.234.567,5" (Intl's `en-DE`); relative dates keep
  the language's own words. Choose my own sets the clock, the first day of the week (the
  Dashboard's heatmap and weekday charts start there) and the date order, which reorders
  Intl's own parts; numbers always follow the device. Every date and number on screen goes
  through `core/catalog.js`'s `num` and `core/time.js`, the log's messages and sizes too
  (`setNumberFormat`); the Dashboard's days, months and heatmap hours, which were shown
  raw, now go through them as well. Only American English is translated, so Language
  lists it alone.
- **What to record is the lowest level written,** stored as Error, Warning, Normal or
  Debug, Everything by default as the Requirements say (it was Normal, and the setting
  never reached the logbook). The tab in charge tells its logbook whenever it changes.
  Debug entries are recorded but shown only with the Debug level picked in Logs. Keep log
  entries for gains 1 and 7 days; Keep request details for is new, 7 days (1 to 30).
  Housekeeping runs a few seconds after opening if a day has passed, then every day while
  the tab stays in charge (it ran only once a page before).
- **Every fix in the log catalog is wired** (`core/fixes.js`): it opens the screen where
  the fix is, pointed at the feed, rule or service (Find its new address starts looking,
  Change the address focuses the feed's new address field, Install opens Setup's Install
  step), or runs where you are (`core/fix-actions.js`, loaded when one is pressed). Three
  wait for features not built, and show no button until then: Send a report (crash
  reports) and the two Merge them (finding duplicates, docs/sync.md; nothing raises those
  problems yet).
- **Work that must go on with a module off walks `registeredModules()`,** every module on
  or off; `allModules()` is only the ones that are on. Refreshing YouTube data before
  YouTube's 30 days are up is that kind of work.
- **First download:** 145.6 KB before this slice, 155.6 KB after (the catalog's new words,
  the registry and the formatters); General's panel, Connections, Modules and the fix
  actions load when first used.
