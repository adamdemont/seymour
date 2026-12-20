// Sources (Personal; Round 3, December 17, Adam’s notes: Feeds splits into Sources and Posts):
// what you follow (Feeds, by kind, with health), Bookmarks (commons), and Categories and tags.

import { t } from '@core/catalog.js';
import { RecordsScreen } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { FollowedView, CategoriesView } from '../screens/Feeds.jsx';
import { addOpen } from '../add-open.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** @type {RecordModule} */
export const SOURCES = {
  id: 'sources', group: 'personal', icon: 'rss', picks: [],
  sub: (all) => { const n = all.following.length + all.bookmarks.length; return n ? t('frame.sources.sub', { n }) : t('frame.sources.subEmpty'); },
  tabs: [
    {
      id: 'following', table: 'Bookmarks', query: 'panel.sources', icon: 'rss', fields: [], title: () => '', noTable: true, noImport: true, view: () => <FollowedView />, count: (rows) => rows.length, always: true, addable: false, headAdd: { label: 'frame.feeds.add', open: () => { addOpen.value = { section: 'articles' }; } },
    },
    {
      id: 'bookmarks', table: 'Bookmarks', query: 'sources.bookmarks', icon: 'bookmark',
      fields: [{ col: 'Name', hint: true }, { col: 'URL', hint: true, loose: true }, { col: 'Description', hint: true, wide: true, table: false }, { col: 'IsFavorite', hint: true }, { col: 'IsRead', hint: true }, { col: 'Notes', wide: true, table: false }],
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [r.Description],
      text: (r) => r.Notes,
      links: (r) => [r.URL && { href: r.URL, text: t('frame.sources.open.URL'), icon: 'link' }],
      chips: [{ id: 'all', test: (r) => true }, { id: 'favorites', test: (r) => r.IsFavorite === 1 }],
    },
    {
      id: 'categories', table: 'Bookmarks', query: 'panel.categories', icon: 'tags', fields: [], title: () => '', noTable: true, noImport: true, view: () => <CategoriesView />, count: (rows) => rows.length, always: true, addable: false,
    },
  ],
};

export function SourcesScreen() {
  useWords('sources');
  return <RecordsScreen m={SOURCES} />;
}
