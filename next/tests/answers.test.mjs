// Straight answers and misspellings in the search box, on the sample family.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { Store, loadSample } from '../app/core/store.js'; import { answers, nearWord } from '../app/core/answers.js';
const dir = new URL('../', import.meta.url); const json = (p) => JSON.parse(readFileSync(new URL(p, dir)));
const s = new Store(json('data/tables.json')); loadSample(s, readdirSync(new URL('sample/', dir)).filter((f) => f.endsWith('.json')).map((f) => json(`sample/${f}`)), () => {}); const code = (t) => s.t(t).meta.home;
const ask = (q, more = {}) => answers(s, q, { code, ...more });
test('a phone number, a document and a cost are answered from their records', () => {
  assert.match(ask("Samwise's phone")[0].value, /\d{3}-\d{3}-\d{4}/); assert.match(ask('passport expires')[0].value, /^Expire[sd] /); assert.match(ask('how much did we spend on Jonesy')[0].value, /^\$/);
});
test('a license answers with the one that was asked for', () => { const l = ask('driver license'); assert.ok(l.length); for (const a of l) assert.match(a.label, /driver/i); });
test('Wi-Fi never shows a password', () => { for (const a of ask('wifi password')) assert.match(a.note, /password manager|never keeps/); });
test('nothing is answered from a hidden or locked module', () => { assert.equal(ask('passport expires', { skip: new Set([code('PersonDocuments')]) }).length, 0); });
test('ordinary words get no answer', () => { assert.deepEqual(ask('Alien'), []); assert.deepEqual(ask(''), []); });
test('a misspelled name finds the real one', () => { assert.equal(nearWord(s, 'jonsey'), 'jonesy'); assert.equal(nearWord(s, 'dentst'), 'dentist'); assert.equal(nearWord(s, 'zzzqqq'), null); });
