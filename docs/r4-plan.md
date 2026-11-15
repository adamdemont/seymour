# R4: the player, Podcasts and Videos (plan)

Written November 14, 2026, after device checkpoint 2. R4 builds one player and one Up next
for everything playable, then Podcasts and Videos on it, from the approved prototype
(round 1) and [modules/podcasts.md](modules/podcasts.md) and [modules/videos.md](modules/videos.md).
Each step was one pull request, merged at your go-ahead after device checkpoint 2; device checkpoint 3 passed November 14, after two fixes (#158, #159).

## Steps

1. **The player and the Podcasts list.** One audio element for the page's life
   (`app/player.js`); the bar on every screen; the full player at `/player` and Up next at
   `/queue` (the `UpNext` table, ordered by fractional positions, `db/v2/position.js`).
   Where you are is kept every five seconds and on pause or leaving, as seconds, and syncs;
   smart resume rewinds 3 seconds, 10 after an hour away, 30 after a day; played at 95
   percent; the end plays the next in Up next, and playing something takes it off. The
   lock screen and headphones through the Media Session API; one tab plays at a time.
   `/podcasts` lists episodes unplayed and newest first as a table, a list with artwork or
   by show, with search, In progress, Favorites and a show; each row plays or goes in Up
   next. An episode's page has its show notes and Resume. Settings > Playback: speed and
   the skip lengths.
2. **The full player's depth.** Chapters (Podcasting 2.0 JSON) on the scrubber and as a
   list; the transcript (VTT, SRT or JSON) synced, searchable and tappable; bookmarks as
   Moments with a time; the sleep timer; per-show speed and intro and outro skip on the
   show's page.
3. **Add for Podcasts.** Follow a show from a feed, an Apple Podcasts link, or a name
   through the open podcast index (the relay's search, when its key is set); add one
   episode from a link; past episodes as played or unplayed.
4. **Videos.** The Videos list (Table, Grid, List, By channel), Shorts hidden by default,
   the YouTube player embedded (youtube-nocookie) with its position kept, theater on a
   computer, Up next shared with Podcasts; a channel's page; Add for Videos from a channel,
   handle or video link.
5. **Videos' depth.** Chapters from a description, SponsorBlock opt-in through the relay
   (sponsor reads only), a premiere's start with Add to Events (an occasion), a live
   stream first in the list, and the panel's count without Shorts. PeerTube and Vimeo
   players wait: each needs its own player messages and, for PeerTube's many hosts, a
   way through the page's frame policy; until then they open on their site.

Device checkpoint 3 comes after step 5.

## Decided here (Adam reviews later)

- Up next is one list for everything playable; Podcasts' Up next is the same list.
- The bar sits above the phone's bottom bar and under the main area on a computer; on a
  phone it drops the skip buttons for room (the full player has them).
- A transcript read once is kept with the episode (`ItemBodies.Transcript`, as lines of
  start, speaker and text), so it syncs and Search finds its words; chapters are read each
  time the episode is loaded.
- The sleep timer offers 5 to 60 minutes or the end of the episode; it's this session's.
- Podcasts' Add asks first, like Articles': follow a show, or add one episode from a link.
  An episode added from a link goes in Up next unless you untick it. A show or blog you
  already follow isn't offered again as Also follow.
- Spotify links say plainly that Spotify doesn't share feeds, and point to search by name.
- YouTube plays in its own embed from youtube-nocookie.com, driven by the messages the
  embed understands; no YouTube script runs on Seymour's page. PeerTube, Vimeo and the
  rest open on their site until step 5.
- YouTube's feeds don't give a video's length or say which are Shorts; the checker asks the
  relay (Seymour's key) as new videos arrive, and a video of 60 seconds or less with no
  live state is taken for a Short.
- The panel's Videos count leaves Shorts out (step 5).
- SponsorBlock asks with the first four characters of a hashed video id, so the service
  can't tell which video you watch; only sponsor reads are skipped, once each.
- Plain-http audio plays through the relay only on the secure site; a host that refuses
  the page is tried once through the relay.
