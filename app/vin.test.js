import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanVin, vehicleOf } from './vin.js';

test('a VIN is 17 letters and digits, never I, O or Q', () => {
  assert.equal(cleanVin(' 1hgcm82633a00435 2 '), '1HGCM82633A004352');
  assert.equal(cleanVin('1HGCM82633A00435'), null);
  assert.equal(cleanVin('1HGCM82633A00435O'), null);
});

test('vPIC’s answer gives the year, make, model, trim, kind and fuel', () => {
  // vPIC's field names, with made-up values.
  assert.deepEqual(vehicleOf({ Results: [{ ModelYear: '2021', Make: 'HONDA', Model: 'CR-V', Trim: 'EX', BodyClass: 'Sport Utility Vehicle (SUV)/Multi-Purpose Vehicle (MPV)', VehicleType: 'MULTIPURPOSE PASSENGER VEHICLE (MPV)', FuelTypePrimary: 'Gasoline', ElectrificationLevel: 'Strong HEV (Hybrid Electric Vehicle)' }] }),
    { year: 2021, make: 'Honda', model: 'CR-V', trim: 'EX', type: 'SUV', fuel: 'Hybrid' });
  assert.deepEqual(vehicleOf({ Results: [{ ModelYear: '2019', Make: 'MERCEDES-BENZ', Model: 'Sprinter', Trim: '', BodyClass: 'Van', VehicleType: 'TRUCK', FuelTypePrimary: 'Diesel' }] }),
    { year: 2019, make: 'Mercedes-Benz', model: 'Sprinter', trim: null, type: 'Van', fuel: 'Diesel' });
  assert.equal(vehicleOf({ Results: [{ ModelYear: '', Make: '', Model: '' }] }), null);
  assert.equal(vehicleOf({}), null);
});
