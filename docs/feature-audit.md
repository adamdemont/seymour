# Features tab audit (November 24, 2026)

Every v1 row of the Features tab (docs/features.json, 320 rows) checked against the app on
main: its words in the catalog, the screens and settings that carry it, and the code
behind them. Most rows are in the app. This lists the ones that aren't, or are only partly,
with what closing each takes. Rows are by their Features number.

How it was checked: each row's promises looked for by name in the catalog and the code,
and the doubtful ones opened in the app. A row counts as present when a person can do what
it says; "partly" says what's missing.

## Missing or partly there, buildable in the web app

These need nothing from Adam. They're in rough order of how much a person would notice.

| Row | What's missing | Size |
| --- | --- | --- |
| 0.6.4, 0.6.1 | Column header menus (sort, hide, move, filter by this column); columns dragged to reorder | Medium |
| 0.16.1, 12.3 | Accent color and density; labels on icons | Medium |
| 0.1.2, 12.2 | Undo duration (the toast's time) as a setting; confirmations; refresh schedule as one setting | Small |
| 12.15 | Advanced: relay address, request timeout, items kept per source | Small |
| 0.15.2 | The player's keys (space, arrows, j, k, l, f, t, p, c) | Small |
| 6.2.8 | Reader keys f, t and v (whole article, Add Task, the Aa view) | Small |
| 6.2.5 | Related: earlier articles from your library at the end of an article | Medium |
| 0.14.5, 9.9 | Translate on request, with the browser's own on-device translator where it has one | Small |
| 8.2.2 | Summarize new replies, on the device, where the browser has a summarizer | Small |
| 0.18.2 | The requests log (the table is there; nothing writes or shows it) | Medium |
| 0.14.3 | Links: open in Seymour's reader or the browser, with a per-site list | Medium |
| 0.2.1, 12.9 | What syncs, as switches | Medium |
| 12.12 | Clear history per kind (searches, playback, watched, reading progress) | Small |
| 12.16 | Settings history (the last 20 changes, with Undo); Export and Import settings | Medium |
| 5.1.1, 5.5.3, 5.6.1 | Start timer on a task, and time logged in Tasks' stats | Medium |
| 4.4 | Archive rules for done projects (30, 90 or 365 days, or never) | Small |
| 7.4 | A printable agenda for a week or a trip | Small |
| 10.2.3 | Ad-skip memory per show (offered after the same stretch is skipped twice) | Medium |
| 10.2.5 | Clips: a shareable range of an episode | Medium |
| 10.8 | Time saved by speed in listening stats | Small |
| 11.5.2 | Series detection with Watch in order | Medium |
| 11.6 | A channel's learned upload schedule | Small |
| 12.7 | A daily digest time for notifications | Medium |

## Needs Adam

| Row | Why |
| --- | --- |
| 7.1.1 | Events' Map view needs map pictures from somewhere. OpenStreetMap's own servers don't allow an app's traffic; a tile service (MapTiler, Stadia, Protomaps) has a free tier with an account. Which one is a brand and privacy call. |
| 7.2.8 | Weather for outdoor events: Open-Meteo is free without a key for non-commercial use; Seymour is free, but it's a terms call. |
| 10.5.1 | Most-listened episodes need a Podcast Index key (free, an account). |
| 13.1, 13.3, 13.4 | Google Drive, OneDrive and Box sync need app registrations in Adam's name (later, by his choice). |

## Not possible in a web app as written

Each needs the Features row reworded, or a different way to the same end.

| Row | Why | Proposed wording |
| --- | --- | --- |
| 0.2.3, 12.9 | A web page can't reliably tell cellular from Wi-Fi (only Chrome on Android says). | "On a metered connection, where the browser says so" |
| 10.2.4, 10.11, 12.5 | Even out the volume, skip silence and volume boost need the audio's samples, which other sites' audio doesn't allow a web page to read. | Keep for shows whose host allows it; say so on the others |
| 11.3.3, 11.12 | YouTube's player no longer lets a page choose the quality. | "Data saver stops previews and autoplay on a metered connection" |
| 11.10 | Picture in picture can't be started for another site's embedded player. | Drop "Picture in picture" from the menu; the platform's own button does it |
| 5.7 | A web app can't put a widget on a phone's home screen. | "A Tasks shortcut on the installed app's icon" (app shortcuts work) |
| 7.2.3 | A leave-by reminder needs travel times from a routing service with an account. | Move to Later, or "a reminder an hour before, with Directions" |
