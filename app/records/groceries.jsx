// Groceries (Food; modules redesign, December 16; prototype "Groceries"): what to buy and what
// you have. Commons ShoppingLists and ShoppingListItems (one list, shared with Recipes) and
// PantryItems. Check things off as they go in the cart, then put them all away in the pantry in
// one tap.

import { t } from '@core/catalog.js';
import { daysBetween, today } from '@db/v2/records.js';
import { RecordsScreen, day } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { LIST, listRow, toList } from './shopping.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('@db/v2/store.js').Change} Change */

const SOON = 3;

/** An amount: "2 lb", "3". @param {any} r */
const amount = (r) => (r.Quantity != null ? [String(Math.round(r.Quantity * 100) / 100), r.Unit].filter(Boolean).join(' ') : r.Unit || null);

/** Whether a use-by date is past or within three days. @param {string | null} on @param {string} now */
export function useBy(on, now) {
  if (!on) return null;
  const d = daysBetween(now, on);
  if (0 > d) return 'past';
  return SOON >= d ? 'soon' : null;
}

/** Whether an item is at or under the amount you said means running low. @param {any} r */
export const low = (r) => r.Quantity != null && r.LowStockThreshold != null && r.LowStockThreshold >= r.Quantity;

/** The keys the last "Add to list" from each pantry item put on the list, for Undo. @type {Map<string, string[]>} */
const added = new Map();

/** @type {RecordModule} */
export const GROCERIES = {
  id: 'groceries', group: 'food', icon: 'basket', picks: ['pantry.aisles'],
  sub: (all) => {
    if (!all.list.length && !all.pantry.length) return t('frame.groceries.subEmpty');
    const toBuy = all.list.filter((i) => !i.IsChecked).length;
    const soon = all.pantry.filter((p) => useBy(p.ExpirationDate, today())).length;
    return [t('frame.groceries.nToBuy', { n: toBuy }), soon ? t('frame.groceries.nSoon', { n: soon }) : null].filter(Boolean).join(' ');
  },
  tabs: [
    {
      id: 'list', table: 'ShoppingListItems', query: 'pantry.list', icon: 'cart',
      fields: [{ col: 'Name' }, { col: 'Quantity' }, { col: 'Unit', hint: true }, { col: 'Aisle', hint: true, pick: 'pantry.aisles' }],
      before: (v, row) => (row ? v : { ...v, ShoppingListID: LIST, IsChecked: 0 }),
      first: (v, row) => (row ? [] : [listRow(Date.now())]),
      title: (r) => r.Name,
      badges: (r) => [r.IsChecked ? { text: t('frame.groceries.inCart'), tone: /** @type {const} */ ('ok') } : null],
      meta: (r) => [amount(r), r.Aisle],
      stats: (rows) => [
        { label: t('frame.groceries.stat.toBuy'), value: rows.filter((i) => !i.IsChecked).length },
        { label: t('frame.groceries.stat.inCart'), value: rows.filter((i) => i.IsChecked).length },
      ],
      actions: [
        {
          id: 'got', icon: 'done', label: 'frame.groceries.gotIt', primary: true, when: (r) => !r.IsChecked,
          run: (r) => [{ o: 'set', t: 'ShoppingListItems', k: r.key, v: { IsChecked: 1 } }],
          said: (r) => t('frame.groceries.gotSaid', { name: r.Name }),
          undo: (r) => [{ o: 'set', t: 'ShoppingListItems', k: r.key, v: { IsChecked: 0 } }],
        },
        {
          id: 'back', icon: 'undo', label: 'frame.groceries.backOn', when: (r) => Boolean(r.IsChecked),
          run: (r) => [{ o: 'set', t: 'ShoppingListItems', k: r.key, v: { IsChecked: 0 } }],
          said: (r) => t('frame.groceries.backSaid', { name: r.Name }),
          undo: (r) => [{ o: 'set', t: 'ShoppingListItems', k: r.key, v: { IsChecked: 1 } }],
        },
      ],
      tools: [
        {
          id: 'away', icon: 'box', label: 'frame.groceries.putAway', when: (rows) => rows.some((i) => i.IsChecked),
          run: (rows) => {
            const now = Date.now(), on = today();
            return rows.filter((i) => i.IsChecked).flatMap((i) => [
              { o: 'put', t: 'PantryItems', k: `${i.key}@pantry`, v: { Name: i.Name, Quantity: i.Quantity, Unit: i.Unit, Location: 'Pantry', PurchasedDate: on, TrashedAt: null, CreatedAt: now } },
              { o: 'set', t: 'PantryItems', k: `${i.key}@pantry`, v: { TrashedAt: null } },
              { o: 'set', t: 'ShoppingListItems', k: i.key, v: { TrashedAt: now } },
            ]);
          },
          said: (rows) => t('frame.groceries.awaySaid', { n: rows.filter((i) => i.IsChecked).length }),
          undo: (rows) => rows.filter((i) => i.IsChecked).flatMap((i) => [
            { o: 'set', t: 'PantryItems', k: `${i.key}@pantry`, v: { TrashedAt: Date.now() } },
            { o: 'set', t: 'ShoppingListItems', k: i.key, v: { TrashedAt: null } },
          ]),
        },
        {
          id: 'clear', icon: 'trash', label: 'frame.groceries.clearCart', when: (rows) => rows.some((i) => i.IsChecked),
          run: (rows) => rows.filter((i) => i.IsChecked).map((i) => ({ o: 'set', t: 'ShoppingListItems', k: i.key, v: { TrashedAt: Date.now() } })),
          said: (rows) => t('frame.groceries.clearSaid', { n: rows.filter((i) => i.IsChecked).length }),
          undo: (rows) => rows.filter((i) => i.IsChecked).map((i) => ({ o: 'set', t: 'ShoppingListItems', k: i.key, v: { TrashedAt: null } })),
        },
      ],
    },
    {
      id: 'pantry', table: 'PantryItems', query: 'pantry.items', icon: 'fridge',
      fields: [{ col: 'Name' }, { col: 'Quantity' }, { col: 'Unit' }, { col: 'Location', words: true }, { col: 'ExpirationDate', hint: true },
        { col: 'LowStockThreshold', hint: true, table: false }, { col: 'PurchasedDate', table: false }],
      defaults: () => ({ Location: 'Pantry' }),
      title: (r) => r.Name,
      badges: (r) => {
        const u = useBy(r.ExpirationDate, today());
        return [
          u === 'past' && { text: t('frame.groceries.past', { date: day(r.ExpirationDate) }), tone: /** @type {const} */ ('bad') },
          u === 'soon' && { text: t('frame.groceries.useBy', { date: day(r.ExpirationDate) }), tone: /** @type {const} */ ('warn') },
          low(r) && { text: t('frame.groceries.low'), tone: /** @type {const} */ ('warn') },
        ];
      },
      tone: (r) => (useBy(r.ExpirationDate, today()) === 'past' ? 'bad' : useBy(r.ExpirationDate, today()) || low(r) ? 'warn' : null),
      meta: (r) => [
        amount(r), r.Location ? t(`frame.groceries.o.Location.${r.Location}`) : null,
        r.ExpirationDate && !useBy(r.ExpirationDate, today()) ? t('frame.groceries.useByLater', { date: day(r.ExpirationDate) }) : null,
        r.PurchasedDate ? t('frame.groceries.bought', { date: day(r.PurchasedDate) }) : null,
      ],
      stats: (rows) => [
        { label: t('frame.groceries.stat.items'), value: rows.length },
        { label: t('frame.groceries.stat.soon'), value: rows.filter((p) => useBy(p.ExpirationDate, today())).length, bad: rows.some((p) => useBy(p.ExpirationDate, today()) === 'past') },
        { label: t('frame.groceries.stat.low'), value: rows.filter(low).length },
      ],
      actions: [
        {
          id: 'list', icon: 'cart', label: 'frame.groceries.addToList',
          run: (r) => {
            const { changes, keys } = toList([r.Name], Date.now(), r.key);
            added.set(r.key, keys);
            return changes;
          },
          said: (r) => t('frame.groceries.addedSaid', { name: r.Name }),
          undo: (r) => (added.get(r.key) ?? []).map((k) => /** @type {Change} */ ({ o: 'del', t: 'ShoppingListItems', k })),
        },
        {
          id: 'used', icon: 'archive', label: 'frame.groceries.usedUp',
          run: (r) => [{ o: 'set', t: 'PantryItems', k: r.key, v: { TrashedAt: Date.now() } }],
          said: (r) => t('frame.groceries.usedSaid', { name: r.Name }),
          undo: (r) => [{ o: 'set', t: 'PantryItems', k: r.key, v: { TrashedAt: null } }],
        },
      ],
    },
  ],
};

export function GroceriesScreen() {
  useWords('groceries');
  return <RecordsScreen m={GROCERIES} />;
}
