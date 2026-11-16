# R9: Saved and Notes (plan)

Written November 16, 2026, after device checkpoint 7. R9 builds Saved and Notes from the
approved prototype (rounds 1 to 3) and [modules/saved.md](modules/saved.md). It builds on
what the engine has: `FavoritedAt` and `DoneAt` on every item (with `IsOpenFavorite`, the
default Favorites filter), the running totals of favorites per section, category and tag,
`Tags` with their note, date and clear rule, `ItemTags`, `Moments` and `MomentTags`,
`TaskFavorites`, the share target in the manifest, the relay's fetch (which streams an
episode through), and media spike 4's saved-episode cache. Each step is one pull request,
merged at Adam's go-ahead. Device checkpoint 8 comes after step 5, and nothing else merges
while he tests.

## Steps

1. **Favorites and Done in every section.**
   - **Show done:** with the Favorites filter on, every section's list offers Show done;
     a Done favorite carries a Done mark, and Articles' table has a Done column with the
     date it was done.
   - **On an item's own page** (an article, an episode, a video, a thread, a post, an
     event), next to Favorite: Done (it stays a favorite), its tags, and Why I saved it,
     a note that's a Moment.
   - **Offer Done once:** finishing a favorite (an article read to the end, an episode or
     a video played through) offers Done in the toast.
   - **From Saved:** each section opens at its Favorites filter (`?favorites=1`).
2. **The Saved screen** (`/saved`):
   - a header with the favorites, how many are Done, and the storage used;
   - a tile per section (Tasks' favorites too) with its count, its newest favorite and the
     unread among them, opening that section at Favorites;
   - Recent favorites (the last ten, with section badges, Done and a menu);
   - By tag and By category tiles, with each tag's mix of sections;
   - the latest Notes, with Open all;
   - Dusty (off by default): favorites untouched for 90 days, with Done or Unfavorite.
   - The panel count: favorites not Done, or all (a setting).
3. **A tag's and a category's favorites** (`/saved/tag/:tag`, `/saved/cat/:cat`):
   - grouped By section, or Mixed in your own order (drag, or Move up and down);
   - a tag's note and date, its open tasks, and Clear Done items after 30 days;
   - Share, Export and Print a tag's favorites;
   - on a computer, drag a row onto a tag tile to tag it, or onto Saved in the panel to
     favorite it.
4. **Notes** (`/saved/notes`): every Moment in one list:
   - the quote or note, what it's on, its section, kind and when;
   - search, and filters by section and kind;
   - a tap jumps to the moment (the paragraph, the time in the episode or video, the
     event, the account);
   - Add Task, Copy quote, and Export as Markdown, all or the ones ticked, with links back.
5. **Bring and take, the share sheet, and Saved's settings.**
   - **Import:** a browser bookmarks file, or a Pocket, Instapaper, Raindrop or Omnivore
     export. Each link becomes a favorite under Added by you, its section guessed from the
     link as the main Add guesses it, its tags and date kept.
   - **Export:** all favorites, a section's or a tag's, as a bookmarks file, Markdown, CSV
     or JSON.
   - **The share sheet:** a link shared to Seymour from the phone is favorited, its section
     guessed, or Seymour asks each time (a setting).
   - **Kept offline:** per section, what a favorite keeps (articles their whole text and
     pictures, threads as read, posts with their media, episodes their audio, videos their
     page), with favorited episodes downloaded for offline listening.
   - **Settings, Sections, Saved:** Show done by default, Offer Done when finished, Dusty,
     what the panel counts, the share sheet's default, and Kept offline.

As built (November 16):

- **Saved's settings came with the steps that use them** (Show done and Offer Done in step
  1, Dusty and the count in step 2, the share sheet and Kept offline in step 5), all in
  Settings, Sections.
- **Kept offline is two switches:** a favorite article's whole text, and a favorite
  episode's audio (both on). Pictures and a post's media aren't copied yet: Seymour doesn't
  open without a connection until the Quality slice's service worker, and until then a
  cached picture has nothing to show it. Threads keep the posts you read, as they always
  have. Saved's Bring and take lists what each section keeps and how much.
- **An episode kept plays from the device**, from the browser's cache, so it skips around
  without the connection; a host that won't let the browser download it is read through
  the relay.
- **Bring and take** is on Saved (its header's Bring and take, and the empty Saved): import,
  and Export of all favorites or one section's.
- **Tags and Why I saved it save once.** Enter and then leaving the field saved twice,
  making a new tag twice; a task's tags field (the same one) had it too.

## Decided here (Adam reviews later)

- **The 30-day rule removes the tag, never the favorite** (modules/saved.md's check). The
  schema's note on `Tags.ClearAfterDoneDays` said "unfavorite"; it now says what's built.
- **Your order within a tag** is a new table, `TagItemOrder` (a tag, an item, a position),
  syncing like the rest: the schema can't add a column to `ItemTags` once it's on devices.
- **Episodes kept offline are favorites' only, for now.** Favoriting an episode downloads
  its audio (through the relay when its host doesn't allow the browser to fetch it), with
  a storage meter on Saved; unfavoriting or Done after the 30 days frees it. Download rules
  for whole shows come later.
- **Videos keep their page only.** YouTube and the other platforms don't allow saving the
  file, so a favorited video keeps its row, description and chapters.
- **The share sheet favorites and guesses** the section by default; Ask each time is the
  other choice.
- **The row menu (Done, Tag…, Add a note) is on Saved's lists and on each item's page.** A
  menu on every table row comes with right-click menus, which Forums is waiting on too.
- **Saved's panel count is items, not tasks.** Tasks have their own count; Saved's Tasks
  tile shows favorited tasks.
- **Imports keep only the file.** Seymour doesn't sign in to Pocket, Instapaper, Raindrop or
  Omnivore; each article's text is read when you first open it.

## Waiting

- Right-click menus on table rows (with Forums').
- Download rules for whole shows, and offline episodes outside favorites.
- Home's Saved widget comes with R10.
