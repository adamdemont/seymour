// Remote job boards on Openings (Round 2): five boards' answers merged, the same job once, and
// "open to people in" matched to where you live.

import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeRemote, openTo } from './jobs-math.js';

test('merged newest first; the same job on two boards is shown once, from the board that had it first', () => {
  const jobs = mergeRemote([
    { source: 'remotive', credit: { name: 'Remotive', url: 'https://remotive.com' }, jobs: [{ id: '1', title: 'Data Analyst', company: 'Northwind', posted: 300 }, { id: '2', title: 'Support Lead', company: 'Initech', posted: 100 }] },
    { source: 'himalayas', credit: { name: 'Himalayas', url: 'https://himalayas.app' }, jobs: [{ id: 'h', title: 'Data  analyst', company: 'NorthWind', posted: 200 }, { id: 'h2', title: 'Writer', company: 'Hooli', posted: 400 }] },
  ]);
  assert.deepEqual(jobs.map((j) => [j.title, j.via]), [['Writer', 'Himalayas'], ['Data  analyst', 'Himalayas'], ['Support Lead', 'Remotive']]);
  assert.equal(jobs[1].posted, 300, 'kept with the newer date of the two');
});

test('open to people where you live: anywhere, the country, or the words named', () => {
  assert.equal(openTo({ where: 'Worldwide' }, 'Florida'), true);
  assert.equal(openTo({ where: null }, 'USA'), true);
  assert.equal(openTo({ where: 'USA Only' }, 'United States'), true);
  assert.equal(openTo({ where: 'United States, Canada' }, 'usa'), true);
  assert.equal(openTo({ where: 'Europe' }, 'USA'), false);
  assert.equal(openTo({ where: 'Germany' }, ''), true);
  assert.equal(openTo({ where: 'Berlin' }, 'berlin'), true);
});
