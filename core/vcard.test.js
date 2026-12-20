import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readVcards, dayOf, isVcard } from './vcard.js';

// Synthetic people only.
const FILE = [
  'BEGIN:VCARD', 'VERSION:3.0', 'N:Rivera;Sam;;;', 'FN:Sam Rivera', 'TEL;TYPE=CELL:+1 555 0100', 'BDAY:1990-11-25', 'END:VCARD',
  'BEGIN:VCARD', 'VERSION:4.0', 'FN:Ana', '  Ruiz', 'BDAY:--0314', 'ANNIVERSARY:20120609', 'EMAIL:ana@example.com', 'END:VCARD',
  'BEGIN:VCARD', 'VERSION:3.0', 'N:Lee;Kim;;Dr.;', 'BDAY;X-APPLE-OMIT-YEAR=1604:1604-02-29', 'item1.X-ABDATE:2015-05-02', 'item1.X-ABLabel:_$!<Anniversary>!$_', 'END:VCARD',
  'BEGIN:VCARD', 'VERSION:2.1', 'FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Jos=C3=A9 P=', '=C3=A9rez', 'END:VCARD',
  'BEGIN:VCARD', 'VERSION:3.0', 'TEL:555', 'END:VCARD',
  'BEGIN:VCARD', 'VERSION:3.0', 'FN:sam rivera', 'BDAY:2001-13-40', 'END:VCARD',
].join('\r\n');

test('a contacts file gives names, birthdays and anniversaries, and nothing else', () => {
  const { cards, skipped } = readVcards(FILE);
  assert.equal(skipped, 1);
  assert.deepEqual(cards.map((c) => c.name), ['Sam Rivera', 'Ana Ruiz', 'Dr. Kim Lee', 'José Pérez']);
  assert.deepEqual(cards[0].birthday, { year: 1990, md: '11-25' });
  assert.deepEqual(cards[1].birthday, { year: null, md: '03-14' });
  assert.deepEqual(cards[1].anniversary, { year: 2012, md: '06-09' });
  assert.deepEqual(cards[2].birthday, { year: null, md: '02-29' }, 'Apple’s 1604 means no year');
  assert.deepEqual(cards[2].anniversary, { year: 2015, md: '05-02' });
  assert.equal(cards[3].birthday, null);
  assert.ok(!JSON.stringify(cards).includes('555') && !JSON.stringify(cards).includes('example.com'));
});

test('dates in every vCard form, and impossible ones refused', () => {
  assert.deepEqual(dayOf('1985-09-09'), { year: 1985, md: '09-09' });
  assert.deepEqual(dayOf('19850909'), { year: 1985, md: '09-09' });
  assert.deepEqual(dayOf('--09-09'), { year: null, md: '09-09' });
  assert.deepEqual(dayOf('1985-09-09T00:00:00Z'), { year: 1985, md: '09-09' });
  assert.equal(dayOf('1985-02-30'), null);
  assert.equal(dayOf('2023-02-29'), null);
  assert.equal(dayOf('September 9'), null);
  assert.ok(isVcard('﻿BEGIN:VCARD\r\n'));
  assert.ok(!isVcard('Name,Birthday\n'));
});
