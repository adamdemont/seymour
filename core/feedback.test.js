// Send feedback's email: the browser in words, and what's filled in.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setCatalog } from './catalog.js';
import en from '../app/catalog/en.js';
import { browserWords, feedbackHref } from './feedback.js';

setCatalog('en-US', en);

test('the browser in a few words', () => {
  assert.equal(browserWords('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0'), 'Edge 142 on Windows');
  assert.equal(browserWords('Mozilla/5.0 (Linux; Android 14; SM-G991U) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36'), 'Samsung Internet 28 on Android');
  assert.equal(browserWords('Mozilla/5.0 (Linux; Android 12; Pixel 3a) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36'), 'Chrome 142 on Android');
  assert.equal(browserWords('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'), 'Safari 18 on iOS');
  assert.equal(browserWords(''), 'Another browser');
});

test('the email starts with questions and ends with the version, the browser and the screen, and nothing else', () => {
  const href = feedbackHref({ screen: '/tasks', ua: 'Mozilla/5.0 (Windows NT 10.0) Chrome/142.0.0.0 Safari/537.36', version: '1.0.0', builtAt: Date.UTC(2026, 10, 20, 21, 55), installed: true });
  assert.match(href, /^mailto:dev@seymourfeeds\.com\?subject=Seymour%20feedback&body=/);
  const body = decodeURIComponent(href.split('&body=')[1]);
  assert.match(body, /^What I did:/);
  assert.match(body, /Seymour 1\.0\.0, built 2026-11-20 21:55 UTC\nChrome 142 on Windows, installed as an app\nScreen: \/tasks\n$/);
});

test('the details shown before a note goes: version, browser, size and screen, and nothing else', async () => {
  const { feedbackDetails, feedbackMailto } = await import('./feedback-note.js');
  const d = feedbackDetails({ screen: '/articles', ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 3a) Chrome/142.0.0.0 Mobile Safari/537.36', version: '1.0.0', builtAt: Date.UTC(2026, 11, 1, 3, 4), installed: true, size: '390 × 844' });
  assert.deepEqual(d, ['Seymour 1.0.0, built 2026-12-01 03:04 UTC', 'Chrome 142 on Android, installed as an app', 'Screen size: 390 × 844', 'Screen: /articles']);
  const body = decodeURIComponent(feedbackMailto('  The list jumped.  ', d).split('&body=')[1]);
  assert.equal(body, `The list jumped.\n\n--\n${d.join('\n')}\n`);
  assert.equal(decodeURIComponent(feedbackMailto('Only words', []).split('&body=')[1]), 'Only words\n');
});
