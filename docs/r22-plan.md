# Round 15: lists you can drive (plan)

Written November 23, 2026, after round 14. An audit of the Features tab against the app
found three promised list behaviors that weren't built: keys in the lists (0.15.1), a
right-click and long-press menu (0.6.4) and acting on many rows at once (0.6.6). It also
found that single-key shortcuts couldn't be turned off, which WCAG 2.1.4 asks for. This
builds them for the five content sections' lists.

## Decided (prototype round 15, approved by me November 23)

- **Keys in Articles, Podcasts, Videos, Forums and Social lists**, in every view: j and k
  move a mark down and up the rows, Enter or o opens the marked one, s makes it a
  favorite or not, m marks it read or unread, x selects it, Esc clears. The reader beside
  the list keeps its own j and k. Each says what it did, with Undo, as a swipe does.
- **A row's menu** on a right-click, or a long press on a phone (half a second, still):
  Open, Open on the site, Mark as read (played, watched), Make a favorite, Add Task, Copy
  link, Select, Move to Trash. Shift and right-click keeps the browser's own menu. On a
  row that's one of several selected, the menu acts on them all. Arrow keys move through
  it, Esc and Tab close it.
- **Selecting many:** Select (or x) starts it; while any are selected, a click or tap on a
  row selects it rather than opening it. A bar at the top says how many, with Mark read,
  Mark unread, Favorite, Move to Trash, Select all shown and Clear. One Undo puts each
  row back as it was.
- **Single-key shortcuts** (Settings, Keyboard, on by default, synced): off turns every
  one-letter key off, in the frame, the lists, the reader, Home and Clear the pile; Ctrl K
  stays. Settings, Keyboard also lists every key, grouped by where it works (12.13).
- **Still to come for 0.6.4:** the same menu on the panel's sections, categories, tags
  and sources, and on column headers.
- **First download:** 219.5 KB of 250, 2 KB more. The menu, the bar and their words load
  the first time they're needed.

## Steps

1. All of it, in one pull request.
