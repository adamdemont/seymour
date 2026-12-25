// Real questions for look-civic.js, for tools/probe.mjs: { 'lookup-id': [{ field: 'value' }] }. before(s) can add rows the checks need. Made-up or public subjects only.
const member = (s, k) => s.all('OfficeHolders').find((h) => s.get('Offices', h.OfficeID)?.Key.startsWith(k))?.ID;
const place = (s) => s.one('SavedPlaces', { Name: 'Binghamton' })?.ID;
export const TRY = {
  // The statehouse of each state is a public address.
  'civic-address': [(s) => ({ place: place(s), street: '4400 Vestal Pkwy E, Vestal, NY 13850' })],
  'civic-attendance': [(s) => ({ who: member(s, 'seat:us-house:NY') }), (s) => ({ who: member(s, 'seat:us-senate:NY') })],
  'civic-bill': [{ num: 'HR 1461' }, { num: 'S 5' }],
  'civic-sponsored': [(s) => ({ who: member(s, 'seat:us-house:NY') })],
  'civic-rule-find': [{ words: 'housing' }],
  'civic-state-money': [{}],
  'civic-agency': [{ look: 'Education' }, { look: 'NASA' }],
  'civic-voter': [(s) => ({ el: s.one('Elections', { Key: 'google:probe' })?.ID, street: '38 Hawley St, Binghamton, NY 13901' })],
  'civic-money': [(s) => ({ who: member(s, 'seat:us-house:NY') })],
  'civic-terms': [{ page: 'https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use' }],
};
export const before = (s) => {
  s.save('Interests', { Name: 'Housing costs', Keywords: 'housing, rent', IsFollowing: 1 }); s.save('Watches', { Name: 'New bills: housing', WatchType: 'Words', Query: 'housing, health care, energy', IsActive: 1 });
  s.save('Elections', { Name: 'The probe election', ElectionType: 'General', ElectionDate: '2028-11-07', JurisdictionLevel: 'National' }, { key: 'google:probe' });
  // The state house and senate districts that the address lookup would find.
  if (place(s)) for (const [t, n] of [['State senate', '52'], ['State house', '123']]) s.save('PlaceDistricts', { SavedPlaceID: place(s), DistrictType: t, DistrictName: n, DistrictKey: `probe:${t}`, Coverage: 'Found' }, { key: `addr:probe:${t}` });
};
