// Hostile Markdown (Quality step 4): what a journal entry or a Lemmy comment could hold to
// get code into the page. markdownToHtml escapes everything first; the sanitizer
// (app/components/ItemText.jsx) cleans what it makes, as it does every feed's HTML.
// This checks the first layer on its own: nothing it makes could run, even unsanitized.

import test from 'node:test';
import assert from 'node:assert/strict';
import { markdownToHtml } from './markdown.js';

const HOSTILE = [
  '<script>__hit(1)</script>',
  '<img src=x onerror="__hit(2)">',
  '[click](javascript:__hit(3))',
  '[click](JaVaScRiPt:__hit(4))',
  '[click]( javascript:__hit(5))',
  '[click](data:text/html;base64,PHNjcmlwdD5fX2hpdCg2KTwvc2NyaXB0Pg==)',
  '[click](vbscript:msgbox(7))',
  '![x](javascript:__hit(8))',
  '[x](https://ok.example "title" onmouseover="__hit(9)")',
  '<a href="javascript:__hit(10)">x</a>',
  '`<script>__hit(11)</script>`',
  '```\n<svg onload=__hit(12)>\n```',
  '> <iframe srcdoc="<script>__hit(13)</script>">',
  '**<style>*{background:url(javascript:__hit(14))}</style>**',
  '[x](https://ok.example/"><script>__hit(15)</script>)',
  '[x](&#106;avascript:__hit(16))',
];

test('hostile Markdown makes nothing that could run: no tags of its own, no script addresses, no handlers', () => {
  for (const md of HOSTILE) {
    const html = markdownToHtml(md);
    assert.doesNotMatch(html, /<(script|img|svg|iframe|style|object|embed)\b/i, `a tag from ${md}: ${html}`);
    assert.doesNotMatch(html, /<[^>]*\son\w+\s*=/i, `a handler from ${md}: ${html}`);
    for (const href of html.matchAll(/\b(?:href|src)="([^"]*)"/gi)) {
      assert.match(href[1], /^(https?:|mailto:|#|\/)/i, `an address from ${md}: ${href[1]}`);
    }
  }
});
