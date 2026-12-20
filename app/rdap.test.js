import { test } from 'node:test';
import assert from 'node:assert/strict';
import { domainOf } from './rdap.js';

// The shape of a registry's RDAP answer (RFC 9083), with made-up values.
const ANSWER = {
  objectClassName: 'domain', ldhName: 'EXAMPLE-PLANTS.COM',
  events: [{ eventAction: 'registration', eventDate: '2014-03-02T18:11:00Z' }, { eventAction: 'expiration', eventDate: '2027-03-02T18:11:00Z' }, { eventAction: 'last changed', eventDate: '2026-01-01T00:00:00Z' }],
  entities: [{ objectClassName: 'entity', roles: ['registrar'], vcardArray: ['vcard', [['version', {}, 'text', '4.0'], ['fn', {}, 'text', 'Example Registrar, LLC']]] }],
};

test('an RDAP answer gives the dates and the registrar', () => {
  assert.deepEqual(domainOf(ANSWER), { name: 'example-plants.com', registered: '2014-03-02', expires: '2027-03-02', registrar: 'Example Registrar, LLC' });
});

test('anything else gives nothing, and missing parts stay empty', () => {
  assert.equal(domainOf({ objectClassName: 'entity' }), null);
  assert.equal(domainOf(null), null);
  assert.deepEqual(domainOf({ objectClassName: 'domain', ldhName: 'a.io' }), { name: 'a.io', registered: null, expires: null, registrar: null });
});
