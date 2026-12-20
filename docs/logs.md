# Seymour logs

> **Status, November 8, 2026.** The Logs tab is gone ([decision 11](decisions/0011-new-direction.md)). The catalog below (each problem, its message, its tip and its fix) drives Needs attention, built in slice R2; the developer log under Settings → Advanced keeps the levels and areas, off by default. Where the Phase 1 design below says the Logs tab, read Needs attention and the developer log.


How Seymour records what happens, and how the Logs tab shows it, so that when something
goes wrong you can see what happened and fix it in one step. Written in Phase 1
(October 2026), with [decision 3](decisions/0003-logs.md); Phase 3 builds it.

| File | What it is |
| --- | --- |
| [`db/v2/schema.sql`](../db/v2/schema.sql) | The `Problems`, `Logs` and `Requests` tables |
| [`db/log-catalog.js`](../db/log-catalog.js) | Every message, tip and fix button, by code |
| [`db/logbook.js`](../db/logbook.js) | Writes the log, ends problems, keeps it small, searches it |
| [`db/logs.test.js`](../db/logs.test.js) | Checks all of the above (`npm test`) |
| [`db/measure-logs.js`](../db/measure-logs.js) | A simulated year (`npm run measure:logs`) |

## The idea

A plain log writes a line for everything, every time. A feed that fails every hour
leaves 2,920 identical errors a year, the one line that explains it is buried, and
nothing says whether it's still happening. Seymour's log is built around the question
you actually have: what's wrong, and what do I do about it?

- **Problems, not repeats.** Each thing that's wrong is one problem: what it is, what it's
  about, since when, how many times, why it happens, and a button that fixes it. Repeats
  only add to its count. It ends by itself when the thing works again.
- **A timeline that tells the story.** What Seymour did, in summaries ("Checked 200
  feeds and found 37 new items"), and the moments each problem started, got worse and
  ended.
- **Request details for diagnosis.** Every network request (where, how long, what came
  back), kept for a week. Each problem keeps the last five requests about it for good.
- **Codes and values, not sentences.** Entries store a code and its values; the words
  come from [one catalog](#the-catalog). They read the same everywhere, can be
  translated, and name a feed as it's called now.

A simulated year for a 200-feed library takes **4.5 MB** this way, against **165 MB**
for one line per thing kept forever, and every view of the Logs tab opens in under 3 ms
([measured](#measured-a-year-for-a-200-feed-library)).

## What you see

### The Logs tab

Three parts, top to bottom.

**1. Needs attention:** problems that are errors, most recent first. Each is a card:

```
● Error · Feeds                                       Since Oct 20, 9:00 AM · 14 times
The address for The Verge doesn't work any more: the site says it's gone (404)
Sites sometimes move or rename their feed. Seymour can look for it on the site.

[ Find its new address ]   Unsubscribe                          Details ⌄    Hide
```

- **The message** says what's wrong, naming the feed, item or service. Selecting the
  name opens it.
- **Since and how many times**, so a one-off is clearly different from something that's
  been failing for a week.
- **The tip** says why it happens and what to do, in a sentence or two.
- **The buttons** do the fix: the main one first, an alternative beside it. They go
  straight to the screen or action that fixes it, already pointed at the right feed or
  setting.
- **Details** opens what a helper would ask for: the technical detail of the latest
  occurrence (the server's answer, the error), the last five requests (time, through
  Seymour's server or from this device, the answer, how long), first and last seen, and
  **Copy details** for asking someone for help.
- **Hide** takes it out of the list while it lasts. It's still counted, and if it ends
  and happens again it comes back.

When there's nothing to fix, the section says so: "Nothing needs attention."

**2. Worked around:** problems that are warnings. Seymour handled them (a slow feed, a
feed checked from your device because its site blocks Seymour's server), so this
section is collapsed, showing only how many. Opened, its cards look the same.

**3. Timeline:** everything else, newest first, grouped by day. Each entry is one line:
the time, the level, the area, the message, and how long it took. Entries that joined
up show it: "Synced with Dropbox: sent 212 changes, received 37 changes · 14 times,
9:02–9:58 AM". Selecting an entry opens its detail; a problem's entries link to its
card.

Above the timeline:

- **Search**, across problems, entries and request details: a feed's name, a word from a
  message, a host. Problems that match come first.
- **Filters:** level, area, feed, and time range. Debug is off in the view unless you
  turn it on, so request details only appear when you ask for them.
- **Export** the current view as text, CSV or JSON, with addresses already cleaned (see
  [Privacy](#privacy)).
- **Clear** empties the log, except problems that are still happening.

### Everywhere else

- **The Logs tab's icon** shows how many problems need attention.
- **Feeds table:** a failing feed has a badge in the level's color; its settings panel
  has an Activity section with its problems, its timeline entries, and the last week's
  requests for it.
- **Feed health center:** every open feed problem, plus quiet feeds, each with its fix.
- **Dashboard:** the Recent problems widget lists problems seen in the last 7 days.

### Levels

| Level | Color | Means | Where it goes |
| --- | --- | --- | --- |
| Error | #D11515 | Something failed and needs you, or keeps failing | A problem, under Needs attention |
| Warning | #E17F0E | Something went wrong and Seymour worked around it or will retry | A problem, under Worked around |
| Normal | #2F9E44 | Something worked | The timeline |
| Debug | #FCFF42 | Detail for diagnosis: each request and its timing | Request details, shown in the timeline when Debug is on |

The level is always shown by an icon and its name too, not by color alone; Debug's
yellow is used only as a dot with an outline, since it's unreadable as text on a light
background.

The areas are the Requirements' list: Feeds, Items, Organize, Offline and storage, Sync,
Downloads, Connections, Data and App.

## How a problem lives

1. **It starts** the first time something goes wrong: a problem is opened, with one
   timeline entry ("The Verge couldn't be reached: no answer within 30 seconds").
2. **It counts.** Each time it happens again, its count, last-seen time, latest detail
   and last five requests are updated. No new timeline entry.
3. **It can get worse.** Some warnings become errors if they keep happening, and that
   adds one timeline entry ("... still happening, now needs attention"). A feed that
   can't be reached three times over a day, or sync failing ten times over a day, moves
   from Worked around to Needs attention. A warning can also start as an error when it's
   serious from the outset, such as space dropping below the stop-downloads level.
4. **It ends:**
   - **On its own**, when what fixes it happens: the feed is checked successfully, sync
     works, space is freed. The timeline says so: "The Verge is working again (it
     happened 14 times)".
   - **By you**, closing it after fixing something yourself.
   - **By going quiet:** a warning that hasn't happened for 30 days closes itself ("No
     longer happening: ..."). Errors never close this way; they wait for a fix or for
     you.
5. **If it happens again** after ending, it's a new problem with its own story.

There is only ever one open problem per kind and subject. The database enforces this, so
a feed has at most one "couldn't be reached" problem at a time, however often it fails.

## The catalog

Every code, as the app shows it, with example values. Problems open a card; events go
straight to the timeline. This list is generated from
[`db/log-catalog.js`](../db/log-catalog.js), and a test checks that it covers every
code there.

### Feeds

| Problem | Level | Message, for example | Tip | Buttons |
| --- | --- | --- | --- | --- |
| `feed.unreachable` | Warning; Error after 3 times over a day | The Verge couldn't be reached: no answer within 30 seconds | The site may be down or slow. Seymour tries again at each check; if it keeps failing for a day, the site may have moved or closed. | Check now, Find its new address |
| `feed.gone` | Error | The address for The Verge doesn't work any more: the site says it's gone (404) | Sites sometimes move or rename their feed. Seymour can look for it on the site. | Find its new address, Unsubscribe |
| `feed.refused` | Error | The Verge refused the request (403) | The site blocks feed readers or needs you to sign in. A private feed's address may have expired; get a new one from the site. | Open the site, Change the address |
| `feed.closed-to-readers` | Error | reddit.com has closed its feeds to outside apps, so r/selfhosted can't be followed any more | Only the site can change this. The items you already have stay in your library; unsubscribe to stop checking. | Unsubscribe, Open the site |
| `feed.relay-refused` | Warning | theverge.com turned away Seymour's server, so The Verge is checked from this device instead | Nothing to do. Some sites block servers that fetch for many people; checking from your device works wherever the site allows it. | None needed |
| `feed.not-a-feed` | Error | The address for The Verge now leads to a web page, not a feed | The site probably changed its design. Seymour can look for the feed on the new page. | Find its new address |
| `feed.unreadable` | Warning; Error after 3 times over a day | Parts of The Verge couldn't be read: an item has no title or link | The feed has a formatting mistake. Seymour reads what it can; only the site can fix the rest. | Check now, Open the feed |
| `feed.slow` | Warning | The Verge took 14 seconds to answer | Nothing to do unless it starts timing out. Seymour gives up after the time limit in Updates settings. | Change the time limit |
| `feed.fallback` | Warning | The feed file for The Verge didn't work, so Seymour used the Wayback Machine instead | Nothing to do: new items still arrive. | None needed |
| `feed.quiet` | Warning | The Verge hasn't posted anything since March 3 | It may have stopped publishing or moved somewhere else. Unsubscribe if you no longer need it. | Find its new address, Unsubscribe |
| `feed.duplicate` | Warning | You're subscribed to The Verge twice | Two devices added it at the same moment, or under different addresses. Merging keeps every item, with its filing and tags. | Merge them |
| `feed.older-items-stopped` | Warning | Fetching older items for The Verge stopped after 1,800 items: the archive timed out | The archive stopped answering. Seymour can carry on from where it stopped. | Continue |

| Event | Level | Message, for example | Repeats |
| --- | --- | --- | --- |
| `feeds.checked` | Normal | Checked 200 feeds and found 37 new items; 2 couldn't be checked | Each its own entry |
| `feed.added` | Normal | Subscribed to The Verge and found 48 items | Each its own entry |
| `feed.unsubscribed` | Normal | Unsubscribed from The Verge and moved its 310 items to the Trash | Each its own entry |
| `feed.deleted` | Normal | Moved The Verge to the Trash with its 310 items | Each its own entry |
| `feed.resubscribed` | Normal | Resubscribed to The Verge and restored 42 deleted items | Each its own entry |
| `feed.started-fresh` | Normal | Resubscribed to The Verge as a new copy; the old one is in the Trash | Each its own entry |
| `feed.type-changed` | Normal | Changed The Verge from Video to Podcasts and moved its 86 items | Each its own entry |
| `feed.address-updated` | Normal | The Verge moved to a new address, so Seymour now checks feeds.theverge.com/rss | Each its own entry |
| `feed.older-items` | Normal | Fetched 1,800 older items for The Verge from the Wayback Machine | Each its own entry |
| `feed.type-detected` | Debug | Detected The Verge as Podcasts: audio files in 20 of 20 items | Each its own entry |

### Items

| Problem | Level | Message, for example | Tip | Buttons |
| --- | --- | --- | --- | --- |
| `item.full-text-failed` | Warning | Whole articles from theverge.com couldn't be fetched, so its items show the feed's summary | The site blocks this or needs you to sign in. Opening an item's original always works; if it keeps happening, turn off whole articles for that feed. | Open the original, Feed settings |
| `item.link-dead` | Warning | The link for "Ten tips for tomatoes" no longer works (404) | The page was moved or removed. The Wayback Machine may have a saved copy. | Open a saved copy |
| `episode.unplayable` | Warning | "Episode 214: Carnivorous plants of Borneo" couldn't play: the podcast's server didn't send it | The podcast's server didn't send the audio, or this browser can't play its format. Plain-http episodes already go through Seymour's server; the episode's own page may have another way to listen. | Open the original |
| `video.unplayable` | Warning | "The bridge that shouldn't stand" can't play inside Seymour: its owner doesn't let it play outside YouTube | Some videos only play on YouTube itself: their owners turn off playing elsewhere, or they're removed, private or limited by age or country. It may still play there. | Open on YouTube |

| Event | Level | Message, for example | Repeats |
| --- | --- | --- | --- |
| `item.added-by-hand` | Normal | Saved "Ten tips for tomatoes" | Each its own entry |
| `items.marked` | Normal | Marked 120 items as read | Join one entry within 10 minutes |
| `items.deleted` | Normal | Moved 120 items to the Trash | Join one entry within 10 minutes |
| `items.cleaned-up` | Normal | Deleted 1,200 items older than 2 years for good, as set in Storage settings | Each its own entry |
| `items.refreshed` | Normal | Fetched YouTube's details again for 412 items, as its rules ask every 30 days; 3 items no longer on YouTube kept only your own marks and notes | Each its own entry |
| `items.type-changed` | Normal | Changed 12 items to Video | Join one entry within 10 minutes |
| `trash.restored` | Normal | Restored 3 things from the Trash | Join one entry within 10 minutes |
| `trash.deleted` | Normal | Deleted 3 things from the Trash for good | Join one entry within 10 minutes |
| `trash.emptied` | Normal | Emptied the Trash: 412 things deleted for good, freeing 1.4 GB | Each its own entry |

### Organize

| Problem | Level | Message, for example | Tip | Buttons |
| --- | --- | --- | --- | --- |
| `rule.broken` | Error | Rule "Deals" couldn't run: it files items under Gadgets, which was deleted | It names a category, tag or feed that no longer exists, or its pattern isn't valid. | Edit the rule |
| `organize.duplicate-name` | Warning | Two topics are called Home lab under Technology › Networking | They were made on two devices at once, or one was renamed to match the other. Merging moves everything into one. | Merge them, Rename one |
| `organize.lost-parent` | Warning | Home lab lost its subcategory when that was deleted on another device | Its items are kept. Choose where it belongs now. | Choose where it goes |

| Event | Level | Message, for example | Repeats |
| --- | --- | --- | --- |
| `organize.renamed` | Normal | Renamed subcategory Tech to Technology | Each its own entry |
| `organize.moved` | Normal | Moved 86 items to Technology › Networking | Each its own entry |
| `organize.deleted` | Normal | Moved subcategory Gadgets to the Trash with 40 items | Each its own entry |
| `rule.applied` | Normal | Rule "Deals" changed 14 items | Join one entry within 60 minutes |

### Offline and storage

| Problem | Level | Message, for example | Tip | Buttons |
| --- | --- | --- | --- | --- |
| `storage.low` | Warning; Error below the stop-downloads level | Seymour has 700 MB of space left on this device | New downloads stop below the level in Storage settings. Removing offline items you've finished with frees space fastest. | Open Storage |
| `storage.not-protected` | Warning | This browser may clear Seymour's offline items when the device runs low on space | Installing Seymour as an app usually lets it keep them. On iPhone, add it to the Home Screen. | Install Seymour, Ask again |
| `storage.items-cleared` | Error | The browser removed 14 offline items (1.2 GB) to free space | Your items, filing and settings are safe; only the offline copies are gone. | Download them again |

| Event | Level | Message, for example | Repeats |
| --- | --- | --- | --- |
| `offline.kept` | Normal | Kept 12 items offline (46 MB) | Join one entry within 10 minutes |
| `offline.removed` | Normal | Removed 30 offline items, freeing 2.0 GB | Join one entry within 10 minutes |

### Sync

| Problem | Level | Message, for example | Tip | Buttons |
| --- | --- | --- | --- | --- |
| `sync.signed-out` | Error | Seymour can't reach your Dropbox any more: access has expired | Reconnecting takes a moment. Changes made on this device meanwhile are kept and sync afterward. | Reconnect |
| `sync.unreachable` | Warning; Error after 10 times over a day | Couldn't sync with Dropbox: no internet connection; 12 changes waiting on this device | Your changes are safe on this device and sync when the connection returns. | Sync now |
| `sync.full` | Error | Your Dropbox is full, so changes can't be saved there | Free some space in it, or turn off syncing media files. | Open Dropbox, Sync settings |
| `sync.locked` | Error | This device needs the library's passphrase to keep syncing | Enter the passphrase used on your other devices. Without it, nobody can read the library, Seymour included. | Enter passphrase |
| `sync.gone` | Error | The library was deleted from Dropbox | This device keeps its copy. Disconnect it, then connect again to start a new library. | Sync settings |
| `sync.damaged-file` | Warning | A sync file from Galaxy S21 was damaged and skipped | Nothing to do: that device writes it again. | None needed |
| `sync.newer-version` | Warning | Galaxy S21 uses a newer version of Seymour | Update this device so both handle the library the same way. | Update Seymour |
| `sync.removed` | Warning | The computer removed this device from syncing | This device keeps its library as it was. To sync it again, connect it in Settings → Sync and devices. | Sync settings |

| Event | Level | Message, for example | Repeats |
| --- | --- | --- | --- |
| `import.brought` | Normal | Brought in from Todoist: 128 tasks into 3 projects | Each its own entry |
| `import.undone` | Normal | Undid the import from Todoist: 131 things moved to the Trash | Each its own entry |
| `backup.made` | Normal | Made a backup of the whole library (18 MB) | Each its own entry |
| `backup.restored` | Normal | Restored the library from a backup made on Pixel | Each its own entry |
| `files.synced` | Normal | Files through your cloud: 3 sent, 1 brought to this device, 1 removed | Each its own entry |
| `sync.restored-everywhere` | Normal | Restored the library on every device; the others start again from it at their next sync | Each its own entry |
| `sync.restored-elsewhere` | Normal | Pixel restored the library from a backup; this device starts again from it | Each its own entry |
| `sync.synced` | Normal | Synced with Dropbox: sent 212 changes, received 37 changes | Join one entry within 60 minutes |
| `sync.connected` | Normal | Connected to Dropbox, library "Personal" | Each its own entry |
| `sync.disconnected` | Normal | Disconnected from Dropbox; this device's copy was kept | Each its own entry |
| `sync.reloaded` | Normal | This device was away for 45 days, so it reloaded the library and kept its 23 changes | Each its own entry |
| `sync.started` | Normal | Started from a copy of the library in Dropbox and kept the 12 changes made on this device | Each its own entry |
| `sync.device-removed` | Normal | Removed Galaxy S21 from the library; it stops syncing the next time it opens | Each its own entry |
| `sync.passphrase-removed` | Normal | The library's passphrase was removed; its files are written again without encryption | Each its own entry |
| `sync.folder-deleted` | Normal | Deleted the library from the cloud: 214 files | Each its own entry |
| `sync.cleared` | Normal | Cleared what came from other devices; kept the 3 changes made here and not yet synced | Each its own entry |
| `sync.passphrase-changed` | Normal | Changed the library's passphrase; other devices keep syncing without asking | Each its own entry |

### Downloads

| Problem | Level | Message, for example | Tip | Buttons |
| --- | --- | --- | --- | --- |
| `download.failed` | Error | "Vergecast: The phones of 2026" didn't finish downloading: the connection dropped | What arrived so far is kept, and trying again carries on from there. | Try again |
| `download.no-space` | Error | "Vergecast: The phones of 2026" wasn't downloaded: it needs 153 MB and 700 MB is free | Free some space, or save it to the device's Downloads folder instead. | Free up space, Save to device |
| `download.file-changed` | Warning | "Vergecast: The phones of 2026" changed on the podcast's server during the download, so Seymour started it again | Nothing to do. Podcasts often insert different ads in each download. | None needed |
| `download.convert-failed` | Error | "Vergecast: The phones of 2026" couldn't be converted to MP3 | The episode as published is still available. | Download as published |

| Event | Level | Message, for example | Repeats |
| --- | --- | --- | --- |
| `download.done` | Normal | Downloaded "Vergecast: The phones of 2026" (153 MB, MP3) | Each its own entry |

### Connections

| Problem | Level | Message, for example | Tip | Buttons |
| --- | --- | --- | --- | --- |
| `connection.shared-limit` | Warning | Seymour's shared YouTube allowance is used up until 8:00 PM | Video lengths and channel history wait until then. Adding your own free YouTube key lifts the limit. | Add your own key |
| `connection.key-rejected` | Error | Your YouTube key was rejected: it has expired | Check it was copied in full and is still active in your YouTube account. | Edit the key |
| `connection.unavailable` | Warning | YouTube isn't answering | Nothing to do: Seymour tries again later. | None needed |
| `connection.paused` | Warning | Seymour has paused SponsorBlock for now: it isn't working right now | Nothing to do: it comes back by itself, with no update. It should be back about 8:00 PM. | Open Connections |
| `connection.own-limit` | Warning | Your own YouTube key's allowance is used up until 3:00 AM | Video lengths and channel history wait until then. Removing your key uses Seymour's shared allowance meanwhile. | Edit the key |
| `relay.unreachable` | Warning | Seymour's server can't be reached, so feeds are checked from this device where sites allow it | This is usually brief. Feeds that only work through Seymour's server wait until it's back. | Check now |
| `relay.device-limit` | Warning | This device reached today's limit on Seymour's server; feeds that need it resume at 8:00 PM | Checking feeds less often keeps you under the limit. | Check less often |

A used-up shared allowance ends when the service answers again or when Seymour's server
stops marking it over its limit, whichever comes first. A pause ends when the server stops
marking it.


### Data

| Problem | Level | Message, for example | Tip | Buttons |
| --- | --- | --- | --- | --- |
| `import.partial` | Warning | Imported 240 items from subscriptions.opml; 3 items couldn't be read | The skipped items are listed in the details. The rest imported normally. | Show skipped items |
| `import.failed` | Error | Couldn't import subscriptions.opml: it isn't an OPML file or a Seymour backup | Make sure it's an OPML file or a Seymour backup, and that it isn't damaged. | Choose another file |
| `export.failed` | Error | Couldn't save the export: the device is full | Check there's space on the device, then try again. | Try again |

| Event | Level | Message, for example | Repeats |
| --- | --- | --- | --- |
| `data.imported` | Normal | Imported 240 items from subscriptions.opml | Each its own entry |
| `data.exported` | Normal | Exported the current view to seymour-items.csv | Each its own entry |

### App

| Problem | Level | Message, for example | Tip | Buttons |
| --- | --- | --- | --- | --- |
| `app.error` | Error | Something went wrong in Organize: a list didn't load | Reloading usually fixes it. If it keeps happening, sending a report helps get it fixed. | Reload, Send a report |
| `app.database-repaired` | Warning | Seymour found damage in its database on this device and repaired it from the copy in your Dropbox | Nothing to do. If this happens often, the device's storage may be failing. | None needed |
| `app.update-failed` | Warning | An update to Seymour couldn't be installed: the download was interrupted | Seymour keeps working on the current version and tries again later. | Try again |

| Event | Level | Message, for example | Repeats |
| --- | --- | --- | --- |
| `settings.changed` | Normal | Changed Items per page from 200 to 100 | Join one entry within 10 minutes |
| `app.updated` | Normal | Updated Seymour to version 1.2.0 | Each its own entry |
| `app.debug` | Debug | Type scores: Podcast 0.92, Blog 0.05 | Each its own entry |

## Keeping it small and fast

1. **Codes and values instead of sentences.** "Checked 200 feeds and found 37 new items"
   is stored as `feeds.checked` plus three numbers. That's about the size of the
   sentence; the gain is that it can be translated, and the wording can improve later
   without old entries going stale. The savings come from the rest of this list.
2. **Problems count instead of repeating.** A feed failing hourly all year is one row
   with a count of 2,920, not 2,920 rows.
3. **Routine events join up.** Syncs within an hour, items marked within 10 minutes, and
   a setting changed several times become one entry with a count. Any code writing more
   than 30 entries in a minute (a runaway, say) folds the rest the same way.
4. **Summaries, not lists.** One "Checked 200 feeds" entry per refresh, not one per feed;
   each feed's request is in the request details for the week, if needed.
5. **Request details expire.** They're kept for 7 days (adjustable from 1 to 30) and never
   more than 50,000. Each problem keeps its last five requests, captured from memory, so
   they survive even when request details aren't recorded at all.
6. **Written with the work.** Log entries go into the same database transaction as the
   refresh or sync they describe, so logging adds no writes of its own. A feed check
   that works costs nothing extra: the logbook knows which subjects have open problems
   and only looks when one does.
7. **Clean-up is cheap.** Once a day: a few seconds after Seymour opens if a day has passed
   since the last, then every day while it stays open (core/housekeeping.js). Request
   details are stored in time order, so old ones are removed from the start without a
   time index.
8. **Technical detail is capped** at 4 KB per entry.

## How long things are kept

| What | Kept | Setting |
| --- | --- | --- |
| Request details and debug entries | 7 days, at most 50,000 | Logs › Keep request details for: 1 to 30 days |
| Normal, warning and error entries | Forever | Logs › Keep log entries for: forever, or 1 day to 1 year |
| Problems still happening | Until they end | |
| Problems that ended | As long as log entries | |
| Warnings no longer happening | Close themselves after 30 days | |

"What to record" stays as the Requirements set it, default Everything. Turning it down
skips writing below that level; problems are still tracked, so fixes still appear. The
setting keeps the lowest level written (Error, Warning, Normal or Debug), and the tab in
charge hands it to its logbook as the library opens and whenever it changes (v0.5).

## Privacy

- The log stays on the device. Nothing in it is sent anywhere unless you export or copy
  it yourself.
- **Addresses are cleaned before they're stored:** host and path only. Query strings,
  user names and passwords are dropped, and any part of a path that looks like a key or
  token (16 or more characters mixing letters and digits) is stored as •••. A private
  calendar's secret address can't leak through a shared log.
- Items are named by title only; their text is never logged.
- Keys, sign-in tokens and passphrases are never logged.

## Measured: a year for a 200-feed library

`npm run measure:logs` simulates 365 days: Seymour open 8 hours a day, 200 feeds checked
hourly, sync checking every minute, article fetches, lookups and downloads, with 5 feeds
failing all year, 6 failing now and then, 2 slow ones, failed article fetches, and a
monthly sync sign-out and app error. It writes the same year both ways in SQLite's
WebAssembly build, on the development machine (the Pixel 3a is roughly 4 to 5 times
slower).

| | Designed | One line per thing, forever |
| --- | --- | --- |
| Size after a year | 4.5 MB | 165 MB, and growing by that much each year |
| Rows | 11,969 timeline entries, 1,221 problems (9 open), 15,129 request details (last 7 days) | 850,117 |
| Writing a 200-feed refresh, with its requests and problems | 10.7 ms | |
| Daily clean-up | 3.1 ms | |
| Needs attention | 0.2 ms | |
| Timeline, newest 200 | 2.5 ms | |
| Errors only, the whole year | 2.7 ms (18 entries) | 10.3 ms (5,864 error lines) |
| One feed's problems, entries and requests | 0.07 ms | |
| Search the last 90 days | 10–24 ms | 54 ms |

At the end of the simulated year, Needs attention shows exactly the six things that
are actually wrong: the two feeds whose addresses are gone, the three that can't be
reached, and the recurring app error, each with its count and its fix. Worked around
holds three: the two slow feeds, and the one news site that blocks whole articles. The
plain log has 5,864 error lines for the same six problems.

## For Phase 3

- [`db/logbook.js`](../db/logbook.js) is the logging interface:
  - `event(code, values)` for something that happened
  - `problem(code, values, { feedId })` for something wrong
  - `clear(signal, { feedId })` when something works again
  - `request({...})` for each network request
  - `close`, `dismiss`, `purge`, `clearAll` and `searchLog`
- Every part of the app reports through it, by code. A new kind of entry is a new catalog
  entry. Codes are never removed or reused, so old entries always read correctly.
- The catalog's words move into the translation files when translation arrives; its
  structure stays.
- Each fix action in the catalog maps to a screen or command (`core/fixes.js`, v0.5);
  `core/connections.test.js` walks the catalog and `app/app.test.js` presses every fix.
  Merge them and Send a report show no button until merging and crash reports exist.
- Crash reports stay separate and opt-in. The "Send a report" button on an app error
  appears only when reports are turned on.
