// commons' tables in Seymour (December 15; docs/commons.md): a place's key in the places
// data, a product's prices and a job's statuses as rows. Each syncs.

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDevice } from './testing.js';
import { QUERIES } from './queries.js';
import { addPlace, placeKey, placeRef, removePlace, addProduct, productChecked, removeProduct, addJobApplication, jobStage, removeJobApplication } from './store-more.js';

const rows = (/** @type {any} */ d, /** @type {string} */ name) => { const q = /** @type {any} */ (QUERIES)[name]; return d.db.selectObjects(q.sql, q.bind({})); };
const T = 1_800_000_000_000;

test('a place found in commons keeps its key on every device; an older place gets one later', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const found = addPlace({ name: 'Home', label: 'Fort Myers, Florida, US', lat: 26.62, lon: -81.84, country: 'US', ref: 'locality:gn4155995', now: T });
  const older = addPlace({ name: 'Work', label: 'Tampa, Florida, US', lat: 27.95, lon: -82.46, country: 'US', now: T + 1 });
  assert.equal(older.changes.length, 1);
  b.receive(a.make([...found.changes, ...older.changes]));
  let list = rows(b, 'places.list');
  assert.deepEqual(list.map((p) => [p.name, p.ref, p.hasRefRow]), [['Home', 'locality:gn4155995', 1], ['Work', null, 0]]);
  b.receive(a.make(placeKey(older.key, 'locality:gn4174757')));
  list = rows(b, 'places.list');
  assert.equal(list[1].ref, 'locality:gn4174757');
  b.receive(a.make(removePlace(found.key)));
  assert.deepEqual(rows(b, 'places.list').map((p) => p.name), ['Work']);
  assert.equal(placeRef('postal:US-33901'), 'postal:US-33901');
  assert.equal(placeRef('javascript:alert(1)'), null);
  assert.equal(placeRef(42), null);
});

test('a product\'s prices are rows: one per price kept', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const p = addProduct({ url: 'https://shop.example/k', title: 'Kettle', price: 50, currency: 'usd', now: T });
  b.receive(a.make(p.changes));
  let [r] = rows(b, 'products.list');
  assert.deepEqual(JSON.parse(r.prices), [{ at: T, price: 50 }]);
  const was = () => ({ price: r.price, lowest: r.lowest, lowestAt: r.lowestAt, last: JSON.parse(r.prices).at(-1) ?? null });
  b.receive(a.make(productChecked(p.key, was(), { price: 50, currency: 'USD' }, T + 1000)));
  [r] = rows(b, 'products.list');
  assert.equal(r.priceRows, 1, 'the same price the same day adds no row');
  b.receive(a.make(productChecked(p.key, was(), { price: 40, currency: 'USD' }, T + 2000)));
  [r] = rows(b, 'products.list');
  assert.deepEqual(JSON.parse(r.prices), [{ at: T, price: 50 }, { at: T + 2000, price: 40 }]);
  assert.deepEqual(b.db.selectObject('SELECT CurrencyCode, PriceDate FROM ProductPrices ORDER BY CreatedAt LIMIT 1'), { CurrencyCode: 'USD', PriceDate: '2027-01-15' });

  b.receive(a.make(removeProduct(p.key)));
  assert.equal(b.db.selectValue('SELECT count(*) FROM ProductPrices'), 0, 'a product\'s prices go with it');
});

test('a tracked job\'s stages are rows', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const job = addJobApplication({ title: 'Engineer', company: 'Acme', now: T });
  b.receive(a.make(job.changes));
  let [j] = rows(b, 'jobs.tracked');
  b.receive(a.make(jobStage(job.key, { appliedAt: null }, 'Applied', T + 10)));
  [j] = rows(b, 'jobs.tracked');
  assert.deepEqual(JSON.parse(j.statuses), [{ stage: 'Saved', at: T }, { stage: 'Applied', at: T + 10 }]);

  b.receive(a.make(removeJobApplication(job.key)));
  assert.equal(b.db.selectValue('SELECT count(*) FROM ApplicationStatusHistory'), 0, 'a job\'s stages go with it');
});

test('a template from commons\' TaskTemplates and TaskTemplateItems reads back as the form wants it', async () => {
  const { addTemplate } = await import('./store.js');
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const t = addTemplate({ name: 'Trip to {where}', sections: ['Before'], tasks: [{ title: 'Pack', priority: 2, section: 'Before', dueAt: T + 86_400_000 }, { title: 'Go' }] }, T, T);
  b.receive(a.make(t.changes));
  const [r] = rows(b, 'projects.templates');
  assert.deepEqual(JSON.parse(r.body), { sections: ['Before'], tasks: [{ title: 'Pack', days: 1, priority: 2, section: 'Before' }, { title: 'Go', days: null, priority: 0, section: null }] });
});

test('commons 1.16.0: a record link, a record topic and an interest sync; the same link made on two devices is one row', async () => {
  const { linkRecords, topicFor, addInterest, followInterest, removeInterest } = await import('./store-more.js');
  const { addCategory } = await import('./store.js');
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const cat = addCategory({ name: 'Career', now: T });
  b.receive(a.make(cat.changes));
  const job = addJobApplication({ title: 'Engineer', company: 'Acme', now: T });
  b.receive(a.make(job.changes));
  const fromA = linkRecords({ table: 'JobApplications', key: job.key }, 'At Company', { table: 'Feeds', key: 'acme-feed' }, T);
  const fromB = linkRecords({ table: 'JobApplications', key: job.key }, 'At Company', { table: 'Feeds', key: 'acme-feed' }, T + 1);
  a.receive(b.make(fromB.changes)); b.receive(a.make(fromA.changes));
  for (const d of [a, b]) assert.equal(d.db.selectValue("SELECT count(*) FROM RecordLinks WHERE RelationType = 'At Company'"), 1);
  b.receive(a.make(topicFor({ table: 'JobApplications', key: job.key }, cat.key, T, true).changes));
  assert.equal(b.db.selectValue('SELECT IsPrimary FROM RecordTopics r JOIN Categories c ON c.ID = r.CategoryID'), 1);
  const i = addInterest({ name: 'Rust jobs', keywords: ['rust', 'systems, embedded'], categoryKey: cat.key, now: T });
  b.receive(a.make([...i.changes, ...followInterest(i.key, false)]));
  assert.deepEqual(b.db.selectObject('SELECT Keywords, IsFollowing FROM Interests'), { Keywords: 'rust, systems embedded', IsFollowing: 0 });
  b.receive(a.make(removeInterest(i.key)));
  assert.equal(b.db.selectValue('SELECT count(*) FROM Interests'), 0);
});

test('commons 1.17.0: a document keeps only the last four characters, syncs, renews and goes with its person', async () => {
  const { addDocument, renewDocument, documentStatus, removeDocument } = await import('./store-more.js');
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const pass = addDocument({ category: 'ID', type: 'Passport', name: 'U.S. passport', placeKey: 'country:US', number: '58 123 4821', expires: '2027-06-14', leadDays: 42, renewalUrl: 'https://travel.state.gov/renew', keptAt: 'Fire safe', now: T });
  const bad = addDocument({ category: 'Nonsense', type: 'Fishing License', placeKey: 'state:US-FL', expires: 'June', renewalUrl: 'javascript:alert(1)', now: T });
  b.receive(a.make([...pass.changes, ...bad.changes]));
  assert.deepEqual(b.db.selectObject('SELECT Category, DocumentLastFour, IssuingPlaceKey, ExpirationDate, RenewalLeadDays, Status FROM PersonDocuments WHERE Key = ?', [pass.key]),
    { Category: 'ID', DocumentLastFour: '4821', IssuingPlaceKey: 'country:US', ExpirationDate: '2027-06-14', RenewalLeadDays: 42, Status: 'Active' });
  assert.deepEqual(b.db.selectObject('SELECT Category, ExpirationDate, RenewalURL FROM PersonDocuments WHERE Key = ?', [bad.key]), { Category: 'Record', ExpirationDate: null, RenewalURL: null });
  b.receive(a.make([...documentStatus(pass.key, 'Renewing'), ...renewDocument(pass.key, '2037-06-01')]));
  assert.deepEqual(b.db.selectObject('SELECT ExpirationDate, Status FROM PersonDocuments WHERE Key = ?', [pass.key]), { ExpirationDate: '2037-06-01', Status: 'Active' });
  assert.throws(() => b.db.exec("UPDATE PersonDocuments SET DocumentLastFour = '123456789'"), /CHECK/);
  b.receive(a.make(removeDocument(bad.key, T + 1)));
  assert.equal(b.db.selectValue('SELECT count(*) FROM PersonDocuments WHERE TrashedAt IS NULL'), 1, 'removed goes to the Trash');
});

test('commons 1.18.1: renewal rules are seeded on every device, and a document keeps the rule it was matched to', async () => {
  const { addDocument } = await import('./store-more.js');
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  for (const d of [a, b]) assert.equal(d.db.selectValue('SELECT count(*) FROM DocumentRenewalRules'), 8);
  const id = a.db.selectValue("SELECT ID FROM DocumentRenewalRules WHERE DocumentType = 'Trusted Traveler' AND Variant = 'TSA PreCheck'");
  assert.equal(id, b.db.selectValue("SELECT ID FROM DocumentRenewalRules WHERE DocumentType = 'Trusted Traveler' AND Variant = 'TSA PreCheck'"), 'the same ID everywhere');
  for (const url of a.db.selectValues('SELECT SourceURL FROM DocumentRenewalRules')) assert.match(url, /^https:\/\/[^/]+\.gov\//);
  const doc = addDocument({ category: 'ID', type: 'Trusted Traveler', name: 'TSA PreCheck', placeKey: 'country:US', expires: '2029-03-01', leadDays: 183, ruleId: id, now: T });
  b.receive(a.make(doc.changes));
  assert.deepEqual(b.db.selectObject('SELECT RenewalRuleID, RenewalLeadDays FROM PersonDocuments WHERE Key = ?', [doc.key]), { RenewalRuleID: id, RenewalLeadDays: 183 });
});

test('commons Lists: a list and its items sync, check, reorder, copy unchecked, and go to the Trash together', async () => {
  const { addList, addListItem, checkListItem, orderListItems, copyList, removeList, editList } = await import('./store-more.js');
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const pack = addList({ name: 'Asheville packing', type: 'Checklist', items: ['Warm jacket', 'Gloves'], now: T });
  const wrong = addList({ name: '  ', type: 'Nonsense', now: T });
  b.receive(a.make([...pack.changes, ...wrong.changes]));
  assert.deepEqual(b.db.selectObject('SELECT Name, ListType, Visibility FROM Lists WHERE Key = ?', [wrong.key]), { Name: 'List', ListType: 'Checklist', Visibility: 'Private' });
  const boots = addListItem(pack.key, 'Hiking boots', 2, T + 1);
  const [jacket, gloves] = b.db.selectValues("SELECT i.Key FROM ListItems i JOIN Lists l ON l.ID = i.ListID WHERE l.Key = ? ORDER BY SortOrder", [pack.key]);
  b.receive(a.make([...boots.changes, ...checkListItem(jacket, true), ...orderListItems([boots.key, jacket, gloves]), ...editList(pack.key, { type: 'Ranking' })]));
  assert.deepEqual(b.db.selectValues("SELECT Text || ':' || IsChecked FROM ListItems i JOIN Lists l ON l.ID = i.ListID WHERE l.Key = ? ORDER BY SortOrder", [pack.key]), ['Hiking boots:0', 'Warm jacket:1', 'Gloves:0']);
  assert.equal(b.db.selectValue('SELECT IsOrdered FROM Lists WHERE Key = ?', [pack.key]), 1);
  const copy = copyList({ name: 'x', type: 'Checklist' }, ['Hiking boots', 'Warm jacket', 'Gloves'], 'Boston packing', T + 2);
  b.receive(a.make([...copy.changes, ...removeList(pack.key, T + 3)]));
  assert.equal(b.db.selectValue("SELECT sum(IsChecked) FROM ListItems i JOIN Lists l ON l.ID = i.ListID WHERE l.Key = ?", [copy.key]), 0, 'a copy starts unchecked');
  assert.deepEqual(b.db.selectValues('SELECT Name FROM Lists WHERE TrashedAt IS NULL ORDER BY Name'), ['Boston packing', 'List']);
  assert.equal(b.db.selectValue('SELECT count(*) FROM ListItems'), 6, 'a trashed list keeps its items until the Trash is emptied');
});

test('commons career tables: a job, a skill, an achievement and a certification sync; the same organization or skill named on two devices is one row', async () => {
  const c = await import('./store-career.js');
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const job = c.addJob({ title: 'Support Engineer', org: { name: 'Brightline', exists: false }, type: 'Full-time', start: '2022-03', location: 'Tampa, FL', placeKey: 'locality:gn4174757', about: 'Kept 40 clinics online.' }, T);
  const job2 = c.addJob({ title: 'Help Desk Analyst', org: { name: '  brightline ', exists: true }, start: '2017', end: '2019-05', placeKey: 'locality:gn4174757', arrangement: 'Remote' }, T + 1);
  const skill = c.addSkill({ name: 'SQL', exists: false, level: 'Advanced', years: 4.25, have: false }, T);
  const ach = c.addAchievement({ type: 'Award', name: 'Support hero of the year', date: '2024-12', jobKey: job.key, url: 'javascript:x' }, T);
  const cert = c.addCertification({ name: 'A+', abbreviation: 'A+', issuer: { name: 'CompTIA', exists: false }, certExists: false, status: 'Earned', issued: '2024-03-02', expires: '2027-03-02' }, T);
  b.receive(a.make([...job.changes, ...job2.changes, ...skill.changes, ...ach.changes, ...cert.changes]));
  assert.equal(b.db.selectValue('SELECT count(*) FROM Organizations'), 2, 'Brightline once, CompTIA once');
  assert.deepEqual(b.db.selectObject('SELECT p.JobTitle, o.Name, p.Location, p.PlaceKey, p.StartDate FROM PersonOrganizations p JOIN Organizations o ON o.ID = p.OrganizationID WHERE p.Key = ?', [job.key]),
    { JobTitle: 'Support Engineer', Name: 'Brightline', Location: 'Tampa, FL', PlaceKey: 'locality:gn4174757', StartDate: '2022-03' });
  // commons 1.19.0: remote work keeps no place key and reads "Remote" when no location was typed
  assert.deepEqual(b.db.selectObject('SELECT Location, PlaceKey, WorkArrangement FROM PersonOrganizations WHERE Key = ?', [job2.key]), { Location: 'Remote', PlaceKey: null, WorkArrangement: 'Remote' });
  assert.deepEqual(b.db.selectObject('SELECT Proficiency, YearsOfExperience FROM PersonSkills WHERE Key = ?', [skill.key]), { Proficiency: 'Advanced', YearsOfExperience: 4.3 });
  assert.deepEqual(b.db.selectObject('SELECT a.URL, p.JobTitle FROM Achievements a JOIN PersonOrganizations p ON p.ID = a.PersonOrganizationID WHERE a.Key = ?', [ach.key]), { URL: null, JobTitle: 'Support Engineer' });
  assert.equal(b.db.selectValue('SELECT ExpirationDate FROM PersonCertifications WHERE Key = ?', [cert.key]), '2027-03-02');
  // the same skill added on the other device, before it synced, is the same row
  const again = c.addSkill({ name: 'sql', exists: false, level: 'Expert', have: false }, T + 5);
  a.receive(b.make(again.changes));
  assert.equal(a.db.selectValue('SELECT count(*) FROM Skills'), 1);
  a.receive(a.make(c.trashRow('PersonOrganizations', job2.key, T + 9)));
  assert.equal(a.db.selectValue('SELECT count(*) FROM PersonOrganizations WHERE TrashedAt IS NULL'), 1);
});

test('commons Courses: a course you take syncs with its provider, moves along, and taking it again is a new row of the same course', async () => {
  const c = await import('./store-career.js');
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const k8s = c.addCourse({ name: 'Kubernetes basics', provider: { name: 'Linux Foundation', exists: false }, courseExists: false, url: 'https://training.linuxfoundation.org/x', hours: 6, status: 'In Progress', next: 'Lesson 2: Pods' }, T);
  b.receive(a.make([...k8s.changes, ...c.courseProgress(k8s.key, { percent: 140 })]));
  assert.deepEqual(b.db.selectObject('SELECT Status, ProgressPercent, NextStep FROM PersonCourses WHERE Key = ?', [k8s.key]), { Status: 'In Progress', ProgressPercent: 100, NextStep: 'Lesson 2: Pods' });
  b.receive(a.make(c.courseStatus(k8s.key, 'Completed', '2026-12-15', null)));
  assert.deepEqual(b.db.selectObject('SELECT Status, CompletedDate FROM PersonCourses WHERE Key = ?', [k8s.key]), { Status: 'Completed', CompletedDate: '2026-12-15' });
  const again = c.addCourse({ name: 'kubernetes  basics', provider: { name: 'Linux Foundation', exists: true }, courseExists: true, status: 'Planned' }, T + 1);
  b.receive(a.make(again.changes));
  assert.deepEqual([b.db.selectValue('SELECT count(*) FROM Courses'), b.db.selectValue('SELECT count(*) FROM PersonCourses')], [1, 2]);
});

test('commons Contacts: a contact is one row per person on every device; times in touch sync, and the next one is worked out, not stored', async () => {
  const c = await import('./store-contacts.js');
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const sam = c.addContact({ name: '  Sam   Rivera ', relationship: 'Friend', every: 14 }, T);
  assert.equal(sam.key, `contact:${sam.personKey}`);
  const call = c.logInteraction({ personKey: sam.personKey, type: 'Call', date: '2026-12-01', notes: 'Ask about the new job' }, T + 1);
  b.receive(a.make([...sam.changes, ...call.changes]));
  assert.deepEqual(b.db.selectObject('SELECT p.Name, c.Relationship, c.ReachOutEveryDays FROM Contacts c JOIN People p ON p.ID = c.PersonID'), { Name: 'Sam Rivera', Relationship: 'Friend', ReachOutEveryDays: 14 });
  assert.deepEqual(b.db.selectObject('SELECT InteractionType, InteractionDate, Notes, PersonID FROM Interactions'), { InteractionType: 'Call', InteractionDate: '2026-12-01', Notes: 'Ask about the new job', PersonID: null });
  // an existing person marked as a contact on the other device is the same contact row
  const again = c.addContact({ name: 'Sam Rivera', personKey: sam.personKey, relationship: 'Family', every: null }, T + 2);
  a.receive(b.make(again.changes));
  assert.deepEqual([a.db.selectValue('SELECT count(*) FROM Contacts'), a.db.selectValue('SELECT count(*) FROM People')], [1, 1]);
  assert.equal(c.dueIn('2026-12-01', 14, '2026-12-10'), 5);
  assert.equal(c.dueIn('2026-12-01', 14, '2026-12-20'), -5);
  assert.equal(c.dueIn(null, 30, '2026-12-20'), 0, 'never in touch is due now');
  assert.equal(c.dueIn('2026-12-01', null, '2026-12-20'), null);
  assert.throws(() => c.logInteraction({ personKey: sam.personKey, type: 'Call', date: '12/01/2026' }, T));
  // removing the person takes their contact and times in touch with them
  a.receive(a.make([{ o: 'del', t: 'People', k: sam.personKey }]));
  assert.deepEqual([a.db.selectValue('SELECT count(*) FROM Contacts'), a.db.selectValue('SELECT count(*) FROM Interactions')], [0, 0]);
});

test('commons RecurringTransactions (Bills): a bill syncs signed as money out; Paid moves it on and a price change takes over on its date; undo puts it back', async () => {
  const b = await import('./store-bills.js');
  const [a, d] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const tv = b.addBill({ payee: 'Streamline TV', type: 'Subscription', amount: 15.494, frequency: 'Monthly', due: '2026-12-28', autopay: true, newAmount: 17.99, newAmountDate: '2027-01-01' }, T);
  d.receive(a.make(tv.changes));
  assert.deepEqual(d.db.selectObject('SELECT PayeeName, RecurringType, Amount, Frequency, NextDueDate, IsAutoPay, NewAmount, NewAmountDate FROM RecurringTransactions'),
    { PayeeName: 'Streamline TV', RecurringType: 'Subscription', Amount: -15.49, Frequency: 'Monthly', NextDueDate: '2026-12-28', IsAutoPay: 1, NewAmount: -17.99, NewAmountDate: '2027-01-01' });
  const paid = b.markPaid({ key: tv.key, due: '2026-12-28', frequency: 'Monthly', amount: -15.49, newAmount: -17.99, newAmountDate: '2027-01-01' });
  d.receive(a.make(paid.changes));
  assert.deepEqual(d.db.selectObject('SELECT Amount, NextDueDate, NewAmount FROM RecurringTransactions'), { Amount: -17.99, NextDueDate: '2027-01-28', NewAmount: null });
  d.receive(a.make(paid.undo));
  assert.deepEqual(d.db.selectObject('SELECT Amount, NextDueDate, NewAmount FROM RecurringTransactions'), { Amount: -15.49, NextDueDate: '2026-12-28', NewAmount: -17.99 });
  assert.equal(b.nextDate('2026-01-31', 'Monthly'), '2026-02-28');
  assert.equal(b.nextDate('2026-12-28', 'Biweekly'), '2027-01-11');
  assert.deepEqual(b.costs(-642, 'Semiannually'), { month: 107, year: 1284 });
  assert.throws(() => b.addBill({ payee: 'X', type: 'Bill', amount: -5, frequency: 'Monthly', due: '2026-12-01' }, T), 'no negative amounts typed');
});

test('commons vehicle tables: the same make and model named on two devices is one row; service resets its reminder; mileage, what is due and mpg are worked out', async () => {
  const c = await import('./store-vehicles.js');
  const [a, d] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const crv = c.addVehicle({ year: 2019, make: { name: 'Honda', exists: false }, model: { name: 'CR-V', exists: false, type: 'SUV' }, trim: 'EX', fuel: 'Gasoline', plate: 'abc1234', mileage: 32000, reminders: ['Oil Change'] }, T, '2026-06-01');
  const civic = c.addVehicle({ year: 2015, make: { name: ' honda ', exists: false }, model: { name: 'Civic', exists: false }, mileage: null }, T + 1, '2026-06-01');
  d.receive(a.make([...crv.changes, ...civic.changes]));
  assert.deepEqual([d.db.selectValue('SELECT count(*) FROM VehicleMakes'), d.db.selectValue('SELECT count(*) FROM VehicleModels'), d.db.selectValue('SELECT count(*) FROM Vehicles')], [1, 2, 2]);
  assert.equal(d.db.selectValue('SELECT LicensePlate FROM Vehicles WHERE Key = ?', [crv.key]), 'ABC1234');
  const oil = c.logService({ vehicleKey: crv.key, date: '2026-08-30', odometer: 32900, type: 'Oil Change', cost: 89, reminder: true }, T + 2);
  const f1 = c.logFuel({ vehicleKey: crv.key, at: T + 3, odometer: 33000, gallons: 12, total: 40, full: true }, T + 3);
  const f2 = c.logFuel({ vehicleKey: crv.key, at: T + 4, odometer: 33300, gallons: 10, total: 33.5, full: true }, T + 4);
  d.receive(a.make([...oil.changes, ...f1.changes, ...f2.changes, ...c.logMileage(crv.key, 37600, '2026-12-15', T + 5)]));
  assert.deepEqual(d.db.selectObject('SELECT LastDoneDate, LastDoneOdometer, IntervalMiles, IntervalMonths FROM ServiceReminders'), { LastDoneDate: '2026-08-30', LastDoneOdometer: 32900, IntervalMiles: 5000, IntervalMonths: 6 });
  assert.equal(d.db.selectValue('SELECT PricePerUnit FROM FuelLogs WHERE Key = ?', [f2.key]), 3.35);
  // changing the interval keeps when it was last done
  d.receive(a.make(c.setReminder(crv.key, 'Oil Change', { miles: 7500 }, T + 6, true)));
  assert.deepEqual(d.db.selectObject('SELECT LastDoneOdometer, IntervalMiles, IntervalMonths FROM ServiceReminders'), { LastDoneOdometer: 32900, IntervalMiles: 7500, IntervalMonths: null });
  const due = c.reminderDue({ miles: 5000, months: 6, lastDate: '2026-08-30', lastOdometer: 32900 }, 37600, '2026-12-15');
  assert.deepEqual(due && [due.milesLeft, due.dueMiles, due.dueDate], [300, 37900, '2027-02-28']);
  assert.equal(c.reminderDue({ miles: 5000, months: null, lastDate: null, lastOdometer: null }, 37600, '2026-12-15'), null, 'nothing to count from');
  assert.equal(c.milesPerUnit([{ odometer: 33000, units: 12, full: 1 }, { odometer: 33150, units: 5, full: 0 }, { odometer: 33300, units: 5, full: 1 }]), 30);
  d.receive(a.make(c.trashRow('Vehicles', civic.key, T + 9)));
  assert.equal(d.db.selectValue('SELECT count(*) FROM Vehicles WHERE TrashedAt IS NULL'), 1);
});

test('commons home tables: a home with starter jobs; Done logs it and sets the next date (undo puts it back); an older log never moves a newer date back; a pro is an organization', async () => {
  const h = await import('./store-home.js');
  const [a, d] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const house = h.addHome({ name: 'Home', type: 'House', ownership: 'Own', yearBuilt: 1987, jobs: ['Replace the HVAC filter', 'Clean the gutters'] }, T);
  const hvac = h.addAppliance({ homeKey: house.key, type: 'HVAC', filter: '16x25x1', installed: '2019-05' }, T);
  d.receive(a.make([...house.changes, ...hvac.changes]));
  assert.deepEqual(d.db.selectValues('SELECT Name FROM MaintenanceSchedules ORDER BY Name'), ['Clean the gutters', 'Replace the HVAC filter']);
  const filterJob = d.db.selectObject("SELECT Key, IntervalDays, NextDueDate FROM MaintenanceSchedules WHERE Name LIKE 'Replace%'");
  assert.deepEqual([filterJob.IntervalDays, filterJob.NextDueDate], [90, null]);
  const job = { key: String(filterJob.Key), days: 90, lastDate: null, nextDate: null };
  const done = h.logWork({ homeKey: house.key, description: 'Replace the HVAC filter', date: '2026-12-15', job, applianceKey: hvac.key, pro: { name: 'Cool Air Co', exists: false }, cost: 24.5 }, T + 1);
  d.receive(a.make(done.changes));
  assert.deepEqual(d.db.selectObject('SELECT LastDoneDate, NextDueDate FROM MaintenanceSchedules WHERE Key = ?', [job.key]), { LastDoneDate: '2026-12-15', NextDueDate: '2027-03-15' });
  assert.deepEqual(d.db.selectObject('SELECT l.Cost, o.Name, a.FilterSize FROM MaintenanceLogs l JOIN Organizations o ON o.ID = l.ProviderOrganizationID JOIN Appliances a ON a.ID = l.ApplianceID'), { Cost: 24.5, Name: 'Cool Air Co', FilterSize: '16x25x1' });
  const older = h.logWork({ homeKey: house.key, description: 'Replace the HVAC filter', date: '2026-09-01', job: { ...job, lastDate: '2026-12-15', nextDate: '2027-03-15' } }, T + 2);
  d.receive(a.make(older.changes));
  assert.equal(d.db.selectValue('SELECT NextDueDate FROM MaintenanceSchedules WHERE Key = ?', [job.key]), '2027-03-15');
  d.receive(a.make(done.undo));
  assert.deepEqual(d.db.selectObject('SELECT LastDoneDate, NextDueDate FROM MaintenanceSchedules WHERE Key = ?', [job.key]), { LastDoneDate: null, NextDueDate: null });
  assert.equal(d.db.selectValue('SELECT count(*) FROM MaintenanceLogs WHERE TrashedAt IS NULL'), 1, 'the undone log is in the Trash');
  // commons 1.22.0: a yearly job pinned to June 1 is due then, and done two days late it's due June 1 again, not a year later
  const kit = h.addJob({ homeKey: house.key, name: 'Hurricane kit check', days: 365, month: 6, dueDay: 1 }, T + 3, '2026-12-15');
  d.receive(a.make(kit.changes));
  assert.deepEqual(d.db.selectObject('SELECT DueMonth, DueDay, NextDueDate FROM MaintenanceSchedules WHERE Key = ?', [kit.key]), { DueMonth: 6, DueDay: 1, NextDueDate: '2027-06-01' });
  const late = h.logWork({ homeKey: house.key, description: 'Hurricane kit check', date: '2027-06-03', job: { key: kit.key, days: 365, month: 6, dueDay: 1, lastDate: null, nextDate: '2027-06-01' } }, T + 4);
  d.receive(a.make(late.changes));
  assert.equal(d.db.selectValue('SELECT NextDueDate FROM MaintenanceSchedules WHERE Key = ?', [kit.key]), '2028-06-01');
  assert.equal(h.nextDue('2027-01-10', 365, 2, 30, 0), '2027-02-28', 'past the month end is its last day');
});

test('commons Works (Watchlist): a show added on two devices is one row; watching an episode records where you are, finishing an ended show completes it; a movie keeps its Wikidata dates current', async () => {
  const w = await import('./store-watch.js');
  const [a, d] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const episodes = [
    { id: 11, season: 1, number: 1, name: 'Pilot', airdate: '2024-02-01', runtime: 50 },
    { id: 12, season: 1, number: 2, name: 'Two', airdate: '2024-02-08', runtime: 50 },
    { id: 21, season: 2, number: 1, name: 'Back', airdate: '2026-12-20', runtime: 50 },
  ];
  const show = { id: 44933, name: 'The Quiet Hours', premiered: '2024-02-01', ended: null, status: 'Returning', runtime: 52, imdb: 'tt1234567', site: null, summary: 'Night shift.', episodes };
  const added = w.addShow(show, { status: 'In Progress', last: episodes[0] }, T, '2026-12-15');
  const again = w.addShow(show, { status: 'Want To' }, T + 1, '2026-12-15');
  d.receive(a.make(added.changes));
  d.receive(a.make(again.changes.filter((c) => c.t !== 'PersonWorks')));
  assert.equal(d.db.selectValue("SELECT count(*) FROM Works WHERE WorkType = 'TV Series'"), 1, 'keyed by TVmaze id');
  let row = rows(d, 'watch.list')[0];
  assert.deepEqual([row.name, row.status, row.progressSeason, row.progressNumber, row.started, row.seriesStatus], ['The Quiet Hours', 'In Progress', 1, 1, '2026-12-15', 'Returning']);
  assert.equal(w.nextEpisode(episodes, { season: 1, number: 1 })?.id, 12);
  assert.equal(w.nextEpisode(episodes, { season: 2, number: 1 }), null, 'caught up');
  assert.equal(w.aired(episodes[2], '2026-12-15'), false);
  const watch = { key: row.key, status: row.status, progressKey: row.progressKey, started: row.started, finished: null, times: 0 };
  const two = w.watchedEpisode(watch, show, episodes[1], '2026-12-16', T + 2);
  d.receive(a.make(two.changes));
  row = rows(d, 'watch.list')[0];
  assert.deepEqual([row.progressSeason, row.progressNumber, row.status, two.done], [1, 2, 'In Progress', false]);
  d.receive(a.make(two.undo));
  assert.equal(rows(d, 'watch.list')[0].progressNumber, 1, 'undo puts you back');
  // the show ends; its last episode finishes it
  d.receive(a.make(w.refreshShow({ ...show, status: 'Ended', ended: '2026-12-20' }, { status: 'Returning', last: null })));
  const last = w.watchedEpisode({ ...watch, progressKey: w.episodeKey(12) }, { ...show, status: 'Ended' }, episodes[2], '2026-12-21', T + 3);
  d.receive(a.make(last.changes));
  row = rows(d, 'watch.list')[0];
  assert.deepEqual([row.status, row.finished, row.times, row.ended, last.done], ['Completed', '2026-12-21', 1, '2026-12-20', true]);
  assert.deepEqual(w.refreshShow({ ...show, status: 'Ended', ended: '2026-12-20' }, { status: 'Ended', last: '2026-12-20' }), [], 'nothing changed, nothing written');
  // a movie: the US date shows; Wikidata changes its dates and the shown one follows
  const movie = { id: 'Q20022969', name: 'Arrival', description: '2016 film', releases: [{ date: '2016-11-10', country: 'GB' }, { date: '2016-11-11', country: 'US' }], runtime: 116, imdb: 'tt2543164', site: null, wikipedia: 'Arrival_(film)' };
  const m = w.addMovie(movie, { status: 'Want To', country: 'US' }, T + 4, '2026-12-15');
  d.receive(a.make([...m.changes, ...w.setWhere(w.movieKey('Q20022969'), { name: 'Kanopy', type: 'Library', orgExists: false, exists: false }, T + 4), ...w.rate(m.key, 4)]));
  let film = rows(d, 'watch.list').find((r) => r.type === 'Movie');
  assert.deepEqual([film.released, film.releaseCountry, film.runtime, film.whereName, film.whereType, w.stars(film.rating)], ['2016-11-11', 'US', 116, 'Kanopy', 'Library', 4]);
  const had = { releaseDate: film.released, releases: rows(d, 'watch.releases').map((r) => ({ key: r.key, primary: !!r.isPrimary })) };
  d.receive(a.make(w.refreshMovie({ ...movie, releases: [{ date: '2016-11-10', country: 'GB' }, { date: '2016-11-09', country: 'US' }] }, had, 'US', T + 5)));
  film = rows(d, 'watch.list').find((r) => r.type === 'Movie');
  assert.equal(film.released, '2016-11-09');
  assert.equal(d.db.selectValue('SELECT count(*) FROM WorkReleases WHERE TrashedAt IS NULL'), 2);
  assert.equal(d.db.selectValue('SELECT count(*) FROM WorkReleases WHERE IsPrimary = 1'), 1);
  const seen = w.watchedMovie({ key: m.key, status: 'Want To', progressKey: null, started: null, finished: null, times: 0 }, '2026-12-15');
  d.receive(a.make(seen.changes));
  film = rows(d, 'watch.list').find((r) => r.type === 'Movie');
  assert.deepEqual([film.status, film.finished, film.times], ['Completed', '2026-12-15', 1]);
  d.receive(a.make(w.remove(m.key, T + 6)));
  assert.equal(rows(d, 'watch.list').length, 1, 'removed to the Trash');
});

test('commons Recalls: a vehicle keeps its NHTSA recalls once; a thing gets a CPSC recall only once you say; a brand is one row on every device', async () => {
  const r = await import('./store-recalls.js');
  const c = await import('./store-vehicles.js');
  const [a, d] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const car = c.addVehicle({ year: 2019, make: { name: 'Example', exists: false }, model: { name: 'Wagon', exists: false }, mileage: null }, T, '2026-06-01');
  const heater = r.addBelonging({ name: 'Space heater', brand: { name: 'Hearthwell', exists: false }, model: 'HW-1500C', category: 'Appliance', purchased: '2025-11' }, T + 1);
  const kettle = r.addBelonging({ name: 'Kettle', brand: { name: ' hearthwell ', exists: true }, model: null }, T + 2);
  d.receive(a.make([...car.changes, ...heater.changes, ...kettle.changes]));
  assert.equal(d.db.selectValue('SELECT count(*) FROM Brands'), 1, 'keyed by name');
  assert.equal(d.db.selectValue("SELECT o.Name FROM Brands b JOIN Organizations o ON o.ID = b.OrganizationID"), 'Hearthwell');
  const found = [{ campaign: '21V123000', date: '2021-02-15', component: 'ELECTRICAL', summary: 'A wire may chafe.', consequence: 'A fire may start.', remedy: 'Free cover.', parkOutside: true, url: 'https://www.nhtsa.gov/recalls?nhtsaId=21V123000' }];
  const known = new Set();
  const first = r.vehicleRecalls(car.key, found, known, T + 3);
  assert.equal(first.length, 1);
  assert.equal(r.vehicleRecalls(car.key, found, known, T + 4).length, 0, 'a recall already kept is not added again');
  d.receive(a.make(first));
  let list = rows(d, 'recalls.list');
  assert.deepEqual([list[0].vehicleKey, list[0].status, list[0].source, list[0].issued], [car.key, 'Open', 'NHTSA', '2021-02-15']);
  assert.match(list[0].hazard, /^PARK OUTSIDE/);
  const recall = { id: 9001, number: '27041', date: '2026-12-15', title: 'Hearthwell Recalls Ceramic Space Heaters Due to Fire Hazard', description: 'Models HW-1500C and HW-1500D.', url: 'https://www.cpsc.gov/Recalls/2027/x',
    products: [{ name: 'Hearthwell ceramic space heater', model: 'HW-1500C, HW-1500D', units: 'About 210,000' }], makers: ['Hearthwell Inc.'], hazard: 'Can overheat.', remedy: 'Free repair kit.' };
  assert.equal(r.matchLevel({ name: 'Space heater', brand: 'Hearthwell', model: 'HW-1500C' }, recall), 'model');
  assert.equal(r.matchLevel({ name: 'Bedroom heater', brand: 'Hearthwell', model: null }, recall), 'kind', '"heater" names the kind of thing');
  assert.equal(r.matchLevel({ name: 'Kettle', brand: 'Hearthwell', model: null }, recall), null);
  assert.equal(r.matchLevel({ name: 'Space heater', brand: 'Hearth', model: 'HW-1500C' }, recall), null, 'a brand must be a whole word');
  assert.equal(r.matchLevel({ name: 'Space heater', brand: 'Hearthwell', model: 'HW-1500' }, recall), 'kind', 'a shorter model is not the same model');
  d.receive(a.make([...r.keepProductRecall(heater.key, recall, 'Open', T + 5), ...r.keepProductRecall(kettle.key, recall, 'Not Applicable', T + 5)]));
  list = rows(d, 'recalls.list');
  assert.deepEqual(list.map((x) => [x.source, x.status]), [['CPSC', 'Open'], ['NHTSA', 'Open'], ['CPSC', 'Not Applicable']]);
  assert.equal(rows(d, 'recalls.things').find((x) => x.name === 'Space heater').open, 1);
  d.receive(a.make(r.setRecallStatus(r.recallKey('nhtsa', '21V123000', car.key), 'Repaired', '2026-12-16')));
  assert.equal(d.db.selectValue("SELECT RepairedDate FROM Recalls WHERE Source = 'NHTSA'"), '2026-12-16');
  d.receive(a.make([{ o: 'set', t: 'Belongings', k: heater.key, v: { TrashedAt: T + 6 } }]));
  assert.equal(rows(d, 'recalls.list').filter((x) => x.thingKey === heater.key).length, 0, "a deleted thing's recalls leave the list");
});

test('commons Devices and Websites: device kinds are seeded the same everywhere; a model typed on two devices is one row; a device can move to another model; a domain renews', async () => {
  const { KINDS, kindID, updatesState, lastDay } = await import('./devices.js');
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  for (const d of [a, b]) assert.deepEqual(d.db.selectValues('SELECT Name FROM HardwareCategories ORDER BY ID'), [...KINDS]);
  assert.equal(kindID('Phone'), 3);
  assert.equal(kindID('Toaster'), KINDS.length, 'anything else is Other');
  const model = (/** @type {string} */ k, /** @type {string} */ name, /** @type {string | null} */ end) => ({ o: 'put', t: 'HardwareModels', k, v: { ManufacturerOrganizationID: 'org:acme', HardwareCategoryID: kindID('Phone'), Name: name, EndOfSupportDate: end, CreatedAt: T } });
  const org = { o: 'put', t: 'Organizations', k: 'org:acme', v: { Name: 'Acme', CreatedAt: T } };
  // Each device typed the same phone: one model row, one maker.
  const mine = [org, model('model:acme:fone-5', 'Fone 5', '2027'), { o: 'put', t: 'HardwareItems', k: 'dev1', v: { HardwareModelID: 'model:acme:fone-5', Status: 'In Use', CreatedAt: T } }];
  const theirs = [org, model('model:acme:fone-5', 'Fone 5', null), { o: 'put', t: 'HardwareItems', k: 'dev2', v: { HardwareModelID: 'model:acme:fone-5', Status: 'In Use', CreatedAt: T } }];
  a.receive(b.make(theirs));
  b.receive(a.make(mine));
  for (const d of [a, b]) {
    assert.equal(d.db.selectValue('SELECT count(*) FROM HardwareModels'), 1);
    assert.equal(d.db.selectValue('SELECT count(*) FROM HardwareItems'), 2);
    const [r] = rows(d, 'devices.items');
    assert.deepEqual([r.Maker, r.Model, r.Kind], ['Acme', 'Fone 5', 'Phone']);
  }
  // A mistyped model: the device moves to the right one.
  b.receive(a.make([model('model:acme:fone-6', 'Fone 6', '2029-10'), { o: 'set', t: 'HardwareItems', k: 'dev1', v: { HardwareModelID: 'model:acme:fone-6' } }]));
  assert.equal(rows(b, 'devices.items').find((r) => r.key === 'dev1').Model, 'Fone 6');
  // A release feed linked to it shows its newest release.
  const store = await import('./store.js');
  const { linkRecords } = await import('./store-more.js');
  const feed = await store.followSource({ section: 'Articles', kind: 'Releases', name: 'Fone firmware', address: 'https://fone.example/releases.atom', format: 'Atom', now: T });
  a.make(feed.changes);
  const rel = await store.storeFetched({ key: feed.key, section: 'Articles' }, { externalId: 'r1', title: 'Firmware 1.4.2', publishedAt: T + 5 }, T + 5);
  a.make([rel.change, ...linkRecords({ table: 'HardwareItems', key: 'dev1' }, 'Related', { table: 'Feeds', key: feed.key }, T).changes]);
  assert.deepEqual(rows(a, 'devices.feeds').map((f) => f.name), ['Fone firmware']);
  const linked = rows(a, 'devices.items').find((r) => r.key === 'dev1');
  assert.deepEqual([linked.Updates, linked.Release, linked.ReleaseAt], [feed.key, 'Firmware 1.4.2', T + 5]);
  assert.equal(updatesState('2026', '2027-01-01'), 'ended');
  assert.equal(updatesState('2027-03', '2027-01-01'), 'soon');
  assert.equal(updatesState('2030', '2027-01-01'), 'fine');
  assert.equal(updatesState(null), null, 'an unknown end is never guessed');
  assert.equal(lastDay('2028-02'), '2028-02-29');
  // An account never has a place for a password.
  const cols = a.db.selectValues("SELECT name FROM pragma_table_info('OnlineAccounts')");
  assert.ok(!cols.some((c) => /password$|secret|token/i.test(c)), cols.join());
  b.receive(a.make([{ o: 'put', t: 'OnlineAccounts', k: 'acct1', v: { OrganizationID: 'org:acme', Username: 'pat', MFAEnabled: 1, MFAMethod: 'Passkey', Status: 'Active', CreatedAt: T } }]));
  assert.deepEqual(rows(b, 'devices.accounts').map((r) => [r.OrgName, r.MFAMethod]), [['Acme', 'Passkey']]);
  // A site and its domain; the domain renews a year on.
  b.receive(a.make([
    { o: 'put', t: 'Domains', k: 'domain:example.com', v: { Name: 'example.com', ExpirationDate: '2027-02-09', IsAutoRenew: 0, CreatedAt: T } },
    { o: 'put', t: 'Websites', k: 'w1', v: { Name: 'Example', URL: 'https://example.com', DomainID: 'domain:example.com', Status: 'Live', CreatedAt: T } },
  ]));
  assert.deepEqual(rows(b, 'websites.sites').map((r) => [r.Name, r.DomainName, r.DomainEnds, r.DomainAuto]), [['Example', 'example.com', '2027-02-09', 0]]);
  b.receive(a.make([{ o: 'set', t: 'Domains', k: 'domain:example.com', v: { ExpirationDate: '2028-02-09' } }]));
  assert.deepEqual(rows(b, 'websites.domains').map((r) => [r.Name, r.ExpirationDate, r.Sites]), [['example.com', '2028-02-09', 1]]);
});

test('commons Gifts and Notes: an occasion keeps its month and day; an idea given becomes a gift; a note names what it is about by table and Key', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  b.receive(a.make([
    { o: 'put', t: 'People', k: 'person:sam', v: { Name: 'Sam Rivera', CreatedAt: T } },
    { o: 'put', t: 'Occasions', k: 'oc1', v: { PersonID: 'person:sam', Name: 'Sam’s birthday', OccasionType: 'Birthday', OccasionDate: '1986-03-14', MonthDay: '03-14', RemindDaysBefore: 14, CreatedAt: T } },
    { o: 'put', t: 'GiftIdeas', k: 'idea1', v: { ForPersonID: 'person:sam', Name: 'Wool scarf', EstimatedPrice: 40, Status: 'Idea', CreatedAt: T } },
  ]));
  assert.deepEqual(rows(b, 'gifts.occasions').map((r) => [r.Name, r.PersonName, r.MonthDay, r.Ideas]), [['Sam’s birthday', 'Sam Rivera', '03-14', 1]]);
  assert.throws(() => b.db.exec("UPDATE Occasions SET MonthDay = 'March 14'"), /CHECK/);
  b.receive(a.make([
    { o: 'set', t: 'GiftIdeas', k: 'idea1', v: { Status: 'Given' } },
    { o: 'put', t: 'Gifts', k: 'idea1@given', v: { Direction: 'Given', PersonID: 'person:sam', GiftIdeaID: 'idea1', Description: 'Wool scarf', GiftDate: '2027-03-14', Cost: 40, CreatedAt: T } },
  ]));
  assert.deepEqual(rows(b, 'gifts.given').map((r) => [r.Description, r.PersonName, r.GiftIdeaID, r.Cost]), [['Wool scarf', 'Sam Rivera', 'idea1', 40]]);
  assert.equal(rows(b, 'gifts.occasions')[0].Ideas, 0, 'a given idea is no longer waiting');
  b.receive(a.make([{ o: 'put', t: 'Notes', k: 'n1', v: { Content: 'Likes green.\nSize M.', Format: 'Plain Text', EntityType: 'People', EntityKey: 'person:sam', IsPinned: 1, CreatedAt: T } }]));
  const [n] = rows(b, 'notebook.notes');
  assert.deepEqual([n.AboutName, n.About, n.IsPinned], ['Sam Rivera', 'People|person:sam', 1]);
  assert.ok(rows(b, 'notebook.things').some((x) => x.key === 'People|person:sam' && x.kind === 'person'));
});

test('Dates ahead: every module’s dates in one list, each in its own window, late ones kept only where there’s still something to do', async () => {
  const { datesAhead, windowOf } = await import('../../app/dates-ahead.js');
  const a = await makeDevice(0);
  const today = '2027-03-01';
  const at = (/** @type {string} */ d, h = 15) => Date.parse(`${d}T${String(h).padStart(2, '0')}:00:00`);
  a.make([
    { o: 'put', t: 'PersonDocuments', k: 'doc1', v: { Category: 'ID', DocumentType: 'Passport', Name: 'Passport', ExpirationDate: '2027-07-01', Status: 'Active', CreatedAt: T } },
    { o: 'put', t: 'PersonDocuments', k: 'doc2', v: { Category: 'License or Permit', DocumentType: 'Fishing License', ExpirationDate: '2027-12-01', RenewalLeadDays: 30, CreatedAt: T } },
    { o: 'put', t: 'Pets', k: 'pet1', v: { Name: 'Biscuit', Species: 'Dog', CreatedAt: T } },
    { o: 'put', t: 'Vaccinations', k: 'vac1', v: { PetID: 'pet1', VaccineName: 'Rabies', DateGiven: '2024-02-20', NextDueDate: '2027-02-20', CreatedAt: T } },
    { o: 'put', t: 'Vaccinations', k: 'vac0', v: { PetID: 'pet1', VaccineName: 'Rabies', DateGiven: '2021-02-20', NextDueDate: '2024-02-20', CreatedAt: T } },
    { o: 'put', t: 'Appointments', k: 'ap1', v: { PetID: 'pet1', AppointmentType: 'Checkup', Status: 'Scheduled', ScheduledAt: at('2027-03-04'), CreatedAt: T } },
    { o: 'put', t: 'Appointments', k: 'ap2', v: { AppointmentType: 'Dental Cleaning', Status: 'Scheduled', ScheduledAt: at('2027-03-10', 9), CreatedAt: T } },
    { o: 'put', t: 'Appointments', k: 'ap3', v: { AppointmentType: 'Eye Exam', Status: 'Completed', ScheduledAt: at('2027-03-05'), CreatedAt: T } },
    { o: 'put', t: 'Domains', k: 'domain:example.com', v: { Name: 'example.com', ExpirationDate: '2027-03-20', IsAutoRenew: 0, CreatedAt: T } },
    { o: 'put', t: 'Domains', k: 'domain:auto.example', v: { Name: 'auto.example', ExpirationDate: '2027-03-21', IsAutoRenew: 1, CreatedAt: T } },
    { o: 'put', t: 'Works', k: 'game:1', v: { WorkType: 'Video Game', Name: 'Star Garden', ReleaseDate: '2027-03-15', CreatedAt: T } },
    { o: 'put', t: 'PersonWorks', k: 'game:1>me', v: { WorkID: 'game:1', Status: 'Want To', CreatedAt: T } },
    { o: 'put', t: 'People', k: 'person:sam', v: { Name: 'Sam Rivera', CreatedAt: T } },
    { o: 'put', t: 'Occasions', k: 'oc1', v: { PersonID: 'person:sam', Name: 'Sam’s birthday', OccasionType: 'Birthday', OccasionDate: '1986-03-14', MonthDay: '03-14', RemindDaysBefore: 14, CreatedAt: T } },
    { o: 'put', t: 'Occasions', k: 'oc2', v: { Name: 'Anniversary', OccasionType: 'Anniversary', MonthDay: '02-26', RemindDaysBefore: 14, CreatedAt: T } },
  ]);
  const q = /** @type {any} */ (QUERIES)['home.dates'];
  const got = a.db.selectObjects(q.sql, q.bind(windowOf(today)));
  const list = datesAhead(got, today, at(today, 8));
  assert.deepEqual(list.map((r) => [r.module, r.tab, r.kind, r.name, r.whose, r.date, r.days, r.late]), [
    ['pets', 'vaccines', 'vaccine', 'Rabies', 'Biscuit', '2027-02-20', -9, true],
    ['pets', 'visits', 'visit', 'Checkup', 'Biscuit', '2027-03-04', 3, false],
    ['medical', 'appointments', 'visit', 'Dental Cleaning', null, '2027-03-10', 9, false],
    ['gifts', 'occasions', 'occasion', 'Sam’s birthday', 'Sam Rivera', '2027-03-14', 13, false],
    ['games', 'wishlist', 'release', 'Star Garden', null, '2027-03-15', 14, false],
    ['websites', 'domains', 'domain', 'example.com', null, '2027-03-20', 19, false],
    ['documents', 'ids', 'expires', 'Passport', null, '2027-07-01', 122, false],
  ], 'the fishing license is outside its own 30 days; the anniversary has passed; an auto-renewing domain and a finished visit are left out');
});

test('commons Trips and Flights: a trip counts its bookings, flights, plans and packing; an airport is one row on every device; flights, trips and cancellation deadlines show in Dates ahead; the Trash empties children first', async () => {
  const { datesAhead, windowOf } = await import('../../app/dates-ahead.js');
  const a = await makeDevice(0);
  const today = '2026-12-15';
  const at = (/** @type {string} */ iso) => Date.parse(iso);
  const tpa = { Code: 'TPA', ICAOCode: 'KTPA', Name: 'Tampa International Airport', TimeZone: 'America/New_York', City: 'Tampa', TrashedAt: null, CreatedAt: T };
  a.make([
    { o: 'put', t: 'Trips', k: 'trip1', v: { Name: 'Asheville, NC', Status: 'Booked', StartDate: '2026-12-24', EndDate: '2026-12-27', EstimatedCost: 1150, CreatedAt: T } },
    { o: 'put', t: 'Reservations', k: 'stay1', v: { TripID: 'trip1', ReservationType: 'Lodging', Name: 'River Arts cabin', Status: 'Confirmed', Cost: 294, ConfirmationCode: 'Q7R2',
      StartAt: at('2026-12-24T20:00:00Z'), EndAt: at('2026-12-27T16:00:00Z'), CancellationDeadline: at('2026-12-18T05:00:00Z'), CreatedAt: T } },
    { o: 'put', t: 'Reservations', k: 'fl1', v: { TripID: 'trip1', ReservationType: 'Flight', Name: 'G4 1215 · TPA to AVL', Status: 'Confirmed', Cost: 318, CreatedAt: T } },
    { o: 'put', t: 'Airports', k: 'airport:TPA', v: tpa },
    { o: 'put', t: 'Airports', k: 'airport:AVL', v: { ...tpa, Code: 'AVL', ICAOCode: 'KAVL', Name: 'Asheville Regional Airport', City: 'Asheville' } },
    { o: 'put', t: 'FlightSegments', k: 'leg1', v: { ReservationID: 'fl1', SortOrder: 0, FlightNumber: 'G4 1215', DepartureAirportID: 'airport:TPA', ArrivalAirportID: 'airport:AVL',
      DepartureAt: at('2026-12-24T15:05:00Z'), ArrivalAt: at('2026-12-24T16:32:00Z'), CreatedAt: T } },
    { o: 'put', t: 'ItineraryItems', k: 'plan1', v: { TripID: 'trip1', Name: 'Lanterns show', StartAt: at('2026-12-27T01:00:00Z'), CreatedAt: T } },
    { o: 'put', t: 'PackingItems', k: 'pack1', v: { TripID: 'trip1', Name: 'Gloves', Quantity: 1, IsPacked: 1, CreatedAt: T } },
    { o: 'put', t: 'PackingItems', k: 'pack2', v: { TripID: 'trip1', Name: 'Warm jacket', Quantity: 1, IsPacked: 0, CreatedAt: T } },
  ]);
  // The same airport made on another device is the same row: its put changes nothing.
  a.make([{ o: 'put', t: 'Airports', k: 'airport:TPA', v: tpa }]);
  assert.equal(a.db.selectValue('SELECT count(*) FROM Airports'), 2);
  const run = (/** @type {string} */ name, /** @type {any} */ p = {}) => { const q = /** @type {any} */ (QUERIES)[name]; return a.db.selectObjects(q.sql, q.bind(p)); };
  const [trip] = run('travel.trips');
  assert.deepEqual([trip.Bookings, trip.Flights, trip.Booked, trip.Plans, trip.Packing, trip.Packed], [1, 1, 612, 1, 2, 1]);
  assert.deepEqual(run('travel.bookings').map((r) => r.Name), ['River Arts cabin'], 'flights stay in Flights');
  const [leg] = run('travel.flights');
  assert.deepEqual([leg.DepCode, leg.ArrCode, leg.DepZone, leg.TripID, leg.TripName], ['TPA', 'AVL', 'America/New_York', 'trip1', 'Asheville, NC']);
  assert.deepEqual(run('travel.airports').map((r) => r.name), ['AVL', 'TPA']);
  const dates = datesAhead(run('home.dates', windowOf(today)), today, at('2026-12-15T13:00:00Z'));
  assert.deepEqual(dates.map((r) => [r.module, r.tab, r.kind, r.name]), [
    ['trips', 'bookings', 'cancelBy', 'River Arts cabin'],
    ['trips', 'upcoming', 'trip', 'Asheville, NC'],
    ['flights', 'upcoming', 'flight', 'G4 1215 TPA to AVL'],
  ], 'on the trip’s first day, the trip, then its flight');
  // An ID that runs out before the trip is over.
  a.make([{ o: 'put', t: 'PersonDocuments', k: 'pass', v: { Category: 'ID', DocumentType: 'Passport', ExpirationDate: '2026-12-26', Status: 'Active', CreatedAt: T } }]);
  assert.deepEqual(run('travel.ids', { by: '2026-12-27' }).map((r) => r.type), ['Passport']);
  assert.deepEqual(run('travel.ids', { by: '2026-12-20' }), []);
  // To the Trash and emptied: the leg, then its booking, then the trip, with nothing left behind.
  a.make([
    { o: 'set', t: 'FlightSegments', k: 'leg1', v: { TrashedAt: T } }, { o: 'set', t: 'PackingItems', k: 'pack1', v: { TrashedAt: T } },
    { o: 'set', t: 'Trips', k: 'trip1', v: { TrashedAt: T } },
  ]);
  assert.equal(run('travel.trips').length, 0);
  assert.equal(run('travel.flights').length, 0);
  const kinds = run('frame.trash').map((r) => r.kind).sort();
  assert.ok(kinds.includes('Trips') && kinds.includes('FlightSegments') && kinds.includes('PackingItems'), kinds.join());
  const { emptyTrash } = await import('./trash.js');
  const gone = emptyTrash(a.db, T + 1);
  assert.deepEqual([gone.PackingItems, gone.FlightSegments, gone.Trips], [['pack1'], ['leg1'], ['trip1']]);
  assert.equal(a.db.selectValue('SELECT count(*) FROM PackingItems'), 0, 'a trip’s packing goes with it');
  assert.equal(a.db.selectValue('SELECT count(*) FROM ItineraryItems'), 0, 'and its plans');
  assert.equal(a.db.selectValue('SELECT TripID FROM Reservations WHERE Key = ?', ['stay1']), null, 'a booking stays, on no trip');
});
