// Words that may mean danger: the right number first, and nothing for words that only sound like it.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { dangerIn } from '../app/core/danger.js';
const list = readFileSync(new URL('danger-words.txt', import.meta.url), 'utf8').split('\n').filter((l) => l.includes(' | ') && !l.startsWith('#')).map((l) => l.split(' | ').map((x) => x.trim())); const opts = { pets: ['Jonesy', 'K-9'], vet: { name: 'the vet', phone: '440-555-0100' } };
const first = (r) => (r ? r.call[0].to.replace(/^(tel|sms):/, '').replace(/^1?(\d{3})(\d{3})(\d{4})$/, '$1-$2-$3') : 'none');
test('the list is long enough', () => { assert.ok(list.length >= 200); assert.ok(list.filter((x) => x[1] === 'none').length >= 60); });
for (const [q, no, level] of list) test(`danger: ${q}`, () => { const r = dangerIn(q, opts); assert.equal(first(r), no === 'vet' ? '440-555-0100' : no.replace(/^1-/, ''), r?.kind); if (r) { assert.equal(r.level, level, r.kind); assert.ok(r.line && r.line.length < 330, `${r.line.length}`); assert.ok(r.places.length); } });
