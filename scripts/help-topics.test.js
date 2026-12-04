// Help search's topics (scripts/help-topics.mjs) are in step with the help pages, and every
// heading on a help page can be linked to.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { topicsJson, topicsOf } from './help-topics.mjs';

const DIR = new URL('../app/public/help/', import.meta.url);

test('app/public/help/topics.json is up to date (run node scripts/help-topics.mjs)', () => {
  assert.equal(readFileSync(new URL('topics.json', DIR), 'utf8'), topicsJson());
});

test('every heading on a help page has an id, so help search can open it there', () => {
  for (const f of readdirSync(DIR).filter((n) => n.endsWith('.html') && n !== 'whats-new.html')) {
    const html = readFileSync(new URL(f, DIR), 'utf8');
    assert.deepEqual([...html.matchAll(/<h[23](?![^>]*\sid=)[^>]*>[^<]*/g)].map((m) => m[0]), [], `${f}: headings without an id`);
  }
});

test('a page gives its own topic, then one for each heading, with the words under it', () => {
  const t = topicsOf('demo', '<meta name="description" content="About it"><main><h1>Demo</h1><h2 id="one">One &amp; two</h2><p>First <b>words</b>.</p><h3 id="two">Two</h3><p>More.</p></main>');
  assert.deepEqual(t, [{ p: 'demo', h: '', t: 'Demo', w: 'About it' }, { p: 'demo', h: 'one', t: 'Demo: One & two', w: 'First words.' }, { p: 'demo', h: 'two', t: 'Demo: Two', w: 'More.' }]);
});
