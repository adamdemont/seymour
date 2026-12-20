// Barcodes (December 20): a product's barcode read from a photo on this device, and the product
// looked up in the free, open Open Facts databases (Open Food Facts, Open Beauty Facts, Open
// Products Facts: open data under the Open Database License, credited where it shows). Only
// the barcode's digits leave the device, straight to Open Facts; Seymour's server isn't asked.
// The browser's own reader (BarcodeDetector) is used where there is one; elsewhere (Safari,
// Firefox, Windows) the zxing-wasm reader (MIT) loads the first time a photo is read.

/** @typedef {{ code: string, name: string, brand: string | null, quantity: string | null, image: string | null, kind: 'food' | 'beauty' | 'product', source: string, page: string }} Product */

/** The Open Facts databases, food first (the biggest, and the one that says where else to look). */
const OPEN_FACTS = /** @type {const} */ ([
  { kind: 'food', host: 'world.openfoodfacts.org', source: 'Open Food Facts' },
  { kind: 'beauty', host: 'world.openbeautyfacts.org', source: 'Open Beauty Facts' },
  { kind: 'product', host: 'world.openproductsfacts.org', source: 'Open Products Facts' },
]);
const FIELDS = 'code,product_name,generic_name,brands,quantity,image_front_small_url,image_small_url';

/** The digits of a store barcode (UPC or EAN, 8 to 14), or null. @param {unknown} text */
export function barcodeOf(text) {
  const d = String(text ?? '').replace(/[\s-]/g, '');
  return /^\d{8,14}$/.test(d) ? d : null;
}

/** Whether a barcode's last digit checks out (GS1 check digit). @param {string} code */
export function checks(code) {
  if (!/^\d{8,14}$/.test(code)) return false;
  const digits = [...code].map(Number);
  const check = /** @type {number} */ (digits.pop());
  const sum = digits.reverse().reduce((s, d, i) => s + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/**
 * A product from an Open Facts answer, or null without a name.
 * @param {any} p @param {typeof OPEN_FACTS[number]} db @returns {Product | null}
 */
export function productOf(p, db) {
  const name = String(p?.product_name || p?.generic_name || '').trim();
  const code = String(p?.code ?? '').replace(/\D/g, '');
  if (!name || !code) return null;
  const brands = Array.isArray(p.brands) ? p.brands.join(',') : String(p.brands ?? '');
  const brand = brands.split(',').map((/** @type {string} */ b) => b.replace(/^[a-z]{2}:/, '').trim()).find(Boolean) ?? null;
  const image = [p.image_front_small_url, p.image_small_url].find((u) => typeof u === 'string' && u.startsWith('https://')) ?? null;
  return { code, name, brand, quantity: String(p.quantity ?? '').trim() || null, image, kind: db.kind, source: db.source, page: `https://${db.host}/product/${encodeURIComponent(code)}` };
}

/** How a product reads as an item's name: "KitchenAid Stand mixer". @param {Product} p */
export const productName = (p) => (p.brand && !p.name.toLowerCase().includes(p.brand.toLowerCase()) ? `${p.brand} ${p.name}` : p.name);

/**
 * The product a barcode names, from whichever Open Facts database has it, or null when none
 * does. Throws only when none of them could be asked.
 * @param {string} code @param {AbortSignal} [signal] @returns {Promise<Product | null>}
 */
export async function findProduct(code, signal) {
  const digits = barcodeOf(code);
  if (!digits) return null;
  const init = /** @type {RequestInit} */ ({ signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
  let answered = 0;
  const found = await Promise.all(OPEN_FACTS.map(async (db) => {
    try {
      const r = await fetch(`https://${db.host}/api/v2/product/${digits}.json?fields=${FIELDS}`, init);
      if (r.status === 404) { answered += 1; return null; }
      if (!r.ok) return null;
      answered += 1;
      const body = await r.json();
      return body?.status === 1 && body.product ? productOf({ ...body.product, code: body.code ?? body.product.code ?? digits }, db) : null;
    } catch (e) {
      if (signal?.aborted) throw e;
      return null;
    }
  }));
  const hit = found.find((p) => p !== null) ?? null;
  if (!hit && !answered) throw new Error('open facts unreachable');
  return hit;
}

/** @type {Promise<typeof import('zxing-wasm/reader')> | null} */
let zxing = null;
const reader = () => (zxing ??= Promise.all([import('zxing-wasm/reader'), import('zxing-wasm/reader/zxing_reader.wasm?url')]).then(([z, wasm]) => {
  z.prepareZXingModule({ overrides: { locateFile: (/** @type {string} */ path, /** @type {string} */ prefix) => (path.endsWith('.wasm') ? wasm.default : prefix + path) } });
  return z;
}));

/**
 * The store barcode in a photo, or null when none can be read.
 * @param {Blob} photo @returns {Promise<string | null>}
 */
export async function readBarcode(photo) {
  const Detector = /** @type {any} */ (globalThis).BarcodeDetector;
  if (Detector) {
    try {
      const formats = await Detector.getSupportedFormats();
      const want = ['ean_13', 'ean_8', 'upc_a', 'upc_e'].filter((f) => formats.includes(f));
      if (want.length) {
        const bitmap = await createImageBitmap(photo);
        const codes = await new Detector({ formats: want }).detect(bitmap);
        bitmap.close();
        const code = codes.map((/** @type {any} */ c) => barcodeOf(c.rawValue)).find(Boolean);
        if (code) return code;
      }
    } catch { /* the reader below tries too */ }
  }
  const z = await reader();
  const results = await z.readBarcodes(photo, { formats: ['EANUPC'], tryHarder: true, maxNumberOfSymbols: 1 });
  return results.map((r) => (r.isValid ? barcodeOf(r.text) : null)).find(Boolean) ?? null;
}
