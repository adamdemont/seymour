// Barcodes (app/barcode.js): what counts as a store barcode, its check digit, and the product
// from whichever Open Facts database has it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barcodeOf, checks, productOf, productName, findProduct } from './barcode.js';

test('a store barcode is 8 to 14 digits, and its last digit checks out', () => {
  assert.equal(barcodeOf(' 0 12345-678905 '), '012345678905');
  assert.equal(barcodeOf('12345'), null);
  assert.equal(barcodeOf('ABC12345678'), null);
  assert.ok(checks('036000291452'), 'UPC-A');
  assert.ok(checks('3017624010701'), 'EAN-13');
  assert.ok(checks('96385074'), 'EAN-8');
  assert.ok(!checks('036000291453'), 'a misread digit');
});

test('a product reads as its brand and name, with its database credited', () => {
  const db = { kind: /** @type {const} */ ('product'), host: 'world.openproductsfacts.org', source: 'Open Products Facts' };
  const p = productOf({ code: '0012345678905', product_name: 'Stand mixer', brands: 'KitchenAid,Whirlpool', quantity: '5 qt', image_front_small_url: 'http://not-https.example/x.jpg' }, db);
  assert.deepEqual(p, { code: '0012345678905', name: 'Stand mixer', brand: 'KitchenAid', quantity: '5 qt', image: null, kind: 'product', source: 'Open Products Facts', page: 'https://world.openproductsfacts.org/product/0012345678905' });
  assert.equal(productName(/** @type {any} */ (p)), 'KitchenAid Stand mixer');
  assert.equal(productName({ .../** @type {any} */ (p), name: 'KitchenAid mixer' }), 'KitchenAid mixer');
  assert.equal(productOf({ code: '1', product_name: '' }, db), null);
});

test('the product comes from whichever database has it; none having it is null; none answering is an error', async () => {
  const real = globalThis.fetch;
  /** @type {string[]} */ const asked = [];
  try {
    globalThis.fetch = /** @type {any} */ (async (/** @type {string} */ url) => {
      asked.push(url);
      if (url.includes('openbeautyfacts')) return new Response(JSON.stringify({ code: '3600523416202', status: 1, product: { product_name: 'Shampoo', brands: 'Sample Brand' } }));
      return new Response(JSON.stringify({ code: '3600523416202', status: 0, status_verbose: 'product not found' }));
    });
    const p = await findProduct('3600523416202');
    assert.equal(p?.source, 'Open Beauty Facts');
    assert.equal(p?.name, 'Shampoo');
    assert.equal(asked.length, 3);
    assert.ok(asked.every((u) => /^https:\/\/world\.open(food|beauty|products)facts\.org\/api\/v2\/product\/3600523416202\.json\?fields=/.test(u)), 'only the barcode is sent');

    globalThis.fetch = /** @type {any} */ (async () => new Response('{}', { status: 404 }));
    assert.equal(await findProduct('3600523416202'), null);

    globalThis.fetch = /** @type {any} */ (async () => { throw new TypeError('offline'); });
    await assert.rejects(findProduct('3600523416202'));
  } finally {
    globalThis.fetch = real;
  }
});
