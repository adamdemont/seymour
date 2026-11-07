// What a discussion's download holds (2.2.7; core/modules.js, ItemTypePlug.downloadAs): the
// item and its whole conversation as one document, each message with its author and time,
// replies marked a step deeper. With Fetch the whole thread before downloading on (the
// default), the thread is read again first (2.2.6); otherwise what's kept is used.

import { t } from '../../core/catalog.js';
import { setting } from '../../core/settings.js';
import { exact } from '../../core/time.js';
import { conversation } from './tree.js';
import { detailsOf, keepThread } from './kept.js';

const esc = (/** @type {unknown} */ s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/**
 * A conversation as HTML for a document: each message a heading line (a reply's marked
 * with › a step deeper) and its words.
 * @param {import('./threads.js').Message[]} messages
 */
export function conversationHtml(messages) {
  const shown = conversation(messages, { grouped: setting('forums_grouped') !== false, newestFirst: setting('forums_order') === 'newest' });
  return shown.map(({ message: m, depth }) => `<p><strong>${'› '.repeat(depth)}${esc(m.author ?? t('forums.someone'))}</strong>${m.at ? `, ${esc(exact(m.at))}` : ''}</p>${m.html}`).join('');
}

/** @param {any} item items.one */
export default async function downloadAs(item) {
  let thread = detailsOf(item).thread ?? null;
  if (setting('forums_fetch_whole') !== false) thread = (await keepThread(item).catch(() => null)) ?? thread;
  if (!thread?.messages?.length) return item;
  const own = item.fullContent ?? item.content ?? item.summary ?? '';
  return { ...item, fullContent: null, summary: null, content: `${own}<h2>${esc(t('forums.conversation', { n: thread.count ?? thread.messages.length }))}</h2>${conversationHtml(thread.messages)}` };
}
