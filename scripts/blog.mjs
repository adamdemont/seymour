// The blog (Adam, December 10, 2026: "Yes, a simple blog at /blog"): the posts in blog/
// as plain pages in app/public/blog/, a list of them at /blog/, and an RSS feed at
// /blog/feed.xml that Seymour itself can follow. Drafts (draft: true) are never written,
// so they never reach the site. Written by this script and kept in step by its test
// (scripts/blog.test.js): run it after writing or changing a post.
// Usage: node scripts/blog.mjs

import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const POSTS = new URL('../blog/', import.meta.url);
const OUT = new URL('../app/public/blog/', import.meta.url);
const SITE = 'https://seymourfeeds.com';

const escape = (/** @type {string} */ s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** A line's own formatting: bold, code, and links (another site's in a new tab, Adam's standing rule). @param {string} s */
const inline = (s) => escape(s)
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, words, href) => (/^https?:/.test(href)
    ? `<a href="${href}" target="_blank" rel="noopener">${words}</a>`
    : `<a href="${href}">${words}</a>`));

/** Markdown's few parts the posts use: paragraphs, ## and ### headings, - lists. @param {string} md */
export function body(md) {
  return md.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean).map((b) => {
    const h = b.match(/^(#{2,3}) (.*)$/);
    if (h) return `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`;
    if (!b.startsWith('- ')) return `<p>${inline(b.replace(/\s*\n\s*/g, ' '))}</p>`;
    const items = b.split(/\n(?=- )/).map((i) => `<li>${inline(i.replace(/^- /, '').replace(/\s*\n\s*/g, ' '))}</li>`);
    return `<ul>\n${items.join('\n')}\n</ul>`;
  }).join('\n');
}

/**
 * A post's file: its lines at the top and what's below them.
 * @param {string} file @param {string} text
 * @returns {{ slug: string, title: string, description: string, date: string, draft: boolean, md: string }}
 */
export function readPost(file, text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`${file}: the lines at the top, between two --- lines, are missing`);
  /** @type {Record<string, string>} */ const head = {};
  for (const line of m[1].split('\n')) { const kv = line.match(/^([a-z]+):\s*(.*)$/); if (kv) head[kv[1]] = kv[2].trim(); }
  const slug = file.replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/\.md$/, '');
  for (const k of ['title', 'description', 'date']) if (!head[k]) throw new Error(`${file}: ${k}: is missing`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(head.date)) throw new Error(`${file}: date: should look like 2027-01-15`);
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error(`${file}: the name after the date should be lowercase words joined by -`);
  return { slug, title: head.title, description: head.description, date: head.date, draft: head.draft !== 'false', md: m[2].trim() };
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const longDate = (/** @type {string} */ d) => { const [y, mo, da] = d.split('-').map(Number); return `${MONTHS[mo - 1]} ${da}, ${y}`; };

const FOOTER = `<footer>
  <p><a href="/">Open Seymour</a> · <a href="/help/">All help pages</a> · <a href="/blog/">Blog</a> · <a href="/help/whats-new">What's new</a> · <a href="/feedback">Send feedback</a></p>
  <p><a href="/about">About Seymour</a> · <a href="/privacy">Privacy policy</a> · <a href="/terms">Terms of use</a></p>
</footer>`;

/** @param {{ title: string, description: string, main: string, current?: boolean }} p */
const page = ({ title, description, main, current = false }) => `<!doctype html>
<html lang="en-US">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)} · Seymour</title>
<meta name="description" content="${escape(description)}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="alternate" type="application/rss+xml" title="Seymour's blog" href="/blog/feed.xml">
<link rel="stylesheet" href="/legal.css">
</head>
<body>
<a class="skip" href="#blog">Skip to the page</a>
<header>
  <a class="home" href="/"><img src="/favicon.svg" alt="" width="32" height="32">Seymour</a>
  <nav aria-label="Seymour's help and policies">
    <a href="/help/">Help</a>
    <a href="/blog/"${current ? ' aria-current="page"' : ''}>Blog</a>
    <a href="/privacy">Privacy policy</a>
    <a href="/terms">Terms of use</a>
    <a href="/about">About</a>
  </nav>
</header>
<main id="blog">
${main}
</main>
${FOOTER}
</body>
</html>
`;

/** Every file the blog is, by name, from the posts (drafts left out). @param {ReturnType<typeof readPost>[]} all */
export function blogFiles(all) {
  const posts = all.filter((p) => !p.draft).sort((a, b) => (a.date === b.date ? a.slug.localeCompare(b.slug) : a.date < b.date ? 1 : -1));
  /** @type {Record<string, string>} */ const files = {};
  const newest = posts[0]?.date;
  const list = posts.length
    ? `<ul class="posts">\n${posts.map((p) => `<li><a href="/blog/${p.slug}">${escape(p.title)}</a><br><span class="updated">${longDate(p.date)}</span> ${escape(p.description)}</li>`).join('\n')}\n</ul>`
    : '<p>The first posts are on their way.</p>';
  files['index.html'] = page({
    title: 'Blog', current: true,
    description: 'How to get the most from Seymour, where to find feeds for the sites you love, and news.',
    main: `<h1>Blog</h1>
<p class="updated">Last updated ${newest ? longDate(newest) : 'December 10, 2026'}</p>

<p class="short">How to get the most from Seymour, where to find feeds for the sites you love, and news, once or twice a month. Follow it in Seymour: add <a href="/blog/feed.xml">seymourfeeds.com/blog/feed.xml</a>, or paste this page's address in Add.</p>

${list}`,
  });
  for (const p of posts) {
    files[`${p.slug}.html`] = page({
      title: p.title, description: p.description,
      main: `<p class="crumb"><a href="/blog/">Blog</a></p>
<h1>${escape(p.title)}</h1>
<p class="updated">Last updated ${longDate(p.date)}</p>

<p class="short">${escape(p.description)}</p>

${body(p.md)}`,
    });
  }
  const rfc = (/** @type {string} */ d) => new Date(`${d}T12:00:00Z`).toUTCString();
  files['feed.xml'] = `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>Seymour's blog</title>
<link>${SITE}/blog/</link>
<atom:link href="${SITE}/blog/feed.xml" rel="self" type="application/rss+xml"/>
<description>How to get the most from Seymour, where to find feeds, and news.</description>
<language>en-us</language>
${posts.map((p) => `<item>
<title>${escape(p.title)}</title>
<link>${SITE}/blog/${p.slug}</link>
<guid isPermaLink="true">${SITE}/blog/${p.slug}</guid>
<pubDate>${rfc(p.date)}</pubDate>
<description>${escape(body(p.md))}</description>
</item>`).join('\n')}
</channel>
</rss>
`;
  return files;
}

export function allPosts() {
  return readdirSync(POSTS).filter((f) => /^\d{4}-\d{2}-\d{2}-.+\.md$/.test(f)).map((f) => readPost(f, readFileSync(new URL(f, POSTS), 'utf8')));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = blogFiles(allPosts());
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  for (const [name, text] of Object.entries(files)) writeFileSync(new URL(name, OUT), text);
  console.log(`app/public/blog/: ${Object.keys(files).length} files (${Object.keys(files).length - 2} posts)`);
}
