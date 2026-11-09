# Social

Posts from the accounts, hashtags, feeds and lists you follow, plus single posts added
from a link (Features group 9). Unread by default, newest first; the panel counts unread
posts, or posts only (no boosts or replies) by setting. Read-only unless you connect an
account; Seymour never scrapes. Built in slice R7.

## Networks (9.1)

Open and supported: Mastodon and the fediverse (Pleroma, Misskey, Akkoma, Pixelfed,
Bonfire, GoToSocial), Bluesky (profiles, custom feeds, lists, starter packs), Threads
accounts with fediverse sharing on, Tumblr, Pinterest, Flickr, Micro.blog, Nostr. With
your own key or login: your own Instagram or Facebook Page (your media only), X (paid
API; listed, not promoted). Bring your own bridge (RSS-Bridge or similar; no promises).
Not available: TikTok, LinkedIn, Snapchat, Instagram and Facebook accounts you don't own,
Substack Notes; Telegram channels only through a bridge. The Add sheet and the empty
state say all of this.

## Table

Columns (default in bold): **Post, Account, Network, When**, Category, Kind (post,
boost, reply, quote, poll, photo, video, link), Boosts, Likes, Replies, Tags, Favorite,
Content warning, Language, Alt text, Hashtags, Tasks (9.2). Views: Table, Timeline (the
phone default), Media grid, By account, Conversations (9.2.1). Filters: unread, network,
account, kind, content warning, language, hashtag, mentions you, date range (9.2.2).

## Pages

- **A post's page** (9.3): full text with the content warning collapsed (a setting opens
  them); media with alt text and a marker when missing; polls with results and a vote
  link; quote posts nested; the conversation as a tree where the network exposes it;
  boosts, likes and replies; who boosted it in; edit history; Open on the network. A
  link card offers Read in Seymour with Also add to Articles; a date offers Add to
  Events; Translate on request (9.3.1).
- **An account's page** (9.7): avatar, bio, network and instance, posting rate, lists it
  is in, your notes, boosts and replies toggles, daily cap, other accounts of the same
  person, latest posts; hashtags, feeds and lists get the same page; a Threads account
  shows whether sharing is on.

## Add

Follow an account (a handle or profile address; the network detected; profile, bio and
posting rate shown first, with boosts and replies toggles). Follow a hashtag, feed or
list (Mastodon tags on an instance, Bluesky feeds, lists and starter packs, Tumblr tags,
Pinterest boards, Flickr groups). Add one post from a link. More ways: connect your own
Instagram or Facebook Page, add an X API key with the cost stated, add a bridge you host,
import who you follow (9.8).

## Acting on posts (9.4)

Connect your account per network where the API is open (Mastodon, Bluesky): then Like,
Boost or Repost, Bookmark on the network, Follow and Reply work from Seymour, and Import
who you follow. Without a connection every action opens the network. Nothing is posted
without it.

## Uses from the core

Items plus `PostDetails` (network, account, kind, counts, content warning, language,
media and alt text, poll, in-reply-to, boosted-by, edit history); the table pattern and
Views; Favorite; People for one person across networks (9.5); hashtags as a column
distinct from tags; muted words and hashtags with expiry (9.6); Occasions for dated
posts. Relay: the networks' public APIs and feeds; connected accounts' tokens stay on
the device. Settings → Sections → Social (9.11). Connections: Mastodon, Bluesky, Meta, an
X key, bridges.

## Checks

- Each network in the open list is followed by handle or profile address and its posts,
  boosts and replies arrive with the right kind (9.1, 9.2).
- A Threads account without sharing is refused with the reason; TikTok and the others in
  the Not available list are named in the sheet (9.1, 9.8).
- Conversations fold replies into one row and the post page shows the tree where the
  network exposes it (9.2.1, 9.3).
- Two accounts of one person are suggested and linked, posts show under one name with a
  network badge, and a cross-post folds with "also on" (9.5).
- Per-account no boosts, no replies and a daily cap ("and 14 more") each do what they
  say; a muted hashtag expires on its date (9.6).
- Without a connected account every action opens the network; with Mastodon connected,
  Like, Boost, Follow and Reply work and Import who you follow brings follows in (9.4).
- Read in Seymour opens a link card in the Articles reader; a dated post offers Add to
  Events (9.3.1).
- The panel count switches between unread posts and posts only (9.10).

## Decided here

- Reads are through public APIs and feeds; writes only through the person's own
  connected account on an open network.
