import test from 'node:test';
import assert from 'node:assert/strict';
import { productOf, priceNumber, refused, storeOf, money } from './product-price.js';

const page = (/** @type {any} */ ld, head = '') => `<html><head>${head}<script type="application/ld+json">${JSON.stringify(ld)}</script></head><body></body></html>`;

test('schema.org Product: name, picture, price, currency and stock, in a @graph or with an AggregateOffer', () => {
  assert.deepEqual(productOf(page({ '@context': 'https://schema.org', '@type': 'Product', name: 'Kettle &amp; Co', image: ['/k.jpg'], offers: { '@type': 'Offer', price: '49.99', priceCurrency: 'USD', availability: 'https://schema.org/InStock' } }), 'https://shop.example/p/1'),
    { title: 'Kettle & Co', image: 'https://shop.example/k.jpg', price: 49.99, currency: 'USD', inStock: true });
  const graph = productOf(page({ '@graph': [{ '@type': 'WebPage' }, { '@type': ['Product'], name: 'Lamp', offers: [{ '@type': 'AggregateOffer', lowPrice: 1299, priceCurrency: 'USD', availability: 'OutOfStock' }] }] }), 'https://x.example/');
  assert.equal(graph?.price, 1299);
  assert.equal(graph?.inStock, false);
});

test('meta tags when there is no JSON-LD; nothing when no price', () => {
  const html = '<meta property="og:title" content="Chair"><meta property="product:price:amount" content="1,099.00"><meta property="product:price:currency" content="USD">';
  assert.deepEqual(productOf(html, 'https://s.example/c'), { title: 'Chair', image: null, price: 1099, currency: 'USD', inStock: null });
  assert.equal(productOf('<title>Just a page</title>', 'https://s.example/'), null);
  assert.equal(productOf('<script type="application/ld+json">{broken</script>', 'https://s.example/'), null);
});

test('prices, stores, and the stores never read', () => {
  assert.equal(priceNumber('$1,299.99'), 1299.99);
  assert.equal(priceNumber('1.299,99 €'), 1299.99);
  assert.equal(priceNumber('free'), null);
  assert.ok(refused('https://www.amazon.com/dp/B0'));
  assert.ok(refused('https://amzn.to/abc'));
  assert.ok(!refused('https://www.bestbuy.com/site/x'));
  assert.equal(storeOf('https://www.bestbuy.com/site/x'), 'bestbuy.com');
  assert.equal(money(49.5, 'USD', 'en-US'), '$49.50');
  assert.equal(money(49.5, null, 'en-US'), '49.50');
});
