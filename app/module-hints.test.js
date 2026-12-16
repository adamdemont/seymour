// Follow anything: what's typed in Add, read for the modules that could keep it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hintsFor, monthDayOf, isbnOf } from './module-hints.js';

const short = (/** @type {string} */ s) => hintsFor(s).map((h) => `${h.module}/${h.tab ?? ''}`);

test('a date to remember, a document, a project, a place, a book: each offered to its module', () => {
  assert.deepEqual(hintsFor('Mom’s birthday Jan 9'), [{ module: 'gifts', tab: 'occasions', why: 'occasion', values: { Name: 'Mom’s birthday', OccasionType: 'Birthday', Month: '01', Day: 9 } }]);
  assert.deepEqual(hintsFor('our anniversary on 6/14')[0].values, { Name: 'our anniversary', OccasionType: 'Anniversary', Month: '06', Day: 14 });
  assert.deepEqual(hintsFor('Sam birthday')[0].values, { Name: 'Sam birthday', OccasionType: 'Birthday' }, 'no date: the form asks for it');
  assert.deepEqual(short('passport expires 6/14/2027'), ['documents/ids']);
  assert.deepEqual(short('fishing license'), ['documents/licenses']);
  assert.deepEqual(short("driver's license"), ['documents/ids']);
  assert.deepEqual(short('home-assistant/core'), ['updates/releases']);
  assert.deepEqual(short('https://github.com/nodejs/node'), ['updates/releases']);
  assert.deepEqual(short('status.example.com'), ['updates/status']);
  assert.deepEqual(short('33901'), ['weather/']);
  assert.deepEqual(short('Asheville, NC'), ['weather/']);
  assert.deepEqual(hintsFor('978-0-593-31817-1'), [{ module: 'books', tab: 'toread', why: 'book', values: { Title: '9780593318171' } }]);
  assert.deepEqual(short('rabies booster for Biscuit'), ['pets/vaccines']);
  assert.deepEqual(hintsFor('rabies booster for Biscuit')[0].values, { VaccineName: 'Rabies' });
  assert.deepEqual(hintsFor('home-assistant/core')[0].values, { address: 'home-assistant/core' });
  assert.deepEqual(hintsFor('33901')[0].values, { q: '33901' });
  assert.deepEqual(short('lisinopril 10 mg refill'), ['medical/medicines']);
  assert.deepEqual(short('car seat recall'), ['recalls/']);
  assert.deepEqual(short('example.com'), ['websites/domains']);
  assert.deepEqual(hintsFor('Example.com')[0].values, { Name: 'example.com' });
});

test('nothing offered for a feed address, a plain name or a short word', () => {
  assert.deepEqual(short('https://example.com/feed'), []);
  assert.deepEqual(short('The Verge'), []);
  assert.deepEqual(short('ab'), []);
  assert.deepEqual(short('12/25'), [], 'a date alone is no occasion');
});

test('month and day, and ISBN check digits', () => {
  assert.deepEqual(monthDayOf('September 30th'), { Month: '09', Day: 30 });
  assert.equal(monthDayOf('Feb 30'), null);
  assert.deepEqual(monthDayOf('Feb 29'), { Month: '02', Day: 29 });
  assert.equal(monthDayOf('13/1'), null);
  assert.equal(isbnOf('0-306-40615-2'), '0306406152');
  assert.equal(isbnOf('0-306-40615-3'), null);
  assert.equal(isbnOf('9780306406157'), '9780306406157');
  assert.equal(isbnOf('9780306406158'), null);
});
