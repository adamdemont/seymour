// Every help page has the shared frame (scripts/help-pages.mjs), and the search on /help/ answers everyday questions.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { frame, names } from './help-pages.mjs';
import { find, index } from '../app/public/help-files/find.js';

const page = (/** @type {string} */ n) => readFileSync(new URL(`../app/public/help/${n}.html`, import.meta.url), 'utf8');

test('every help page is in step with its frame (run node scripts/help-pages.mjs)', () => {
  for (const n of names()) assert.equal(page(n), frame(n, page(n)), n);
});

test('every help page has the search box, the way back and, past the first, words for a newcomer', () => {
  for (const n of names()) {
    assert.match(page(n), /<input id="q" name="q" type="search"/, n);
    if (n !== 'index') assert.match(page(n), /New to Seymour\?/, n);
  }
});

test('the five first things each have a picture that is there', () => {
  const pics = [...page('index').matchAll(/<img src="(\/help-files\/[^"]+)"[^>]* alt="([^"]{10,})"/g)];
  assert.equal(pics.length, 5);
  for (const [, src] of pics) assert.ok(existsSync(new URL(`../app/public${src}`, import.meta.url)), src);
});

const rows = index(JSON.parse(readFileSync(new URL('../app/public/help/topics.json', import.meta.url), 'utf8')));
const ASKED = {
  'follow a site': 'following#follow-a-site', 'move to a new phone': 'sync#add-my-phone-or-another-computer', 'back up my library': 'sync#make-a-backup-or-restore-one', 'add a bill': 'bills#add',
  'how do I turn off sections': 'getting-around#modules', 'is it free?': 'questions#what-does-seymour-cost', 'bigger text': 'accessibility#make-things-bigger', 'make the text bigger': 'accessibility#make-things-bigger',
  'my feed stopped working': 'following#fix', 'get something back I deleted': 'following#get-something-back-from-the-trash', 'keyboard shortcuts': 'getting-around#use-the-keyboard', 'podcast speed': 'podcasts#', 'dark mode': 'accessibility#make-things-easier-to-see',
};
test('everyday questions find their answer first', () => {
  for (const [q, want] of Object.entries(ASKED)) assert.ok(find(rows, q)[0]?.href.startsWith(`/help/${want}`), `${q}: ${find(rows, q).map((x) => x.href).join(', ')}`);
});
test('words that mean nothing find nothing, and the same heading is not shown twice', () => {
  for (const q of ['', 'how do I', 'asdfgh', '<b>']) assert.deepEqual(find(rows, q), [], q);
  const heads = find(rows, 'my feed stopped working').map((x) => x.head); assert.equal(new Set(heads).size, heads.length);
});
