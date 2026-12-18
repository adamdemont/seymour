// Medical's medicine lookup (December 16): RxNorm's names read as a medicine and its dosage.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { medicineOf, medicinesFrom } from './rxnav.js';

test("RxNorm's names: a generic, a brand, a combination and a liquid", () => {
  assert.deepEqual(medicineOf('lisinopril 10 MG Oral Tablet'), { name: 'Lisinopril', generic: 'lisinopril', dosage: '10 mg oral tablet' });
  assert.deepEqual(medicineOf('lisinopril 10 MG Oral Tablet [Zestril]'), { name: 'Zestril', generic: 'lisinopril', dosage: '10 mg oral tablet' });
  assert.deepEqual(medicineOf('hydrochlorothiazide 12.5 MG / lisinopril 10 MG Oral Tablet'), { name: 'Hydrochlorothiazide / lisinopril', generic: 'hydrochlorothiazide / lisinopril', dosage: '12.5 mg / 10 mg oral tablet' });
  assert.deepEqual(medicineOf('lisinopril 1 MG/ML Oral Solution'), { name: 'Lisinopril', generic: 'lisinopril', dosage: '1 mg/mL oral solution' });
  assert.equal(medicineOf('Oral Tablet'), null);
});

test("RxNav's answer: generics first, then brands, odd rows left out", () => {
  const hits = medicinesFrom({ drugGroup: { conceptGroup: [
    { tty: 'BPCK' },
    { tty: 'SBD', conceptProperties: [{ rxcui: '206765', name: 'lisinopril 10 MG Oral Tablet [Zestril]' }] },
    { tty: 'SCD', conceptProperties: [{ rxcui: '314076', name: 'lisinopril 10 MG Oral Tablet' }, { rxcui: 'x', name: 'bad' }, { rxcui: '1', name: 'no strength here' }] },
  ] } });
  assert.deepEqual(hits.map((h) => [h.id, h.name, h.detail, h.values.Dosage]), [
    ['314076', 'Lisinopril', '10 mg oral tablet', '10 mg oral tablet'],
    ['206765', 'Zestril', '10 mg oral tablet · lisinopril', '10 mg oral tablet'],
  ]);
  assert.deepEqual(medicinesFrom(null), []);
});

test('single medicines come first, by form, lowest strength first', () => {
  const body = { drugGroup: { conceptGroup: [{ tty: 'SCD', conceptProperties: [
    { rxcui: '1', name: 'lisinopril 40 MG Oral Tablet' }, { rxcui: '2', name: 'hydrochlorothiazide 12.5 MG / lisinopril 10 MG Oral Tablet' },
    { rxcui: '3', name: 'lisinopril 2.5 MG Oral Tablet' }, { rxcui: '4', name: 'lisinopril 10 MG Oral Tablet' }] }] } };
  assert.deepEqual(medicinesFrom(body).map((x) => x.id), ['3', '4', '1', '2']);
});
