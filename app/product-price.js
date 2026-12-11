// Products (December 11; docs/modules/products.md): a product page's name, picture, price,
// currency and stock, read from what the store publishes for search engines (schema.org
// Product and Offer data, or the product:price meta tags). Stores whose terms forbid
// automated reads are refused before anything is asked (Amazon). Pure, so tests run it in Node.

/** Stores Seymour never reads. */
const REFUSED = /(^|\.)(amazon\.[a-z.]+|amzn\.[a-z]+|a\.co)$/i;
export const refused = (/** @type {string} */ url) => { try { return REFUSED.test(new URL(url).hostname); } catch { return false; } };
/** The store's name from its address: "www.bestbuy.com" → "bestbuy.com". */
export const storeOf = (/** @type {string} */ url) => { try { return new URL(url).hostname.replace(/^www\d?\./, ''); } catch { return ''; } };

const ENTITIES = /** @type {Record<string, string>} */ ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" });
const text = (/** @type {unknown} */ s) => (typeof s === 'string' ? s.replace(/&(#?\w+);/g, (m, e) => ENTITIES[e] ?? (/^#\d+$/.test(e) ? String.fromCodePoint(Number(e.slice(1))) : m)).replace(/\s+/g, ' ').trim().slice(0, 300) || null : null);

/** A price as a number: 1299.99 from "1,299.99", "$1299.99" or 1299.99; "1.299,99" read the European way. */
export function priceNumber(/** @type {unknown} */ v) {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : null;
  if (typeof v !== 'string') return null;
  let s = v.replace(/[^\d.,]/g, '');
  if (!s) return null;
  if (/,\d{2}$/.test(s) && !/\.\d{2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}
const typeIs = (/** @type {any} */ o, /** @type {string} */ t) => list(o?.['@type']).some((x) => String(x).toLowerCase() === t);
const imageOf = (/** @type {any} */ v) => { const i = Array.isArray(v) ? v[0] : v; const s = typeof i === 'string' ? i : i?.url ?? i?.contentUrl; return typeof s === 'string' ? s : null; };

/** Every object in a JSON-LD answer, depth first. @param {any} v @param {any[]} out */
function walk(v, out, depth = 0) {
  if (!v || typeof v !== 'object' || depth > 8) return out;
  if (Array.isArray(v)) { for (const x of v) walk(x, out, depth + 1); return out; }
  out.push(v);
  for (const k of ['@graph', 'mainEntity', 'itemListElement', 'hasVariant', 'item']) if (v[k]) walk(v[k], out, depth + 1);
  return out;
}

const list = (/** @type {any} */ v) => /** @type {any[]} */ (Array.isArray(v) ? v : v == null ? [] : [v]);
/**
 * The first offer with a price: an Offer's price, an AggregateOffer's lowest.
 * @param {any} offers @returns {{ price: number, currency: string | null, availability: string } | null}
 */
function offerOf(offers) {
  for (const o of list(offers)) {
    if (!o || typeof o !== 'object') continue;
    if (Array.isArray(o)) { const r = offerOf(o); if (r) return r; continue; }
    const spec = list(o.priceSpecification)[0];
    const price = priceNumber(o.price ?? o.lowPrice ?? spec?.price);
    if (price != null) return { price, currency: text(o.priceCurrency ?? spec?.priceCurrency), availability: String(o.availability ?? '') };
    const inner = offerOf(o.offers);
    if (inner) return inner;
  }
  return null;
}
const meta = (/** @type {string} */ html, /** @type {string} */ name) => {
  const re = new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${name.replace(/[.:]/g, '\\$&')}["'][^>]*>`, 'i');
  const tag = re.exec(html)?.[0];
  return tag ? text(/content=["']([^"']*)["']/i.exec(tag)?.[1]) : null;
};

/**
 * What a product page says about itself, or null when it says no price.
 * @param {string} html @param {string} url
 * @returns {{ title: string, image: string | null, price: number, currency: string | null, inStock: boolean | null } | null}
 */
export function productOf(html, url) {
  /** @type {any[]} */
  const objects = [];
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { walk(JSON.parse(m[1].trim()), objects); } catch { /* a store's broken JSON: try the rest */ }
  }
  const abs = (/** @type {string | null} */ s) => { try { return s ? new URL(s, url).href : null; } catch { return null; } };
  for (const o of objects) {
    if (!typeIs(o, 'product') && !typeIs(o, 'productgroup')) continue;
    const offer = offerOf(o.offers) ?? offerOf(list(o.hasVariant).map((v) => v?.offers));
    if (!offer) continue;
    const a = offer.availability.toLowerCase();
    return { title: text(o.name) ?? meta(html, 'og:title') ?? storeOf(url), image: abs(imageOf(o.image) ?? meta(html, 'og:image')), price: offer.price, currency: offer.currency,
      inStock: /instock|limitedavailability|onlineonly|preorder/.test(a) ? true : /outofstock|soldout|discontinued/.test(a) ? false : null };
  }
  const price = priceNumber(meta(html, 'product:price:amount') ?? meta(html, 'og:price:amount') ?? meta(html, 'price'));
  if (price == null) return null;
  const avail = (meta(html, 'product:availability') ?? meta(html, 'og:availability') ?? '').toLowerCase();
  return { title: meta(html, 'og:title') ?? text(/<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1]) ?? storeOf(url), image: abs(meta(html, 'og:image')),
    price, currency: meta(html, 'product:price:currency') ?? meta(html, 'og:price:currency') ?? meta(html, 'priceCurrency'),
    inStock: /in ?stock|instock/.test(avail) ? true : /out ?of ?stock|oos/.test(avail) ? false : null };
}

/** A price in its currency, or bare when the store didn't say. @param {number} n @param {string | null} currency @param {string} locale */
export function money(n, currency, locale) {
  try { if (currency && /^[A-Z]{3}$/.test(currency)) return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(n); } catch { /* an unknown code */ }
  return new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
}
