import { test } from 'node:test';
import assert from 'node:assert/strict';
import { factOf, factName, isBarcode } from './food-facts.js';

test('a product from Open Food Facts: its name, first brand, grades and whether it is a drink', () => {
  const f = factOf({ code: '7394376616228', product_name: 'Oat drink', brands: 'Oatly,Oatly AB', quantity: '1 l', nutriscore_grade: 'b', nova_group: 4, image_small_url: 'https://images.openfoodfacts.org/x.jpg', categories_tags: ['en:plant-based-foods-and-beverages', 'en:beverages'] });
  assert.deepEqual(f, { code: '7394376616228', name: 'Oat drink', brand: 'Oatly', quantity: '1 l', nutriscore: 'B', nova: 4, image: 'https://images.openfoodfacts.org/x.jpg', beverage: true });
  assert.equal(factName(/** @type {any} */ (f)), 'Oatly Oat drink');
  assert.equal(factName(/** @type {any} */ ({ ...f, name: 'Oatly Barista' })), 'Oatly Barista');
  // The new search's answer: brands as a list with language tags; no name, no product.
  assert.equal(factOf({ code: '0028000678098', product_name: 'Oat Milk', brands: ['xx:nesquik'] })?.brand, 'nesquik');
  assert.equal(factOf({ code: '1', product_name: '' }), null);
  assert.equal(factOf({ code: '0', product_name: 'x', nutriscore_grade: 'unknown', image_small_url: 'http://x' })?.nutriscore, null);
});

test('a barcode is 8 to 14 digits, spaces and dashes allowed', () => {
  assert.equal(isBarcode('0 737628 06450 2'), true);
  assert.equal(isBarcode('oat milk'), false);
  assert.equal(isBarcode('1234567'), false);
});

test('words search the classic search, and its newer one when the classic is busy', async () => {
  const { findFoods } = await import('./food-facts.js');
  const was = globalThis.fetch;
  /** @type {string[]} */ const asked = [];
  globalThis.fetch = /** @type {any} */ (async (/** @type {string} */ url) => {
    asked.push(new URL(url).host);
    if (url.includes('cgi/search.pl')) return new Response('busy', { status: 503 });
    return new Response(JSON.stringify({ hits: [{ code: '0036632081254', product_name: 'Oat Milk', brands: ['xx:silk'], nutriscore_grade: 'unknown' }] }), { status: 200 });
  });
  try {
    const found = await findFoods('oat milk');
    assert.deepEqual(asked, ['world.openfoodfacts.org', 'search.openfoodfacts.org']);
    assert.deepEqual(found.map((f) => [f.code, f.name, f.brand]), [['0036632081254', 'Oat Milk', 'silk']]);
  } finally { globalThis.fetch = was; }
});
