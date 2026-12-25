// Real questions for look-civic.js, for tools/probe.mjs: { 'lookup-id': [{ field: 'value' }] }. before(s) can add rows the checks need. Made-up or public subjects only.
const member = (s, k) => s.all('OfficeHolders').find((h) => s.get('Offices', h.OfficeID)?.Key.startsWith(k))?.ID;
const place = (s) => s.one('SavedPlaces', { Name: 'Binghamton' })?.ID;
export const TRY = {
  // The statehouse of each state is a public address.
  'civic-address': [(s) => ({ place: place(s), street: '38 Hawley St, Binghamton, NY 13901' })],
  'civic-attendance': [(s) => ({ who: member(s, 'seat:us-house:NY') }), (s) => ({ who: member(s, 'seat:us-senate:NY') })],
  'civic-bill': [{ num: 'HR 1461' }, { num: 'S 5' }],
  'civic-sponsored': [(s) => ({ who: member(s, 'seat:us-house:NY') })],
  'civic-rule-find': [{ words: 'housing' }],
  'civic-state-money': [{}],
  'civic-agency': [{ look: 'Education' }, { look: 'NASA' }],
  'civic-voter': [(s) => ({ el: s.one('Elections', { Key: 'google:probe' })?.ID, street: '38 Hawley St, Binghamton, NY 13901' })],
  'civic-money': [(s) => ({ who: member(s, 'seat:us-house:NY') })],
  'civic-terms': [{ page: 'https://www.usa.gov/privacy' }],
};
export const before = (s) => {
  s.save('Interests', { Name: 'Housing costs', Keywords: 'housing, rent', IsFollowing: 1 }); s.save('Watches', { Name: 'New bills: housing', WatchType: 'Words', Query: 'housing, health care, energy', IsActive: 1 });
  s.save('Elections', { Name: 'The probe election', ElectionType: 'General', ElectionDate: '2028-11-07', JurisdictionLevel: 'National' }, { key: 'google:probe' });
};
