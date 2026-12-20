import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { subjectsFrom, useSubjects, subjectOf, findSubjects, subjectWords } from './subjects.js';

const data = JSON.parse(readFileSync(new URL('../core/subjects.json', import.meta.url), 'utf8'));

test('subjects: the CIP list, found by name, by code or by words; a name two families share needs its code', () => {
  const list = subjectsFrom(data);
  assert.ok(list.length > 2000);
  useSubjects(list);
  const cs = /** @type {any} */ (subjectOf('computer science'));
  assert.equal(cs.code, '11.0701');
  assert.equal(cs.family, 'Computer and Information Sciences and Support Services');
  assert.equal(subjectWords(cs), 'Computer Science (11.0701)');
  assert.equal(subjectOf('Computer Science (11.0701)')?.code, '11.0701');
  assert.equal(subjectOf('11.0701')?.name, 'Computer Science');
  assert.equal(subjectOf('Underwater basket weaving'), null);
  assert.equal(subjectOf('mathematics')?.code, '27.0101', 'Mathematics, General');
  const twice = list.find((x) => list.filter((y) => y.name === x.name).length > 1);
  if (twice) assert.equal(subjectOf(twice.name), null);
  assert.equal(findSubjects('nursing')[0].name.toLowerCase().startsWith('nursing'), true);
  assert.ok(findSubjects('information technology').some((x) => x.code === '11.0103'));
  assert.deepEqual(findSubjects('11.07').map((x) => x.code).slice(0, 1), ['11.0701']);
  assert.deepEqual(findSubjects('a'), []);
});
