// Pages without feeds (6.10): what changed on a watched page.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paragraphsOf, paragraphsOfHtml, fingerprint, compare, versionOf } from './page-watch.js';

test('paragraphs: trimmed, spaces evened out, the empty and tiny left out', () => {
  assert.deepEqual(paragraphsOf('  Opening   hours\n\nMon to Fri, 9 to 5\n\n\n.\nClosed on holidays  '), ['Opening hours', 'Mon to Fri, 9 to 5', 'Closed on holidays']);
});

test('paragraphs from markup: one a block, words only', () => {
  assert.deepEqual(paragraphsOfHtml('<h2>Opening hours</h2><ul><li>Mon to Fri, <b>9</b> to 5</li><li>Closed &amp; quiet on holidays</li></ul><p>Call us<br>555-0100</p>'),
    ['Opening hours', 'Mon to Fri, 9 to 5', 'Closed & quiet on holidays', 'Call us', '555-0100']);
});

test('the first look keeps the page; the same page again is the same; a new paragraph and one gone are told apart', () => {
  const v1 = paragraphsOf('Opening hours\nMon to Fri, 9 to 5\nClosed on holidays');
  const first = compare(null, v1);
  assert.equal(first.first, true);
  assert.equal(first.prints.length, 3);
  assert.equal(compare(first.prints, v1).same, true);
  const v2 = paragraphsOf('Opening hours\nMon to Sat, 9 to 6\nClosed on holidays\nNew: late nights on Thursdays');
  const c = compare(first.prints, v2);
  assert.equal(c.same, false);
  assert.deepEqual(c.added, ['Mon to Sat, 9 to 6', 'New: late nights on Thursdays']);
  assert.equal(c.gone, 1);
  // The same paragraphs in another order are a change, with nothing new.
  const moved = compare(first.prints, [v1[2], v1[0], v1[1]]);
  assert.equal(moved.same, false);
  assert.deepEqual(moved.added, []);
});

test('fingerprints are short and steady; a version names the whole page', () => {
  assert.equal(fingerprint('Opening hours'), fingerprint('Opening hours'));
  assert.match(fingerprint('x'), /^[0-9a-f]{8}$/);
  assert.notEqual(versionOf(['a', 'b']), versionOf(['b', 'a']));
});
