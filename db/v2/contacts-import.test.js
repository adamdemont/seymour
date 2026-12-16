import { test } from 'node:test';
import assert from 'node:assert/strict';
import { importContacts, unimport } from './store-contacts.js';

const words = { birthday: (n) => `${n}’s birthday`, anniversary: (n) => `${n}’s anniversary` };
const cards = [
  { name: 'Sam Rivera', birthday: { year: 1990, md: '11-25' }, anniversary: null },
  { name: 'Ana Ruiz', birthday: { year: null, md: '03-14' }, anniversary: { year: 2012, md: '06-09' } },
  { name: 'Kim Lee', birthday: { year: null, md: '02-29' }, anniversary: null },
];

test('a contacts file adds nobody twice and keeps dates you have', () => {
  const known = [
    { key: 'p1', name: 'sam  rivera', contact: 1, birthday: 1, anniversary: 0 },
    { key: 'p2', name: 'Ana Ruiz', contact: 0, birthday: 0, anniversary: 0 },
  ];
  const r = importContacts(cards, known, { relationship: 'Friend', dates: true, remind: 14, words }, 5);
  assert.equal(r.added, 2, 'Ana becomes a contact, Kim is new; Sam already is one');
  assert.equal(r.dates, 3, 'Ana’s two dates and Kim’s birthday; Sam has a birthday');
  const people = r.changes.filter((c) => c.t === 'People');
  assert.deepEqual(people.map((c) => c.v.Name), ['Kim Lee']);
  const ana = r.changes.find((c) => c.t === 'Contacts' && c.v.PersonID === 'p2');
  assert.equal(ana.k, 'contact:p2');
  assert.equal(ana.v.Relationship, 'Friend');
  const occ = r.changes.filter((c) => c.t === 'Occasions');
  assert.deepEqual(occ.map((c) => [c.v.Name, c.v.OccasionType, c.v.OccasionDate, c.v.MonthDay]), [
    ['Ana Ruiz’s birthday', 'Birthday', null, '03-14'],
    ['Ana Ruiz’s anniversary', 'Anniversary', '2012-06-09', '06-09'],
    ['Kim Lee’s birthday', 'Birthday', null, '02-29'],
  ]);
  const undo = unimport(r.made, 9);
  assert.equal(undo.length, r.made.length);
  assert.ok(undo.every((c) => c.o === 'set' && c.v.TrashedAt === 9));
});

test('without dates, only contacts', () => {
  const r = importContacts(cards, [], { relationship: 'Nonsense', dates: false, remind: 14, words }, 5);
  assert.equal(r.dates, 0);
  assert.ok(r.changes.filter((c) => c.t === 'Contacts').every((c) => c.v.Relationship === 'Other'));
});
