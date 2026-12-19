import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readGedcom, writeGedcom } from './gedcom.js';

const FILE = `0 HEAD
1 GEDC
2 VERS 5.5.1
0 @I1@ INDI
1 NAME Ada /Sample/
1 BIRT
2 DATE 12 MAR 1931
0 @I2@ INDI
1 NAME Ben /Sample/
0 @I3@ INDI
1 NAME Cara /Sample/
1 BIRT
2 DATE ABT 1960
0 @F1@ FAM
1 HUSB @I2@
1 WIFE @I1@
1 CHIL @I3@
0 TRLR`;

test('a GEDCOM file gives names, birth years, spouses and parents', () => {
  const { people, links } = readGedcom(FILE);
  assert.deepEqual(people.map((p) => [p.id, p.name, p.born]), [['@I1@', 'Ada Sample', '1931'], ['@I2@', 'Ben Sample', ''], ['@I3@', 'Cara Sample', '1960']]);
  assert.deepEqual(links, [
    { person: '@I2@', related: '@I1@', type: 'Spouse' },
    { person: '@I3@', related: '@I2@', type: 'Parent' },
    { person: '@I3@', related: '@I1@', type: 'Parent' },
  ]);
});

test('a family written out reads back the same', () => {
  const people = [{ key: 'person:ada', name: 'Ada Sample' }, { key: 'person:ben', name: 'Ben Sample' }, { key: 'person:cara', name: 'Cara Sample' }, { key: 'person:dev', name: 'Dev' }];
  const text = writeGedcom(people, [
    { person: 'person:ada', related: 'person:ben', type: 'Spouse' },
    { person: 'person:cara', related: 'person:ada', type: 'Parent' },
    { person: 'person:ben', related: 'person:cara', type: 'Child' },
    { person: 'person:dev', related: 'person:ada', type: 'Friend' },
  ]);
  assert.match(text, /^0 HEAD\n/);
  assert.match(text, /1 NAME Ada \/Sample\//);
  assert.match(text, /1 NAME Dev\n/);
  const back = readGedcom(text);
  assert.equal(back.people.length, 4);
  const name = (/** @type {string} */ x) => back.people.find((p) => p.id === x)?.name;
  assert.deepEqual(back.links.map((l) => [name(l.person), l.type, name(l.related)]).sort(), [
    ['Ada Sample', 'Spouse', 'Ben Sample'],
    ['Cara Sample', 'Parent', 'Ada Sample'],
    ['Cara Sample', 'Parent', 'Ben Sample'],
  ]);
});

test('names lose line breaks and @ signs, so a file stays one record a line', () => {
  const text = writeGedcom([{ key: 'k', name: 'Evil\n0 @X@ INDI' }], []);
  assert.equal(text.split('\n').filter((l) => l.startsWith('0 ')).length, 3);
});
