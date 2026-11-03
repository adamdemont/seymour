// Whole articles (1.1.2): for feeds that publish only summaries, the article is fetched
// from its page and extracted with Readability. The page is parsed into an inert
// document (never attached, scripts never run) through the `seymour-inert` policy, then
// the extracted HTML goes through the sanitizer like anything else before it's kept.

import { Readability, isProbablyReaderable } from '@mozilla/readability';
import { library } from './library.js';
import { fetchPage } from './checker.js';
import { cleanForLibrary, wordCount } from './clean.js';

/** @type {{ createHTML: (s: string) => any } | null} */ let inert = null;
function inertPolicy() {
  if (inert) return inert;
  const tt = /** @type {any} */ (globalThis).trustedTypes;
  inert = tt?.createPolicy ? tt.createPolicy('seymour-inert', { createHTML: (/** @type {string} */ s) => s }) : { createHTML: (/** @type {string} */ s) => s };
  return /** @type {{ createHTML: (s: string) => any }} */ (inert);
}

/** The article in a page's HTML, or null when the page has none. */
export function extractArticle(/** @type {string} */ html, /** @type {string} */ url) {
  const doc = new DOMParser().parseFromString(inertPolicy().createHTML(html), 'text/html');
  const base = doc.createElement('base');
  base.href = url;
  doc.head.prepend(base);
  if (!isProbablyReaderable(doc, { minContentLength: 140 })) return null;
  const article = new Readability(doc, { keepClasses: false }).parse();
  if (!article?.content) return null;
  return { html: article.content, title: article.title ?? null, byline: article.byline ?? null, length: article.length ?? 0 };
}

/**
 * Fetches and keeps the whole article for an item. Returns the words it holds, or 0.
 * @param {{ key: string, url: string | null, feedSite?: string | null, feedId?: number | null }} item
 */
export async function fetchFullText(item) {
  if (!item.url) return 0;
  const r = await fetchPage({ url: item.url });
  const site = (() => { try { return new URL(item.url).hostname; } catch { return item.url; } })();
  if (!r.ok || !r.html) {
    await library.logProblem('item.full-text-failed', { site }, { about: site, detail: r.reason ?? r.code });
    return 0;
  }
  const article = extractArticle(r.html, r.finalUrl ?? item.url);
  if (!article) {
    await library.logProblem('item.full-text-failed', { site }, { about: site, detail: 'no article in the page' });
    return 0;
  }
  const clean = cleanForLibrary(article.html, item.url);
  const words = wordCount(clean.text);
  await library.change([{ o: 'set', t: 'Items', k: item.key, v: { 'ItemBodies.FullContent': clean.html, WordCount: words || null } }]);
  await library.logClear('site-full-text-ok', { about: site });
  return words;
}

