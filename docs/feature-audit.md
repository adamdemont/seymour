# Features tab audit (November 24, 2026)

Every v1 row of the Features tab (docs/features.json, 320 rows) checked against the app on
main: its words in the catalog, the screens and settings that carry it, and the code
behind them. Most rows are in the app. This lists the ones that aren't, or are only partly,
with what closing each takes. Rows are by their Features number.

How it was checked: each row's promises looked for by name in the catalog and the code,
and the doubtful ones opened in the app. A row counts as present when a person can do what
it says; "partly" says what's missing.

## Built since the audit

Everything the audit listed as buildable, apart from the rows under "Still missing" below,
went in on November 24, with what a second look that day found (7.2, 10.11, 12.5, 11.12,
11.3.3).

| Row | What | PR |
| --- | --- | --- |
| 0.6.4, 0.6.1 | Column header menus; columns dragged into order | #295 |
| 0.16.1, 12.3 | Accent color and density | #294 |
| 12.3 | Labels on icons | #310 |
| 0.1.2, 12.2, 12.15 | How long Undo stays; how long to wait for an answer | #303 |
| 12.2 | Check sources: the refresh schedule, for sources without their own | #313 |
| 0.15.2, 6.2.8 | The players' keys; the reader's f, t and v | #293 |
| 6.2.5 | Earlier articles from your library at the end of an article | #296 |
| 0.14.5, 9.9 | Translate on request, on the device | #297 |
| 8.2.2 | Summarize new replies, on the device | #298 |
| 0.18.2 | The requests log | #301 |
| 0.14.3 | Links: the site, Seymour's preview or the reader, with a per-site list | #307 |
| 12.12, 12.16 | Clear history by kind; Recent changes; a settings file | #299 |
| 5.1.1, 5.5.3, 5.6.1 | The task timer, and Tasks' stats (the audit missed 5.6.1's stats as a whole) | #302 |
| 4.4, 7.4, 11.6 | Archive rules; a printable agenda; a channel's learned schedule | #300 |
| 10.2.3 | Ad-skip memory per show | #311 |
| 10.2.5 | Clips | #305 |
| 10.8 | Listening stats (all of them were missing, not only time saved; Recently played is in the stats sheet rather than More) | #309 |
| 11.5.2 | Series detection with Watch in order | #304 |
| 12.7 | A daily digest time for notifications | #306 |
| 7.2.8 | The weather line on an in-person event's page, from MET Norway | #317 |
| 7.1.1 | Events' Map view, with OpenFreeMap's map pictures | #318 |
| 0.2.3, 12.9 | On mobile data, sync as usual or wait for Wi-Fi | #319 |
| 7.2 | The map on an event's page: Show the map, or always | #321 |
| 10.11, 12.5 | Podcasts' and the player's settings: played at, new episodes into Up next and told about, a sleep timer as you press play, downloads on Wi-Fi only | #322 |
| 12.15 | Most items kept from each source (Settings, Advanced): older read items with nothing of yours go to the Trash after a check | #324 |
| 11.12, 11.3.3 | Videos' settings (speed, watched at, the next video, captions, Shorts, unwatched kept per channel, Up next, streams and premieres told about); frames as you point and the data saver | #323 |
| 0.2.1, 12.9 | What syncs, as switches: your reading, tasks and projects, the journal and settings, each kept on this device both ways while off, settling when it's back on | #327 |

## Still missing, buildable in the web app

Nothing from the audit's first two looks. The Settings rows the third look found are below.

## Third look: the Settings rows (November 24)

The second look found settings missing in Podcasts and Videos, so every row of group 12 was
checked again, phrase by phrase, against the settings list (app/settings-list.js) and the
catalog. These promises weren't in the app. None needs Adam; each is built or reworded now.

| Row | Not built yet | Done |
| --- | --- | --- |
| 12.1 | A show's or source's own setting saying Default (1.0×) when it's inherited, with Reset to default and Where this applies | Built: a show's speed says what it inherits, with Reset to default (#328) |
| 12.2 | Language; date and time format; catch-up rules per section | Built: date and time format, as in the US or the device's region, a 12- or 24-hour clock, the date's order, the week's first day shared with Events (#328). Reworded: English for now; catch-up rules dropped, since Mark all read, Articles' older than and Forums' quiet after are the sections' own |
| 12.5 | A captions language fallback order (one language is chosen, #323) | Reworded to "captions language" |
| 12.7 | Each kind of notification on or off and how (badge, notification or the digest); a log of recent notifications | Built: recent notifications on the device, with Clear, and With a sound (#328). Reworded to what's there: per source, each section's defaults, the digest, the badge |
| 12.8 | Weather, maps and on-device translation listed in Connections with what each is for; granted scopes with Reduce | Built: What else Seymour reaches, in Connections (#328). Reworded: the accounts that exist (Mastodon, Bluesky); scopes are already the fewest each asks |
| 12.10 | A ceiling on downloads per section; auto-clean of finished downloads; Clear thumbnails, Clear the transcripts index, Clear everything downloaded except favorites | Built: the most kept per section, a finished favorite's downloads let go after the days set, downloads waiting while nearly full, the warning's threshold, downloads by kind, Clear transcripts and Clear read articles' whole text, on this device only (#329). Reworded: thumbnails and video aren't kept (they load from their sites), and only favorites download, so "except favorites" became what each Clear keeps |
| 12.12 | Optional anonymous crash reports | Reworded to "no crash reports": there's no server to send them to |
| 12.14 | Captions size and background; transcript as the primary view; focus ring; tap target size; screen-reader hints | Built: the focus ring always, transcripts first (#328). Reworded: tap targets are Large controls; captions are styled by the video's player; screen readers' own hints setting |

## Decided November 24

What the audit had listed for Adam, settled on his go-ahead to use best judgment. Each is
on the plan's Waiting on you tab, ticked, with what was decided.

| Row | Decision |
| --- | --- |
| 7.1.1 | Map pictures from OpenFreeMap: no account, no key, no cookies, and no addresses kept in its logs. This had already been chosen in the plan's New direction; the audit missed it. Built in #318. |
| 7.2.8 | Weather from MET Norway (free, CC BY 4.0, asks only for a contact in the User-Agent). Open-Meteo was already on the Excluded tab for its non-commercial terms. Built in #317. |
| 10.5.1 | Moved to Later, wording kept: no open source publishes how often each episode is played. It comes back if the Podcast Index or Podcasting 2.0 starts to. |
| 12.15 | "Relay address" taken out of Advanced. Running your own Seymour, app and relay together, is how it already works; the README now has Running your own. |
| 0.1.2, 12.2 | Confirmations aren't a setting: Seymour asks before little (emptying the Trash, Clear on disconnect, a restore that replaces) and offers Undo for the rest, with Undo's length a setting. 12.2 now says so. |
| 0.2.3, 12.9, 10.2.4, 10.8, 10.11, 12.5, 11.3.3, 11.12, 11.10, 5.7, 7.2.3 | Reworded or moved as proposed below; 10.2.4 (even out the volume) moved to Later, and skip silence with volume boost became Later row 10.12. |

## Still needs Adam

| Row | Why |
| --- | --- |
| 13.1, 13.3, 13.4 | Google Drive, OneDrive and Box sync need app registrations in Adam's name (later, by his choice). |

## Not possible in a web app as written

Each needed the Features row reworded, or a different way to the same end. All of them were
reworded on November 24 (docs/features.json), mostly as proposed here.

| Row | Why | Proposed wording |
| --- | --- | --- |
| 0.2.3, 12.9 | A web page can't reliably tell cellular from Wi-Fi (only Chrome on Android says). | "On a metered connection, where the browser says so" |
| 10.2.4, 10.8, 10.11, 12.5 | Even out the volume, skip silence (and the time it saves, in listening stats) and volume boost need the audio's samples, which other sites' audio doesn't allow a web page to read. | Keep for shows whose host allows it; say so on the others |
| 11.3.3, 11.12 | YouTube's player no longer lets a page choose the quality. | "Data saver stops previews and autoplay on a metered connection" |
| 11.10 | Picture in picture can't be started for another site's embedded player. | Drop "Picture in picture" from the menu; the platform's own button does it |
| 5.7 | A web app can't put a widget on a phone's home screen. | "A Tasks shortcut on the installed app's icon" (app shortcuts work) |
| 7.2.3 | A leave-by reminder needs travel times from a routing service with an account. | Move to Later, or "a reminder an hour before, with Directions" |

## The earlier ideas (November 24)

The redesign's list of earlier ideas, settled on the same go-ahead. Kept, as Later rows:
0.19 Privacy options, 0.20 A pop-out player, 0.21 Category suggestions, 6.7 Where it's
discussed, 6.8 Archived copies of dead links, 6.9 Article summaries, 6.10 Pages without
feeds, 6.11 Topic feeds (GDELT), 7.7 Leave-by reminders, 7.8 Public holidays, 7.9 Mobilizon
search, 10.12 Skip silence and volume boost, 11.13 Better titles and thumbnails (DeArrow),
13.9 A shared library. Already built: starter packs (as starter sets).
Brought forward and built since: 6.9 Article summaries (#333), 6.7 Where it's discussed
(#334, Hacker News and Lemmy; Lobsters later), 0.20 A pop-out player (#335), 6.8 Archived copies of dead links (#336), 0.21 Category suggestions (#337), 7.8 Public holidays (#338, the United States' for now), 6.11 Topic feeds (#339), 11.13 Better titles and thumbnails (#340), 0.15.3 Rebinding (#343), 6.10 Watching a page (#344) and part of a page as a feed (#345), 0.19 Lock Seymour (#346) and private categories, kept off Home (#348) and blurred in the lists (#349), and pausing history (#350).

Dropped, on the plan's Excluded tab:

- GitHub Discussions as a forum: it needs a token for every read, and has no feeds.
- Look up a word: the browser and the phone already do it on any selected text.
- Converting audio formats: nothing a person asked for, and heavy on a phone.
- Detecting a source's type with AI and your own key: Seymour's own detection covers it
  without sending the address anywhere.
- Sending to Notion, OneNote, Obsidian, Wallabag, Linkding, Raindrop.io or Readwise: the
  Share button and the Markdown export already reach them, and each API needs a
  registration.
- Publishing a category or tag as a feed or a blogroll: OPML export and shared reading
  lists cover it without a server.

Ticketmaster and SeatGeek wait on Ticketmaster's answer to the October 26 email (SeatGeek's
key was already taken out).
