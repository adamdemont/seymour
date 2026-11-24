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
went in on November 24.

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

## Still missing, buildable in the web app

| Row | What's missing | Size | Why it waits |
| --- | --- | --- | --- |
| 0.1.2, 12.2 | Confirmations as a setting | Small | Seymour asks before little and offers Undo instead; which actions to ask about is a product call for Adam (on Waiting on you, with a suggestion) |
| 12.15 | Most items kept per source | Small | It deletes things, so it gets a design pass first: only read items, never favorites or ones with notes, highlights or tasks, through the Trash |
| 0.2.1, 12.9 | What syncs, as switches | Medium | Turning a kind of data off on one device and on on another has to settle cleanly; it needs its own design |

## Needs Adam

| Row | Why |
| --- | --- |
| 7.1.1 | Events' Map view needs map pictures from somewhere. OpenStreetMap's own servers don't allow an app's traffic; a tile service (MapTiler, Stadia, Protomaps) has a free tier with an account. Which one is a brand and privacy call. |
| 7.2.8 | Weather for outdoor events: Open-Meteo is free without a key for non-commercial use; Seymour is free, but it's a terms call. |
| 10.5.1 | Most-listened episodes: the Podcast Index key is set up, but no source publishes listen counts per episode, so the row needs rewording ("Popular episodes, where the feed or the index says") or dropping. |
| 12.15 | Your own relay address: the relay only answers Seymour's own site, and opening it to other sites would make it an open proxy. Suggested rewording: "run your own Seymour, app and relay, from the repository". |
| 13.1, 13.3, 13.4 | Google Drive, OneDrive and Box sync need app registrations in Adam's name (later, by his choice). |

## Not possible in a web app as written

Each needs the Features row reworded, or a different way to the same end.

| Row | Why | Proposed wording |
| --- | --- | --- |
| 0.2.3, 12.9 | A web page can't reliably tell cellular from Wi-Fi (only Chrome on Android says). | "On a metered connection, where the browser says so" |
| 10.2.4, 10.8, 10.11, 12.5 | Even out the volume, skip silence (and the time it saves, in listening stats) and volume boost need the audio's samples, which other sites' audio doesn't allow a web page to read. | Keep for shows whose host allows it; say so on the others |
| 11.3.3, 11.12 | YouTube's player no longer lets a page choose the quality. | "Data saver stops previews and autoplay on a metered connection" |
| 11.10 | Picture in picture can't be started for another site's embedded player. | Drop "Picture in picture" from the menu; the platform's own button does it |
| 5.7 | A web app can't put a widget on a phone's home screen. | "A Tasks shortcut on the installed app's icon" (app shortcuts work) |
| 7.2.3 | A leave-by reminder needs travel times from a routing service with an account. | Move to Later, or "a reminder an hour before, with Directions" |
