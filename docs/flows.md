# The core flows

The six things everyone does in Seymour, step by step: first launch, subscribing,
reading, organizing, working offline, and connecting cloud storage. Each says where it
starts, what you see at each step, what can go wrong and what Seymour says then (in the
words of [the log catalog](logs.md#the-catalog)), and the checks its code must pass in
Phase 3. The screens are in [screens.md](screens.md).

Two of the Requirements tab's rules shape every flow: nothing you saved disappears on its
own, and a change that spreads asks first, with the least destructive choice already
picked.

## First launch

Starts the first time Seymour opens in a browser with no library, at `/setup`. It can be
run again from General settings; running it again never touches the library.

```mermaid
flowchart LR
  welcome[Welcome] --> install[Install]
  install --> storage{Cloud storage}
  storage -->|a provider| found{Libraries in the folder?}
  storage -->|this device only| bring[Bring your library]
  found -->|none| create[Name the library, optional passphrase] --> bring
  found -->|one or more| open[Open one] --> look[Recommended settings]
  bring --> look --> taxonomy[Categories, tags, widgets: new libraries only] --> access[Accessibility] --> conn[Connections] --> done[Items]
```

1. **Welcome.** The logo on black, one sentence ("A feed reader that understands what
   it's reading. Your library stays on your devices and in your own cloud storage."), and
   two buttons: **Get started** and **I use Seymour on another device**. The second goes
   straight to cloud storage and opens the library there.
2. **Install.** The steps for this device: one tap on Android and on Chrome or Edge on a
   computer; Share, then Add to Home Screen on iPhone, with a picture of each. Skipped by
   itself when Seymour is already installed. It comes first because an installed app
   keeps its offline items (0.3.11).
3. **Cloud storage.** Google Drive, Dropbox, OneDrive, Box, a folder on this computer, or
   **This device only** (connect later in Settings). Choosing one runs
   [Connecting cloud storage](#connecting-cloud-storage), then comes back here.
4. **Bring your library** (new libraries only). A Seymour backup first, with a checkbox
   per table; then an OPML file or a Feedly, Inoreader, NetNewsWire or Pocket export.
   Seymour shows what it found ("212 feeds in 9 folders") before it imports; the feeds
   start checking in the background while setup carries on.
5. **Recommended settings.** The theme, with every theme previewed live on a sample list,
   then fonts (and whether to keep them on the device), text size and layout. Your
   defaults are already chosen; **Use these** moves on.
6. **Categories, tags and dashboard widgets** (new libraries only). The 9 categories, 70
   subcategories and 5 tags with their colors, and the dashboard widgets, each with a
   checkbox, all ticked to start, with Select all, Select none and Categories only.
   Nothing else is added: a new library starts empty apart from these (0.10.6).
7. **Accessibility.** Each option as a checkbox, ticked where the device already asks for
   it (reduced motion, high contrast, dark mode, larger text).
8. **Connections.** The outside services Seymour uses, each on by default and each with a
   line on what it's for, plus **Connect your YouTube account**. Optional.
9. **Done.** Items opens. With no feeds yet, its empty state explains what a feed is and
   offers Add a feed, Add an item and Import; with imported feeds, items arrive as they
   check, and the toolbar shows the progress.

Every step has **Skip**, **Back** and a step count. Skipping
everything gives an empty library with your defaults.

| What can go wrong | What you see |
| --- | --- |
| Sign-in to the cloud provider is canceled or the window is blocked | The step stays open: "Not connected. You can connect any time in Settings." with Try again |
| The backup or OPML file can't be read | "Couldn't import subscriptions.opml: it isn't an OPML file or a Seymour backup" with Choose another file (`import.failed`) |
| Some of it can't be read | "Imported 240 items from subscriptions.opml; 3 items couldn't be read" with Show skipped items (`import.partial`) |
| iPhone, not installed | The install step says why it matters; skipping it opens `storage.not-protected` later, with Install Seymour |
| No connection on the very first visit | The browser can't load Seymour at all until it has once; after that, every step but cloud storage, imports by link and connections works offline |

**Checks:** every step can be skipped and comes back from Settings; the accessibility
step's ticks match the device's settings; finishing on a second device opens its
library without asking for categories again; nothing appears in a new library that
setup didn't show.

## Subscribing

Starts from **Add** on any screen (`/add`), the empty Items or Feeds screen, the command
palette, or another app's share sheet (`/share`).

```mermaid
flowchart LR
  box[One box] -->|an address, handle or ID| find[Find its feeds]
  box -->|words| search[Search by name] --> pick[Pick a result] --> find
  find --> results[Feeds found, with type and reason]
  results --> file[Category, tags, options] --> sub[Subscribe]
  sub --> first[First items, unread] --> older[Older items, in the background]
  results -->|already followed| openit[Open it]
  results -->|unsubscribed before| resub[Resubscribe]
```

1. **Paste or type** in the one box. An address, a handle (`@name@server`, `@channel`),
   a YouTube channel or playlist ID, or a podcast-app, Substack, GitHub or Bluesky link
   is looked up at once (0.4.1, 0.4.3, 3.10.2). Words search by name instead (step 2).
   YouTube's, from v0.4: a channel ID (`UC…`), a playlist ID (`PL…`, `UU…`), an `@handle`,
   and `youtube.com/channel/…`, `/@handle`, `/user/…`, `/playlist?list=…`, `/watch?v=…`
   (with `&list=…`, the channel and the playlist both), `/shorts/…`, `/live/…` and
   `youtu.be/…`; `/c/…` addresses are read as pages, which link their feed. A handle or a
   video asks YouTube for its channel with Seymour's key; an unknown handle says "Nothing
   was found for @name".
2. **Search by name** shows a tab for each source that's on: Apple Podcasts and Podcast
   Index for podcasts (v0.4), then Blogs and channels, Forums, Software, Audiobooks,
   Events. Results show what each is ("The Plant Hour, Ada, 214 episodes"); choosing one
   finds its feeds as in step 3. A source paused by
   Seymour's server says so on its tab ("Blog search is paused: Marginalia isn't
   answering") instead of failing (0.11.3).
3. **Finding the feeds** takes a moment ("Looking for feeds on theverge.com…", with
   Cancel). Seymour reads the page's feed links, the platform's own rules, and h-feed or
   event markup when there's no feed file.
4. **The feeds found**, each with its name, address, how many items and how recent, a
   checkbox, and its **type**, already filled in with the reason in plain words:
   "Podcasts: audio files in 20 of 20 items" (0.4.7, 0.4.8). Change the type and Seymour
   never re-detects it. A feed you already follow is marked **You follow this** and
   opens instead; one you unsubscribed from offers **Resubscribe**.
5. **Filing**, optional: category, subcategory and topic (choosing a topic fills the
   other two; "Add a…" makes a new one on the spot), tags, favorite, and Keep new items
   offline.
6. **Subscribe.** The feed is added and checked at once; its items arrive unread, every
   one, however they were found (0.4.9). The notice says "Subscribed to The Verge and
   found 48 items", with **Open** (`feed.added`). You stay where you were.
7. **Older items** keep coming in the background, by each type's own methods (for a
   blog: archive links, page addresses, sitemaps and the Wayback Machine; for a YouTube
   channel, its whole upload list, from v0.4), with no limit; the feed's page shows the progress,
   and the timeline records "Fetched 1,800 older items for The Verge from the Wayback
   Machine" (`feed.older-items`).

**Add an item** (the second tab): paste a page address, **Fill from the page** reads its
title, summary and author, then file it and Save. It's kept like any item, and in Saved.

**Shared to Seymour** (`/share`): a link from another app asks **Subscribe to this site**
(step 3 on) or **Save this page** (Add an item, saved for later).

**Resubscribing** a feed you unsubscribed from asks how, with the first picked:

- **Pick up where it left off:** new items from now on; the ones you deleted stay deleted.
- **Also bring back deleted items:** everything the feed still has comes back unread.
- **Start fresh:** a new copy of the feed with every item it has, as if you'd never
  followed it; the old copy and its items go to the Trash.

| What can go wrong | What you see |
| --- | --- |
| The page has no feed | "No feed found on this page." with the page's own suggestions (its home page, Search by name) |
| The site doesn't answer within 30 seconds | "theverge.com didn't answer" with Try again (`feed.unreachable` once it's a feed) |
| The site refuses feed readers | "The site refused the request (403)": a private feed's address may have expired (`feed.refused`) |
| The site has closed its feeds to outside apps | "reddit.com has closed its feeds to outside apps" (`feed.closed-to-readers`) |
| Seymour's server is turned away | It checks from this device instead, without asking (`feed.relay-refused`) |
| The same feed under another address | "You're subscribed to The Verge twice", with Merge them (`feed.duplicate`) |
| Offline | Add explains that finding a feed needs a connection; Add an item saves the address now and fills it in later |

**Checks:** every input listed in 0.4.3 and 3.10.2 finds its feed; a feed added twice
by two devices is one feed; new items are unread; a type you set stops re-detection;
every source tab disappears when its module or connection is off.

## Reading

Starts in Items (Unread, unless Open Seymour to says otherwise), from a search, a
dashboard chart, or a notice's Open.

```mermaid
flowchart LR
  list[The list] -->|select| kind{The item's type}
  kind -->|article, post, event…| reader[The reader] --> read[Marked read]
  kind -->|episode| play[Plays in the podcast player]
  kind -->|video| overlay[Plays in the overlay player]
  play & overlay -->|finished| read
  reader --> act[Favorite, later, file, tag, notes, offline, download, share, read aloud]
  reader -->|next, previous| reader
  list -->|select several| bulk[Bulk actions] --> undo[Notice with Undo]
```

1. **The list** shows the newest first, in the Table layout, 200 at a time, loading more
   as you scroll.
2. **Selecting an item** (click, Enter, tap) opens it in the reader: beside the list on a
   wide screen, full screen on a phone. An episode plays and a YouTube video opens its
   overlay instead, as Reading settings say by default.
3. **Opening marks it read** (Reading settings), and so does opening the original site,
   or finishing an episode or video. Items read in the Unread view stay in it, dimmed,
   until you leave the view or refresh it, so the list doesn't jump under you.
4. **The reader** shows what the type needs above the text (an event's dates, a paper's
   authors, a release's version) and the text below, cleaned and with trackers removed.
   A feed that publishes only summaries gets the whole article when its settings say so,
   or from **Fetch the whole article**.
5. **Acting on it:** favorite, Read later (Listen later, Watch later), category, tags,
   notes, Keep offline, Download, Share, Read aloud, Copy link, Open the original,
   Change type. Each takes effect at once and syncs.
6. **Next and previous** with the keyboard, by swiping in the reader on a phone, or with
   the list.
7. **Players keep playing** while you move around Seymour. Episodes and videos resume
   where you stopped once you've played 15 seconds, with **Start from the beginning**;
   the next episode plays by itself (Playback settings).
8. **Mark all read** asks first: "Mark all 1,204 items in Unread as read?" Afterward the
   notice offers Undo.
9. **Several at once:** tick rows (or Select all), then mark read or unread, favorite,
   save, file, tag, keep offline or move to the Trash. The notice says how many and
   offers Undo: "Moved 12 items to the Trash".

| What can go wrong | What you see |
| --- | --- |
| The link no longer works | "The link for 'Ten tips for tomatoes' no longer works (404)" with Open a saved copy from the Wayback Machine (`item.link-dead`) |
| The whole article can't be fetched | The feed's summary, and "Whole articles from theverge.com couldn't be fetched" with Open the original (`item.full-text-failed`) |
| An episode isn't on the device and there's no connection | "This episode isn't on the device. Connect to play it, or keep episodes offline next time." |
| A video can't play inside Seymour | Open on YouTube, in a new tab |
| An image is marked sensitive | Blurred until tapped (Reading settings can show or hide them) |

**Checks:** opening, finishing and opening the original each mark read only when their
setting is on; Undo restores a bulk action exactly; the list doesn't move when items in
it are read; the reader works by keyboard alone; the player survives moving between
tabs and screens.

## Organizing

Starts from any category, subcategory or topic dropdown (the reader, a feed's details,
bulk actions, a rule), or the Organize tab.

```mermaid
flowchart LR
  pick[Cascading dropdowns] -->|Add a…| make[New category, subcategory or topic]
  pick --> filed[Filed]
  feedcat[A feed's category changes] --> ask1{Existing items?} -->|all, only new, or chosen| filed
  org[Organize tab] --> change[Rename, recolor, move, delete, split]
  change --> ask2{How far does it spread?} -->|least destructive picked| done[Done, with Undo]
  rules[A rule] --> preview[Live preview] --> save[Save] -->|optional| apply[Apply to existing items]
```

1. **Filing one thing.** Category, then subcategory, then topic, each a dropdown that
   lists only what fits under the one before; choosing a topic fills in the other two,
   and a combination that doesn't fit can't be saved. Each ends with **Add a…**, which
   makes it and files the item in one step. A new subcategory takes a lighter shade of its
   category's color.
2. **A feed's category changes:** Seymour asks whether all its existing items move, only
   new ones, or items you pick from a checklist (Updates settings can make the choice
   once for all).
3. **The Organize tab:** the tree of categories, subcategories and topics with their
   colors and counts. Rename, recolor, drag to reorder or move (or use the arrow keys),
   delete, split.
4. **Changes that spread ask first** (0.5.6), naming what's underneath and how many items
   it touches, with the least destructive choice picked:
   - **Recolor Technology?** Only Technology, or its subcategories' shades too.
   - **Move Networking to Career?** Its topics and items come along (picked), or stay.
   - **Delete Gadgets?** Its items move up to its category (picked), stay unfiled, or go
     to the Trash with it.
   Remember for this session skips the question until Seymour closes. Every change ends
   with a notice and Undo ("Moved 86 items to Technology › Networking").
5. **Split** moves part of a category, subcategory or topic into a new one: pick items
   and feeds by feed, date range or words in the title, see the count, name the new one.
6. **Tags:** make, color and order them in Organize; add them from the reader, a feed or
   bulk actions.
7. **Rules:** a rule matches title, content, author, link, feed, type, length, event date
   or version, and files, tags, favorites, keeps offline or fetches the whole article.
   The preview shows what it would match as you write it ("Matches 214 items"). Saved, it
   runs on new items; **Apply to existing items** asks with the count. **Watch and mute
   lists** are rules with words: highlight those items, or hide them.
8. **Saved searches:** any search with its filters, saved as a sidebar entry.

| What can go wrong | What you see |
| --- | --- |
| Two devices made the same name at once | "Two topics are called Home lab under Technology › Networking", with Merge them and Rename one (`organize.duplicate-name`) |
| A topic's subcategory was deleted on another device | "Home lab lost its subcategory when that was deleted on another device", with Choose where it goes; its items are kept (`organize.lost-parent`) |
| A rule points at something that's gone, or its pattern isn't valid | "Rule 'Recipes' couldn't run: it files items under Gadgets, which was deleted", with Edit the rule (`rule.broken`) |

**Checks:** a mismatched category, subcategory and topic can't be saved; every prompt
names the counts and starts on the least destructive choice; Remember for this session
lasts until Seymour closes; Undo restores every item's filing; a rule's preview count
matches what Apply changes; rules never refile what you filed yourself.

## Offline

Offline means Seymour can't reach its server. It starts by itself when the connection
drops, and whenever Seymour opens without one.

```mermaid
flowchart LR
  open[Seymour opens from the device] --> banner[Offline banner, changes waiting]
  banner --> work[Read, file, favorite, delete: all on the device]
  work --> queue[Changes wait in order]
  back[Connection returns] --> sync[Send, then receive] --> synced[Synced]
  keep[Keep offline] --> space{Room for it?} -->|yes| saved[Offline badge, in Offline]
  space -->|no| free[Free up space, or save to the device]
```

1. **Seymour opens** from the device, to the list, in under a second. The banner says
   "Seymour can't reach its server. Your changes are kept on this device and sync when it
   can." and the sync status shows how many are waiting.
2. **What works:** everything in the library. Each item shows the text its feed sent;
   whole articles, images, media files and whole threads are there for items kept
   offline and the recent-reading cache (the newest 200 unread items, by default).
3. **What waits:** anything that needs the network (adding a feed, Check now, fetching a
   whole article, playing a stream, searching by name) says so where you are, rather than
   failing.
4. **Changes** (read, favorite, filing, tags, notes, deletes) happen at once on the
   device and wait in order.
5. **When the connection returns** the banner goes, Seymour sends its changes and then
   receives the other devices', and feeds that are due are checked. If the same thing
   changed on two devices, the most recent change wins.

**Keeping things offline:**

- **Keep offline** on an item saves its whole text, images, and its media file or whole
  thread, until you remove it. A feed can keep its new items offline as they arrive.
  Offline items show a badge and gather under Offline in the sidebar.
- **Every download checks space first.** If it won't fit, Seymour says what it needs and
  what's free, lists your largest offline items to clear with a running total, and offers
  saving to the device's Downloads folder instead (`download.no-space`).
- **The Storage screen** shows Seymour's use, the space left as Plenty, Getting low or
  Under 1 GB free, and every offline item with its size. Removing an offline copy keeps
  the item and its filing; removing the item too moves it to the Trash.

| What can go wrong | What you see |
| --- | --- |
| Space runs low | "Seymour has 700 MB of space left on this device", with Open Storage (`storage.low`); new downloads stop below the level in Storage settings |
| The browser might clear offline items | "This browser may clear Seymour's offline items when the device runs low on space", with Install Seymour (`storage.not-protected`) |
| The browser did clear them | "The browser removed 14 offline items (1.2 GB) to free space", with Download them again; items, filing and settings are safe (`storage.items-cleared`) |
| A download stops | "…didn't finish downloading: the connection dropped", with Try again, which carries on from where it stopped (`download.failed`) |
| Seymour's server is down but the internet isn't | Feeds are checked from this device where sites allow it (`relay.unreachable`) |

**Checks:** Seymour opens in airplane mode; 100 changes made offline all arrive after
reconnecting, none lost; a download that won't fit is refused before it starts; nothing
kept offline is removed except by you or a Storage setting you turned on.

## Connecting cloud storage

Starts at setup's cloud storage step, Settings → Sync and data → **Connect**, or the
Reconnect banner.

```mermaid
flowchart LR
  choose[Choose where] --> signin[Sign in, Seymour's folder only]
  signin --> look{Libraries there?}
  look -->|none| create[Name it, optional passphrase] --> upload[Upload this device's library]
  look -->|one or more| open[Open one] --> unlock{Locked?}
  unlock -->|yes| pass[Passphrase] --> download
  unlock -->|no| download[Download the library]
  download --> mine{This device has items too?}
  mine -->|yes| merge[Merge them in, picked] --> synced
  mine -->|no| synced[Synced]
  upload --> synced
```

1. **Choose where:** Google Drive, Dropbox, OneDrive, Box, or a folder on this computer
   (Chrome and Edge on computers), each with a line on what Seymour can see: only its own
   folder.
2. **Sign in** with the provider in its own window, and allow Seymour's folder. For a
   folder on this computer, pick the folder and allow Seymour to change it.
3. **No library there yet:** name one (Personal, to start) and choose whether to lock it
   with a passphrase. Choosing one explains first that a forgotten passphrase means the
   cloud copy can't be read by anyone, Seymour included, while each device's own copy
   keeps working; you type it twice and tick that you understand. Then Seymour uploads
   this device's library and says "Connected to Dropbox, library 'Personal'"
   (`sync.connected`).
4. **Libraries there already:** each with its name, its devices and when it last
   changed. Open one: if it's locked, enter its passphrase; then Seymour downloads the
   library ("Getting your library: 69 MB"), and it's ready to read about 2 seconds after
   it arrives, with search finishing in the background.
5. **This device has items of its own** (it was used before connecting): Seymour asks,
   with the first picked:
   - **Merge them in:** the same feeds, items, categories and tags become one, and
     everything else is added.
   - **Use the cloud library only:** this device's items are saved as a backup file in
     its Downloads folder, then replaced.
   - **Keep them apart:** make a new library for this device instead.
6. **From then on** the sync status shows the state; Sync and data lists the provider,
   the library, its devices with when each was last seen, **Sync now**, **Change
   passphrase** and **Disconnect**.
7. **When access expires,** the Reconnect banner appears and stays, with the problem in
   Logs (`sync.signed-out`). Changes keep working and wait; **Reconnect** signs in again
   and sends them.
8. **Disconnecting** asks whether to keep this device's copy (picked) or remove it, and
   says "Disconnected from Dropbox; this device's copy was kept" (`sync.disconnected`).
   Moving to another provider is disconnecting, then connecting there.

| What can go wrong | What you see |
| --- | --- |
| Sign-in is canceled or its window is blocked | "Not connected", with Try again; the browser's blocked-window icon is pointed out |
| The passphrase doesn't match | "This device can't unlock the library: the passphrase doesn't match", with Enter passphrase (`sync.locked`) |
| The cloud storage is full | "Your Dropbox is full, so changes can't be saved there", with Open Dropbox and Sync settings (`sync.full`) |
| No connection | "Couldn't sync with Dropbox: no internet connection; 12 changes waiting on this device", with Sync now (`sync.unreachable`) |
| Another device runs a newer version | "Galaxy S21 uses a newer version of Seymour", with Update Seymour (`sync.newer-version`) |
| A device was away so long its changes were cleaned up | It reloads the library and keeps its own changes: "This device was away for 45 days, so it reloaded the library and kept its 23 changes" (`sync.reloaded`) |

**Checks:** a change on one device shows on another within 60 seconds when both are open;
a second device opens an existing library and reaches the list without setup's library
steps; merging a device's own items makes no duplicates of feeds, items, categories or
tags; Seymour never reads or writes outside its folder; a locked library never sends the
passphrase anywhere.

## Accessibility through each flow

The pass over the six flows, November 2: where keyboard focus goes at each step, what the
control is called, and what a screen reader hears. The components themselves (menus,
dialogs, comboboxes, tabs, trees) follow the WAI-ARIA Authoring Practices patterns and are
checked by axe on every build (0.8.12); this table is about the steps between them. Every
line is a check on the release that builds the flow.

| Flow and step | Focus goes to | Named | Announced (live region) |
| --- | --- | --- | --- |
| First launch: each step | The step's heading, then its first control; Skip and Back are the last two in the tab order | "Step 3 of 8, Where should your library live?" as one heading | Nothing: the heading is read by the focus move |
| First launch: a provider's sign-in | Returns to the provider's card when the window closes | "Google Drive, connected" | "Connected to Google Drive" (polite); "Not connected. You can connect any time in Settings." (assertive) on failure |
| First launch: the import step | The file button; while reading, the progress line | "Choose a backup or OPML file" | "Found 212 feeds in 9 folders" (polite), then "Imported" |
| Subscribing: the one box | The box, with its help as its description | "An address, a handle or words to search for" | Nothing |
| Subscribing: finding feeds | Stays in the box; Cancel is next in the tab order | "Looking for feeds on theverge.com" is the status | The status line (polite), then "Found 5 feeds" |
| Subscribing: the feeds found | The first result's checkbox; type and reason are in the checkbox's description | "The Verge, blog: dated articles with authors, 60 a week, subscribe" | A changed type: "Type set to Podcasts; Seymour won't change it" (polite) |
| Subscribing: Subscribe | The notice's Open button, then back to where you were when it closes | "Subscribed to The Verge and found 48 items, Open" | The notice (polite) |
| Reading: the list | The selected row; arrow keys move, Enter opens, Space ticks | Each row: title, feed, age, unread, type ("Episode 214…, The Plant Hour, 12 minutes ago, unread, episode") | New items arriving: "37 new items" (polite); never a reflow under focus |
| Reading: the reader opens | Its heading on a phone; on a wide screen focus stays in the list and the reader is a labeled region | "Reader" region; the item's title as its heading | "Marked read" only when the setting marks on open (polite) |
| Reading: the actions | Toolbar pattern: one tab stop, arrows between buttons | Each button its verb and state: "Favorite, pressed" | The result: "Added to Favorites", "Filed in Technology" (polite) |
| Reading: next and previous | Stays in the reader; the heading is re-read | "Next item" and "Previous item", with their shortcuts in the tooltip | The new item's title (polite) |
| Reading: the player | A region that keeps its own tab stops wherever you are; media keys work | "Playing Episode 214, 12 minutes 41 of 58 minutes" | Position only on request; "Finished" and "Playing the next episode" (polite) |
| Reading: bulk actions | The bulk toolbar when the first row is ticked; Escape clears the selection | "3 selected" is the toolbar's label | "Moved 3 items to the Trash. Undo" (polite, assertive if Undo time is short); Undo stays focusable for the whole period |
| Organizing: the tree | Tree pattern: arrows move and expand, Home and End, type-ahead | Each node: name, level, counts, "has 2 subcategories" | Reorder by keyboard: "Programming moved under Technology, position 1" (polite) |
| Organizing: a prompt before a change | The dialog's heading, then the first (least destructive) choice, which is pre-selected | "Delete Technology? It holds 77 feeds and 2 subcategories" | Nothing beyond the dialog |
| Organizing: a rule | The name field; the live preview is a region updated as you type, not focused | "Matches 214 items so far" | The count, debounced (polite) |
| Offline: the banner | Nowhere; the banner is a region first in the tab order | "Offline. 4 changes waiting" | "Seymour can't reach its server…" once (polite); "Back online, synced" when it returns |
| Offline: something that needs the network | Stays on the control; its help text changes | "Check now, unavailable offline" | The help text (polite) |
| Offline: a download that won't fit | The dialog's heading, then the list of items to clear | "Not enough space: needs 160 MB, 90 MB free" | The running total as items are ticked (polite) |
| Connecting cloud storage: provider list | Radio group pattern: arrows pick, one tab stop | "Cloud storage, Google Drive, 1 of 6" | Nothing |
| Connecting cloud storage: the libraries found | The first library's Open button | "Personal, 212 feeds, last synced today, Open" | "Found 2 libraries" (polite) |
| Connecting cloud storage: a passphrase | The passphrase field, with the warning as its description | "Passphrase. A lost passphrase means lost data." | "Wrong passphrase" (assertive) |
| Connecting cloud storage: syncing | Nowhere; the status line is a region | "Syncing, 2 of 3 files" | "Synced" once (polite); problems through the Logs notice |

**Decided here:**

- **Notices are polite** unless they need an answer or carry Undo with a short period;
  nothing is assertive twice in a row.
- **The list never moves under the keyboard.** New items and read items change the rows'
  text and dimming, not their positions, until you leave the view.
- **Undo is always reachable:** the notice is in the tab order for the whole Undo period,
  and the Z shortcut undoes the last action anywhere.
- **Every status line is a named region,** so a screen reader can find it without it
  interrupting.
- **The six flows work with the keyboard alone, with a screen reader alone, and at 200%
  text size at 360 pixels,** checked on the device list before each release that builds
  them.

## Decided here

- **Read items stay in the Unread view** until you leave or refresh it, dimmed, so the
  list doesn't jump.
- **Setup's categories and tags start ticked,** and a second device skips that step.
- **Connecting a device that already has items** merges them into the cloud library
  unless you choose otherwise; the other choices are using the cloud library only (with a
  backup of this device's items first) or keeping them apart.
- **Deleting a category moves its items up a level** unless you choose otherwise.
- **Add an item works offline:** the address is saved now and filled in when the
  connection returns.
- **The first-launch Welcome offers "I use Seymour on another device"**, which goes
  straight to opening that library.
