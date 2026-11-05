// 0.12.2: the Language setting lists what's translated; dates, times and numbers follow
// the device's region or the formats chosen, through Intl, in every shared formatter: the
// catalog's numbers, core/time.js's dates and times, and the log's messages and sizes.

import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import '../db/node-loader.js';
import { setCatalog, setFormats, formatLocaleFor, num, t, firstDayOfWeek, getFormatLocale } from './catalog.js';
import { when, exact, formatDate, timeOfDay, hourLabel, dayLabel, monthLabel } from './time.js';
import { render, formatSize, setNumberFormat } from '../db/log-catalog.js';

const { formatsFrom, LANGUAGES } = await import('./language.js');
const { definition } = await import('./settings.js');

setCatalog('en-US', { 'x.count': { one: '{n} item', other: '{n} items' } });
afterEach(() => { setFormats({}); setNumberFormat((n, o) => new Intl.NumberFormat('en-US', o).format(n)); });

const AT = new Date(2026, 10, 5, 20, 30); // Nov 5, 2026, 8:30 PM here
const settings = (/** @type {Record<string, unknown>} */ v) => (/** @type {string} */ k) => v[k];

test('the Language setting lists what\'s translated: American English, alone so far', () => {
  assert.deepEqual(LANGUAGES, ['en-US']);
  assert.deepEqual(definition('language')?.options, LANGUAGES);
});

test('formats follow the device\'s region with the words\' language: a German device writes 1.234.567,5 and 5 Nov', () => {
  assert.equal(formatLocaleFor('en-US', 'de-DE'), 'en-DE');
  assert.equal(formatLocaleFor('en-US', 'en-GB'), 'en-GB');
  assert.equal(formatLocaleFor('en-US', 'fr'), 'en-FR', 'a language alone brings its likeliest region');
  assert.equal(formatLocaleFor('en-US', null), 'en-US');
  assert.equal(formatLocaleFor('en-US', 'not a locale!'), 'en-US');
  setFormats(formatsFrom(settings({ formats: 'device' }), 'de-DE'));
  assert.equal(getFormatLocale(), 'en-DE');
  assert.equal(num(1234567.5), '1.234.567,5');
  assert.equal(t('x.count', { n: 1204 }), '1.204 items', 'numbers in the words follow too, the plural is the language\'s');
  assert.equal(formatDate({ month: 'short', day: 'numeric' }, AT), '5 Nov');
  assert.equal(firstDayOfWeek(), 1, 'weeks start on Monday there');
  // The same device in the United States.
  setFormats(formatsFrom(settings({ formats: 'device' }), 'en-US'));
  assert.equal(num(1234567.5), '1,234,567.5');
  assert.equal(exact(AT.getTime()), 'Nov 5, 2026, 8:30 PM');
  assert.equal(firstDayOfWeek(), 7);
});

test('your own formats: the clock, the first day of the week and the date order, whatever the device', () => {
  setFormats(formatsFrom(settings({ formats: 'own', clock: 'h23', week_start: 'monday', date_order: 'dmy' }), 'en-US'));
  assert.equal(exact(AT.getTime()), '5 Nov 2026, 20:30');
  assert.equal(timeOfDay(AT.getTime()), '20:30');
  assert.equal(hourLabel(15), '15:00');
  assert.equal(firstDayOfWeek(), 1);
  assert.equal(dayLabel('2026-11-05'), '5 Nov 2026');
  setFormats(formatsFrom(settings({ formats: 'own', clock: 'h12', week_start: 'saturday', date_order: 'ymd' }), 'de-DE'));
  assert.match(exact(AT.getTime()), /^2026 Nov 5, 8:30\s(PM|pm)$/, 'the year first, on a 12-hour clock as the region writes it');
  assert.equal(formatDate({ dateStyle: 'short' }, AT), '2026-11-05', 'a numeric date in year order is padded');
  assert.match(hourLabel(15), /^3\s(PM|pm)$/);
  assert.equal(firstDayOfWeek(), 6);
  assert.equal(num(1234.5), '1.234,5', 'numbers still follow the device');
  setFormats(formatsFrom(settings({ formats: 'own', clock: 'h12', date_order: 'mdy' }), 'en-GB'));
  assert.equal(formatDate({ month: 'short', day: 'numeric' }, AT), 'Nov 5');
  assert.equal(formatDate({ dateStyle: 'short' }, AT), '11/05/2026', 'month first, with the region\'s digits');
  // Following the device ignores the choices left from before.
  assert.deepEqual(formatsFrom(settings({ formats: 'device', clock: 'h23', date_order: 'ymd' }), 'en-GB'), { device: 'en-GB' });
});

test('relative dates keep the language\'s words; older ones take the region\'s form', () => {
  setFormats({ device: 'en-GB' });
  const now = AT.getTime();
  assert.equal(when(now - 5 * 60_000, now), '5m ago');
  assert.equal(when(new Date(2026, 8, 2).getTime(), now), '2 Sept');
  assert.equal(when(new Date(2025, 8, 2).getTime(), now), '2 Sept 2025');
  assert.equal(monthLabel('2026-11'), 'Nov 2026');
});

test('the log\'s messages and sizes take the same numbers', () => {
  assert.equal(render('feeds.checked', { checked: 1204, newItems: 2 }), 'Checked 1,204 feeds and found 2 new items');
  assert.equal(formatSize(1.5 * 1024 ** 3), '1.5 GB');
  setFormats({ device: 'de-DE' });
  setNumberFormat((n, o) => num(n, o));
  assert.equal(render('feeds.checked', { checked: 1204, newItems: 2 }), 'Checked 1.204 feeds and found 2 new items');
  assert.equal(formatSize(1.5 * 1024 ** 3), '1,5 GB');
  assert.equal(formatSize(512), '512 bytes');
});
