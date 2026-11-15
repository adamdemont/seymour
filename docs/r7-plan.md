# R7: Social (plan)

Written November 15, 2026, after device checkpoint 5. R7 builds Social from the approved
prototype (round 1) and [modules/social.md](modules/social.md), on what the engine has:
`PostDetails`, the feed mapping for posts (`db/v2/from-feed.js`), and the first build's
Mastodon, Bluesky and Micro.blog readers (`modules/2.1-social/` at commit 4c2c9b6), which
this slice brings back from history into the new library. Each step is one pull request,
merged at Adam's go-ahead; device checkpoint 6 comes after step 5, and nothing else merges
while he tests.

## Steps

1. **The Social list.** `/social`: one row a post, unread and newest first. Table (Post,
   Account, Network, When by default; Category, Kind, Boosts, Likes, Replies, Hashtags,
   Tags, Favorite, Content warning, Language, Alt text under Columns), Timeline (the
   phone's default, cards with media, a daily cap per account folding the rest into "and
   14 more from …", "12 posts since yesterday" lines for busy accounts), Media grid, By
   account, Conversations. Filters: Unread, Favorites, network, account, kind (posts only,
   no boosts, no replies, media, links, polls), content warning, language, hashtag,
   mentions you. Content warnings stay closed until tapped; muted words and muted hashtags
   (with an end date) fold posts as in Articles. The panel counts unread posts.
2. **Reading the networks.** Each account read the fullest way its network allows, its
   feed when that's all there is: Mastodon and the fediverse (Pixelfed, GoToSocial,
   Akkoma, Misskey) from the account's own server, with boosts, replies, polls, content
   warnings, edits and alt text; Bluesky from its public reader (profiles, custom feeds,
   lists, starter packs, quote posts, link cards); Threads accounts with fediverse sharing
   on (refused with the reason when it's off); Tumblr, Pinterest, Flickr and Micro.blog
   from their feeds; Nostr notes by public key from public relays. Hashtags on a Mastodon
   server and Bluesky feeds and lists follow like accounts. A cross-post (the same text and
   link on two networks from accounts you follow) shows once, "also on".
3. **A post's page and an account's page.** `/social/item/:key`: the whole text with its
   content warning, media with alt text (a marker when it's missing), a poll's results, a
   quoted post nested, who boosted it in, edit history, and the conversation as a tree
   where the network gives it (Mastodon's context, Bluesky's thread). A link card offers
   Read in Seymour and Also add to Articles; a date in the post offers Add to Events.
   Without a connected account, Like, Boost and Reply open the network. An account's page:
   avatar, bio, network and server, how often it posts, boosts and replies switches, a
   daily cap, latest posts; hashtags, feeds and lists get the same page.
4. **Add for Social.** Follow an account by handle or profile address (@name@server,
   name.bsky.social, a profile link): the network found, its profile, bio and posting rate
   shown before you follow, with the boosts and replies switches. Follow a hashtag, a
   Bluesky feed or list, a starter pack (its accounts, each to tick), a Tumblr tag, a
   Pinterest board or a Flickr group. Add one post from a link. Accounts by name (Bluesky's
   and a Mastodon server's search). More ways: a bridge you host (any feed address), and
   import who you follow (a Mastodon export file, or a Bluesky handle's follows). The sheet
   names what can't be followed and why: TikTok, LinkedIn, Snapchat, Instagram and
   Facebook accounts you don't own, Substack Notes, Telegram channels without a bridge, X
   without your own paid key.
5. **Connect your account, and Social's settings.** Connect Mastodon (sign in on your
   server) and Bluesky (sign in with an app password): Like, Boost or Repost, Bookmark,
   Follow and Reply from Seymour, and import who you follow; the tokens stay on the
   device, and Disconnect removes them. Settings, Sections, Social: open content warnings,
   boosts and replies by default, a daily cap, an alt-text reminder on posts without it,
   the panel counting unread posts or posts only (no boosts or replies), languages to show.

Device checkpoint 6 comes after step 5.

## Decided here (Adam reviews later)

- A post is one row; a boost is its own row ("Boost" badge, who boosted it in) unless the
  account's boosts switch is off; replies likewise.
- Seymour reads through public APIs and feeds and never scrapes. It posts nothing except
  through an account you connected, and only what you press.
- Connected accounts' tokens never sync: each device connects on its own, as the data
  model keeps secrets on the device.
- Your own Instagram or Facebook Page and an X key wait until after the v1 sections are
  done: Meta has to review an app before it can read even your own media, and X's API is
  paid. The Add sheet lists them as not available yet, with the reason. Bridges cover what
  people host themselves.
- People across networks (one person's accounts linked, 9.5) comes with People; R7 keeps
  the "also on" fold for cross-posts. Translate on request waits for a translation
  service that fits decision 6 (free key, commercial use allowed).
- Add Task from a post keeps its place, off, until Tasks (R8), as in Forums.
- Nostr notes come from two public relays (Damus and nos.lol, Primal held in reserve)
  over secure WebSockets, so the app's policy now allows `wss:` beside `https:`. Their
  signatures aren't checked: a relay could pass off a note as someone's. Checking needs
  a secp256k1 library, which can come later if Nostr is used much.
- Threads has no reader of its own. An account that shares to the fediverse is read
  through mastodon.social, which hears most of them; one that doesn't share is refused
  with that reason.
- A post's counts (boosts, likes, replies) follow its network's numbers for two days,
  then stay as they were. Counting longer would sync a change for every post every check.
- A Mastodon server that doesn't answer its API (or a Misskey one) is read by its feed
  for the rest of the session.
- Connecting Mastodon registers Seymour with your server once (its app id kept on this
  device with the sign-in) and signs in with PKCE. Bluesky takes an app password, swapped
  at once for a session; the password itself is never kept. Every action goes straight
  from the page to your server, never through Seymour's relay.
- Bluesky has no bookmarks Seymour can use, so a Bluesky post offers Like, Repost and Reply;
  Favorite stays Seymour's own on every network.
- "Languages to show" is every language or this device's languages for now; a list you
  pick can come later if you want it.
- Add's name search asks Bluesky and mastodon.social. Other servers' directories wait,
  since most of them answer only signed-in searches.
