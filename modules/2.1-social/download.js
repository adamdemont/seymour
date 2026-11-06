// What a post's download holds (2.1.1; core/modules.js, ItemTypePlug.downloadAs): the
// whole thread when the post is part of one, else the post, each with its author, handle
// and time, its content warning, its words, its pictures with their descriptions, a quoted
// post and a link's preview, as one document in whichever format the Download dialog makes.

import { t } from '../../core/catalog.js';
import { exact } from '../../core/time.js';
import { library } from '../../core/library.js';
import { postParts } from './parts.js';

const esc = (/** @type {unknown} */ s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/** One post as HTML for a document. */
export function postHtml(/** @type {any} */ row) {
  const { media, details, boost, quote } = postParts(row);
  const author = boost ? boost.author : row.author;
  const handle = boost ? boost.handle : details.handle;
  const out = [];
  if (boost) out.push(`<p><em>${esc(t('social.boosted', { name: row.author || details.handle || '' }))}</em></p>`);
  out.push(`<p><strong>${esc(author || handle || t('social.someone'))}</strong>${handle && author ? ` ${esc(handle)}` : ''}, ${esc(exact(row.publishedAt))}</p>`);
  if (details.replyTo && !details.replyTo.self) out.push(`<p><em>${esc(t('social.replyingTo', { handle: details.replyTo.handle ?? t('social.someone') }))}</em></p>`);
  if (details.cw) out.push(`<p><em>${esc(t('social.download.warning', { warning: details.cw }))}</em></p>`);
  out.push(String(row.content ?? row.summary ?? ''));
  for (const p of media) out.push(`<figure><img src="${esc(p.url)}" alt="${esc(p.alt ?? '')}">${p.alt ? `<figcaption>${esc(p.alt)}</figcaption>` : ''}</figure>`);
  if (quote) out.push(`<blockquote><p><strong>${esc(quote.author ?? quote.handle ?? '')}</strong>${quote.handle ? ` ${esc(quote.handle)}` : ''}</p>${quote.text ? `<p>${esc(quote.text)}</p>` : ''}${quote.url ? `<p><a href="${esc(quote.url)}">${esc(quote.url)}</a></p>` : ''}</blockquote>`);
  if (details.card) out.push(`<p><a href="${esc(details.card.url)}">${esc(details.card.title ?? details.card.url)}</a>${details.card.description ? `: ${esc(details.card.description)}` : ''}</p>`);
  return out.join('');
}

/** The post, or its whole thread, as the item the core makes a document of. @param {any} item items.one */
export default async function downloadAs(item) {
  /** @type {any[]} */ const thread = item.thread ? await library.query('social.thread', { feedId: item.feedId, thread: item.thread }).catch(() => []) : [];
  const posts = thread.length > 1 && thread.some((p) => p.key === item.key) ? thread : [item];
  return { ...item, fullContent: null, summary: null, content: posts.map(postHtml).join('<hr>') };
}
