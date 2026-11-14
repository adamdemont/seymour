// The privacy policy and terms (app/public/privacy.html, terms.html) keep up with the app.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const page = (/** @type {string} */ name) => readFileSync(new URL(`./public/${name}.html`, import.meta.url), 'utf8');

// The check that the policy names every outside service on the Connections screen comes
// back with that screen (Settings, Connections), which lists them again.

test('the pages carry a date, link each other and the contact address, and run no script', () => {
  for (const name of ['privacy', 'terms']) {
    const html = page(name);
    assert.match(html, /<p class="updated">Last updated (January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, 20\d\d<\/p>/, `${name} has its Last updated date`);
    assert.match(html, /href="\/privacy"/);
    assert.match(html, /href="\/terms"/);
    assert.match(html, /dev@seymourfeeds\.com/);
    assert.doesNotMatch(html, /<script/i, `${name} runs no script`);
  }
});
