# Settings, Following, Needs attention, Trash and Bring your stuff

One screen with groups down the left (stacked on a phone) and a search box that filters
every setting by name, including a section's (Features group 12), plus the storage
connectors (group 13). Each group is a card of plain rows with a line of explanation
under each; per-device settings say so; each group has Reset to defaults. Following,
Needs attention and Trash are screens of their own, reached from Settings, the status
line and the right-click menus. Built in slice R2 with the frame; a section's card lands
with its section. The defaults are on the Requirements tab.

## Groups

General 12.2, Appearance 12.3, Reading 12.4, Playback 12.5, Sections 12.6,
Notifications 12.7, Connections 12.8 (with Seymour's shared keys and your own, 12.8.1),
Sync and devices 12.9, Storage 12.10, Import and export 12.11 (with switcher imports,
12.11.1), Privacy 12.12, Keyboard 12.13, Accessibility 12.14, Advanced (collapsed) and
About 12.15. Overrides (12.1): a Playback or Reading default can be overridden per
section and, where it makes sense, per source; the row shows Default (value) when
inherited, with Reset to default and a Where this applies line. Housekeeping (12.16): a
Changed from default filter with Reset each, settings history (the last 20 changes, with
undo), Export and Import settings, Copy to my other devices.

## Screens of their own

- **Following** (12.17): every source in one table (name, section, category, health, last
  checked, last new item, items per week, unread, refresh rate, rules in force); filters
  by health and section; smart filters Quiet (90 days), Never opened, Broken; bulk pause,
  mute, file under, recolor, unfollow; Refresh all; Check now; the Fix flow (alternatives
  found on its site, mark as moved, pause, unfollow); export as OPML.
- **Needs attention** (12.18): one line per problem with Look or Fix: a feed that can't be
  read, a feed that moved, a paused service, an expired connection, a quota reached, sync
  stuck, two devices disagreeing, storage nearly full, a show or channel quiet for a
  year; Snooze a week; Resolved history. Home's widget and the status line read from
  here. The developer log under Advanced is off by default and kept 7 days on the device.
- **Trash** (12.19): everything moved to Trash across every section and Tasks, with what
  it was and when; Restore; Empty; auto-empty after 30 days, adjustable. A feed item in
  Trash is hidden; an added item or a task is deleted on empty; a source in Trash is
  unfollowed but its favorites stay. Advanced's Most items kept from each source (12.15)
  sends a source's older read items here after its checks, past its newest 100 to 1,000:
  never a favorite, one in Up next, or one with a moment, a tag, a task or a journal link;
  Events and Forums keep theirs. All of them, the default, sends nothing.
- **Bring your stuff** (12.20): the first-run sheet, and from General: plain cards saying
  what each brings and where it lands (a reader's OPML, YouTube Takeout, a podcast app's
  OPML, a calendar link, Mastodon or Bluesky follows, a task-app export, a bookmarks
  service export, a browser bookmarks file, Start empty); a summary when done, then Home;
  no preloaded data.

## Storage connectors (group 13)

Google Drive (a folder you choose) 13.1, Dropbox (Apps/Seymour) 13.2, OneDrive
(Apps/Seymour) 13.3, Box (a Seymour folder) 13.4, a folder on your computer kept in sync
by your own app (Chrome and Edge on computers) 13.5; Nextcloud and WebDAV 13.6, S3 13.7
and iCloud 13.8 later. Listed in Sync and devices in that order. The sync engine does the
merging; a connector only reads and writes the library's files.

## Uses from the core

Settings storage with per-device and synced scopes; the Connections list and the
privacy-policy test; the relay's remote service switches; running totals for Following's
counts; the Trash; the import code for Bring your stuff.

## Checks

- The search box finds a setting by name in any group, including a section's card (12).
- With Most items kept from each source set, a check moves only read items past the newest
  few with nothing of yours on them to the Trash (12.15).
- Every setting has a visible control, every control a real setting, and each group's
  Reset to defaults restores the Requirements tab's values (12.2 to 12.15).
- A per-section override shows Default (value) when inherited and Where this applies
  names the sections and sources it covers (12.1).
- Notifications are all off by default except reminders you set; the permission button
  asks the system; the digest sends at the chosen time (12.7).
- Every service on the Services tab appears in Connections with status, scopes and
  Disconnect, and the test fails if one is missing from the privacy policy (12.8).
- Each storage connector passes the two-device test; Disconnect offers to keep or clear
  this device's copy; device-only mode syncs nothing (12.9, 13.1 to 13.5).
- Storage shows totals by kind, section and source that add up to what the files take;
  auto-clean and low-space behavior act as set (12.10).
- Every import on the Import and export list lands its content; the backup restores a
  whole library in a fresh browser (12.11).
- Clear history per kind clears only that kind; Disconnect the cloud and remove Seymour's
  folder there removes the folder (12.12).
- The Fix flow on a broken feed finds alternatives on its site, and mark as moved
  rewrites the address once (12.17).
- A recurring problem is one Needs attention line with how often and since when; it ends
  by itself when fixed; Snooze hides it a week (12.18).
- Trash restores anything from any section and auto-empties after the set days; a
  source's favorites survive its trashing (12.19).
- Bring your stuff imports each card's real export and is rerunnable without duplicates
  (12.20).
- Changed from default lists every touched setting; settings history undoes the last
  change (12.16).
