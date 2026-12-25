// Real questions for look-health.js, for tools/probe.mjs: { 'lookup-id': [{ field: 'value' }] }. before(s) can add rows the checks need. Made-up or public subjects only.
const by = (table, set) => (s) => s.where(table, set)[0]?.ID;
export const TRY = {
  'food-barcode': [{ code: '737628064502' }, { code: '016000275287' }], 'food-name': [{ text: 'kohlrabi' }], 'recipe-page': [{ url: 'https://www.budgetbytes.com/homemade-chili/' }, { url: 'https://www.loveandlemons.com/guacamole-recipe/' }], 'farmers-markets': [{}], 'trails-near': [{}], 'parks-near': [{}],
  'exercise-more': [(s) => ({ part: by('Anatomy', (a) => /chest|shoulder/i.test(a.Name))(s), q: '' }), { q: 'legs' }], 'uv-today': [{}], 'air-today': [{}], 'beauty-barcode': [{ code: '3600550362626' }, { code: '3600523816996' }],
  'medicine-name': [{ name: 'lisinopril' }, { name: 'lisinoprill' }], 'label-read': [(s) => ({ med: by('PersonMedications', { Dosage: 'probe' })(s) })],
  'clinician-listing': [(s) => ({ doc: by('Doctors', { Specialty: 'Dentist' })(s) })], 'clinicians-near': [(s) => ({ zip: '13901', doc: by('Doctors', { Specialty: 'Dentist' })(s) })],
  'care-health-centers': [{ need: 'Low or no cost', zip: '13901' }], 'care-urgent': [{ need: 'Today, not an emergency', zip: '13901' }], 'care-dental': [{ need: 'A tooth', zip: '13901' }], 'care-pharmacy': [{ need: 'Medicine at night', zip: '13901' }], 'care-hospitals': [{ need: 'The hospital', zip: '13901' }],
  'route-weather': [() => ({ text: `<gpx><trkpt lat="42.099" lon="-75.913"><time>${new Date(Date.now() - 2 * 864e5).toISOString()}</time></trkpt></gpx>` })],
  'trials-now': [(s) => ({ cond: by('MedicalConditions', { Name: 'Asthma' })(s), near: 'New York' })], 'condition-name': [{ name: 'high blood pressure' }], 'device-recalls': [(s) => ({ dev: by('HealthDevices', { ModelName: 'DreamStation' })(s) })],
};
export const before = (s) => {
  const p = s.save('People', { FirstName: 'John', LastName: 'Smith', PersonKind: 'Private' }); s.save('Doctors', { PersonID: p.ID, Specialty: 'Dentist' });
  const m = s.save('Medications', { Name: 'Lisinopril', GenericName: 'lisinopril', MedicationType: 'Prescription' }); s.save('PersonMedications', { MedicationID: m.ID, Dosage: 'probe', Status: 'Active' });
  s.save('MedicalConditions', { Name: 'Asthma', ConditionType: 'Chronic', Status: 'Active' }); const b = s.save('Brands', { Name: 'Philips Respironics' }); s.save('HealthDevices', { Name: 'Sleep machine', DeviceType: 'Sleep machine', BrandID: b.ID, ModelName: 'DreamStation' });
};
// A first look at how a site answers, only when asked for by name.
if ((process.env.ONLY ?? '').includes('healthraw')) {
  const e = encodeURIComponent; const N = 'https://npiregistry.cms.hhs.gov/api/?version=2.1&limit=2&enumeration_type=NPI-2&postal_code=13901&taxonomy_description='; const C = 'https://clinicaltrials.gov/api/v2/studies?format=json&pageSize=2&countTotal=true&fields=NCTId%2CBriefTitle'; const F = 'https://api.fda.gov';
  for (const [n, u] of [...['Urgent Care', 'Urgent*', 'Dental', 'Clinic/Center', 'Pharmacy', 'Community/Retail Pharmacy'].map((x) => [`npi ${x}`, N + e(x)]), ['ct plain', `${C}&query.cond=asthma`], ['ct recruiting', `${C}&query.cond=asthma&filter.overallStatus=RECRUITING`], ['ct place', `${C}&query.cond=asthma&query.locn=${e('New York')}`], ['ct area', `${C}&query.cond=asthma&filter.advanced=${e('AREA[LocationState]"New York"')}&filter.overallStatus=RECRUITING`],
    ['fda food', `${F}/food/enforcement.json?sort=report_date:desc&limit=2`], ['fda device', `${F}/device/enforcement.json?search=product_description:${e('"DreamStation"')}+AND+recalling_firm:${e('"Philips Respironics"')}&sort=report_date:desc&limit=2`], ['fdc', `https://api.nal.usda.gov/fdc/v1/foods/search?query=kohlrabi&dataType=${e('Foundation,SR Legacy,Survey (FNDDS),Branded')}&pageSize=2&api_key=DEMO_KEY`]]) { try { const r = await fetch(u); console.log(`## ${n}: ${r.status}\n   ${(await r.text()).replace(/\s+/g, ' ').slice(0, 1800)}`); } catch (x) { console.log(`## ${n} threw ${x.message}`); } }
}
