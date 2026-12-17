// Collections (Home; modules redesign, December 16; prototype "Collections"): what you collect,
// on commons Collections and CollectibleItems. Items are kept, for sale or listed until they're
// sold, given away or lost; those move to Gone and stay as a record. A collection is made by
// typing its name on an item, so there's no setup step.

import { t } from '@core/catalog.js';
import { RecordsScreen } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

const HAVE = ['Keeping', 'For Sale', 'Listed'];
const has = (/** @type {any} */ r) => HAVE.includes(r.Status);
const count = (/** @type {any[]} */ rows) => rows.reduce((n, r) => n + (r.Quantity ?? 1), 0);

/** The words that describe an item: its year, edition, number, condition and grade. @param {any} r */
const about = (r) => [
  r.CollectionName,
  [r.Year, r.Edition].filter(Boolean).join(' ') || null,
  r.Identifier ? `#${r.Identifier}` : null,
  r.Condition ? t(`frame.collections.o.Condition.${r.Condition}`) : null,
  r.Grade ? [r.GradingCompany, r.Grade].filter(Boolean).join(' ') : null,
  r.Quantity > 1 ? t('frame.collections.quantity', { n: r.Quantity }) : null,
  r.StorageLocation ? t('frame.collections.kept', { where: r.StorageLocation }) : null,
];

const ITEM_FIELDS = /** @type {import('../RecordsScreen.jsx').FormField[]} */ ([
  { col: 'Name' },
  { col: 'CollectionID', pick: 'collections.names', hint: true, create: { table: 'Collections', col: 'Name', prefix: 'collection' } },
  { col: 'Category', hint: true }, { col: 'Year' }, { col: 'Edition' }, { col: 'Identifier', hint: true },
  { col: 'Condition', words: true }, { col: 'Grade', hint: true }, { col: 'GradingCompany', hint: true },
  { col: 'Quantity' }, { col: 'StorageLocation', hint: true }, { col: 'Status', words: true },
  { col: 'PhotoURL', hint: true, table: false }, { col: 'Notes', table: false },
]);

/** @type {RecordModule} */
export const COLLECTIONS = {
  id: 'collections', group: 'finances', icon: 'collections', picks: ['collections.names'],
  sub: (all) => {
    const items = all.items.filter(has);
    if (!all.items.length) return t('frame.collections.subEmpty');
    return t('frame.collections.sub', { items: t('frame.collections.nItems', { n: count(items) }), collections: t('frame.collections.nCollections', { n: all.collections.length }) });
  },
  tabs: [
    {
      id: 'items', table: 'CollectibleItems', query: 'collections.items', icon: 'collections', filter: has,
      fields: ITEM_FIELDS,
      defaults: (rows) => {
        // A new item goes in the collection of the last one added, which is the usual next item.
        const last = rows.filter(has).slice(-1)[0];
        return { Quantity: 1, Status: 'Keeping', CollectionID: last?.CollectionName ?? null };
      },
      title: (r) => r.Name,
      badges: (r) => [r.Status !== 'Keeping' && { text: t(`frame.collections.o.Status.${r.Status}`), tone: /** @type {const} */ ('going') }],
      meta: about,
      text: (r) => r.Notes,
      stats: (rows, all) => [
        { label: t('frame.collections.stat.items'), value: count(rows) },
        { label: t('frame.collections.stat.collections'), value: all.collections.length },
        { label: t('frame.collections.stat.selling'), value: count(rows.filter((r) => r.Status !== 'Keeping')) },
      ],
      actions: [{
        id: 'sold', icon: 'done', label: 'frame.collections.markSold', when: (r) => r.Status === 'For Sale' || r.Status === 'Listed',
        run: (r) => [{ o: 'set', t: 'CollectibleItems', k: r.key, v: { Status: 'Sold' } }],
        said: (r) => t('frame.collections.soldSaid', { name: r.Name }),
        undo: (r) => [{ o: 'set', t: 'CollectibleItems', k: r.key, v: { Status: r.Status } }],
      }],
    },
    {
      // What you're looking for (commons 1.23.0's Wanted): got one, and it moves to Items.
      id: 'wanted', table: 'CollectibleItems', query: 'collections.items', icon: 'heart', filter: (r) => r.Status === 'Wanted',
      fields: ITEM_FIELDS.filter((f) => !['Quantity', 'StorageLocation', 'Status', 'Grade', 'GradingCompany'].includes(f.col)),
      defaults: () => ({ Quantity: 1, Status: 'Wanted' }),
      title: (r) => r.Name,
      meta: about,
      text: (r) => r.Notes,
      actions: [{
        id: 'got', icon: 'done', label: 'frame.collections.gotIt',
        run: (r) => [{ o: 'set', t: 'CollectibleItems', k: r.key, v: { Status: 'Keeping' } }],
        said: (r) => t('frame.collections.gotSaid', { name: r.Name }),
        undo: (r) => [{ o: 'set', t: 'CollectibleItems', k: r.key, v: { Status: 'Wanted' } }],
      }],
    },
    {
      id: 'collections', table: 'Collections', query: 'collections.list', icon: 'folder',
      fields: [{ col: 'Name' }, { col: 'CollectionType', words: true }, { col: 'Description', wide: true }],
      title: (r) => r.Name,
      meta: (r) => [r.CollectionType ? t(`frame.collections.o.CollectionType.${r.CollectionType}`) : null, t('frame.collections.nItems', { n: r.Items })],
      text: (r) => r.Description,
    },
    {
      id: 'gone', table: 'CollectibleItems', query: 'collections.items', icon: 'archive', filter: (r) => !has(r) && r.Status !== 'Wanted', addable: false,
      fields: ITEM_FIELDS,
      title: (r) => r.Name,
      badges: (r) => [{ text: t(`frame.collections.o.Status.${r.Status}`) }],
      meta: about,
      text: (r) => r.Notes,
      actions: [{
        id: 'back', icon: 'undo', label: 'frame.collections.haveAgain', when: (r) => r.Status !== 'Wanted',
        run: (r) => [{ o: 'set', t: 'CollectibleItems', k: r.key, v: { Status: 'Keeping' } }],
        said: (r) => t('frame.collections.backSaid', { name: r.Name }),
        undo: (r) => [{ o: 'set', t: 'CollectibleItems', k: r.key, v: { Status: r.Status } }],
      }],
    },
  ],
};

export function CollectionsScreen() {
  useWords('collections');
  return <RecordsScreen m={COLLECTIONS} />;
}
