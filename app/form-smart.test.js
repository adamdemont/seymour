// The form rules every records form follows (app/form-smart.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { smartOf, smartDefaults, tidyValue, historyOf, sectionsOf } from './form-smart.js';

const T = (/** @type {any} */ o = {}) => ({ type: 'text', max: 200, ...o });

test('widths: short values a third, names and notes the whole row, the rest half', () => {
  assert.equal(smartOf({ col: 'StartDate' }, { type: 'date' }).size, 's');
  assert.equal(smartOf({ col: 'MonthlyRent' }, { type: 'money' }).size, 's');
  assert.equal(smartOf({ col: 'Name' }, T()).size, 'l');
  assert.equal(smartOf({ col: 'Notes' }, { type: 'long' }).size, 'l');
  assert.equal(smartOf({ col: 'Specialty' }, T()).size, 'm');
  assert.equal(smartOf({ col: 'Status' }, { type: 'choice', options: ['Active', 'Ended'] }).size, 's');
  assert.equal(smartOf({ col: 'WebsiteURL' }, { type: 'url' }).size, 'l');
});

test('sections: dates, money, where, notes, and More details for currency, time zone and file links', () => {
  assert.equal(smartOf({ col: 'StartDate' }, { type: 'date' }).section, 'when');
  assert.equal(smartOf({ col: 'LateFee' }, { type: 'money' }).section, 'money');
  assert.equal(smartOf({ col: 'Phone' }, T()).section, 'reach');
  assert.equal(smartOf({ col: 'Notes' }, { type: 'long' }).section, 'notes');
  assert.equal(smartOf({ col: 'CurrencyCode' }, T({ max: 3 })).section, 'more');
  assert.equal(smartOf({ col: 'ReceiptURL' }, { type: 'url' }).section, 'more');
  assert.equal(smartOf({ col: 'Anything', more: true }, T()).section, 'more');
  assert.equal(smartOf({ col: 'Anything', section: 'money' }, T()).section, 'money');
  // Never a field the form must have.
  assert.equal(smartOf({ col: 'FileURL', more: true }, { type: 'url', required: true }).section, 'main');
});

test('lists and suggestions by what a column holds; never where the module gives its own', () => {
  assert.equal(smartOf({ col: 'CurrencyCode' }, T({ max: 3 })).choices, 'currencies');
  assert.equal(smartOf({ col: 'TimeZone' }, T()).choices, 'timeZones');
  assert.equal(smartOf({ col: 'StateCode' }, T({ max: 2 })).choices, 'states');
  assert.equal(smartOf({ col: 'CountryCode' }, T({ max: 2 })).choices, 'countries');
  assert.equal(smartOf({ col: 'CurrencyCode', choices: [] }, T()).choices, undefined);
  assert.equal(smartOf({ col: 'Unit' }, T()).suggest, 'measureUnits');
  assert.equal(smartOf({ col: 'Color' }, T()).suggest, 'colors');
  assert.equal(smartOf({ col: 'Aisle' }, T({ max: 60 })).history, true);
  // Never names, numbers, notes or anything private as suggestions.
  for (const col of ['Name', 'SerialNumber', 'Notes', 'Username', 'Email', 'AccountNumber']) assert.notEqual(smartOf({ col }, T()).history, true, col);
  assert.notEqual(smartOf({ col: 'Thing' }, T({ last4: true })).history, true);
});

test('keyboards, units and tidying', () => {
  assert.deepEqual([smartOf({ col: 'Phone' }, T()).type, smartOf({ col: 'Phone' }, T()).tidy], ['tel', 'phone']);
  assert.equal(smartOf({ col: 'BillingEmail' }, T()).tidy, 'email');
  assert.equal(smartOf({ col: 'Rent' }, { type: 'money' }).prefix, '$');
  assert.equal(smartOf({ col: 'DistanceMiles' }, { type: 'number' }).suffix, 'mi');
  assert.equal(smartOf({ col: 'PrepMinutes' }, { type: 'whole' }).suffix, 'min');
  assert.equal(smartOf({ col: 'InterestRate' }, { type: 'number' }).suffix, '%');
  assert.equal(smartOf({ col: 'AvgHeartRate' }, { type: 'whole' }).suffix, 'bpm');
  assert.equal(smartOf({ col: 'HourlyRate' }, { type: 'number' }).suffix, undefined);
  assert.equal(tidyValue('phone', '614.555.0177'), '(614) 555-0177');
  assert.equal(tidyValue('phone', '+1 614 555 0177 ext 12'), '(614) 555-0177 x12');
  assert.equal(tidyValue('phone', '+44 20 7946 0958'), '+44 20 7946 0958');
  assert.equal(tidyValue('phone', '1-800-FLOWERS'), '1-800-FLOWERS');
  assert.equal(tidyValue('email', ' Sam@Example.COM '), 'sam@example.com');
  assert.equal(tidyValue('email', 'not an email'), 'not an email');
  assert.equal(tidyValue('url', 'example.com/a'), 'https://example.com/a');
  assert.equal(tidyValue('url', 'http://example.com'), 'http://example.com', 'a plain-http site is left as typed');
  assert.equal(tidyValue('url', 'just words'), 'just words');
  assert.equal(tidyValue('zip', '339011234'), '33901-1234');
  assert.equal(tidyValue('zip', '33901'), '33901');
});

test('a new row starts with US dollars, the US, this time zone, and today for a log', () => {
  const now = new Date(2026, 11, 20, 9, 30, 15);
  const v = smartDefaults([{ col: 'CurrencyCode' }, { col: 'CountryCode' }, { col: 'TimeZone' }, { col: 'DoneDate' }, { col: 'LoggedAt' }, { col: 'StartDate' }],
    { CurrencyCode: T({ max: 3 }), CountryCode: T({ max: 2 }), TimeZone: T(), DoneDate: { type: 'date' }, LoggedAt: { type: 'datetime' }, StartDate: { type: 'date' } }, now, 'America/New_York');
  assert.deepEqual(v, { CurrencyCode: 'USD', CountryCode: 'US', TimeZone: 'America/New_York', DoneDate: '2026-12-20', LoggedAt: new Date(2026, 11, 20, 9, 30).getTime() });
  // A choice only starts at an option it has.
  assert.deepEqual(smartDefaults([{ col: 'CurrencyCode' }], { CurrencyCode: { type: 'choice', options: ['EUR'] } }, now), {});
});

test('suggestions from earlier rows: most used first, each once', () => {
  assert.deepEqual(historyOf([{ A: 'Produce' }, { A: 'dairy' }, { A: 'produce ' }, { A: null }, { A: 'Dairy' }, { A: 'Produce' }], 'A'), ['Produce', 'dairy']);
});

test('long forms in sections, short ones in their own order; a section of one joins the first', () => {
  const s = (/** @type {{ col: string }} */ f) => /** @type {any} */ ({ size: 'm', section: { D1: 'when', D2: 'when', M: 'money', C: 'more', N: 'notes' }[f.col] ?? 'main' });
  const short = sectionsOf([{ col: 'D1' }, { col: 'A' }, { col: 'C' }], s);
  assert.deepEqual(short.map((x) => [x.id, x.fields.map((f) => f.col)]), [['main', ['D1', 'A']], ['more', ['C']]]);
  const long = sectionsOf(['A', 'D1', 'B', 'M', 'D2', 'N', 'C', 'E'].map((col) => ({ col })), s);
  assert.deepEqual(long.map((x) => [x.id, x.fields.map((f) => f.col)]), [['main', ['A', 'B', 'E', 'M', 'N']], ['when', ['D1', 'D2']], ['more', ['C']]]);
});

test('a long list offers the closest names to what is typed (December 20)', async () => {
  const { closest, smartOf } = await import('./form-smart.js');
  const list = /** @type {const} */ ([['Florida Gulf Coast University', 'Fort Myers, FL'], ['University of Florida', 'Gainesville, FL'], ['Floridian Tech', 'Miami, FL'], ['Bayflorida', 'X']]);
  assert.deepEqual(closest(list, 'f'), [], 'one letter is too little');
  assert.deepEqual(closest(list, 'flor').map((c) => c[0]), ['Floridian Tech', 'Florida Gulf Coast University', 'University of Florida', 'Bayflorida']);
  assert.equal(closest(list, 'flor', 2).length, 2);
  assert.equal(smartOf({ col: 'Breed' }, { type: 'text', max: 100 }).suggest, 'breeds');
  assert.equal(smartOf({ col: 'Servicer' }, { type: 'text', max: 100 }).suggest, 'banks');
  assert.equal(smartOf({ col: 'MedicationID', lookup: 'medicationNames' }, { type: 'ref' }).suggest, 'medicationNames');
});
