// Pages without feeds (6.10): a page you watch is a source like a blog, read on each check
// as Readability finds its article (or the whole page, cleaned, where there's none). When
// its paragraphs differ from last time (core/page-watch.js), what changed arrives in
// Articles as an item: the new paragraphs first, then the page as it is now. The first
// check keeps the page as it was when you started watching. The fingerprints are kept in
// the source's options, so every device agrees on what's new. A page whose list of links
// is followed instead (part of a page as a feed) is checked by app/page-links.js.

import { t } from '@core/catalog.js';
import { cleanForLibrary } from '@core/clean.js';
import { paragraphsOfHtml, compare, versionOf } from '@core/page-watch.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { fetchPage, noteChecked } from './checker.js';

/**
 * The page's text as Seymour keeps it: its article, or all of it cleaned; with `lists`, the
 * likeliest list of links on it too (app/page-links.js).
 * @param {string} url
 */
export async function readPage(url, { lists = false } = {}) {
  const r = await fetchPage({ url });
  if (!r.ok || !r.html) return { ok: false, code: r.code ?? 'unreachable' };
  const finalUrl = r.finalUrl ?? url;
  const { extractArticle } = await import('./full-text.js');
  const article = extractArticle(r.html, finalUrl);
  const clean = cleanForLibrary(article?.html ?? r.html, finalUrl);
  if (!clean.html) return { ok: false, code: 'empty' };
  // Its title: the article's, else the page's own <title>.
  const own = /<title[^>]*>([^<]{1,200})<\/title>/i.exec(r.html)?.[1]?.replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim() || null;
  const list = lists ? await import('./page-links.js').then((m) => m.listsOfPage(r.html ?? '', finalUrl)[0] ?? null) : null;
  return { ok: true, html: clean.html, title: article?.title || own, finalUrl, list };
}

const esc = (/** @type {string} */ s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * One check of a watched page: an item when it changed (or the first time), the
 * fingerprints kept, and how it went noted.
 * @param {{ key: string, name: string, address: string, errors: number, health: string, checkEvery?: number | null }} s
 * @param {number} every until the next check
 */
export async function checkWatchedPage(s, every, now = Date.now()) {
  const row = /** @type {any} */ (await library.query('source.options', { key: s.key }));
  /** @type {Record<string, any>} */
  let options = {};
  try { options = row?.options ? JSON.parse(row.options) : {}; } catch { /* written again whole */ }
  if (options.links) return import('./page-links.js').then((m) => m.checkPageList(s, every, options, now));
  const page = await readPage(s.address);
  if (!page.ok) return { ok: false, code: page.code, added: 0 };
  const watch = options.watch ?? {};
  const paragraphs = paragraphsOfHtml(page.html ?? '');
  const c = compare(watch.prints, paragraphs);
  if (c.same) { await noteChecked(s.key, {}, now, s, every); return { ok: true, added: 0 }; }
  const lead = c.first ? `<p><strong>${esc(t('frame.watchPage.first'))}</strong></p>`
    : `<p><strong>${esc(c.added.length ? t('frame.watchPage.changed', { n: c.added.length }) : t('frame.watchPage.moved'))}${c.gone ? esc(` ${t('frame.watchPage.gone', { n: c.gone })}`) : ''}</strong></p>`
      + (c.added.length ? `<blockquote>${c.added.slice(0, 30).map((p) => `<p>${esc(p)}</p>`).join('')}</blockquote>` : '') + '<hr>';
  const version = versionOf(c.prints);
  const made = await store.storeFetched({ key: s.key, section: 'Articles' }, {
    externalId: `page:${version}`, title: c.first ? t('frame.watchPage.firstTitle', { name: s.name }) : t('frame.watchPage.changedTitle', { name: s.name }),
    url: page.finalUrl ?? s.address, publishedAt: now, content: lead + page.html,
  }, now);
  // Every version has the page's address; each is its own article, not the same one again (the lists show a page once by its address).
  const v = /** @type {any} */ (made.change).v;
  if (v?.URLKey) v.URLKey = `${v.URLKey}#${version}`;
  if (v) v.StoryHash = null;
  await library.change([made.change, ...store.editSource(s.key, { options: { ...options, watch: { prints: c.prints, version, at: now } } })]);
  await noteChecked(s.key, {}, now, s, every);
  return { ok: true, added: 1 };
}
