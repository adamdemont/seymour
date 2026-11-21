// Seymour's words, English (US): one part of the catalog, loaded with the screens that
// show it rather than in the first download (app/words.js). Clear the pile (app/Pile.jsx).

/** @type {Record<string, import('../../core/catalog.js').Entry>} */
export default {
  'frame.pile.title': 'Clear the pile: {section}',
  'frame.pile.at': '{n} of {of}',
  'frame.pile.order': 'Which first',
  'frame.pile.newest': 'Newest first',
  'frame.pile.oldest': 'Oldest first',
  'frame.pile.keep': 'Keep for later',
  'frame.pile.skip': 'Skip',
  'frame.pile.read.articles': 'Read',
  'frame.pile.read.forums': 'Read',
  'frame.pile.read.social': 'Seen',
  'frame.pile.read.podcasts': 'Played',
  'frame.pile.read.videos': 'Watched',
  'frame.pile.open': 'Open it',
  'frame.pile.undo': 'Undo',
  'frame.pile.rest': { one: 'Mark the last one read', other: 'Mark the {n} left read' },
  'frame.pile.restDone': { one: 'Marked {n} read', other: 'Marked {n} read' },
  'frame.pile.replies': { one: '{n} reply', other: '{n} replies' },
  'frame.pile.keys': 'Keys: → or D read, K keep for later (in Saved), ↓ or S skip, O open, Z undo. On a touch screen, swipe the card right to read it, left to keep it.',
  'frame.pile.empty': 'Nothing unread here. All clear.',
  'frame.pile.done': 'All clear.',
  'frame.pile.summary': 'Read {read}, kept {kept} for later, skipped {skipped}.',
  'frame.pile.close': 'Done',
};
