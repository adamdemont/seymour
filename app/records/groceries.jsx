// Groceries (Food; modules redesign, December 16; prototype "Groceries"): what to buy and what
// you have. Commons ShoppingLists and ShoppingListItems (one list, shared with Recipes) and
// PantryItems. Check things off as they go in the cart, then put them all away in the pantry in
// one tap.

import { t } from '@core/catalog.js';
import { daysBetween, today } from '@db/v2/records.js';
import { RecordsScreen, day } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { LIST, listRow, toList } from './shopping.js';
import { orgKey } from '@db/v2/store-career.js';
import { brandKey } from '@db/v2/store-recalls.js';
import { findFoods, factName, factPage } from '../food-facts.js';

/** @typedef {import('../food-facts.js').FoodFact} FoodFact */
/** A looked-up product's key. @param {string} code */
const foodKey = (code) => `food:${code}`;
/** A product's grades in words: "Nutri-Score B, NOVA group 4". @param {FoodFact} f */
const grades = (f) => [f.nutriscore ? t('frame.groceries.nutriscore', { grade: f.nutriscore }) : null, f.nova ? t('frame.groceries.nova', { n: f.nova }) : null].filter(Boolean).join(', ');
/**
 * Look up a packaged food on Open Food Facts by its barcode or name, from this device; the match
 * picked names the row and makes its Foods row (with its brand) on saving.
 * @type {import('../RecordsScreen.jsx').Lookup}
 */
const FOOD_LOOKUP = {
  after: 'Name', words: 'frame.groceries.lookup', credit: 'frame.groceries.offCredit',
  query: (v) => String(v.Name ?? ''),
  find: async (q, signal) => (await findFoods(q, signal)).map((f) => ({
    id: f.code, name: factName(f), detail: [f.quantity, grades(f), f.code].filter(Boolean).join(' · '), values: { Name: factName(f) }, fact: f,
  })),
};
/**
 * The rows a looked-up food needs, made only when they aren't there yet: the brand's company, the
 * brand, and the food with its size and grades.
 * @param {any} v @param {{ [q: string]: { key: string }[] }} picks
 * @returns {Change[]}
 */
function foodRows(v, picks) {
  /** @type {FoodFact | undefined} */ const f = v._from?.fact;
  if (!f) return [];
  const have = new Set((picks['food.known'] ?? []).map((p) => p.key));
  const at = Date.now();
  /** @type {Change[]} */ const out = [];
  if (f.brand) {
    if (!have.has(orgKey(f.brand))) out.push({ o: 'put', t: 'Organizations', k: orgKey(f.brand), v: { Name: f.brand, TrashedAt: null, CreatedAt: at } });
    if (!have.has(brandKey(f.brand))) out.push({ o: 'put', t: 'Brands', k: brandKey(f.brand), v: { Name: f.brand, OrganizationID: orgKey(f.brand), TrashedAt: null, CreatedAt: at } });
  }
  if (!have.has(foodKey(f.code))) {
    out.push({ o: 'put', t: 'Foods', k: foodKey(f.code), v: { Name: f.name, FoodType: f.beverage ? 'Beverage' : 'Food', BrandID: f.brand ? brandKey(f.brand) : null, UPC: f.code,
      ServingDescription: f.quantity, ImageURL: f.image, Description: grades(f) || null, TrashedAt: null, CreatedAt: at } });
  }
  return out;
}
/** A looked-up food's key for the row, or the row's own. @param {any} v */
const withFood = (v) => (v._from?.fact ? { ...v, FoodID: foodKey(v._from.fact.code) } : v);
/** What a looked-up food says on a card, and its page. @param {any} r */
const foodMeta = (r) => [r.Size, r.FoodFacts];
const foodLink = (/** @type {any} */ r) => (r.UPC ? { href: factPage(r.UPC), text: t('frame.groceries.offPage'), icon: 'ext' } : null);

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
  id: 'groceries', group: 'food', icon: 'basket', picks: ['pantry.aisles', 'food.known'],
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
      lookup: FOOD_LOOKUP,
      before: (v, row) => withFood(row ? v : { ...v, ShoppingListID: LIST, IsChecked: 0 }),
      first: (v, row, picks) => [...(row ? [] : [listRow(Date.now())]), ...foodRows(v, picks)],
      title: (r) => r.Name,
      badges: (r) => [r.IsChecked ? { text: t('frame.groceries.inCart'), tone: /** @type {const} */ ('ok') } : null],
      meta: (r) => [amount(r), r.Aisle, ...foodMeta(r)],
      links: (r) => [foodLink(r)],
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
              { o: 'put', t: 'PantryItems', k: `${i.key}@pantry`, v: { Name: i.Name, FoodID: i.FoodID ?? null, Quantity: i.Quantity, Unit: i.Unit, Location: 'Pantry', PurchasedDate: on, TrashedAt: null, CreatedAt: now } },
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
      lookup: FOOD_LOOKUP,
      before: (v) => withFood(v),
      first: (v, _row, picks) => foodRows(v, picks),
      links: (r) => [foodLink(r)],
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
        ...foodMeta(r),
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
