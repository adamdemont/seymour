// Open Food Facts (Food, Round 2, December 16): a packaged food's name, brand, size, Nutri-Score
// and NOVA group from its barcode or its name, looked up from this device in the free, open
// food database (open data under the Open Database License; Seymour credits it where it shows).
// Nothing about you is sent: only the barcode or the words typed.

/** @typedef {{ code: string, name: string, brand: string | null, quantity: string | null, nutriscore: string | null, nova: number | null, image: string | null, beverage: boolean }} FoodFact */

const FIELDS = 'code,product_name,brands,quantity,nutriscore_grade,nova_group,image_small_url,categories_tags';
/** Whether what's typed is a barcode (UPC or EAN, 8 to 14 digits). @param {string} q */
export const isBarcode = (q) => /^\d{8,14}$/.test(q.replace(/[\s-]/g, ''));

/** A product from Open Food Facts' answer, or null without a name. @param {any} p @returns {FoodFact | null} */
export function factOf(p) {
  const name = String(p?.product_name ?? '').trim();
  const code = String(p?.code ?? '').replace(/\D/g, '');
  if (!name || !code) return null;
  const brands = Array.isArray(p.brands) ? p.brands.join(',') : String(p.brands ?? '');
  const brand = brands.split(',').map((/** @type {string} */ b) => b.replace(/^[a-z]{2}:/, '').trim()).find(Boolean) ?? null;
  const grade = String(p.nutriscore_grade ?? '').toLowerCase();
  const tags = Array.isArray(p.categories_tags) ? p.categories_tags : [];
  return {
    code, name, brand,
    quantity: String(p.quantity ?? '').trim() || null,
    nutriscore: /^[a-e]$/.test(grade) ? grade.toUpperCase() : null,
    nova: [1, 2, 3, 4].includes(Number(p.nova_group)) ? Number(p.nova_group) : null,
    image: typeof p.image_small_url === 'string' && p.image_small_url.startsWith('https://') ? p.image_small_url : null,
    beverage: tags.some((/** @type {unknown} */ tag) => /:beverages$/.test(String(tag))),
  };
}

/** How a product reads in a pick list and a food's name: "Oatly Oat drink". @param {FoodFact} f */
export const factName = (f) => (f.brand && !f.name.toLowerCase().includes(f.brand.toLowerCase()) ? `${f.brand} ${f.name}` : f.name);

/**
 * Products for a barcode or words.
 * @param {string} q @param {AbortSignal} [signal]
 * @returns {Promise<FoodFact[]>}
 */
export async function findFoods(q, signal) {
  const words = q.trim();
  if (!words) return [];
  const init = /** @type {RequestInit} */ ({ signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (isBarcode(words)) {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${words.replace(/\D/g, '')}.json?fields=${FIELDS}`, init);
    if (r.status === 404) return [];
    if (!r.ok) throw new Error(`food ${r.status}`);
    const body = await r.json();
    const f = body?.status === 1 || body?.product ? factOf({ ...body.product, code: body.code ?? body.product?.code }) : null;
    return f ? [f] : [];
  }
  const facts = (/** @type {unknown} */ list) => (Array.isArray(list) ? list : []).map(factOf).filter(/** @returns {f is FoodFact} */ (/** @type {FoodFact | null} */ f) => f !== null);
  // The classic search first (best matches by how often each is scanned); it's busy at times
  // and limits how often it's asked, so its newer search answers when it doesn't.
  try {
    const r = await fetch(`https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(words)}&search_simple=1&action=process&json=1&page_size=12&sort_by=unique_scans_n&fields=${FIELDS}`, init);
    if (!r.ok) throw new Error(`food ${r.status}`);
    return facts((await r.json())?.products);
  } catch (e) {
    if (signal?.aborted) throw e;
    const r = await fetch(`https://search.openfoodfacts.org/search?q=${encodeURIComponent(words)}&page_size=12&fields=${FIELDS}`, init);
    if (!r.ok) throw new Error(`food ${r.status}`);
    return facts((await r.json())?.hits);
  }
}

/** A product's page on Open Food Facts. @param {string} code */
export const factPage = (code) => `https://world.openfoodfacts.org/product/${encodeURIComponent(code)}`;
