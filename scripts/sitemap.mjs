// The list of public pages for search engines, app/public/sitemap.xml: the home page, the pages about
// Seymour and every help page, each with its own "Last updated" date. Pages marked noindex stay out, and
// so does the new app until it's the home page. Kept in step by scripts/sitemap.test.js.
// Usage: node scripts/sitemap.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PUBLIC = new URL('../app/public/', import.meta.url);
const SITE = 'https://seymourfeeds.com';

export function sitemap() {
  // The blog joins once it has two posts; until then nothing links to it (Adam, January 1, 2027).
  const posts = readdirSync(new URL('blog/', PUBLIC)).filter((f) => f.endsWith('.html') && f !== 'index.html').length;
  const files = ['about', 'credits', 'privacy', 'terms', ...(posts > 1 ? ['blog/index'] : []), ...readdirSync(new URL('help/', PUBLIC)).filter((f) => f.endsWith('.html')).sort().map((f) => `help/${f.slice(0, -5)}`)];
  const rows = files.map((f) => {
    const html = readFileSync(new URL(`${f}.html`, PUBLIC), 'utf8');
    if (/<meta name="robots" content="[^"]*noindex/.test(html)) return '';
    const said = html.match(/Last updated ([A-Z][a-z]+ \d{1,2}, \d{4})/)?.[1];
    const day = said ? new Date(`${said} UTC`).toISOString().slice(0, 10) : '';
    return `<url><loc>${SITE}/${f.replace(/(^|\/)index$/, '$1')}</loc>${day ? `<lastmod>${day}</lastmod>` : ''}</url>`;
  }).filter(Boolean);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url><loc>${SITE}/</loc></url>\n${rows.join('\n')}\n</urlset>\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(new URL('sitemap.xml', PUBLIC), sitemap());
