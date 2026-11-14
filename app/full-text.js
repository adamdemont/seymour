// Whole articles (6.2; docs/r3-plan.md, step 2): when a feed sends only a summary, the
// article is fetched from its page (straight from the site, or through the relay) and
// extracted with Readability. The page is parsed into an inert document (never attached,
// scripts never run) through the `seymour-inert` policy; what's extracted goes through the
// sanitizer like anything else, then into the library, where it syncs to your other
// devices so they needn't fetch it again. Loaded only when an article is wanted.

import { Readability, isProbablyReaderable } from '@mozilla/readability';
import { cleanForLibrary, wordCount } from '@core/clean.js';
import { feedLinks } from '@core/addresses.js';
import { library } from './library.js';
import { fetchPage } from './checker.js';

/** @type {{ createHTML: (s: string) => any } | null} */ let inert = null;
function inertPolicy() {
  if (inert) return inert;
  const tt = /** @type {any} */ (globalThis).trustedTypes;
  inert = tt?.createPolicy ? tt.createPolicy('seymour-inert', { createHTML: (/** @type {string} */ s) => s }) : { createHTML: (/** @type {string} */ s) => s };
  return /** @type {{ createHTML: (s: string) => any }} */ (inert);
}

/** Makes the page's own addresses whole, against where it came from. (A <base> would do it, but
 * Seymour's policy allows no base address, even in a document that's never shown.) */
function absolutize(/** @type {Document} */ doc, /** @type {string} */ url) {
  const whole = (/** @type {string} */ v) => { try { return new URL(v.trim(), url).href; } catch { return v; } };
  // Scripts and plugins go first: they're never shown, and under the policy their
  // addresses can't be set anyway.
  for (const el of doc.querySelectorAll('script, embed, object, applet')) el.remove();
  for (const el of doc.querySelectorAll('[href], [src], [poster]')) {
    for (const attr of ['href', 'src', 'poster']) {
      const v = el.getAttribute(attr);
      if (v != null && !v.trim().startsWith('#')) el.setAttribute(attr, whole(v));
    }
  }
  for (const el of doc.querySelectorAll('[srcset]')) {
    const parts = (el.getAttribute('srcset') ?? '').split(',').map((p) => p.trim()).filter(Boolean);
    el.setAttribute('srcset', parts.map((p) => { const [u, ...rest] = p.split(/\s+/); return [whole(u), ...rest].join(' '); }).join(', '));
  }
}

const fold = (/** @type {string | null | undefined} */ s) => (s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

/** The article without a first heading that only repeats its title (the reader shows the title already). */
function withoutTitle(/** @type {string} */ html, /** @type {string | null | undefined} */ title) {
  if (!title) return html;
  const doc = new DOMParser().parseFromString(inertPolicy().createHTML(html), 'text/html');
  const first = doc.body.querySelector('h1, h2');
  const before = first ? doc.createRange() : null;
  if (!first || !before) return html;
  before.setStart(doc.body, 0);
  before.setEndBefore(first);
  if (fold(before.toString()) || fold(first.textContent) !== fold(title)) return html;
  first.remove();
  return doc.body.innerHTML;
}

/** The article in a page's HTML, or null when the page has none. */
export function extractArticle(/** @type {string} */ html, /** @type {string} */ url) {
  const doc = new DOMParser().parseFromString(inertPolicy().createHTML(html), 'text/html');
  absolutize(doc, url);
  if (!isProbablyReaderable(doc, { minContentLength: 140 })) return null;
  // The page's own picture for sharing, read before Readability takes the page apart.
  const meta = (/** @type {string} */ sel) => doc.querySelector(sel)?.getAttribute('content')?.trim() || null;
  const image = meta('meta[property="og:image"]') ?? meta('meta[name="twitter:image"]');
  const article = new Readability(doc, { keepClasses: false }).parse();
  if (!article?.content) return null;
  const published = article.publishedTime ? Date.parse(article.publishedTime) : NaN;
  return { html: withoutTitle(article.content, article.title), title: article.title ?? null, byline: article.byline ?? null, excerpt: article.excerpt ?? null,
    siteName: article.siteName ?? null, publishedAt: Number.isNaN(published) ? null : published, image: image && /^https:\/\//.test(image) ? image : null, length: article.length ?? 0 };
}

/**
 * Fetches a page and gives its article, cleaned, or why not.
 * @param {string} url
 * @returns {Promise<{ ok: true, html: string, text: string, words: number, title: string | null, byline: string | null, excerpt: string | null, siteName: string | null,
 *   publishedAt: number | null, image: string | null, feeds: { url: string, title?: string | null }[], finalUrl: string } | { ok: false, reason: string }>}
 */
export async function articleAt(url) {
  const r = await fetchPage({ url });
  if (!r.ok || !r.html) return { ok: false, reason: r.reason ?? r.code ?? 'unreachable' };
  const finalUrl = r.finalUrl ?? url;
  const article = extractArticle(r.html, finalUrl);
  if (!article) return { ok: false, reason: 'no article in the page' };
  const clean = cleanForLibrary(article.html, finalUrl);
  if (!clean.html) return { ok: false, reason: 'nothing left once cleaned' };
  return { ok: true, html: clean.html, text: clean.text, words: wordCount(clean.text), title: article.title, byline: article.byline, excerpt: article.excerpt,
    siteName: article.siteName, publishedAt: article.publishedAt, image: article.image, feeds: feedLinks(r.html, finalUrl), finalUrl };
}

/**
 * Fetches and keeps the whole article for an item. Returns the words it holds, or 0 when
 * the site wouldn't give it (the reader then shows what the feed sent, and Open on the site).
 * @param {{ key: string, url: string | null }} item
 */
export async function fetchFullText(item) {
  if (!item.url) return 0;
  const site = (() => { try { return new URL(item.url).hostname; } catch { return item.url; } })();
  const got = await articleAt(item.url);
  if (!got.ok) {
    await library.logProblem('item.full-text-failed', { site }, { about: site, detail: got.reason });
    return 0;
  }
  await library.change([{ o: 'set', t: 'Items', k: item.key, v: { 'ItemBodies.FullContent': got.html, 'ArticleDetails.WordCount': got.words || null } }]);
  return got.words;
}
