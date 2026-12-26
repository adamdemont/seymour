# Seymour security and privacy

How Seymour keeps what feeds carry from doing harm, keeps your sign-ins and library
private, and keeps sites from tracking what you read. Written in Phase 1 (October 2026),
with [decision 5](decisions/0005-security.md), for the first build; reviewed for the
rebuild in Quality step 4 (November 2026), which [the rebuild](#the-rebuild-quality-step-4)
below sums up. Where a section describes something the rebuild doesn't have yet, that
section says so.

| File | What it is |
| --- | --- |
| [`security/sanitize.js`](../security/sanitize.js) | The one place item HTML becomes part of the page |
| [`security/trackers.js`](../security/trackers.js) | Tracking parameters and tracking pixels |
| [`security/secrets.js`](../security/secrets.js) | The device's encrypted store for sign-ins and keys |
| [`security/csp.js`](../security/csp.js) | The Content Security Policy and other security headers |
| [`security/corpus.js`](../security/corpus.js), [`checks.js`](../security/checks.js) | 54 hostile items, and how their results are judged |
| [`db/file-check.js`](../db/file-check.js) | Checks a library file from outside before it's used |
| [`relay/src/`](../relay/src/) | The relay, with the protections below |
| [`spikes/05-security/`](../spikes/05-security/) | Spike 5: all of the above in a real browser, under the real policy |

## The rebuild (Quality step 4)

What was checked in November 2026, on the rebuilt app as it runs at seymourfeeds.com.

**Holds as designed:**

- Item HTML has one way into the page, the sanitizer ([`sanitize.js`](../security/sanitize.js)),
  under the Content Security Policy and Trusted Types. A browser test opens every main
  screen, the Add and Help dialogs, and records any refusal: none
  (`app/frame.test.js`, "Security: every main screen…"). Markdown you write (notes,
  journal, tasks) is turned into HTML by Seymour's own renderer, and 16 hostile inputs
  (script and style tags, event handlers, `javascript:` and `data:` links, entities,
  nested brackets) come out with no tag, no handler and no link other than https, http,
  mailto or a page anchor ([`core/markdown-hostile.test.js`](../core/markdown-hostile.test.js)).
- The relay: private networks refused, only Seymour's pages, nothing kept, no secret in
  any answer (67 tests in `relay/test/`). Its list of Seymour's keys now names only the
  services the rebuild uses.
- The service worker serves only Seymour's own files and pictures it was asked to keep.
- Sign-ins to your own Mastodon or Bluesky account (the only sign-ins the rebuild has
  today) are kept in the device's [encrypted store](#secrets-on-the-device), and every
  call goes straight to your server, never through the relay.

**Changed in this step:**

- The Google API key and project number are gone from the configuration and the relay;
  only the folder picker used them, and it was dropped. Ticketmaster, SeatGeek
  and IGDB, which the rebuild doesn't use, are gone from the relay's list of keys too.
- Dependencies pinned exactly, and `fast-xml-parser` updated past a low-severity
  advisory. `npm audit --omit=dev` finds nothing; what it finds in the development tools
  (`wrangler`'s local server) is never deployed.
- The checks' GitHub Actions are pinned to commits, read-only, and don't keep the
  checkout's credentials.
- Pages served over https carry `Strict-Transport-Security` (two years, no subdomains, not
  preloaded).
- YouTube's details are fetched again within 30 days, as its rules ask, and a video
  YouTube no longer has loses its description, picture and length
  ([`core/platform-refresh.js`](../core/platform-refresh.js)). The privacy policy already
  promised it; the rebuild hadn't built it.
- Seymour asks the browser to keep its storage once the library holds something, since
  the library lives only there (Safari otherwise clears a site that goes unused for 7 days).
- `SECURITY.md` and `/.well-known/security.txt` say how to report a problem.
- The privacy policy and terms were checked line by line against the rebuild, and
  corrected where they described the first build.

**Not in the rebuild yet** (the sections below describe them as designed):

- **The image proxy.** Pictures load straight from their sites with no referrer (see
  [Images](#images-the-image-proxy)).
- **Your own API keys, chosen fonts, Podcasts' privacy-enhanced mode, crash reports,**
  and YouTube's player with privacy-enhanced mode off: none is in the rebuild, and the
  policy no longer mentions them.

## At a glance

- **Feed content is never trusted,** even once it's in the library. Every item is
  cleaned each time it's shown, by DOMPurify with the browser's own parser. The browser
  then enforces two more rules of its own: HTML can only be set through that cleaner
  (Trusted Types), and nothing runs that isn't Seymour's own code (the Content Security
  Policy). In spike 5 the cleaner alone stops all 54 hostile items; the browser's rules
  are there in case it ever misses one.
- **No outside code runs inside Seymour.** Not even YouTube's: its player is a frame,
  controlled with messages. Seymour's fonts are its own files.
- **Sites learn little.** Links lose their tracking parameters and send no referrer,
  tracking pixels are removed, pictures load with no referrer, and audio and video load
  nothing until you press play. (The first build also sent pictures through the relay;
  the rebuild doesn't yet.)
- **Sign-ins and keys stay on the device,** encrypted under a key the browser won't let
  anyone read out, never in the library, the cloud folder, a backup or a log.
- **Cloud access is limited to Seymour's own folder,** with the narrowest permission
  each provider offers.
- **The relay keeps nothing,** refuses private networks, only works for Seymour's pages,
  and its answers can never run as Seymour.
- **No analytics.** Crash reports only if you agree, and you see what's sent.

## What's protected, and from whom

| What | Why it matters | Main protection |
| --- | --- | --- |
| Your library: what you read, saved and wrote | It's personal | Stays on your devices and in your own cloud folder, encrypted with a passphrase if you set one |
| Cloud sign-ins | Access to your cloud storage | Only Seymour's folder; kept encrypted on the device |
| Your own API keys | They're yours, and can cost you | Kept encrypted on the device, shown masked |
| Your network address and reading habits | Sites and trackers would love them | The relay, the image proxy, tracker stripping, no referrers |
| Your device and browser | Feeds carry anything | Four layers against hostile content (below) |
| Seymour's relay | Its free allowance is shared by everyone | Limits per device and network address; only Seymour's pages |

**Out of scope:** someone using your unlocked device or browser, a compromised browser or
operating system, and browser extensions you've allowed to read pages; any of these can
see what Seymour shows you, as they can for any website. A cloud provider can read a
library you didn't encrypt.

## Feed content

Feeds, the pages behind them, imported backups and other devices' changes are all
treated as hostile, because the library itself can be written by others: an unencrypted
cloud folder can be changed by anything with access to it.

### Four layers

1. **On arrival** (in the database worker, Phase 3): scripts, styles and frames are
   dropped, tracking parameters and pixels removed and counted for the feed's tracker
   total, and relative addresses made absolute. This keeps the library small and clean;
   it isn't the safety line, because the worker can't use the browser's own HTML parser.
2. **When shown** ([`sanitize.js`](../security/sanitize.js)), on the main thread, every
   time, whatever the item's source: DOMPurify with the browser's own parser, so what's
   checked is exactly what the browser builds. Differences between two parsers are how
   sanitizers get fooled.
3. **Trusted Types** (every major browser since early 2026): the page can only set HTML
   through the sanitizer's policy. A mistake elsewhere in Seymour's code that would write
   a string into the page is refused by the browser.
4. **The Content Security Policy** ([below](#what-the-page-may-do)): even if markup got
   through, no inline script, event handler, `javascript:` address, outside script,
   style or frame could run.

The relay adds a fifth rule of its own: [its answers can never run as Seymour](#the-relay).

### What an item keeps

| | |
| --- | --- |
| **Kept** | Text, headings, lists, quotes, code, tables, figures and captions, images (with their sizes and descriptions), audio and video players, collapsible sections, footnotes |
| **Removed** | Scripts, styles and style attributes, classes, forms, plugins, frames, inline SVG and MathML (with their contents; SVG images still show), event handlers, `javascript:` and other active addresses, anything pointing back into Seymour |
| **Changed** | Addresses made absolute against the item's link. Links open in a new tab with no referrer, without tracking parameters. YouTube links play in Seymour's player. Images load through the image proxy, lazily, with no referrer. Audio and video load nothing until you press play. Embedded frames become a link (YouTube's play in Seymour). Element ids are prefixed, so an item can't take over names the app uses, and footnote links still work |

Notes you write keep a little more: bold, italic, headings, lists, quotes, links, code,
colors, fonts and alignment. Nothing else.

### Measured

Spike 5 renders 54 hostile items: scripts, event handlers, `javascript:` links in every
disguise, frames, plugins, forms, the tricks that bypassed DOMPurify in the past (mutation
XSS), names that clobber the page, style sheets that track or fake a sign-in box, and
tracking pixels. In Chromium (automated, `npm test`):

- **Nothing got through, nothing ran, and nothing loaded from another site.** Every image
  a reader should see went through the proxy; no pixel or style image was requested.
- **The sanitizer is enough by itself:** with no security headers at all, the same 54
  items still do nothing.
- **The browser never had to step in:** the policy refused nothing from the rendered
  items. (Chromium does report what it refuses while DOMPurify reads the raw item into
  its inert copy, where nothing can load or run; those are counted apart.)
- **Real formatting survives:** headings, lists, a table, an image with two sizes (one
  with a comma in its address), footnotes, audio, and a YouTube link.
- **Cleaning takes 20 to 30 ms for a 19 KB article** with many images and links on the
  development machine.

On real devices (Chrome on the Galaxy S21 and the Pixel 3a, Edge on a Windows desktop,
October 23) the results were the same: nothing got through or ran, Trusted Types and
every rule of the policy were enforced, and YouTube's player obeyed Seymour's messages.
Cleaning a 19 KB article took 16 ms on the desktop, 23 ms on the S21 and 69 ms on the
Pixel; a 56 KB one took up to 192 ms on the Pixel, so the reader cleans the next item
while you read the current one
([all results](../spikes/README.md#spike-5-hostile-posts)).

### Rules for Seymour's own code

Checked by lint rules and tests in Phase 3:

- HTML reaches the page only from `sanitize.js`. Everything else is text (React escapes
  it): titles, feed names, authors, search snippets (built as text with highlight
  elements), log messages, notifications.
- Every address from data that goes into a link or image passes the same check as in
  items (http, https or mailto, not Seymour's own).
- Messages from frames are accepted only from the exact origin expected (YouTube's
  player).
- Shared links and addresses in Seymour's own URLs (Share to Seymour, subscribe links)
  are shown for you to confirm, never acted on directly.
- The service worker serves saved media only with a media type, `nosniff` and a
  sandboxing policy, so a "podcast episode" that's really a web page can't run as
  Seymour.

## What the page may do

The Content Security Policy is the browser's own list of what Seymour's page may load and
run ([`csp.js`](../security/csp.js)). Spike 5 runs under it now; the app is built under
it from its first release, so it's enforced from the start rather than added later.

| Directive | Allows | Why |
| --- | --- | --- |
| `default-src` | nothing | Anything not listed is refused |
| `script-src` | Seymour's own files, WebAssembly | No inline scripts, event attributes, `eval` or outside scripts. WebAssembly is SQLite and the audio converter |
| `style-src` | Seymour's own files | No style sheets or style attributes from anywhere else. Themes set colors from code, which is allowed |
| `img-src` | Seymour, `data:`, `blob:`, any https site | Images come through the proxy; with it off, from their sites |
| `media-src` | Seymour, `blob:`, any https site | Podcasts and videos stream from their hosts; plain-http ones through the relay; saved ones play from the device (decided below) |
| `connect-src` | Seymour, any https site | Seymour reads feeds straight from sites that allow it ([decision 1](decisions/0001-no-running-costs.md)) and talks to the cloud providers |
| `font-src`, `worker-src`, `manifest-src` | Seymour's own files | Chosen fonts are kept on the device |
| `frame-src` | YouTube's two players: `www.youtube-nocookie.com` (privacy-enhanced mode, the default) and `www.youtube.com` (with it off) | No other site's frame can appear; spike 5 frames the privacy-enhanced one alone |
| `object-src`, `base-uri`, `form-action` | nothing | No plugins, no changing where links point, no forms sent anywhere |
| `frame-ancestors` | nothing | No other site can put Seymour in a frame (clickjacking) |
| `require-trusted-types-for`, `trusted-types` | two policies | HTML only through the sanitizer; worker addresses only Seymour's own |

`connect-src` can't be narrow, so it isn't relied on to stop data leaving: the
protection is that no outside code runs in the first place. Cloud storage needs nothing
more: its requests are ones `connect-src` already allows, and its sign-in pages are where
the page goes, which the policy doesn't govern. No provider's script, style, frame or
window is allowed, and [`csp.test.js`](../security/csp.test.js) holds the policy to
exactly the table above.

Other headers, on every page and file of the app: `Cache-Control: no-transform` on
pages (so nothing is added to them on the way), `Referrer-Policy: no-referrer`,
`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
`Cross-Origin-Opener-Policy: same-origin`, a `Permissions-Policy` that turns off camera,
microphone, location, payments, USB and ad topics (and lets only YouTube's players use
autoplay, full screen and picture-in-picture), and `Strict-Transport-Security` (the spikes
for a year; the app's pages, over https, for two years since Quality step 4).

The new app (`/next/`) has its own policy, `NEXT` in `security/csp.js`: `connect-src` is Seymour
alone (every question goes through the relay), pictures are its own or the device's, and there
are no frames. Its `Permissions-Policy` allows the camera and microphone to this site itself
and to no frame. They open only on a press and close when that is done or the page is left.

Cloudflare sets these from [`spikes/_headers`](../spikes/_headers), which
`npm run build:spike5` writes from `csp.js`; a test fails if they drift apart. For now
only spike 5 gets the full policy; the older spikes would need rewriting for it.

**Phase 3 tightens it further:** scripts and workers only from `/assets/` (where the
build puts them), so no other address on Seymour's own site could ever serve a script.
Anything the browser refuses is recorded in the device's log, except what it reports
while the sanitizer reads raw items.

## Outside services in the page

### YouTube's player

The only outside frame. Seymour embeds `youtube-nocookie.com` (privacy-enhanced mode;
the rebuild has no way to turn it off), and controls it by sending it messages,
instead of loading YouTube's own player script into the page, where it could read
everything Seymour can. The frame sends YouTube Seymour's origin as the referrer
(`strict-origin`, never a path), because YouTube's player refuses to play without knowing
where it's embedded ("Error 153"); the rest of Seymour sends none.

Built in v0.4 (the Video module, [docs/modules/3.10-video.md](modules/3.10-video.md)):
the overlay ([`overlay.js`](../modules/3.10-video/overlay.js)) takes a message only
from its own frame (`event.source`) and from the host it framed (`event.origin`), parses
it as JSON and reads only the player's state, time and length from it; it sends only the
player's own commands (`playVideo`, `pauseVideo`, `seekTo`) to that host. The policy
allows the two hosts and nothing else (`csp.test.js`), and the app's Chromium test plays a
stand-in for YouTube's player under the real headers with nothing refused.

Spike 5 checks the player answers and obeys on real devices. If YouTube ever stops
answering messages, the player still plays with its own controls; only "mark read when
played" and moving to the next video wait for a fix (loading YouTube's script, as the
Requirements allow, is the fallback).

### Google Drive's folder picker: dropped

Choosing where the Seymour folder goes in Google Drive needed Google's picker script in
the page. Instead, Seymour creates its folder in My Drive, and you move it anywhere in
Drive yourself; spike 2's Drive adapter tags the folder so every device finds it wherever
it's moved (Phase 3 checks this on a real Drive). The feature list says so (13.1: "a
Seymour folder in My Drive, which you can move anywhere in your Drive"), and the only
other outside script is gone.

### Fonts and site icons

**Not in the rebuild:** its fonts are its own files, and it shows no site icons fetched
from elsewhere. In the first build, both came through the relay, so Google (or DuckDuckGo, or the site) sees only Cloudflare,
not you. Chosen fonts are kept on the device and loaded from there; previews in the font
list load just the letters they show. No Google address appears in the policy.

Built in v0.5 ([`core/fonts.js`](../core/fonts.js)): the page asks the relay's single route
(`GET /api/fetch`) for the family's style sheet from `fonts.googleapis.com`, then for each
file it names, and only files on `fonts.gstatic.com`. It keeps Latin and Latin Extended,
at most 2 MB a family. The files go into the browser's Cache Storage under Seymour's own
addresses and reach the page as bytes (`new FontFace(name, bytes)`), which loads nothing,
so `font-src 'self'` stays as it was and the browser never fetches a font from anywhere.
Offline, and after the service worker updates, they load from the device; with Keep web
fonts off they're fetched through the relay each time Seymour opens, and not kept. The
relay asks Google for the style sheets alone with a browser's user agent (one that also
says Seymour), because Google sends small WOFF2 files only to browsers; every other
request carries Seymour's own. The app test checks that choosing a font makes no request
outside Seymour and that the policy refuses nothing.

### Images: the image proxy

**Not in the rebuild yet.** Pictures in lists and the reader load straight from their
sites, with no referrer (the sanitizer sets `referrerpolicy="no-referrer"` on each, and
every page is sent with `Referrer-Policy: no-referrer`), so the site sees your network
address but not what you were reading. A favorite's pictures are kept on the device
(Quality step 1): fetched straight from their site where it allows, through the relay's
`/api/fetch` where it doesn't. Whether to bring the proxy back, and what it costs the
shared relay, is a decision for later; the privacy policy describes what happens now.

As the first build designed it: on by default. Item images, video posters and thumbnails load through the relay, so the
sites that host them see Cloudflare, not you, and can't tell when you opened an item. It
also fixes images on plain `http` addresses, which browsers inside an `https` app only
try over `https`, and often fail to load. With it off, images load straight from their sites, with no referrer.
Images saved with Keep offline, and those put into a downloaded Word document, PDF or web
page, come the same way (v0.4): through the relay with the proxy on, straight from their
sites where they allow it with it off. A saved image then shows from the device.

Images may cost the shared relay more than feeds do, since a reader sees many more
images than feeds change. Phase 3 sends them in batches through the service worker (up to 12 a request, as feeds
are) and measures the cost per reader. When the relay's daily allowance runs out, items
show their images as placeholders with a button to load them from the sites. The
Android app, which has no relay, loads images directly, with no referrer or cookies.

### Audio and video

Podcasts and videos stream straight from their hosts when you press play, so the host
sees your network address, as with any podcast app. Saving an episode for offline
downloads it straight from its host too, where the host lets web pages read it (spike 4:
five of five did), and through the relay otherwise, as does playing one from a plain
`http` address, which browsers won't stream inside an `https` app.

**The policy for audio (decided in v0.4, with the shared player):** `media-src` stays
`'self' blob: https:`, and nothing else changes.

- `https:`, because an episode can be on any of thousands of hosts, behind any number of
  measurement redirects, so no list of hosts could work. Media can't run anything, and
  the page sends no referrer.
- `'self'` for plain-http episodes, which the player plays through the relay
  (`/api/fetch?url=`, answered only as media). `upgrade-insecure-requests` tries https
  first; when the host has none, the element fails and the player tries the relay once.
- `blob:` for episodes saved on the device, which spike 4 played from the private file
  storage, and which Keep offline now plays from (v0.4); `img-src` already allows `blob:`
  for an article's saved images.
- No `http:`, `data:` or wildcard, and `connect-src` plays no part: the player is a plain
  audio element, never in the page and without `crossorigin`, so it reads nothing from
  the audio and no host needs to allow CORS. A test pins the directive
  ([`security/csp.test.js`](../security/csp.test.js)), and the app's Chromium test shows a
  plain-http host refused by the policy and the episode playing through the relay.

**Privacy-enhanced mode** (not in the rebuild yet: episodes play from the address the
feed gives) can't change the referrer,
because none is ever sent. What it removes is the measurement service many podcasts put
in front of their audio (Podtrac, Chartable, Podsights, Claritas, OP3, Magellan and
others): an address like `dts.podtrac.com/redirect.mp3/traffic.megaphone.fm/ABC.mp3`
sends you to Podtrac first, which sees your address before passing you on. These services
only redirect, so the player goes straight to the address after the prefix. Off, the
address plays exactly as the feed gives it.

## Secrets on the device

[`secrets.js`](../security/secrets.js) holds what must never be in the library: cloud
sign-ins, your own API keys, and the unlocked key of each encrypted library.

- **Its own database,** apart from every library, so replacing a library never touches
  it. It works in the page and in workers.
- **Encrypted with AES-256-GCM** under a key the browser makes for this device and marks
  non-extractable: Seymour can use it, but no script can read it out. Each entry's name
  is bound into its encryption, so entries can't be swapped.
- **Library keys are stored as non-extractable keys themselves,** so even Seymour can't
  read them back; changing a passphrase asks for the current one.
- **The passphrase itself is never kept.** The Sync settings hand it to the library
  worker (through the tab in charge, inside this browser), which unlocks the library's
  key with it and keeps only the key, under `library:<library id>`.
- **Never anywhere else:** not in the library, the cloud folder, a backup, an export or a
  log. Sign-ins go only to their own provider.
- **Disconnect** revokes the sign-in at the provider where it allows (Google and
  Dropbox), then deletes it. "Forget this device" clears the store, device key included.
- **Your own keys** (v0.5; not in the rebuild yet) are kept under `ownkey:<service>`, the
  key and, for Podcast Index, its secret. They're read only by the page's code that asks
  that service, never written to the library, a settings file, a backup or a log, so they
  never sync: each device needs its own. Screens show eight dots and the last four
  characters; the form's fields are password fields with nothing remembered by the
  browser. Remove asks first and deletes the entry.

**How a key of yours travels** (decided in v0.5): straight from the device to the service
where the service answers web pages, so Seymour's server never sees it. YouTube's API does
(its own JavaScript client works from pages), so with your key the device asks YouTube
itself. Podcast Index doesn't say it does, so the device signs each search itself (sha1 of
your key, your secret and the time, as Podcast Index asks) and tries directly; refused,
the signature goes through the relay, which passes the three values on for that one search
and keeps nothing. The secret itself never leaves the device, and a signature is good for a
few minutes. Seymour's own keys stay on the relay as before: no route ever answers with one
(`relay/test/connections.test.js`).

What it protects against: someone reading the browser's files, a copied browser
profile, a tool or extension that dumps site storage. What it doesn't: code running as
Seymour on the page, which could ask the key to decrypt. Keeping such code out is the
job of the four layers above.

Spike 5 checks that a saved sign-in reads back, is stored only encrypted, that the
device key can't be read out, that an entry moved to another name is refused, and that
only non-extractable library keys are accepted.

## Signing in to cloud storage

**In the rebuild since R14 step 1** (Settings, Sync and devices; app/sync.js), with the
sign-in code below ([`sync/cloud/`](../sync/cloud/)) as designed:

All four providers use OAuth with a one-time `state` value, and PKCE (S256) wherever the
provider takes it, as spike 2 built ([`sync/cloud/signin.js`](../sync/cloud/signin.js)):

- **The page goes to the provider's own sign-in page,** and the provider sends it back to
  Seymour's return address, `https://seymourfeeds.com/connect/done`, which each
  provider's console lists ([api-access.md](api-access.md#return-addresses-for-cloud-storage)).
  It's a top-level navigation, not a popup or a frame, so the security policy needs
  nothing for it and none of the provider's code runs in Seymour.
- **The return is checked first.** Its state must be one this tab started (kept, with the
  PKCE verifier, in the tab's session storage) less than 15 minutes ago, and it's used up
  whatever happens. A return from another tab, a second time or too late is refused and
  changes nothing.
- **The code leaves the address bar** as Seymour starts, before anything else runs or
  draws, so it isn't left in the browser's history or on screen.
- **Where to go afterwards** is always Settings → Sync and devices, never read from the
  address.
- **The swap.** Google and Microsoft only give lasting sign-ins to apps that hold a
  secret, so their code is swapped through the relay, which adds Seymour's secret,
  forwards the request, passes back only the tokens, and keeps nothing. Dropbox's swap
  goes direct from the page.
- **Tokens** are kept in the device's [encrypted store](#secrets-on-the-device), one
  sign-in per library on the device, never in the library, the cloud folder, a backup, an
  export or a log. The library worker reads them there, and refreshes one two minutes
  before it runs out, under a lock every tab and the worker share, since Microsoft refuses
  a refresh token once it's been used.
- **A refused refresh ends the sign-in:** its tokens are deleted (which provider and
  account stay, for Reconnect), changes wait on the device, and the Logs show
  `sync.signed-out` with **Reconnect**, which signs in again.
- **Sign out** ends the sign-in at Google and Dropbox (their revoke requests), then
  deletes it here. Microsoft has no way to end a single sign-in.

| Provider | Permission | What Seymour can reach |
| --- | --- | --- |
| Google Drive | `drive.file` | Only files and folders Seymour created. Google classes it as non-sensitive, so it needs only basic verification, no security assessment |
| Dropbox | App folder | Only `Apps/Seymour`, plus your account name to show who's connected |
| OneDrive | `Files.ReadWrite.AppFolder`, `User.Read`, `offline_access` | Only `Apps/Seymour`, plus your account name |

## The relay

| Protection | How | Since |
| --- | --- | --- |
| No private networks | Private, local, reserved and odd-format addresses refused, at every redirect; Cloudflare refuses them too | Spike 3 |
| Only for Seymour | Requests must come from Seymour's own pages (origin and fetch metadata) | Spike 3 |
| Never runs as Seymour | Answers are only for data, images and media: a browser asking for a page, frame, script, style or worker is refused, so a link or script tag pointing at the relay does nothing. Every answer is sandboxed, typed (`nosniff`) and can't be embedded by other sites | This design |
| Fair use | Per-device and per-network-address limits each minute; the sign-in helper has its own | Spike 3; sign-in limit added here |
| Fits the free plan | Batches of at most 12 feeds and 512 KB; at most 48 outside requests per relay request | Spike 3 |
| Nothing about you passes on | No cookies, no referrer, no network address; Seymour's own user agent; only conditional and range headers forwarded | Spike 3 |
| Nothing kept | No logs (Workers observability off), no storage; limits keep counts for a minute | Spike 3 |
| Private addresses stay private | Addresses go in request bodies, not URLs (images excepted, which an `<img>` can only request by URL); an address that may carry a secret (a private calendar, a paid podcast feed, a key in it) never goes into Cloudflare's shared cache | This design: the relay accepts both now, and the app sends bodies from Phase 3 |
| Its keys never reach a page | No answer, error or header carries a secret, even when a service repeats it; the sign-in helper drops any field that does. A test looks for every secret in every route's answer | v0.5 |
| Your key passes through, never kept | Your own Podcast Index signature (never the secret) goes on for one search, checked for shape and a time within 5 minutes, outside the shared allowance but inside the per-device and per-address limits, and the cache is keyed by the words alone | v0.5 |
| A paused service stops at the relay too | A route for a service named in `PAUSED_SERVICES`, or YouTube on its used-up day, answers `paused` before asking anyone, still only for Seymour's pages | v0.5 |

**Abuse.** The relay can fetch any public address, so someone could script it as a free
proxy. They can only `GET`, without cookies or their own headers, so it's no use for
signing in anywhere or sending forms, and the limits slow them down. If it happens:
Cloudflare's dashboard shows request volume (not who); the limits tighten; the free
plan's firewall rules can block a network. Phase 3 adds a per-site limit, once
Cloudflare's limit calls are measured against the free plan's per-request allowance, and
the "use your own relay" option, which is a device setting, never synced.

## Library files from outside

A new device starts from a snapshot in the cloud folder, and an imported backup is a
library file too ([`file-check.js`](../db/file-check.js)). A database can carry its own
triggers and views, which run whenever their table is touched, so before Seymour uses
one it checks the file is exactly a Seymour library:

- the same library format (a newer one asks you to update; an older one passes only if
  everything in it is in Seymour's schema word for word, since new versions only add,
  and then gets the parts it lacks: `checkAndUpgrade`)
- every table, index, trigger and view word for word the same as Seymour's schema, and
  nothing more
- not damaged: SQLite's quick check for snapshots, and the full check plus every link
  between rows for backups

The query planner's statistics a file may carry (`sqlite_stat1`, made by ANALYZE) are
dropped before the check: they hold no code, and they're each device's own to make.
Until it passes, the file's triggers and views can't run. A snapshot that fails is passed
over (the device reads the logs, or another snapshot), and the library it would have
replaced is untouched: the library worker checks the snapshot beside the library in the
browser's storage, and only then copies it over the library in one transaction
([`library-ops.js`](../workers/library-ops.js), `replaceLibrary`). Every connection is also
hardened: SQLite's defensive mode refuses the commands that corrupt a database on
purpose, and the schema may only call functions marked safe (`plain_text` is). At
100,000 items the check takes 0.2 s (1.0 s for a backup's full check).

**Changes from other devices** are checked too ([sync.md](sync.md)): tables a device
doesn't know are refused, every value must fit its column, and options are checked by
the app. Settings that send data somewhere (your own relay, your own keys) are never in
the library, so a changed cloud folder can't point your devices elsewhere. Without a
passphrase, anything that can write to the folder could still change synced settings or
add items (which are sanitized like any other); with one, nothing can.

## What each party can see

| Who | What they can see | What they can't |
| --- | --- | --- |
| Seymour (the project) | Nothing. Crash reports only if you send them | Your library, feeds, reading, account |
| Cloudflare, which runs the relay | Your network address and the addresses fetched through it, as they pass | Your library; nothing is kept by Seymour |
| Feed sites | Cloudflare's address and Seymour's user agent; your own address only for feeds Seymour reads directly (decision 1) | Who you are, or what you read |
| Image hosts | Your address and the picture, with no referrer (the rebuild has no image proxy yet) | Which page you were on |
| Sites you open | You, as a normal visitor in a new tab, with no referrer | That you came from Seymour |
| Podcast and video hosts | Your address when you stream, with no referrer; the measurement services some podcasts put in front of them too | Anything else |
| Apple Podcasts | Your address and the show's number, when you paste an Apple Podcasts link (Cloudflare's instead, when Apple doesn't let the page read its answer) | Anything else |
| YouTube | Your address and the video, when you play one; that it's embedded in Seymour. Cloudflare, and the channel or videos, when Seymour looks up a handle, a channel's history or lengths with its key, or fetches videos' details again (at least every 30 days) | Anything else; in privacy-enhanced mode YouTube says it stores nothing until you play |
| Podcast Index | Cloudflare and the words, with Seymour's key | Anything else |
| oEmbed sites (YouTube, Vimeo, SoundCloud, Spotify, Dailymotion) | The link you're adding by hand, when you choose Fill from the page: from you where the site answers web pages, otherwise from Cloudflare | Anything else |
| GitHub, GitLab, Codeberg and other Forgejo or Gitea sites, PyPI, npm, ecosyste.ms | Your address and the project, when Seymour fetches the history of a project you follow, or asks GitHub or Forgejo which new releases are pre-releases; your address and the words, when you open its tab in Add's search by name (a site that doesn't answer web pages sees Cloudflare instead; GitHub always sees you). With your own GitHub token, GitHub sees the token; it's kept like your other keys and goes to GitHub alone | Anything else |
| SponsorBlock | Cloudflare, and the first 4 characters of the SHA-256 of a video's id: shared by about one video in 65,000, so not which one, when skipping sponsor reads is on (off by default). Asked through the relay, which keeps each prefix's answer for everyone. (The relay can ask DeArrow the same way; the rebuild doesn't use it) | You, and which video you watch |
| Your cloud provider | That you use Seymour, and the names, sizes and times of its files | Their contents, if you set a passphrase |
| Your own Mastodon server, or Bluesky | Only if you connect your account: your account and what you do from Seymour (like, boost, bookmark, reply, follow), straight from your device | Anything else; your sign-in never passes through the relay |
| Search and event services | Cloudflare, and what you searched for, with Seymour's keys; you, with your own keys where Seymour calls them directly | Anything else |

This table is the basis for the privacy policy ([`app/public/privacy.html`](../app/public/privacy.html)).

## No analytics; crash reports only if you agree

Seymour has no analytics, no tracking pixels of its own, and no outside code that could
add them. The one exception is opt-in usage counts, approved by Adam on December 2, 2026
([beta plan](beta-plan.md), "Usage counts"): off until a person turns them on, only daily
totals, no device number.

Spike 5 found Cloudflare's Web Analytics adding its script to every page of
seymourfeeds.com, though nothing in the repository asked for it. The policy refused it on
spike 5, but the older spikes have no policy, so it ran there. Every page is now sent
with `Cache-Control: no-transform`, which tells Cloudflare not to change it, so none of
its features (Web Analytics, Rocket Loader, email obfuscation) can add a script; Web
Analytics is also to be turned off in Cloudflare's dashboard. Spike 5 reports any script
added on the way.

Crash reports (not in the rebuild yet, and the privacy policy says none are sent), the
source of the Requirements' crash-free target, are off until you agree. After a crash, Seymour asks whether to send this report, always, or never, and
shows exactly what would go: the error, where in Seymour's code it happened, the version,
and the browser and system. Never item text, titles, addresses, feed names, settings or
anything from the library; addresses in error messages are cleaned as in the logs. They go
to Sentry's free plan, with storing network addresses turned off, sent by Seymour's own
few lines of code rather than Sentry's script.

## Files Seymour makes

- **Backups** are plain files (sign-ins and keys are never in them); the export says
  anyone with the file can read the library.
- **Downloaded web pages** carry their own policy refusing all scripts, frames, forms and
  outside styles (`default-src 'none'; img-src data: https:; style-src 'unsafe-inline'`),
  and no referrer, so opening one later can't run anything; their images are inside them.
  One kept in Seymour is only ever saved to the device, never opened in Seymour, since a
  page made on the device would share Seymour's origin.
- **Word documents and PDFs** are made from the item's text after the sanitizer has
  cleaned it again, so they hold only what the reader shows: no scripts, no outside
  frames, links as links.
- **Spreadsheet exports** put an apostrophe before any value starting with `=`, `+`,
  `-` or `@`, so a spreadsheet can't treat an item title as a formula.
- **Calendar files** and **OPML** escape every value by their formats' rules, so a hostile
  event title can't add an alarm or a hidden field.
- **File names** come from titles with anything a file system would treat specially
  removed (the nine characters Windows refuses, control and direction characters, leading
  and trailing dots, the names Windows reserves), at most 100 characters.
- **Offline copies** stay in the browser's private file storage, which only Seymour's
  origin can read, and never sync. Removing one puts it in the Trash; deleting it for good
  removes its file. A file no copy owns is removed at the next sweep.

## Keeping Seymour itself safe

- **Dependencies** are few and pinned exactly (`package.json` names exact versions;
  `package-lock.json` fixes everything under them). `npm audit --omit=dev` finds nothing
  (November 2026); its warnings in `wrangler`'s and `miniflare`'s local development tools
  are nothing that's deployed. DOMPurify updates promptly; it's the safety line.
- **The checks' GitHub Actions** are pinned to commits, with the version beside each, run
  with read-only permission, and don't keep the checkout's credentials, so a changed tag
  upstream can't change what runs.
- **Vendored files** (SQLite, Argon2, DOMPurify) are recorded with their versions and
  licenses.
- **The accounts are the keys to every user's Seymour.** Anyone who can push to `main` on
  GitHub ships code to everyone within minutes, and the Cloudflare, Google Cloud, Dropbox and
  Microsoft accounts control the site and the sign-ins. Each should use a passkey or
  two-factor sign-in.
- **Secrets** (the sign-in secrets, `GOOGLE_CLIENT_SECRET`, `MICROSOFT_CLIENT_SECRET`,
  and Seymour's keys for outside services, listed in
  [api-access.md](api-access.md)) live only in Cloudflare as encrypted secrets, never in
  the repository or a chat. Public values (client ids) are plain variables in
  `wrangler.jsonc`. A secret no longer used is deleted from Cloudflare, and a key it
  belonged to is deleted at its service.

## Before launch

- Done in Quality step 4: `SECURITY.md` and `/.well-known/security.txt` (email; GitHub's
  private vulnerability reporting too, once the repository is public); the privacy policy
  and terms, checked against the rebuild; `Strict-Transport-Security` on every page served over https.
- Still to decide: adding seymourfeeds.com to the browsers' HTTPS-only list (HSTS
  preload), which is hard to undo and needs `includeSubDomains`.
- Sync and backups in the rebuild, with the sign-in rules above, before more people keep
  a library in Seymour.
- Each account that can ship or sign in for Seymour (GitHub, Cloudflare, Google Cloud,
  Dropbox, Microsoft) uses a passkey or two-factor sign-in.
- `security.txt` expires November 18, 2027: renew it before then.

## Still to do

- The image proxy, or a decision to leave pictures direct; either way the policy says
  what happens.
- The crash reporter and its consent screen.
- "Forget this device".
- Per-site relay limits, after measuring the limit calls' cost.

## December 19 review (the full build)

The security expert pass over everything the in-depth design added:

- **Outside data through the relay** (`relay/src/open-data.js`): each service's address is
  fixed in the code, every question is checked (digits only for a USDOT or MC number, a
  location rounded to about a kilometer, a park code of letters), the free keys are added
  on the relay and never reach a device or a log, answers are cut to what the tool shows,
  and each device has its own allowance a minute. A service whose key isn't set answers
  `not_set_up`, and the tool says so.
- **Links from your picks** (`app/spec/form-rules.js`) put what you chose through
  `encodeURIComponent`; tools only show `https:` links, each opening in a new tab with no
  referrer. Links in data from outside (USGS, the Park Service) must start with that
  service's own address or `https://`.
- **A module's own lock** (`app/ModuleLock.jsx`): with a passcode set, Recovery, Immigration
  and Dating ask for it again every time they open; any other module can too (its menu, or
  Care, Mental, Journal, Documents and Taxes in one press in Settings, Privacy). Wrong
  tries count with the app lock's, so neither can be used to guess around the other.
  Reproductive health never leaves the device unless you sync it on purpose.
- **Dependencies:** DOMPurify 3.5.1 (past the template bypass fixed in it), Vite 8.4.4 and
  Wrangler 4.176.0. `npm audit --omit=dev` finds nothing; the only warnings left are in the
  Preact preset's prerender tool, which Seymour's build doesn't use for its pages.

## How it was checked

- **Quality step 4 (November 2026):** the Security browser test (every main screen and
  dialog under the real policy, nothing refused), the hostile Markdown test, the relay's
  tests, the 30-day refresh's tests (`core/platform-refresh.test.js` and its browser
  test), `npm audit`, and a line-by-line read of the privacy policy against the code.
- `npm test` runs spike 5 in Chromium four ways (under the policy, with no headers at
  all, the policy's own refusals, the encrypted store) plus exact checks of what the
  sanitizer turns things into, the tracker rules, the relay's new protections, and the
  library file check. Copies in spike 5 and the headers file must match their sources.
- **On real devices:** spike 5 passed on the Galaxy S21, the Pixel 3a and Edge on
  Windows; the iPhone follows with the other spikes. Browsers older than early 2026 lack
  Trusted Types; the sanitizer and the policy still protect them.
