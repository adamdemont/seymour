// The national provider registry's answers read into Medical's forms (app/npi.js). Synthetic
// rows shaped like Clinical Tables' answer: [total, NPIs, extra fields, display rows].
import test from 'node:test';
import assert from 'node:assert/strict';
import { facilityOf, personName, providersFrom, specialtyOf, titled } from './npi.js';

test('registry capitals read as people write them', () => {
  assert.equal(personName('DOE, JANE'), 'Jane Doe');
  assert.equal(titled('100 MAIN ST NE STE 2, SPRINGFIELD, IL 62701'), '100 Main St NE Ste 2, Springfield, IL 62701');
  assert.equal(titled('21ST AVE'), '21st Ave');
});

test('a provider type becomes a specialty or a kind of place, or Other', () => {
  assert.equal(specialtyOf('Family Medicine'), 'Primary Care');
  assert.equal(specialtyOf('Dentist'), 'Dentist');
  assert.equal(specialtyOf('Orthodontics and Dentofacial Orthopedics'), 'Orthodontist');
  assert.equal(specialtyOf('Mental Health Counselor'), 'Therapist');
  assert.equal(specialtyOf('Psychiatry & Neurology'), 'Other');
  assert.equal(specialtyOf('Nurse Practitioner'), 'Other');
  assert.equal(specialtyOf(null), 'Other');
  assert.equal(facilityOf('Medical Supply Company with Pharmacist'), 'Pharmacy');
  assert.equal(facilityOf('General Acute Care Hospital'), 'Hospital');
  assert.equal(facilityOf('Clinic/Center'), 'Clinic');
  assert.equal(facilityOf('Durable Medical Equipment'), 'Other');
});

test("a search's matches fill a doctor's or a place's form", () => {
  const doctors = providersFrom([2, ['1234567893', 'bad'], {
    'name.full': ['DOE, JANE', 'X'], provider_type: ['Dentist', 'Dentist'],
    'addr_practice.full': ['100 MAIN ST, SPRINGFIELD, IL 62701', null], 'addr_practice.phone': ['(555) 555-0100', null],
  }, []], 'person');
  assert.deepEqual(doctors, [{ id: '1234567893', name: 'Jane Doe', detail: 'Dentist · 100 Main St, Springfield, IL 62701',
    values: { PersonID: 'Jane Doe', Specialty: 'Dentist', NPI: '1234567893', Phone: '(555) 555-0100', Address: '100 Main St, Springfield, IL 62701' } }]);
  const places = providersFrom([1, ['1999999999'], { 'name.full': ['EXAMPLE DRUG CO'], provider_type: ['Pharmacy'], 'addr_practice.full': ['5 ELM RD, SPRINGFIELD, IL 62701'], 'addr_practice.phone': [null] }, []], 'place');
  assert.equal(places[0].values.EstablishmentID, 'Example Drug Co (5 Elm Rd)');
  assert.equal(places[0].values.FacilityType, 'Pharmacy');
  assert.equal(places[0].values.Phone, null);
  assert.deepEqual(providersFrom({ nope: 1 }, 'place'), []);
});
