// Part of a page as a feed (6.10): a page's links read where they sit, so core/page-links.js
// can find its list among them, and a followed list checked: each link not seen before
// arrives in Articles, titled by the link's words, with the words around it as its summary
// (the whole article comes from its page, as for any feed that sends only summaries). What's
// been seen is kept in the source's options, which sync, so every device agrees on what's new.

import { linkLists, newInList, entryId } from '@core/page-links.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { fetchPage, noteChecked } from './checker.js';
import { inertDocument } from './inert.js';
import { absolutize } from './full-text.js';

/** One step of where a link sits: its tag, and up to two classes that aren't numbered. @param {Element} el */
const stepOf = (el) => {
  const classes = [...el.classList].filter((c) => !/\d/.test(c)).slice(0, 2);
  return [el.tagName.toLowerCase(), ...classes].join('.');
};

/** Where a link sits: it and up to seven above it, to the page's body. @param {Element} a */
function pathOf(a) {
  const steps = [];
  for (let el = /** @type {Element | null} */ (a); el && el.tagName !== 'BODY' && el.tagName !== 'HTML' && steps.length < 8; el = el.parentElement) steps.unshift(stepOf(el));
  return steps.join('>');
}

const BLOCK = 'p, div, li, h1, h2, h3, h4, h5, h6, td, th, dd, dt, blockquote, section, header, footer, figcaption, article';

/** An element's words, a space where one block ends and the next begins (its text alone would run them together). @param {Element} el */
function wordsOf(el) {
  const walk = /** @type {Document} */ (el.ownerDocument).createTreeWalker(el, 4); // NodeFilter.SHOW_TEXT
  let out = '';
  /** @type {Element | null} */ let block = null;
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const b = n.parentElement?.closest(BLOCK) ?? null;
    if (b !== block && out) out += ' ';
    block = b;
    out += n.nodeValue ?? '';
  }
  return out.replace(/\s+/g, ' ').trim();
}

/**
 * A page's links: each with its words, where it sits, the words around it and a date
 * beside it, when there's one.
 * @param {string} html @param {string} url
 * @returns {import('@core/page-links.js').PageLink[]}
 */
export function linksOfPage(html, url) {
  const doc = inertDocument(html);
  absolutize(doc, url);
  return [...doc.querySelectorAll('body a[href]')].map((a) => {
    const text = (a.textContent ?? '').trim() || a.getAttribute('aria-label') || a.getAttribute('title') || '';
    // The entry it heads: the list item, article or row around it (a blog's post has its
    // author, date, categories and tags linked too), or failing those the block around it,
    // when that holds no other entries.
    const entry = a.parentElement?.closest('li, article, tr, dd') ?? null;
    const unit = entry ?? a.parentElement?.parentElement ?? null;
    const own = unit && unit.querySelectorAll('a[href]').length <= (entry ? 12 : 3) ? unit : null;
    const around = own ? wordsOf(own).replace(text.replace(/\s+/g, ' '), ' ').replace(/\s+/g, ' ').trim() : '';
    const when = own?.querySelector('time[datetime]')?.getAttribute('datetime') ?? null;
    return { href: a.getAttribute('href') ?? '', text, path: pathOf(a), summary: around.length <= 600 ? around : around.slice(0, 400), when };
  });
}

/** The lists on a page, the likeliest first. @param {string} html @param {string} url */
export const listsOfPage = (html, url) => linkLists(linksOfPage(html, url), url);

/**
 * One check of a followed list: each new link an article, what's seen kept, how it went
 * noted. A page made over, its list somewhere else now, starts again from where the list
 * is now, quietly, rather than bring all of it as new.
 * @param {{ key: string, name: string, address: string, errors: number, health: string }} s
 * @param {number} every until the next check
 * @param {Record<string, any>} options the source's, as kept
 */
export async function checkPageList(s, every, options, now = Date.now()) {
  const r = await fetchPage({ url: s.address });
  if (!r.ok || !r.html) return { ok: false, code: r.code ?? 'unreachable', added: 0 };
  const lists = listsOfPage(r.html, r.finalUrl ?? s.address);
  const kept = options.links ?? {};
  const same = lists.find((l) => l.path === kept.path) ?? null;
  const list = same ?? lists[0] ?? null;
  if (!list) return { ok: false, code: 'empty', added: 0 };
  const c = newInList(kept.seen, list.entries);
  const fresh = !same && !c.first && c.fresh.length > 5 && c.fresh.length > list.entries.length / 2 ? [] : c.fresh;
  /** @type {any[]} */
  const changes = [];
  for (const [i, e] of fresh.entries()) {
    // The page's order is newest first, as a list of posts is; a date beside a link is its own.
    try {
      changes.push((await store.storeFetched({ key: s.key, section: 'Articles' }, { externalId: entryId(e.url), title: e.title, url: e.url, publishedAt: e.when ?? now - i * 1000, summary: e.summary }, now)).change);
    } catch (err) { console.warn('Skipped a link', err); }
  }
  // What's kept changes only when the list did: a check that found the same links writes
  // nothing that syncs (how it went is this device's own, noteChecked).
  const sameSeen = Array.isArray(kept.seen) && kept.seen.length === c.seen.length && kept.seen.every((/** @type {string} */ p, /** @type {number} */ i) => p === c.seen[i]);
  if (changes.length || !sameSeen || kept.path !== list.path) {
    await library.change([...changes, ...store.editSource(s.key, { options: { ...options, links: { path: list.path, seen: c.seen, at: now } } })]);
  }
  await noteChecked(s.key, {}, now, s, every);
  return { ok: true, added: changes.length };
}
