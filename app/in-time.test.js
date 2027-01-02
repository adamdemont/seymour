// A search by name never waits for one slow service. Run: node --test app/in-time.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inTime, NAME_WAIT } from './in-time.js';

test('an answer in time is the answer, one that never comes is none, and a failure is still a failure', async () => {
  assert.equal(await inTime(Promise.resolve('found'), 20), 'found');
  assert.equal(await inTime(new Promise(() => {}), 20), null);
  await assert.rejects(inTime(Promise.reject(new Error('down')), 20), /down/);
  assert.ok(NAME_WAIT <= 10_000);
});

test('every outside service a search by name asks has that limit', () => {
  for (const [file, name] of [['forum-finder', 'forumsByName'], ['social-finder', 'accountsNamed']]) {
    const all = readFileSync(new URL(`./${file}.js`, import.meta.url), 'utf8'); const part = all.slice(all.indexOf(`export async function ${name}`)).split(']);')[0];
    const asks = part.match(/json\(/g)?.length ?? 0; assert.ok(asks >= 2, name); assert.equal(part.match(/inTime\(json\(/g)?.length, asks, name);
  }
});
