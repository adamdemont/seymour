// The look every help page shares (January 2, 2027): a green top with the title and a search box, what's on the
// page at the side, and a few words for someone who has never heard of Seymour. You write a help page as before (a
// crumb, h1, date, an opening paragraph, then h2 and h3 with ids); this puts the rest around it, and running it twice
// changes nothing. scripts/help-pages.test.js fails when a page is out of step.
// Usage: node scripts/help-pages.mjs, then node scripts/help-topics.mjs

import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DIR = new URL('../app/public/help/', import.meta.url);
const SEARCH = `<form class="find" action="/help/" role="search">
<label for="q">What are you trying to do?</label>
<div class="ask"><input id="q" name="q" type="search" autocomplete="off" enterkeyhint="search"><button>Search help</button></div>
</form>`;
const NEW = `<aside class="newhere">
<p><strong>New to Seymour?</strong> It's a free app in your browser for what you follow and what you have to remember. There's no account, and your library stays on your devices.</p>
<p><a href="/help/#start-here">The five things to do first</a></p>
</aside>`;

/** What's on the page: its How do I questions, or its parts when it has none. Short pages need no list. @param {string} body */
function parts(body) {
  const heads = [...body.matchAll(/<h([23]) id="([a-z0-9-]+)">([\s\S]*?)<\/h\1>/g)].filter((m) => m[2] !== 'how-do-i');
  const shown = heads.length > 14 ? heads.filter((m) => m[1] === '2') : heads;
  return shown.length < 3 ? '' : `<nav class="parts" aria-label="On this page">\n<strong>On this page</strong>\n<ul>\n${shown.map((m) => `<li><a href="#${m[2]}">${m[3].replace(/<[^>]+>/g, '')}</a></li>`).join('\n')}\n</ul>\n</nav>\n`;
}

/** A help page with its frame around it. The help index has its own top. @param {string} name @param {string} html */
export function frame(name, html) {
  let out = html.replace(/<link rel="stylesheet" href="\/legal\.css">(\n<link rel="stylesheet" href="\/help-files\/help\.css">)?(\n<script type="module" src="\/help-files\/help\.js"><\/script>)?/, '<link rel="stylesheet" href="/legal.css">\n<link rel="stylesheet" href="/help-files/help.css">\n<script type="module" src="/help-files/help.js"></script>')
    .replace(/<body[^>]*>/, '<body class="guide">')
    .replace(/(<a href="\/help\/"[^>]*>Help<\/a>)\n(?: {4}<a href="\/blog\/">Blog<\/a>\n)?( {4}<a href="\/privacy">)/, '$1\n    <a href="/blog/">Blog</a>\n$2');
  if (name === 'index') return out;
  const from = out.indexOf('<main id="help">') + 16; const to = out.indexOf('</main>'); const foot = out.indexOf('<footer>');
  const inside = out.slice(from, to).replace(/<form class="find"[\s\S]*?<\/form>\n/, '').replace(/<nav class="parts"[\s\S]*?<\/nav>\n/, '').replace(/<\/?div class="(top|words|read)">\n|<\/div><!-- (top|words|read) -->\n/g, '');
  const m = /^\s*(<p class="crumb">[\s\S]*?<\/p>)\s*(<h1>[\s\S]*?<\/h1>)\s*(?:(<p class="short">[\s\S]*?<\/p>)\s*)?(<p class="updated">[\s\S]*?<\/p>)\s*([\s\S]*?)\s*$/.exec(inside);
  if (!m) throw new Error(`${name}: a help page starts with its crumb, h1 and date`);
  const [, crumb, h1, , date] = m; let short = m[3]; let body = m[5];
  if (!short) { const p = /^(<p(?: class="short")?>[\s\S]*?<\/p>)\s*/.exec(body); if (p) { short = p[1].replace(/^<p>/, '<p class="short">'); body = body.slice(p[0].length); } }
  const top = `<div class="top">\n<div class="words">\n${[crumb, h1, short, date].filter(Boolean).join('\n')}\n</div><!-- words -->\n${SEARCH}\n</div><!-- top -->\n`;
  out = `${out.slice(0, from)}\n${top}<div class="read">\n${parts(body)}<div class="words">\n${body}\n</div><!-- words -->\n</div><!-- read -->\n</main>\n${NEW}\n${out.slice(foot)}`;
  return out;
}

export const names = () => readdirSync(DIR).filter((f) => f.endsWith('.html')).map((f) => f.replace(/\.html$/, ''));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let n = 0;
  for (const name of names()) { const f = new URL(`${name}.html`, DIR); const was = readFileSync(f, 'utf8'); const now = frame(name, was); if (now !== was) { writeFileSync(f, now); n++; } }
  console.log(`${n} help pages changed`);
}
