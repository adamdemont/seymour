// A thread's conversation kept with its item (2.2.6): read from its site, written to the
// item's details (ItemBodies.Details.thread) as a put sent again, so it reads offline
// and reaches the library's other devices. A long one is kept in part (its first
// replies, up to about 300 KB, each message's words up to 6,000 characters), so a
// thousand-comment thread doesn't weigh on sync; the reader and a download use the whole
// of it as just read.

import { library } from '../../core/library.js';
import { readThread } from './threads.js';

/** The item's details, as the library keeps them. */
export function detailsOf(/** @type {any} */ item) {
  try { const v = typeof item.details === 'string' ? JSON.parse(item.details) : item.details; return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}

const KEEP_CHARS = 300_000;
const MESSAGE_CHARS = 6000;

/**
 * What's kept of a thread: all of it when it's small, else its first replies within the
 * budget, marked partial; its count stays the whole thread's.
 * @param {import('./threads.js').Thread} thread
 * @returns {import('./threads.js').Thread & { partial?: boolean }}
 */
export function forKeeping(thread) {
  const messages = thread.messages.map((m) => (m.html.length > MESSAGE_CHARS ? { ...m, html: `${m.html.slice(0, MESSAGE_CHARS)}…` } : m));
  if (JSON.stringify(messages).length <= KEEP_CHARS) return { ...thread, messages };
  /** @type {typeof messages} */ const kept = [];
  let used = 0;
  for (const m of messages) {
    const n = JSON.stringify(m).length + 1;
    if (used + n > KEEP_CHARS) break;
    kept.push(m);
    used += n;
  }
  return { ...thread, messages: kept, partial: true };
}

/**
 * Reads the whole thread and keeps it with the item; resolves to all of it, or null when it's gone.
 * @param {any} item items.one
 */
export async function keepThread(item) {
  const details = detailsOf(item);
  if (!details.forum) return null;
  const thread = await readThread(details.forum);
  if (thread) await library.change([{ o: 'put', again: true, t: 'Items', k: item.key, v: { 'ItemBodies.Details': JSON.stringify({ ...details, thread: forKeeping(thread) }) } }]);
  return thread;
}

