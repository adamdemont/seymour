// What's new (round 17): the release notes (docs/releases.md) as a help page,
// app/public/help/whats-new.html, newest first, so the app can link to it (Settings, About)
// and say when there's something new. Written by this script and kept in step by its test
// (scripts/whats-new.test.js): run it after adding to the release notes.
// Usage: node scripts/whats-new.mjs

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { frame } from './help-pages.mjs';

const escape = (/** @type {string} */ s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** A line's own formatting: bold, code, and links as their words (they point inside the repository). @param {string} s */
const inline = (s) => escape(s)
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

/** The page, from the release notes' Markdown. @param {string} md */
export function whatsNewPage(md) {
  const parts = md.split(/^## /m).slice(1);
  const releases = [];
  for (const part of parts) {
    const [head, ...rest] = part.split('\n');
    // The rebuild's first two slices changed nothing anyone could see.
    if (/^R[01] /.test(head)) break;
    const m = head.match(/^(.*?)\s*\(([^)]*\d{4})\)\s*$/);
    releases.push({ title: m ? m[1] : head.trim(), when: m ? m[2] : '', body: rest.join('\n').trim() });
  }
  const html = releases.map((r) => {
    const blocks = r.body.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean).map((b) => {
      if (!b.startsWith('- ')) return `<p>${inline(b.replace(/\s*\n\s*/g, ' '))}</p>`;
      const items = b.split(/\n(?=- )/).map((i) => `<li>${inline(i.replace(/^- /, '').replace(/\s*\n\s*/g, ' '))}</li>`);
      return `<ul>\n${items.join('\n')}\n</ul>`;
    });
    return [`<h2>${inline(r.title)}</h2>`, r.when ? `<p class="crumb">${escape(r.when)}</p>` : '', ...blocks].filter(Boolean).join('\n');
  }).join('\n\n');
  const newest = releases[0]?.when.replace(/^.* and /, '') ?? '';
  return frame('whats-new', `<!doctype html>
<html lang="en-US">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>What's new · Seymour</title>
<meta name="description" content="What changed in Seymour, newest first.">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/legal.css">
</head>
<body>
<a class="skip" href="#help">Skip to the page</a>
<header>
  <a class="home" href="/"><img src="/favicon.svg" alt="" width="32" height="32">Seymour</a>
  <nav aria-label="Seymour's help and policies">
    <a href="/help/">Help</a>
    <a href="/privacy">Privacy policy</a>
    <a href="/terms">Terms of use</a>
    <a href="/about">About</a>
  </nav>
</header>
<main id="help">
<p class="crumb"><a href="/help/">Help</a></p>
<h1>What's new</h1>
<p class="updated">Last updated ${escape(newest)}</p>

<p class="short">What changed in Seymour, newest first. Seymour updates itself: when a new version is ready, a line at the top of the screen offers to reload.</p>

${html}
</main>
<footer>
  <p><a href="/">Open Seymour</a> · <a href="/help/">All help pages</a> · <a href="/blog/">Blog</a> · <a href="/help/whats-new">What's new</a> · <a href="/feedback">Send feedback</a></p>
  <p><a href="/about">About Seymour</a> · <a href="/privacy">Privacy policy</a> · <a href="/terms">Terms of use</a></p>
</footer>
</body>
</html>
`);
}

const root = new URL('..', import.meta.url);
export const PAGE = new URL('app/public/help/whats-new.html', root);
export const NOTES = new URL('docs/releases.md', root);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(PAGE, whatsNewPage(readFileSync(NOTES, 'utf8')));
  console.log('app/public/help/whats-new.html written');
}
