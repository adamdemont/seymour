// What to plan for here (core/hazard-history.js): FEMA's declarations for a county, counted by kind.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hazardHistory, declarationsUrl, plainTitle } from './hazard-history.js';

test('declarations counted once each, by kind, the latest named', () => {
  const h = hazardHistory([
    { disasterNumber: 4834, declarationDate: '2024-10-11T00:00:00.000Z', incidentType: 'Hurricane', declarationTitle: 'HURRICANE MILTON', designatedArea: 'Sample County' },
    { disasterNumber: 4834, declarationDate: '2024-10-11T00:00:00.000Z', incidentType: 'Hurricane', declarationTitle: 'HURRICANE MILTON', designatedArea: 'Statewide' },
    { disasterNumber: 4673, declarationDate: '2022-09-29T00:00:00.000Z', incidentType: 'Hurricane', declarationTitle: 'HURRICANE IAN', designatedArea: 'Sample County' },
    { disasterNumber: 5179, declarationDate: '2017-04-22T00:00:00.000Z', incidentType: 'Fire', declarationTitle: 'SAMPLE FIRE', designatedArea: 'Sample County' },
    { disasterNumber: 3116, declarationDate: '1995-08-03T00:00:00.000Z', incidentType: 'Hurricane', declarationTitle: 'HURRICANE ERIN', designatedArea: 'Statewide' },
    { disasterNumber: 1, declarationDate: 'soon', incidentType: 'Flood' },
  ]);
  assert.equal(h.total, 4);
  assert.equal(h.since, '1995');
  assert.equal(h.statewide, 1);
  assert.deepEqual(h.kinds, [
    { type: 'Hurricane', n: 3, last: '2024-10-11', title: 'Hurricane Milton' },
    { type: 'Fire', n: 1, last: '2017-04-22', title: 'Sample Fire' },
  ]);
  assert.deepEqual(hazardHistory([]), { total: 0, since: null, statewide: 0, kinds: [] });
});

test('only the county and state go to FEMA, quotes doubled', () => {
  const u = new URL(/** @type {string} */ (declarationsUrl('MD', "Prince George's County")));
  assert.equal(u.origin, 'https://www.fema.gov');
  assert.equal(u.searchParams.get('$filter'), "state eq 'MD' and (designatedArea eq 'Prince George''s County' or designatedArea eq 'Statewide')");
  assert.equal(declarationsUrl('Florida', 'Lee County'), null);
  assert.equal(plainTitle('SEVERE STORMS, TORNADOES,  AND FLOODING'), 'Severe Storms, Tornadoes, and Flooding');
});
