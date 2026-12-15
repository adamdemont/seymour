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
