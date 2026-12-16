// Changing a document you have (December 16): only what's given changes; a number keeps its last
// four characters; no number leaves the one kept; Remove clears it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDocument, editDocument } from './store-more.js';

test('a document changed: only what is given, the last four of a new number, the kept number left alone, cleared only when asked', () => {
  const { key } = addDocument({ category: 'ID', type: 'Passport', number: 'X1234567', now: 1 });
  assert.deepEqual(editDocument(key, { expires: '2031-05-01', keptAt: '  Fire safe ' }), [{ o: 'set', t: 'PersonDocuments', k: key, v: { ExpirationDate: '2031-05-01', KeptAt: 'Fire safe' } }]);
  assert.deepEqual(editDocument(key, { number: 'AB 99-8877' })[0].v, { DocumentLastFour: '8877' });
  assert.deepEqual(editDocument(key, { number: null }), [], 'no number: the kept one stays');
  assert.deepEqual(editDocument(key, { clearNumber: true, number: '5555' })[0].v, { DocumentLastFour: null });
  assert.deepEqual(editDocument(key, { renewalUrl: 'http://example.com', expires: 'soon' })[0].v, { RenewalURL: null, ExpirationDate: null }, 'https only; a date or nothing');
});
