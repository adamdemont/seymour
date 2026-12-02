# 5. Security: clean posts every time they're shown, and no outside code in the page

Decided October 23, 2026. The full design is in [docs/security.md](../security.md).

## Decision

- **Posts are cleaned each time they're shown,** on the main thread, by DOMPurify with
  the browser's own parser, whatever their source. Cleaning on arrival only keeps the
  library small; it isn't the safety line.
- **The browser enforces two more rules:** a strict Content Security Policy from the
  first release, and Trusted Types, so HTML reaches the page only through the cleaner.
- **No outside script runs in the page.** YouTube's player is a privacy-enhanced frame
  controlled by messages. Google Drive's folder picker is dropped: Seymour makes its
  folder in My Drive and you move it where you like. Fonts and site icons come through
  the relay.
- **The relay's answers can never run as Seymour:** requests for a page, frame, script,
  style or worker are refused, and every answer is sandboxed. Addresses travel in request
  bodies, and ones that may hold a secret never go into Cloudflare's shared cache.
- **Sign-ins, your own keys and unlocked library keys** live in a separate encrypted
  store on the device, under a key no script can read out.
- **A library file from outside** (a snapshot or a backup) is used only if its schema
  matches Seymour's exactly and it isn't damaged; every connection runs SQLite's
  defensive mode.
- **No analytics.** Crash reports are opt-in, shown before sending, and carry nothing
  from the library. (December 2, 2026: Adam approved opt-in usage counts, daily totals
  with no device number; see [the beta plan](../beta-plan.md).)

## Why

- **Cleaning at display time with the browser's parser is the reliable kind.** The
  database worker has no HTML parser, and parser differences are how sanitizers get
  fooled. And the library can't be trusted anyway: an unencrypted cloud folder or a
  backup can be changed by others, so a post stored clean today proves nothing tomorrow.
- **Three layers, so one mistake isn't a breach.** In spike 5 the cleaner alone stopped
  all 54 hostile posts, including the tricks that beat DOMPurify before. The policy and
  Trusted Types are there for the day a bypass is found, or Seymour's own code slips.
- **Outside code in the page could read everything Seymour can:** the library, the
  sign-ins, the keys. YouTube and Google are trustworthy, but their scripts are large,
  change without notice, and would put their sites in the policy, where tricks hosted
  there can get past it. A frame can't reach into the page at all.
- **The relay hands back whatever a site sent, from Seymour's own address.** Without the
  refusal, a link to it would run a hostile page as Seymour, and a script tag pointing at
  it would get past the policy. Both now fail in the browser before the relay fetches
  anything.
- **The encrypted store keeps secrets out of plain sight** in the browser's files,
  copied profiles and storage dumps. It can't stop code running as Seymour, which is why
  keeping such code out comes first.
- **A database file can carry triggers that run inside Seymour.** Checking the schema
  costs 0.2 s at 100,000 posts, so a new device is still ready in about 4 seconds
  (decision 4).

## Set aside

| Option | Why not |
| --- | --- |
| Cleaning posts once, on arrival | No parser in the worker, and the library itself can be changed by others |
| Showing each post in a sandboxed frame | Strong isolation, but it breaks highlights and notes on passages, themes and fonts, find in page and smooth scrolling, and costs memory per post; three layers already stop everything tested |
| YouTube's player script | Google's code in Seymour's page, and www.youtube.com in the policy |
| Google Drive's folder picker | The only other outside script, for a choice Drive already offers |
| Google Fonts loaded straight from Google | Google would see every reader's network address |
| The policy as report-only first | Nothing to report to (Seymour keeps no logs), and the app is built under the policy from the start |
| A challenge (CAPTCHA) for the relay | An outside script, and friction, for abuse the limits already slow |
| Sign-ins in plain IndexedDB (spike 2) | Readable by anything that dumps site storage |
| Signing in again every session | The point of lasting sign-ins is that sync just works |
