// The blog (Adam, December 10, 2026: "Yes, a simple blog at /blog"): the posts in blog/
// as plain pages in app/public/blog/, a list of them at /blog/, and an RSS feed at
// /blog/feed.xml that Seymour itself can follow. Drafts (draft: true) are never written,
// so they never reach the site. Written by this script and kept in step by its test
// (scripts/blog.test.js): run it after writing or changing a post.
// Usage: node scripts/blog.mjs

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const POSTS = new URL('../blog/', import.meta.url);
const OUT = new URL('../app/public/blog/', import.meta.url);
const SITE = 'https://seymourfeeds.com';

const escape = (/** @type {string} */ s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** A line's own formatting: bold, code, and links (another site's in a new tab, Adam's standing rule). @param {string} s */
const inline = (s) => escape(s)
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, words, href) => (/^https?:/.test(href)
    ? `<a href="${href}" target="_blank" rel="noopener">${words}</a>`
    : `<a href="${href}">${words}</a>`));

const anchor = (/** @type {string} */ words) => words.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const cells = (/** @type {string} */ line) => line.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
/** A table, read row by row on a phone (legal.css). @param {string[]} lines */
function table(lines) {
  const head = cells(lines[0]);
  const rows = lines.slice(2).map((l) => `<tr>${cells(l).map((c, i) => (c ? `<td${i ? ` data-label="${escape(head[i])}"` : ''}>${inline(c)}</td>` : '<td class="none"></td>')).join('')}</tr>`);
  return `<div class="table"><table>\n<thead><tr>${head.map((h) => `<th scope="col">${inline(h)}</th>`).join('')}</tr></thead>\n<tbody>\n${rows.join('\n')}\n</tbody>\n</table></div>`;
}

/**
 * Markdown's few parts the posts use: paragraphs, ## and ### headings, lists, tables, and a block
 * of the page's own HTML (one that starts with a tag and ends at the next line starting with its end).
 * @param {string} md
 */
export function body(md) {
  /** @type {string[]} */ const blocks = [];
  for (const b of md.split(/\n{2,}/).map((x) => x.trim()).filter(Boolean)) {
    const open = blocks.at(-1); const tag = open?.match(/^<([a-z]+)/)?.[1];
    if (open && tag && !new RegExp(`</${tag}>$`).test(open)) blocks[blocks.length - 1] += `\n${b}`; else blocks.push(b);
  }
  return blocks.map((b) => {
    if (/^<[a-z]/.test(b)) return b;
    const h = b.match(/^(#{2,3}) (.*)$/);
    if (h) return `<h${h[1].length} id="${anchor(h[2])}">${inline(h[2])}</h${h[1].length}>`;
    if (b.startsWith('| ')) return table(b.split('\n'));
    const list = b.startsWith('- ') ? 'ul' : /^1\. /.test(b) ? 'ol' : null;
    if (!list) return `<p>${inline(b.replace(/\s*\n\s*/g, ' '))}</p>`;
    const items = b.split(list === 'ul' ? /\n(?=- )/ : /\n(?=\d+\. )/).map((i) => `<li>${inline(i.replace(/^(?:- |\d+\. )/, '').replace(/\s*\n\s*/g, ' '))}</li>`);
    return `<${list}>\n${items.join('\n')}\n</${list}>`;
  }).join('\n');
}

/** A post as another reader gets it: no tools (they only work on the page), and whole addresses. @param {string} html @param {string} url */
const forFeeds = (html, url) => html
  .replace(/<section class="tool"[\s\S]*?<h2[^>]*>([\s\S]*?)<\/h2>[\s\S]*?<\/section>/g, (_, name) => `<p><a href="${url}"><strong>${name}</strong></a>: this tool works on the post's own page.</p>`)
  .replace(/ (src|href)="\/(?!\/)/g, ` $1="${SITE}/`).replace(/ href="#/g, ` href="${url}#`).replace(/ data-copy="[^"]*"/g, '');

/**
 * A post's file: its lines at the top and what's below them.
 * @param {string} file @param {string} text
 * @returns {{ slug: string, title: string, description: string, date: string, draft: boolean, script: string, related: string, md: string }}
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
  return { slug, title: head.title, description: head.description, date: head.date, draft: head.draft !== 'false', script: head.script ?? '', related: head.related ?? '', md: m[2].trim() };
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const longDate = (/** @type {string} */ d) => { const [y, mo, da] = d.split('-').map(Number); return `${MONTHS[mo - 1]} ${da}, ${y}`; };

const FOOTER = `<footer>
  <p><a href="/">Open Seymour</a> · <a href="/help/">All help pages</a> · <a href="/blog/">Blog</a> · <a href="/help/whats-new">What's new</a> · <a href="/feedback">Send feedback</a></p>
  <p><a href="/about">About Seymour</a> · <a href="/privacy">Privacy policy</a> · <a href="/terms">Terms of use</a></p>
</footer>`;

/** A post's drawing, from blog/heroes, when it has one. @param {string} slug */
const hero = (slug) => { const f = new URL(`heroes/${slug}.html`, POSTS); return existsSync(f) ? readFileSync(f, 'utf8').trim() : ''; };

/** @param {{ title: string, description: string, main: string, path: string, top: string, script?: string, current?: boolean }} p */
const page = ({ title, description, main, path, top, script = '', current = false }) => `<!doctype html>
<html lang="en-US">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)} · Seymour</title>
<meta name="description" content="${escape(description)}">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:image" content="${SITE}/share.jpg">
<link rel="canonical" href="${SITE}${path}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="alternate" type="application/rss+xml" title="Seymour's blog" href="/blog/feed.xml">
<link rel="stylesheet" href="/legal.css">
<link rel="stylesheet" href="/blog-files/blog.css">${script ? `\n<script type="module" src="/blog-files/${script}.js"></script>` : ''}
</head>
<body class="blog">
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
<div class="top">
${top}
</div>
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
  const card = (/** @type {typeof posts[number]} */ p) => `<li>${hero(p.slug)}<div><h2><a href="/blog/${p.slug}">${escape(p.title)}</a></h2><p>${escape(p.description)}</p><p class="updated">${longDate(p.date)}</p></div></li>`;
  const list = posts.length ? `<ul class="posts">\n${posts.map(card).join('\n')}\n</ul>` : '<p>The first posts are on their way.</p>';
  files['index.html'] = page({
    title: 'Blog', current: true, path: '/blog/',
    description: 'How to follow the sites you love, with a small tool in every post.',
    top: `<div><h1>Blog</h1>
<p class="short">How to follow the sites you love, with a small tool in every post.</p>
<p class="updated">Last updated ${newest ? longDate(newest) : 'December 10, 2026'}. <a href="/blog/feed.xml">Follow this blog</a> in any feed reader.</p></div>`,
    main: list,
  });
  for (const p of posts) {
    const html = body(p.md); const parts = [...html.matchAll(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g)]; const next = posts.find((x) => x.slug === p.related);
    files[`${p.slug}.html`] = page({
      title: p.title, description: p.description, script: p.script, path: `/blog/${p.slug}`,
      top: `<div><p class="crumb"><a href="/blog/">Blog</a></p>
<h1>${escape(p.title)}</h1>
<p class="short">${escape(p.description)}</p>
<p class="updated">Last updated ${longDate(p.date)}</p></div>
${hero(p.slug)}`,
      main: `<div class="post">
${parts.length > 2 ? `<nav class="parts" aria-label="On this page"><strong>On this page</strong><ul>\n${parts.map(([, id, words]) => `<li><a href="#${id}">${words}</a></li>`).join('\n')}\n</ul></nav>\n` : ''}<article>
${html}
</article>
</div>${next ? `\n<aside class="after" aria-label="Read next"><p>Read next</p><a href="/blog/${next.slug}">${escape(next.title)}</a></aside>` : ''}`,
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
<description>${escape(forFeeds(body(p.md), `${SITE}/blog/${p.slug}`))}</description>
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
