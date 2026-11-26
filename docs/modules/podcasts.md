# Podcasts

Episodes from the shows you follow (any RSS feed, including private feeds with a token),
plus single episodes added from a link (Features group 10). Unplayed by default, newest
first; the panel counts unplayed episodes. Built in slice R4 with the one player and one
Up next (0.8) and with Videos.

## Table

Columns (default in bold): **Episode, Show, Published, Length**, Category, Progress,
Played, Downloaded, Season and number, Kind (full, trailer, bonus), Chapters, Transcript,
People, Tags, Favorite, Explicit, Size, Tasks (10.1). Views: Table, List (the phone
default), By show with unplayed counts and Play newest, Queue (its slice of Up next),
Grid of artwork tiles (10.1.1). Filters: unplayed, in progress, downloaded, show, length
bands, date, kind, has transcript, has chapters, season, favorites (10.1.2).

## Pages

- **The full player** (10.2): artwork, tappable chapters, a synced transcript you can
  search and tap to jump, show notes with links, people, speed per show, skip silence,
  volume boost, sleep timer (minutes, end of episode or end of chapter, shake to extend;
  it fades out over its last 30 seconds, by the clock or by what's left at this speed, with
  Settings → Playback to turn the fade off; iPhones and iPads don't let a page set the
  volume, so there it stops as before),
  bookmark a moment with a note, Add Task from this moment, share with a timestamp, car
  mode; smart resume (10.2.1); headphone and lock-screen controls with double-tap chapter
  skip, the chapter playing shown on the lock screen, and Previous back a chapter (10.2.2); ad-skip memory per show, opt-in, and intro and outro skip seconds
  (10.2.3); even out the volume (10.2.4); clips (10.2.5); the transcript as a primary view
  with a find box (10.2.6).
- **A show's page** (10.5): artwork, description, host, website, cadence, counts,
  seasons with Listen from the start, your rating and notes, per-show settings, people
  (follow a person across shows), a video version on Videos (also on), a Listened tab,
  feed health, a storage card, Support this show (a link only), Also follow its blog and
  channel; most-listened episodes from the open index, off by default and labeled
  (10.5.1); private feeds show as locked.

## Add

Follow a show: paste a feed or an Apple Podcasts, Spotify or Pocket Casts link, or type a
name; Seymour searches the open podcast index and shows artwork, description, frequency
and the latest episodes; choose whether past episodes arrive as unplayed; a private feed
link with a token works the same. Add one episode from a link (an episode page or a
direct audio file) with Also follow the show. More ways: import and export OPML (10.6).

## Uses from the core

Items plus `EpisodeDetails` (show, length, position, played, downloaded, season and
number, kind, chapters, transcript, people, explicit, size); the player and Up next with
per-show auto-queue and one picker for new episodes (10.3); downloads with per-show rules
(0.3.2); Favorite and Moments (bookmarks, one note per episode, 10.7); People for hosts
and guests; Occasions for schedules; muted words; keep newest N unplayed, skip trailers,
mark played at 95% (10.4); quiet feeds and duplicates (10.4.1). Relay: Podcast Index,
Apple Podcasts lookup, feed moves. Settings → Sections → Podcasts (10.11): when an episode
counts as played (90 or 95 percent, or the very end), new episodes into Up next, and told
about new episodes, each for every show unless its page says otherwise. Settings →
Playback (12.5): a sleep timer started as you press play, and favorite episodes kept on
the device waiting for Wi-Fi, where the browser can tell.

## Checks

- An episode plays from the row, the bar appears on every screen, and playback carries
  on with the app closed; the position is saved at least every five seconds (10.2, 0.8).
- A Podcasting 2.0 feed shows chapters, a synced transcript that searches and jumps, and
  people (10.2).
- Smart resume rewinds a little, more after a long break; played at 95% marks the
  episode and autoplay moves to the next in Up next (10.2.1, 10.4).
- Played at 90 percent when Settings says so; Start a sleep timer sets one as you press
  play, and one turned off by hand stays off until a pause; with new episodes into Up next
  on, a show's first check queues nothing and each later new episode goes to the end, unless
  the show's page turns it off; Tell me about new episodes lists every show under Settings,
  Notifications; on mobile data, Download episodes on Wi-Fi only keeps a favorite's audio
  until Wi-Fi (10.11, 12.5).
- Per-show speed, skip seconds, auto-queue, auto-download and trailer skipping override
  the defaults and show Default (value) when inherited (10.5).
- A private feed with a token follows, shows as locked, and its token never leaves the
  device (10.6).
- Pasting an Apple Podcasts, Spotify or Pocket Casts link resolves to the show's feed
  (10.6).
- Search finds a word in a transcript and jumps to the moment; a task from a transcript
  line keeps the quote and timestamp (10.7).
- Most-listened episodes stay off until turned on, and are labeled as from the open index
  (10.5.1).
- Listening stats (the chart button on Podcasts) show time this week and month, episodes,
  time saved by speed, how many days this month you listened (never a streak), the shows listened to most this month and Recently played
  (10.8). Time heard is how far into each episode you got, so it counts every device and
  an episode marked played without listening counts nothing; time saved is at each show's
  speed as it's set now.
- Ad-skip memory (10.2.3): a stretch skipped by hand (one skip or a run of them, or a drag
  of the slider, at least 15 seconds) in two episodes of a show, starting and ending within
  20 seconds of each other, is offered as Always skip; the part both skipped is what's
  skipped from then on, with Undo each time, and the show's page lists it with Remove. What
  was skipped by hand is kept on this device only, the last six per show.
- Every right-click item in 10.9 works; drag onto Up next queues (10.9).

## Decided here

- The Podcasts queue view is a filter on the shared Up next, never its own list.
- Support this show is a link to the feed's funding address; no payments pass through
  Seymour.
