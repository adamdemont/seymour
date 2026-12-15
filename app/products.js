// Products (December 11; docs/modules/products.md): reading a product page's price, and
// checking each product you track up to four times a day while Seymour is open (the tab
// in charge, from app/watches.js). When a price reaches your target, it's told once, as a
// notification where this device allows them; it's told again only after the price goes
// back over. Pages are fetched as any page Seymour reads (app/checker.js).

import { t, getFormatLocale } from '@core/catalog.js';
import * as store from '@db/v2/store-more.js';
import { library } from './library.js';
import { isOn } from './sections-on.js';
import { permission } from './notify.js';
import { notice } from './notify-log.js';
import { fetchPage } from './checker.js';
import { wordsFor } from './words.js';
import { productOf, refused, money } from './product-price.js';

/** Four times a day. */
export const EVERY = 6 * 3600_000;
/** @typedef {{ key: string, url: string, title: string, store: string | null, image: string | null, price: number | null, currency: string | null, inStock: number | null,
 *   lowest: number | null, lowestAt: number | null, history: string | null, target: number | null, toldAt: number | null, checkedAt: number | null, problem: string | null, createdAt: number, prices: string | null, priceRows: number }} ProductRow */

/**
 * A page's product and price, or why there isn't one: refused (a store Seymour doesn't
 * read), unreachable, or no-price (the page doesn't publish one).
 * @param {string} url
 * @returns {Promise<{ title: string, image: string | null, price: number, currency: string | null, inStock: boolean | null, url: string } | { problem: string }>}
 */
export async function readProduct(url) {
  if (refused(url)) return { problem: 'refused' };
  const r = await fetchPage({ url });
  if (!r?.ok || !r.html) return { problem: 'unreachable' };
  const p = productOf(r.html, r.finalUrl ?? url);
  return p ? { ...p, url: r.finalUrl ?? url } : { problem: 'no-price' };
}

const json = (/** @type {string | null} */ s, /** @type {any} */ fallback) => { try { return s ? JSON.parse(s) : fallback; } catch { return fallback; } };

/** One product checked now: its price kept, and told if it reached the target. @param {ProductRow} p @param {number} now */
export async function checkProduct(p, now = Date.now()) {
  const found = await readProduct(p.url);
  library.change(store.productChecked(p.key, { price: p.price, lowest: p.lowest, lowestAt: p.lowestAt, history: json(p.history, []) }, found, now));
  if ('problem' in found || p.target == null) return found;
  if (found.price > p.target) { if (p.toldAt) library.change(store.productTold(p.key, null)); return found; }
  if (p.toldAt) return found;
  library.change(store.productTold(p.key, now));
  if (permission() === 'granted') {
    await wordsFor('products');
    const locale = getFormatLocale();
    try {
      notice(t('frame.products.notifyTitle', { price: money(found.price, found.currency, locale) }), { body: p.title, tag: `product:${p.key}` }, '/products');
    } catch { /* this browser shows them only from a service worker */ }
  }
  return found;
}

/**
 * A product tracked before December 15 keeps its prices in History; they're copied once
 * into ProductPrices (commons' table), the same rows on every device.
 * @param {ProductRow} p
 */
export function copyPrices(p) {
  const history = json(p.history, []);
  if (!Array.isArray(history) || history.length <= (p.priceRows ?? 0)) return;
  const changes = store.productPricesFrom(p.key, history, p.currency);
  if (changes.length) library.change(changes);
}

/** A product's prices, oldest first: ProductPrices, or History while it isn't copied yet. @param {ProductRow} p @returns {{ at: number, price: number }[]} */
export function pricesOf(p) {
  const rows = json(p.prices, []);
  const history = json(p.history, []);
  return Array.isArray(rows) && rows.length >= (Array.isArray(history) ? history.length : 0) ? rows : Array.isArray(history) ? history : [];
}

/** Every product not checked in six hours, one at a time. @param {number} [now] */
export async function checkProducts(now = Date.now()) {
  if (!isOn('products') || library.state.value.open !== true || library.state.value.role !== 'leader') return;
  const rows = /** @type {ProductRow[]} */ (await library.query('products.list'));
  for (const p of rows) {
    copyPrices(p);
    if (now - (p.checkedAt ?? 0) < EVERY) continue;
    try { await checkProduct(p, now); } catch (e) { console.warn('Products', e); }
  }
}
