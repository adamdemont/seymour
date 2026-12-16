// Travel advisories and airport delays matched to trips and flights (app/travel-status.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { advisoryFor, countryWords, delaysAt, delaysMatter, reasonWords, tripAdvisories } from './travel-status.js';

const LIST = [
  { country: 'Burma', level: 4, words: 'Do Not Travel', updated: '2026-07-01', link: null },
  { country: "Cote d'Ivoire", level: 2, words: 'Exercise Increased Caution', updated: null, link: null },
  { country: 'The Bahamas', level: 2, words: 'Exercise Increased Caution', updated: null, link: null },
  { country: 'Oman', level: 3, words: 'Reconsider Travel', updated: null, link: 'https://travel.state.gov/x' },
  { country: 'Democratic Republic of the Congo', level: 3, words: 'Reconsider Travel', updated: null, link: null },
];

test("a country's code finds its advisory under the State Department's own name for it", () => {
  assert.equal(countryWords('Côte d’Ivoire'), 'cote divoire');
  assert.equal(advisoryFor('OM', LIST)?.level, 3);
  assert.equal(advisoryFor('MM', LIST)?.country, 'Burma');
  assert.equal(advisoryFor('CI', LIST)?.country, "Cote d'Ivoire");
  assert.equal(advisoryFor('BS', LIST)?.country, 'The Bahamas');
  assert.equal(advisoryFor('CD', LIST)?.level, 3);
  assert.equal(advisoryFor('CG', LIST), null, 'the other Congo is a different country');
  assert.equal(advisoryFor('FR', LIST), null, 'not on the list: nothing is made up');
  assert.deepEqual(tripAdvisories('FR,OM,MM', LIST).map((c) => [c.code, c.a?.level ?? null]), [['MM', 4], ['OM', 3], ['FR', null]]);
});

test('delays: by airport, in plain words, for flights in the next two days', () => {
  const now = Date.UTC(2026, 11, 16, 12);
  assert.equal(delaysAt('lga', [{ airport: 'LGA', kind: 'arrivals', reason: null }]).length, 1);
  assert.equal(reasonWords('TM Initiatives:SWAP:WX'), 'weather');
  assert.equal(reasonWords('wind'), 'wind');
  assert.equal(reasonWords('VOL'), 'traffic');
  assert.equal(reasonWords('other'), null);
  assert.equal(delaysMatter({ Status: 'Confirmed', DepartureAt: now + 86_400_000, ArrivalAt: now + 90_000_000 }, now), true);
  assert.equal(delaysMatter({ Status: 'Confirmed', DepartureAt: now + 5 * 86_400_000, ArrivalAt: now + 5 * 86_400_000 + 3_600_000 }, now), false);
  assert.equal(delaysMatter({ Status: 'Cancelled', DepartureAt: now + 3_600_000, ArrivalAt: now + 7_200_000 }, now), false); // (its API's spelling)
});
