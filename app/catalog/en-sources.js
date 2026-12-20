// Seymour's words, English (US): Sources (Personal; Round 3, December 17), loaded with
// its screen (app/words.js).

/** @type {Record<string, import('../../core/catalog.js').Entry>} */
export default {
  'frame.sources.sub': { zero: 'Nothing followed or kept yet.', one: '1 source or bookmark.', other: '{n} sources and bookmarks.' },
  'frame.sources.subEmpty': 'What you follow, your bookmarks, and categories.',
  'frame.sources.tab.following': 'Following',
  'frame.sources.tab.bookmarks': 'Bookmarks',
  'frame.sources.add.bookmarks': 'Add a bookmark',
  'frame.sources.edit.bookmarks': 'Change bookmark',
  'frame.sources.empty.bookmarks.title': 'No bookmarks yet',
  'frame.sources.empty.bookmarks.text': 'Keep the sites you go back to, even ones with no feed: your bank’s sign-in page, a recipe site, a tool you use.',
  'frame.sources.f.Name': 'Name',
  'frame.sources.f.Name.hint': 'Such as your bank’s sign-in page, or a recipe site.',
  'frame.sources.f.URL': 'Address',
  'frame.sources.f.URL.hint': 'The page’s address, starting with https://.',
  'frame.sources.f.Description': 'What it’s for',
  'frame.sources.f.Description.hint': 'A line to help you find it later.',
  'frame.sources.f.IsFavorite': 'Favorite',
  'frame.sources.f.IsFavorite.hint': 'Favorites come first.',
  'frame.sources.f.IsRead': 'Read',
  'frame.sources.f.IsRead.hint': 'Tick it once you’ve read it, for a page saved to read later.',
  'frame.sources.f.Notes': 'Notes',
  'frame.sources.open.URL': 'Open it',
  'frame.sources.chip.bookmarks.all': 'All',
  'frame.sources.chip.bookmarks.favorites': 'Favorites',
  'frame.sources.tab.categories': 'Categories and tags',
  // BEGIN forms pass (scripts/spec-app.mjs from design/everything/specs/forms.js; do not edit by hand)
  "frame.sources.f.Tags": "Tags",
  "frame.sources.f.Author": "Author",
  // END forms pass
};
