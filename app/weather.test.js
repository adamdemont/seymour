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
