import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TABLES, cleanValue, cleanRow, addRecord, editRecord, trashRecord, nextYearly, daysBetween, addDays } from './records.js';
import { SPEC } from './sync-spec.js';

const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

test('every records table and field is a real table and column, synced, with Key and TrashedAt', () => {
  for (const [table, spec] of Object.entries(TABLES)) {
    const m = new RegExp(`CREATE TABLE IF NOT EXISTS ${table} \\(([\\s\\S]*?)\\n\\) STRICT;`).exec(schema);
    assert.ok(m, `${table} is in schema.sql`);
    const body = m[1];
    for (const col of ['Key', 'TrashedAt', ...Object.keys(spec.fields)]) assert.match(body, new RegExp(`\\n  ${col} `), `${table}.${col}`);
    assert.ok(SPEC[table], `${table} syncs`);
    const synced = new Set([...(SPEC[table].fixed ?? []), ...Object.values(SPEC[table].groups ?? {}).flat()]);
    for (const col of Object.keys(spec.fields)) assert.ok(synced.has(col), `${table}.${col} syncs`);
    assert.ok(spec.fields[spec.name], `${table}'s name column is a field`);
    for (const [col, f] of Object.entries(spec.fields)) {
      if (f.type === 'choice') for (const o of f.options ?? []) assert.ok(body.includes(`'${o.replace(/'/g, "''")}'`), `${table}.${col} allows ${o}`);
      if (f.type === 'ref') assert.ok(SPEC[table].refs?.[col] === f.ref, `${table}.${col} is a ref to ${f.ref} in sync`);
    }
  }
});

test('values are checked by kind, and what doesn’t pass is never guessed', () => {
  assert.deepEqual(cleanValue({ type: 'text', max: 5 }, '  hello   world '), { ok: true, value: 'hello' });
  assert.deepEqual(cleanValue({ type: 'text', max: 50, last4: true }, '4111 1111 1111 1234'), { ok: true, value: '1234' });
  assert.deepEqual(cleanValue({ type: 'choice', options: ['Dog', 'Cat'] }, 'Dog'), { ok: true, value: 'Dog' });
  assert.deepEqual(cleanValue({ type: 'choice', options: ['Dog', 'Cat'] }, 'dog'), { ok: false, value: null });
  assert.deepEqual(cleanValue({ type: 'date' }, '2026-02-30'.replace('30', '28')), { ok: true, value: '2026-02-28' });
  assert.deepEqual(cleanValue({ type: 'date' }, '2026-13-01'), { ok: false, value: null });
  for (const d of ['2020', '2020-05', '2020-05-09']) assert.equal(cleanValue({ type: 'partial' }, d).value, d);
  assert.equal(cleanValue({ type: 'partial' }, '05/09/2020').ok, false);
  assert.equal(cleanValue({ type: 'whole', min: 1, max: 20 }, '3').value, 3);
  assert.equal(cleanValue({ type: 'whole', min: 1, max: 20 }, '2.5').ok, false);
  assert.equal(cleanValue({ type: 'whole', min: 1, max: 20 }, '21').ok, false);
  assert.equal(cleanValue({ type: 'money', min: 0, max: 1e8 }, '$1,204.555').value, 1204.56);
  assert.equal(cleanValue({ type: 'url' }, 'http://example.com').ok, false, 'https only');
  assert.equal(cleanValue({ type: 'url' }, 'https://example.com/a').value, 'https://example.com/a');
  assert.equal(cleanValue({ type: 'check' }, true).value, 1);
  assert.equal(cleanValue({ type: 'check' }, null).value, 0);
  assert.equal(cleanValue({ type: 'datetime' }, Date.UTC(2026, 0, 2)).value, Date.UTC(2026, 0, 2));
  assert.equal(typeof cleanValue({ type: 'datetime' }, '2026-01-02T09:30').value, 'number');
  assert.equal(cleanValue({ type: 'datetime' }, 'tomorrow').ok, false);
  assert.deepEqual(cleanValue({ type: 'text' }, '   '), { ok: true, value: null }, 'empty is empty');
});

test('a row: required fields, unknown columns dropped, partial edits', () => {
  assert.deepEqual(cleanRow('Pets', { Name: 'Biscuit', Species: 'Dog', Password: 'x' }).bad, []);
  assert.equal('Password' in cleanRow('Pets', { Name: 'Biscuit', Species: 'Dog', Password: 'x' }).v, false);
  assert.deepEqual(cleanRow('Pets', { Name: '', Species: 'Wolf' }).bad.sort(), ['Name', 'Species']);
  const added = addRecord('Pets', { Name: 'Biscuit', Species: 'Dog', Breed: '' }, 5);
  assert.deepEqual(added.bad, []);
  assert.equal(added.changes[0].o, 'put');
  assert.deepEqual(added.changes[0].v, { Name: 'Biscuit', Species: 'Dog', IsSpayedNeutered: 0, CreatedAt: 5 });
  assert.deepEqual(addRecord('Pets', { Name: 'Biscuit' }, 5).changes, [], 'nothing written when a field fails');
  assert.deepEqual(editRecord('Pets', 'k', { Breed: 'Beagle' }).changes, [{ o: 'set', t: 'Pets', k: 'k', v: { Breed: 'Beagle' } }]);
  assert.deepEqual(editRecord('Pets', 'k', { Species: 'Wolf' }).bad, ['Species']);
  assert.deepEqual(trashRecord('Pets', ['a', 'b'], 9), [{ o: 'set', t: 'Pets', k: 'a', v: { TrashedAt: 9 } }, { o: 'set', t: 'Pets', k: 'b', v: { TrashedAt: 9 } }]);
  assert.throws(() => cleanRow('Passwords', {}));
});

test('dates: yearly days, days between, days on', () => {
  assert.equal(nextYearly('12-25', '2026-12-16'), '2026-12-25');
  assert.equal(nextYearly('03-01', '2026-12-16'), '2027-03-01');
  assert.equal(nextYearly('02-29', '2027-01-01'), '2027-02-28');
  assert.equal(daysBetween('2026-12-16', '2027-01-15'), 30);
  assert.equal(addDays('2026-12-16', 365), '2027-12-16');
});
