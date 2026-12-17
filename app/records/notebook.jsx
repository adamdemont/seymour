// Notebook (Planning; modules redesign, December 16; prototype "Notes"): notes of your own,
// each about nothing in particular or about one person, organization, place, pet or device in
// Seymour. Commons Notes (EntityType and EntityKey name the record), kept as plain text. Pinned
// notes come first; archived ones move to Archive. ("Notes" in Saved is the moments you keep
// from what you read: highlights and bookmarks.)

import { t } from '@core/catalog.js';
import { RecordsScreen, moment } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('../RecordsScreen.jsx').RecordTab} RecordTab */

/** A note's title: its name, or its first line. @param {any} r */
export const noteTitle = (r) => r.Name || String(r.Content ?? '').split('\n').find((l) => l.trim())?.trim().slice(0, 80) || t('frame.notebook.untitled');

/** @type {RecordTab} */
const NOTES = {
  id: 'notes', table: 'Notes', query: 'notebook.notes', icon: 'note', filter: (r) => !r.IsArchived,
  fields: [
    { col: 'Name', hint: true, wide: true }, { col: 'Content', wide: true },
    { col: 'About', virtual: { type: 'ref' }, pick: 'notebook.things', hint: true, label: (p) => t('frame.notebook.thing', { name: p.name, kind: t(`frame.notebook.kind.${p.kind}`) }), table: false },
    { col: 'IsPinned', hint: true },
  ],
  defaults: () => ({ IsPinned: 0 }),
  // What it's about is a table and a row's Key.
  before: (v) => {
    const [type, ...rest] = String(v.About ?? '').split('|');
    const key = rest.join('|');
    return { ...v, Format: 'Plain Text', EntityType: key ? type : null, EntityKey: key || null };
  },
  title: (r) => noteTitle(r),
  meta: (r) => [r.AboutName ? t('frame.notebook.about', { name: r.AboutName }) : null, t('frame.notebook.changed', { when: moment(r.UpdatedAt) })],
  badges: (r) => [r.IsPinned === 1 && { text: t('frame.notebook.pinned'), tone: /** @type {const} */ ('going') }],
  text: (r) => (r.Name ? r.Content : String(r.Content ?? '').replace(/^\s*[^\n]*\n?/, '').trim() || null),
  actions: [
    {
      id: 'pin', icon: 'pushpin', label: 'frame.notebook.pin', when: (r) => !r.IsPinned,
      run: (r) => [{ o: 'set', t: 'Notes', k: r.key, v: { IsPinned: 1 } }],
      said: (r) => t('frame.notebook.pinnedSaid', { name: noteTitle(r) }),
      undo: (r) => [{ o: 'set', t: 'Notes', k: r.key, v: { IsPinned: 0 } }],
    },
    {
      id: 'unpin', icon: 'pushpin', label: 'frame.notebook.unpin', when: (r) => r.IsPinned === 1,
      run: (r) => [{ o: 'set', t: 'Notes', k: r.key, v: { IsPinned: 0 } }],
      said: (r) => t('frame.notebook.unpinnedSaid', { name: noteTitle(r) }),
      undo: (r) => [{ o: 'set', t: 'Notes', k: r.key, v: { IsPinned: 1 } }],
    },
    {
      id: 'archive', icon: 'archive', label: 'frame.notebook.archive',
      run: (r) => [{ o: 'set', t: 'Notes', k: r.key, v: { IsArchived: 1, IsPinned: 0 } }],
      said: (r) => t('frame.notebook.archivedSaid', { name: noteTitle(r) }),
      undo: (r) => [{ o: 'set', t: 'Notes', k: r.key, v: { IsArchived: 0, IsPinned: r.IsPinned } }],
    },
  ],
};

/** @type {RecordModule} */
export const NOTEBOOK = {
  id: 'notebook', group: 'personal', icon: 'note', picks: ['notebook.things'], note: 'frame.notebook.note',
  // Highlights from what you read are Saved's (/saved/notes); the prototype shows them beside your notes.
  links: [{ id: 'highlights', to: '/saved/notes' }],
  sub: (all) => (all.notes.length ? t('frame.notebook.sub', { n: all.notes.length }) : t('frame.notebook.subEmpty')),
  tabs: [
    NOTES,
    {
      ...NOTES, id: 'archive', icon: 'archive', filter: (r) => r.IsArchived === 1, addable: false,
      badges: undefined,
      actions: [{
        id: 'back', icon: 'undo', label: 'frame.notebook.unarchive',
        run: (r) => [{ o: 'set', t: 'Notes', k: r.key, v: { IsArchived: 0 } }],
        said: (r) => t('frame.notebook.backSaid', { name: noteTitle(r) }),
        undo: (r) => [{ o: 'set', t: 'Notes', k: r.key, v: { IsArchived: 1 } }],
      }],
    },
  ],
};

export function NotebookScreen() {
  useWords('notebook');
  return <RecordsScreen m={NOTEBOOK} />;
}
