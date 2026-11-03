# Releases

Each release lists what a person can now do, in plain words, and what's known not to work
yet. The device checklist for a release is on the plan's Waiting on you tab until it's
done, then here.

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
