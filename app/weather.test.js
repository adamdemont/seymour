import { test } from 'node:test';
import assert from 'node:assert/strict';
import { skyOf, pointAt, fahrenheit } from './weather-math.js';
import { lookupWords, inPerson } from './place-words.js';

test("MET Norway's skies come down to a few kinds", () => {
  assert.deepEqual(['clearsky_day', 'fair_night', 'partlycloudy_polartwilight', 'cloudy', 'fog', 'lightrainshowers_day', 'rain', 'heavyrainandthunder', 'lightsnow', 'sleetshowers_night', null, 'unknownthing']
    .map(skyOf), ['clearsky', 'fair', 'partlycloudy', 'cloudy', 'fog', 'lightrain', 'rain', 'thunder', 'snow', 'sleet', null, null]);
});

test('the forecast nearest the start, within a few hours, or none', () => {
  const series = [{ at: 0, temp: 10, symbol: 'fair_day', rain: 0 }, { at: 6 * 3600_000, temp: 14, symbol: 'cloudy', rain: 0 }];
  assert.equal(pointAt(series, 5 * 3600_000)?.temp, 14);
  assert.equal(pointAt(series, 2 * 3600_000)?.temp, 10);
  assert.equal(pointAt(series, 20 * 3600_000), null, 'past the forecast');
  assert.equal(pointAt([], 0), null);
});

test('°F where it is used, °C elsewhere', () => {
  assert.equal(fahrenheit('en-US'), true);
  assert.equal(fahrenheit('en-GB'), false);
  assert.equal(fahrenheit('de'), false);
  assert.equal(fahrenheit('es-US'), true);
});

test('an event is looked up by its address, with the venue when the address leaves it out; online ones are not', () => {
  assert.equal(lookupWords({ key: 'a', place: 'Tampa Theatre', address: '711 N Franklin St, Tampa, FL' }), 'Tampa Theatre, 711 N Franklin St, Tampa, FL');
  assert.equal(lookupWords({ key: 'a', place: 'Tampa Theatre', address: 'Tampa Theatre, 711 N Franklin St' }), 'Tampa Theatre, 711 N Franklin St');
  assert.equal(lookupWords({ key: 'a', place: 'Curtis Hixon Park' }), 'Curtis Hixon Park');
  assert.equal(inPerson({ key: 'a', onlineUrl: 'https://meet.example' }), false);
  assert.equal(inPerson({ key: 'a', place: 'Library', status: 'Moved online' }), false);
  assert.equal(inPerson({ key: 'a', lat: 1, lon: 2 }), true);
});

test('the Weather section (December 11): days from today with highs, lows, rain once an hour and the worst daytime sky; the next hours; units', async () => {
  const { daysOf, hoursOf, tempIn, windIn, rainIn, offsetFor, compass } = await import('./weather-math.js');
  const H = 3_600_000;
  const t0 = Date.parse('2026-12-11T00:00:00Z');
  const series = [
    { at: t0 - 2 * H, temp: 30, symbol: 'clearsky_night', rain: 5 }, // yesterday: left out
    { at: t0 + 9 * H, temp: 10, symbol: 'fair_day', rain: 0.2 },
    { at: t0 + 10 * H, temp: 14, symbol: 'lightrain', rain: 0.3 },
    { at: t0 + 11 * H, temp: 12, symbol: 'partlycloudy_day', rain: 0 },
    { at: t0 + 32 * H, temp: 5, symbol: 'snow', rain: 2 },
    { at: t0 + 36 * H, temp: 3, symbol: 'cloudy', rain: 1 },
  ];
  const days = daysOf(series, 0, t0 + H);
  assert.deepEqual(days.map((d) => d.day), ['2026-12-11', '2026-12-12']);
  assert.deepEqual([days[0].hi, days[0].lo, days[0].rain, days[0].symbol], [14, 10, 0.5, 'lightrain']);
  assert.equal(days[1].symbol, 'snow');
  assert.equal(days[1].rain, 3);
  assert.deepEqual(hoursOf(series, 2, t0 + 9.5 * H).map((p) => p.temp), [10, 14]);
  assert.deepEqual([tempIn(20, true), tempIn(20, false), windIn(10, true), windIn(10, false), rainIn(25.4, true), rainIn(3.04, false)], [68, 20, 22, 36, 1, 3]);
  assert.equal(offsetFor(135, t0) % (30 * 60_000), 0);
  assert.deepEqual([compass(0), compass(95), compass(359), compass(null)], ['n', 'e', 'n', null]);
});

test('Watches (December 11): words become a LIKE pattern taken literally, and sections a list the query reads', async () => {
  const { likeOf, sectionsOf } = await import('./watch-match.js');
  assert.equal(likeOf('  Hurricane   Milton '), '%hurricane milton%');
  assert.equal(likeOf('50% off_now'), '%50\\% off\\_now%');
  assert.equal(sectionsOf(['articles', 'forums']), '|articles|forums|');
  assert.equal(sectionsOf([]), null);
});
