# Videos

Videos from the channels and playlists you follow, live streams and premieres from them,
plus single videos added from a link (Features group 11). Unwatched by default, newest
first, Shorts hidden by default; the panel counts unwatched videos with Shorts excluded
when hidden. Built in slice R4 with Podcasts and the one player.

## Platforms (11.1)

YouTube (channel and playlist feeds need no key; name search and full playlists use the
API with the quota applied for), PeerTube, Vimeo (feeds per user, channel and showcase),
Odysee, Twitch (live and VODs through its API), Kick (limited). Not available: TikTok,
Instagram Reels, Nebula, streaming services. Playback uses each platform's embedded
player and follows its rules: YouTube can't be downloaded or played with the screen off
and gives apps no caption files, storyboards or watch history; PeerTube and Vimeo can
download where the uploader allows and publish caption files.

## Table

Columns (default in bold): **Video, Channel, Published, Length**, Category, Progress,
Watched, Kind (video, short, live, premiere, upcoming), Platform, Views, Captions,
Chapters, Playlist, Tags, Favorite, Quality, Downloaded (where allowed), Tasks (11.2).
Views: Table, Grid (the phone default), List, By channel with unwatched counts and Play
newest, Up next (its slice), Live and upcoming with Remind me, a Shorts strip off by
default (11.2.1). Filters with hide Shorts on by default (11.2.2).

## Pages

- **The player** (11.3): the platform's embedded player with theater (the desktop
  default) and full screen; picture-in-picture while browsing where allowed; speeds down
  to 0.25×; frame step; loop a section; chapters from description timestamps or the
  platform's own, with thumbnails where the platform exposes storyboards; captions where
  provided; mirror and zoom where the wrapper allows; autoplay the next in Up next or the
  playlist; Listen instead where the platform allows. Resume from the position kept and
  from a connected platform's history (Twitch), saying which (11.3.1); SponsorBlock
  opt-in, YouTube and PeerTube only (11.3.2); pointing at a YouTube video's picture on a
  computer shows three moments from it in turn (i.ytimg.com's frames), and a data saver stops
  that and the next video playing by itself on mobile data (11.3.3); blocks explained with Open on the platform, members-only and paid content as
  locked rows, never fetched (11.3.4).
- **Live and upcoming** (11.4): a Live badge moves a stream to the top while on;
  premieres and scheduled streams show the start time with Remind me and Add to Events;
  a finished stream's VOD replaces it in place with the position carried over.
- **A channel's page** (11.6): banner, description, platform, upload rate and a learned
  schedule grid, counts, playlists (follow one on its own), live schedule, per-channel
  settings, people, Also follow its podcast or blog, notes and rating, a Watched tab, a
  Support link, feed health; Collections of channels as an Up next source.
- **Your rating** (11.14): five stars by half on a watched movie's or special's page (tap a
  star whole, again for half, again to clear; arrows by half), in `ItemRatings`, shown in
  Watched; brought with a Letterboxd, IMDb or Trakt history, never over yours (the module
  research, Library top idea 11). **Watched again** (11.15): each time after the first, on
  its day, in `ItemViewings`, taken off with Undo, counted in Watched. Save for
  Letterboxd, beside bringing a history in, writes your watched films with their days and
  ratings as Letterboxd's import file (core/watch-import.js letterboxdCsv).
- **Pause a show** (11.16): out of Next to watch and not looked at for new episodes
  (its source Paused), still followed; Resume (the module research, Library quick win 4).

## Add

Follow a channel or playlist: paste any YouTube, PeerTube, Vimeo, Odysee or Twitch link
(a video link resolves to its channel) or type a name to search; the channel, upload rate
and latest videos are shown first, with Shorts and lives included or not and only new
videos or the latest N. Add one video from a link, with Also follow the channel. More
ways: import YouTube subscriptions (OPML or Google Takeout), import and export OPML,
connect Twitch for follows and live alerts (11.7).

## Uses from the core

Items plus `VideoDetails` (channel, platform, length, position, watched, kind, views,
captions, chapters, playlist, quality, downloaded, live state); the player and Up next
with per-channel auto-queue; downloads where allowed (11.9); Favorite and Moments
(bookmarks, one note per video, transcripts where published, 11.8); People; Occasions
for premieres and streams; muted words; keep newest N unwatched, daily cap, mark watched
at 90% (11.5); imported watch history (11.5.1); series detection and duplicates (11.5.2).
Relay: YouTube Data API (name search, full playlists, lengths), Twitch's API,
SponsorBlock. Settings → Sections → Videos (11.12): the speed a video starts at, when it
counts as watched, whether the next in Up next plays, captions from the start and their
language (asked of YouTube's embed), Shorts shown or hidden, the newest few unwatched kept
from each channel, new videos into Up next, and told about streams and premieres; the last
two for every channel unless its page says otherwise.

## Checks

- A YouTube channel followed from its handle shows its latest 15 videos with no key;
  with the quota granted, name search and full playlists work; without it the sheet
  says what waits on the quota (11.1, 11.7).
- Shorts are hidden by default everywhere and shown by the filter, the strip or per
  channel (11.2.2, 11.5).
- The embedded player plays inside Seymour with theater on desktop; picture-in-picture
  keeps playing while browsing where the platform allows; j, k and l behave as on YouTube
  (11.3, 0.15.2).
- A live stream carries the Live badge at the top and its VOD replaces it in place when
  it ends; a premiere offers Remind me and appears in Events through its occasion switch
  (11.4).
- Watched at 90% marks the video and autoplay moves on; an imported Takeout history marks
  videos watched so a new channel doesn't flood in (11.5, 11.5.1).
- A PeerTube caption file shows as a searchable transcript; a YouTube row shows
  captions in its player only and Not downloadable here (11.8, 11.9).
- SponsorBlock stays off until turned on and skips only on YouTube and PeerTube (11.3.2).
- Videos' settings reach the embed (its speed, captions in the language chosen) and the list
  (Shorts shown); frames show as you point, but not on mobile data with the data saver, which
  also stops the next video playing by itself; with streams and premieres told about, a new
  video isn't (11.12, 11.3.3).
- A region, age or embedding block is explained with Open on the platform; members-only
  content is a locked row (11.3.4).
- Every right-click item in 11.10 works; drag onto Up next queues (11.10).

## Decided here

- Nothing is promised that a platform forbids; each hedge above ("where allowed", "where
  the platform exposes") is tested per platform, not assumed.
- The Videos queue view is a filter on the shared Up next.
