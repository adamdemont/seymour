# Help pages: the outline for beta

Written November 20, 2026 (Quality step 7), and the first version of every page written
the same day in [`app/public/help/`](../app/public/help/), with the ? sheet's link to each
screen's page and Settings, About's link to the index (`app/legal.test.js` checks that the
pages hang together). Testers get them in beta; they're revised as testers ask, and ship
with the launch (the plan's Beta and Launch rows). Inside the app, the ? sheet says what
each screen is for and lists its keys ([`app/Help.jsx`](../app/Help.jsx)). The pages go
further: how to do things, what to do when something goes wrong, and what Seymour does
with your data.

## How the pages work (proposed, for Adam's review)

- **Plain pages on seymourfeeds.com**, at `/help/` and `/help/<page>`, built like the privacy
  policy and terms (`app/public/`, `legal.css`). They open without the app, without an
  account and without a connection to anything else, so they still work when the app
  doesn't. They have no scripts, analytics or outside fonts.
- **Linked from where you need them:** the ? sheet gets "More about this" pointing to the
  screen's page, each Needs attention line and log entry links to its fix, and Settings,
  About links to the index. That's a small change, made when the pages exist.
- **Written for anyone:** plain words, US English, and short pages that each start with
  what it's for, then "How do I…" headings, one task each. The spelling test checks them.
  Screenshots come after beta, once the screens stop changing.
- **One page per section and one per job,** so a link from the app lands on the answer, not
  at the top of a long page.
- **Kept true:** a pull request that changes how something works changes its help page
  too, like the catalog.

## The pages

| Page | What it covers | How do I… |
| --- | --- | --- |
| Start here (`/help/`) | What Seymour is: one place for what you follow and what you do with it. No accounts, no ads, and your library stays on your devices. The index of every page. | Install Seymour as an app (Edge and Chrome on a computer; Chrome and Samsung Internet on Android; Safari's Add to Home Screen) · Bring my stuff or start empty · Find my way around |
| Getting around | The panel's three tabs, sections, categories and tags, the status line, the phone's bottom bar, Add, the ? sheet, the keys, Context, Views and the menus | Reorder sections · Make a category · Use the keyboard · Open Context · Save a view |
| Following | Adding by link, by name or from a file; each source's health; Following and Needs attention; muted words; the Trash | Follow a site · Follow by name · Pause, mute or unfollow · Move a source to another section · Fix a source that can't be read · Get something back from the Trash |
| Articles | Blogs and newsletters, the views and columns, the reader, highlights and notes, Listen, I have N minutes | Read the whole article · Highlight and add a note · Hide old articles · Listen to an article |
| Events | Calendars of every kind, the views, an event's page, Going, reminders, occasions | Follow a calendar · Find a place's calendar by name · Add one event · Set a reminder · Add an event to my own calendar |
| Forums | Threads as conversations, followed threads, a forum's boards, the platforms Seymour reads (and why not Reddit) | Follow a forum or a board · Follow one thread · Pick up where I left off |
| Social | The open networks Seymour reads, the views, a post's conversation, connecting your account (and why not Instagram, Facebook or X) | Follow an account, hashtag or starter pack · Bring my Mastodon or Bluesky follows · Connect my account · Set a daily cap |
| Podcasts and the player | Shows and episodes, the player and Up next, chapters, transcripts, bookmarks, the sleep timer, keeping an episode on the device | Follow a show · Queue up next · Change the speed · Keep an episode offline |
| Videos, movies and shows | YouTube channels and playlists, SponsorBlock, premieres (movies and television are in Watchlist, from TVmaze and Wikidata) | Follow a channel · Follow a show from where I am · Build a watchlist · Mark a season watched · Bring my Letterboxd, IMDb or Trakt history |
| Projects and Tasks | Quick add's words, repeats, reminders, Board and Calendar, Add Task from anything | Write a task in one line · Make a task repeat · Plan a project on a board · Turn a post into a task |
| Journal | Entries by day, drafts, Markdown, links to your library, On this day, Write about this | Write about a past day · Link an entry to an article · Find what I wrote |
| Saved and Notes | Favorites, Done, tags and categories, Dusty, Notes | Save with a reason · Clear what's done · Share or print a tag's favorites · Find a note |
| Home and Search | Home's widgets, customizing Home, Search's groups, operators and Views | Choose Home's widgets · Search one section · Use search operators |
| People | Linking one person across sections when you say yes, following someone | Link a byline to an account · Undo a link |
| Sync and devices | Connecting Google Drive, Dropbox, OneDrive or a folder; the passphrase (lost means lost: nobody can recover it); a second device; Devices; Device only; Disconnect; Back up and Restore | Set up sync · Add my phone · Change the passphrase · Remove a lost device · Make a backup · Restore a backup |
| Bring and take | The drop zone and its preview, duplicates, Undo for 30 days, the Switching from… guides, Take it all out, live calendar feeds (anyone with a feed's link can read it) | Bring an export from another app · Undo an import · Take everything out · Put my tasks in my calendar |
| Privacy and your data | What stays on the device, what goes to your cloud, what the relay does and doesn't keep, each outside service and when it's asked, storage on the device, Privacy's Clear | Ask the browser to keep Seymour's storage · Clear what this device keeps · Turn off recent searches |
| When something goes wrong | Each Needs attention line and log entry with its fix: a source that can't be read, sync problems, storage running out, "A new version is ready", a blank screen, working offline | Reload for the new version · Free up room · Find the log entry for a problem |
| Accessibility | Keyboard use, screen readers, zoom, reduced motion, what was tested | Move around without a mouse · Turn off motion |
| Questions | Cost, ads and accounts (none), Android and iPhone, the license (AGPL-3.0), who makes Seymour, how to get in touch | |

## Waiting

- The Android app's page section (install from Google Play, refreshing with the app
  closed) waits for Quality step 5.
- Screenshots, and a search box across the pages, after beta.
- Translations come with the app's own.
