// Letters: every ready-made template filled from the sample family, the packets, and which letters a record offers.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { Store, loadSample } from '../app/core/store.js'; import { fits } from '../app/core/query.js';
import { blanks, fill, plain, stillBlank, startTables, templatesFor, bestStart, opensOn, writeLetter, packetParts, letterTo } from '../app/core/letters.js';

const tables = JSON.parse(readFileSync(new URL('../data/tables.json', import.meta.url))); const dir = new URL('../sample/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(new URL(f, dir))));
// A sample row another file still needs is that file's problem, not a letter's.
const s = new Store(tables); loadSample(s, files, () => {}); const all = s.all('Templates');
const WRONG = [[/[{}]/, 'a brace'], [/\bundefined\b|\bnull\b|\bNaN\b|\[object/, 'a broken value'], [/\d{4}-\d\d-\d\d/, 'a date as stored'], [/\bus-[a-z]{2}\b/, 'a place key'], [/[a-f0-9]{8}-[a-f0-9]{4}-/, 'a record key'], [/,,|,\.|[^.]\.\.(?!\.)/, 'doubled marks'], [/[\u0000-\u0003]/, 'a hidden mark'], [/\b\d{3}-\d\d-\d{4}\b|\b(?:\d[ -]?){13,16}\b/, 'a full number']];
const secrets = s.where('Addresses', (a) => a.IsSecret || s.where('PersonAddresses', (p) => p.AddressID === a.ID && p.IsSecret).length).map((a) => a.Line1 ?? a.StreetAddress).filter(Boolean);
const check = (tpl, table, row) => { const list = blanks(s, tpl, table, row); const text = `${fill(tpl.SubjectText ?? '', list)}\n${fill(tpl.Body ?? '', list)}`; for (const [re, what] of WRONG) assert.ok(!re.test(text), `${tpl.Name} from ${table ?? 'nothing'}: ${what}: ${JSON.stringify(text.slice(Math.max(0, text.search(re) - 40), text.search(re) + 40))}`); for (const x of secrets) assert.ok(!text.includes(x), `${tpl.Name} shows a secret address`); return text; };
const by = (key) => s.one('Templates', { LibraryKey: key }) ?? s.byKey('Templates', key);

test('every template fills from its best record, and from nothing at all', () => {
  assert.ok(all.length >= 111, `${all.length} templates`);
  for (const tpl of all) { const { table, row } = bestStart(s, tpl); if (tpl.TemplateType !== 'Packet') assert.ok((tpl.Body ?? '').trim(), `${tpl.Name} has words`); check(tpl, table, row); check(tpl, null, null); if (startTables(s, tpl).length && tpl.IsArchived !== 1 && !['Homes'].includes(table)) assert.ok(row || !startTables(s, tpl).some((t) => s.all(t).some((r) => opensOn(s, tpl, t, r))) || ['People'].includes(table), `${tpl.Name} opens with a record`); }
});
test('every template fills from every kind of record it can start from', () => { for (const tpl of all) for (const t of startTables(s, tpl)) for (const r of s.all(t).slice(-2)) check(tpl, t, r); });
test('a filled letter leaves only blanks you can answer, and your words win', () => {
  const tpl = by('letter-notice-landlord'); const lease = s.all('Leases')[0]; const list = blanks(s, tpl, 'Leases', lease); for (const b of stillBlank(tpl, list)) assert.ok(b.label, b.key); const open = list.find((b) => b.type === 'Text' || b.type === 'Long text'); const mine = blanks(s, tpl, 'Leases', lease, { [open.key]: 'Words of my own' }).find((b) => b.key === open.key); assert.equal(mine.value, 'Words of my own'); assert.equal(mine.from, null);
  const w = writeLetter(s, 'letter-resignation', 'PersonOrganizations', s.all('PersonOrganizations')[0]); assert.ok(w.text.length > 80); assert.ok(!/[*#]{2}/.test(w.text)); assert.match(w.letter.to, /^x-letters-\d+--PersonOrganizations-\d+$/); assert.equal(writeLetter(s, 'no-such-letter').text, null);
});
test('sections, empty blanks and sums', () => {
  const b = (key, value, more = {}) => ({ key, value, label: key, ...more }); assert.equal(fill('Hi {{Name}}.\n{{#Why}}Because {{Why}}.\n{{/Why}}Bye', [b('Name', 'Ann'), b('Why', '')]), 'Hi Ann.\nBye'); assert.equal(fill('Dear {{Who}},', [b('Who', '', { label: 'Their name' })]), 'Dear [Their name],'); assert.equal(fill('Sign: {{X}}', [b('X', '', { empty: 'Leave a line to write on' })]), 'Sign: ____________________'); assert.equal(plain('# Hello\n**Now** and *then*'), 'Hello\nNow and then');
});
const OFFERS = [['MedicalBills', 'letter-itemized-bill'], ['DebtCollections', 'letter-debt-proof'], ['CreditDisputes', 'letter-credit-error'], ['TaxNotices', 'letter-tax-notice'], ['WarrantyClaims', 'letter-warranty'], ['Leases', 'letter-deposit-back'], ['JuryServices', 'h-tpl-jury'], ['RecallMatches', 'message-recall-fix'], ['PropertyTaxes', 'letter-property-value'], ['TravelDisruptions', 'letter-travel-refund'], ['Pets', 'page-pet-care'], ['Vehicles', 'card-glove-box'], ['BenefitCases', 'letter-benefit-hearing'], ['BelongingLoans', 'text-lent-back'], ['Attendance', 'note-absence'], ['SchoolRecords', 'letter-transcript'], ['VisionPrescriptions', 'letter-eye-prescription'], ['JobOffers', 'script-counteroffer'], ['LegalMatters', 'h-tpl-stop']];
for (const [table, key] of OFFERS) test(`${table} offers ${key}`, () => { const tpl = by(key); assert.ok(tpl, key); assert.ok(s.all(table).slice(0, 8).some((r) => templatesFor(s, table, r).slice(0, 4).some((x) => x.tpl.ID === tpl.ID && x.to === letterTo(tpl, table, r)))); });
test('a record offers only letters that make sense for it', () => {
  for (const r of s.all('Transactions').filter((x) => x.Amount > 0).slice(0, 5)) assert.equal(templatesFor(s, 'Transactions', r).length, 0); for (const p of s.all('People').filter((x) => x.PersonKind === 'Public figure' || x.DeathDate).slice(0, 6)) assert.equal(templatesFor(s, 'People', p).length, 0, s.title('People', p)); assert.ok(!templatesFor(s, 'People', s.me()).some((x) => /Thank|Ask how/.test(x.tpl.Name))); assert.deepEqual(templatesFor(s, 'Colors', { ID: 1 }), []); for (const x of all) if (x.IsArchived) for (const t of startTables(s, x)) for (const r of s.all(t).slice(0, 2)) assert.ok(!templatesFor(s, t, r).some((y) => y.tpl.ID === x.ID));
});
test('packets list their parts, find papers you have, and say what is missing', () => {
  const packs = s.where('Templates', { TemplateType: 'Packet' }); assert.ok(packs.length >= 13); for (const tpl of packs) { const { table, row } = bestStart(s, tpl); const parts = packetParts(s, tpl, table, row); assert.ok(parts.length > 2, tpl.Name); for (const x of parts) { assert.ok(['have', 'partly', 'made', 'missing', 'skip', 'instead'].includes(x.state), `${tpl.Name}: ${x.state}`); assert.ok(x.part.Label, tpl.Name); } }
});
test('only letters that expect an answer wait for one', () => {
  const view = s.all('SavedViews').find((v) => /waiting for an answer/i.test(v.Name)); assert.ok(view); const f = JSON.parse(view.Filters); const l = s.where('SentDocuments', (r) => fits(s, 'SentDocuments', r, f)); assert.ok(l.length > 0); for (const d of l) { assert.ok(d.ReplyDueDate); assert.ok(!/safety plan/i.test(s.title('SentDocuments', d))); }
});

test('a letter never opens on a record it would be untrue about', () => {
  const at = (k) => bestStart(s, s.byKey('Templates', k)); for (const k of ['x-tpl-repair', 'x-tpl-landlord', 'x-tpl-landlord-oh', 'tp-tpl-depositback', 'tp-tpl-movein']) assert.equal(at(k).row, null, `${k}: nobody here rents now`); const words = writeLetter(s, 'x-tpl-repair', null, null); assert.doesNotMatch(words.text, /Peaksville|enclosed Photos/i);
  assert.match(s.title('Allergies', at('f1-tpl-allergy-en').row), /Peanuts/); for (const tpl of all) { const { table, row } = at(tpl.Key); if (row && !['Thank you', 'Dispute', 'Complaint', 'Refund', 'Report', 'Appeal'].includes(tpl.Purpose) && tpl.TemplateType !== 'Packet') assert.doesNotMatch(String(row.Status ?? ''), /^(Fixed|Returned|Granted|Thanked|Canceled)$/, tpl.Name); assert.ok(!table || startTables(s, tpl).includes(table)); }
});
