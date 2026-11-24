import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { whatsNewPage, PAGE, NOTES } from './whats-new.mjs';

test('What\'s new is the release notes as they are now (node scripts/whats-new.mjs)', () => {
  assert.equal(readFileSync(PAGE, 'utf8'), whatsNewPage(readFileSync(NOTES, 'utf8')), 'run node scripts/whats-new.mjs');
});

test('What\'s new turns bold, code, links and lists into the page\'s own', () => {
  const page = whatsNewPage('# Releases\n\nAbout these.\n\n## Pictures (November 23, 2026)\n\n- **Tap a picture** to see it `whole`,\n  with [its notes](x.md).\n- A <b>second</b>.\n\nKnown not to work yet: one thing.\n\n## R1 — data (November 11, 2026)\n\nHidden.\n');
  assert.match(page, /<h2>Pictures<\/h2>\n<p class="crumb">November 23, 2026<\/p>/);
  assert.match(page, /<li><strong>Tap a picture<\/strong> to see it <code>whole<\/code>, with its notes\.<\/li>/);
  assert.match(page, /<li>A &lt;b&gt;second&lt;\/b&gt;\.<\/li>/);
  assert.match(page, /<p>Known not to work yet: one thing\.<\/p>/);
  assert.doesNotMatch(page, /Hidden|About these/);
  assert.match(page, /<p class="updated">Last updated November 23, 2026<\/p>/);
});
