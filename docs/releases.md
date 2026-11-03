# Releases

Each release lists what a person can now do, in plain words, and what's known not to work
yet. The device checklist for a release is on the plan's Waiting on you tab until it's
done, then here.

## v0.4 — listening, and keeping things offline (in progress)

What works so far (the first slice, the player and Podcasts):

- **Podcasts.** A feed with audio files is a podcast, with the reason ("Audio files in 20
  of 20 items"); its items are episodes, with their length in lists and Listen later.
  Type a podcast's name in Add to search Apple Podcasts and Podcast Index, a tab each.
- **The player.** Episodes play in a bar docked under every screen, and in the reader:
  play and pause, skips, speed from 50% to 300%, the position and its time, chapters,
  and the lock screen's and media keys' controls. It keeps playing while you move around,
  and comes back after a reload, paused where you were.
- **Where you stopped** is kept once you've listened 15 seconds, on every device that
  syncs, with Start from the beginning, a marker in lists, and Episodes in the sidebar
  opening to the half-finished ones.
- **Up Next and the sleep timer** in the player; the next episode plays by itself;
  transcripts beside the player, a part per line with its time, and found by search;
  privacy-enhanced mode, which skips the measurement services in front of a podcast's
  host; and a podcast's own speed, skipped intro and credits, and next-episode choice.
- **Settings:** Playback (resume, speed, skips, lock-screen controls, the next episode)
  and Podcasts.

What the second slice adds (offline and downloads):

- **Keep offline.** In the reader's bar, a row's menu, or for ticked rows: an item's text
  (the whole article where its feed sends a summary), its pictures and its episode are
  saved on this device until you remove them, and it opens and plays with no connection.
  An episode downloads with its progress in its row and the reader, and carries on where
  it stopped if the connection drops. A feed can keep each new item offline as it arrives.
- **The offline badge and Offline** in the sidebar, with its count.
- **The recent-reading cache:** the text of the newest 200 unread items is kept by
  itself; the number is in Storage settings, and Off is one of them.
- **The Storage screen** adds up what Seymour keeps from its own files: the library, what's
  kept offline, the cache, and what the Trash holds. A meter in green, orange or red at the
  levels you set, with a warning under 1 GB free. Every offline item with what's kept and
  its size, sorted as you like, with quick picks (over 100 MB, already read, older than a
  month, from a feed); remove just the copies (to the Trash, the item stays) or the items
  too, each saying the space it frees. Protect Seymour's storage, asked once by itself.
- **Not enough space** says what's needed and what's free, and offers the largest offline
  items to delete with a running total, or saving to the device instead.
- **Download.** An article as a Word document, a PDF, a web page, Markdown or plain text;
  an event as a calendar file; an episode as published. Each made on the device, kept in
  Seymour (listed on the Storage screen), saved to the Downloads folder, or both.
- **Data saver:** on mobile data (or always), pictures and episodes wait for Wi-Fi to be
  saved, pictures show at their smallest size, and nothing starts playing by itself.

Known gaps: on Safari and Firefox, which don't say what the connection is, data saver's On
mobile data does nothing (choose Always there); downloading with the app closed waits for
the Android app; a whole thread to keep offline comes with Social and Forums (2.1, 2.2);
the audio converter (10.2.1) comes later; a rule can't keep things offline yet (0.5.12).

Not yet: video and YouTube's player (3.10), statuses and ratings for podcasts (with
Entertainment, 3.0), and listening time on the Dashboard.

## v0.2 — organizing and finding (November 2026, in device testing)

What works:

- **Categories, subcategories, topics and tags.** Organize adds, renames, recolors,
  reorders and deletes them (to the Trash, with Undo); the starter set of nine categories
  and five tags is one tap; the sidebar shows the tree with color threads and counts.
  File an item from the reader, a feed's new items from its screen.
- **Search and filters.** Words, "phrases", -exclusions and title:; the filter panel
  (category, feed, tag, type, unread, starred, saved, notes, dates, author), seven sort
  orders, saved searches in the sidebar.
- **Bulk actions** on ticked rows, and **the Trash** with Restore, Delete for good and
  Empty, which no feed refresh undoes.
- **Rules** on title, text, author, link, feed, type, length, version or event date that
  file, tag, star, save, mark read, highlight (watch) or hide (mute); a live preview and
  Apply to existing items; watch and mute lists.
- **Add an item by hand** with Fill from the page; **OPML import and export** with
  folders as categories.
- **A feed's settings:** name, interval, notices, notes, type (moving all or only new
  items), unsubscribe keeping its items, resubscribe with deleted items restored; **Feed
  health** with Find its new address.
- **Keyboard shortcuts** (? lists them), **Ctrl-K** to jump anywhere, notes on items,
  Load more.
- **Housekeeping:** old items past the retention setting, the Trash past its days, logs
  past theirs, once a day; the Storage panel shows space used and left.
- On phones, the two-line List layout.

Not yet: swipe actions and row menus, the Cards and Magazine layouts, column choices,
duplicates folded into one, Split, and the designed dialogs (the browser's plain ones
stand in).

## v0.1 — a reader for blogs (November 2026, in device testing)

What works:

- **Follow a site.** Paste its address; Seymour finds its feeds (from the page or the
  usual places), shows each with its type and why, and subscribes. RSS, Atom, RDF and
  JSON Feed are read; iCalendar is read too, ahead of the Calendars module.
- **Read.** Items newest first in the quick views (Unread, All, Today, Favorites, Saved,
  Half finished, Uncategorized); the reader beside the list, or the whole screen on a
  phone, with the text cleaned of scripts, trackers and tracking pixels; star, Read
  later, mark read or unread, delete with Undo; `j`, `k` and Escape.
- **Checks.** On opening, every hour (the Updates setting), and on Check now; unchanged
  feeds cost one request; a failing feed is checked less often and shows up in Logs
  with what to do.
- **Feeds.** The table with health; a feed's screen with its facts, problems and items;
  pause, Check now, delete with Undo.
- **Settings.** Appearance (eight themes, follow the device or a schedule, text size,
  dates, counts), Reading, Updates, Storage, Logs. Display settings stay on the device;
  the rest are in the library and will follow you once sync arrives.
- **Several tabs** share one library; closing the tab in charge hands over.
- **Installs and opens offline:** the app's own files are kept on the device.

Not yet (and where it's planned):

- Categories, tags, rules, search, the Trash screen, bulk actions, other layouts: v0.2.
- Adding an item by hand, import and export, handles and search by name in Add: v0.2.
- Sync between devices: v0.3. Dashboard: v0.3. Entertainment and the other feed types:
  v0.4 onward.
- Background checks with the app closed, notifications: with the Android app.
