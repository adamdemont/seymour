// Rebinding keys (0.15.3; Settings, Keyboard): the single-key shortcuts of the frame, the
// lists and the reader, each changeable on this device (keyboards and hands differ). A key
// is one character without Ctrl, Alt or ⌘; it can't be one already used where it works or
// everywhere, nor a number (the panel's), Enter, Esc, Space or + and −.

import { pref, setPref } from './prefs.js';

/** @typedef {'everywhere' | 'lists' | 'reader'} Scope */
/** @typedef {{ id: string, scope: Scope, key: string, words: string }} Binding */

/** Every key you can change, with what it is out of the box. */
export const BINDINGS = /** @type {Binding[]} */ ([
  { id: 'go', scope: 'everywhere', key: 'g', words: 'frame.keys.goPrefix' },
  { id: 'search', scope: 'everywhere', key: '/', words: 'frame.keys.search' },
  { id: 'add', scope: 'everywhere', key: 'a', words: 'frame.keys.add' },
  { id: 'refresh', scope: 'everywhere', key: 'r', words: 'frame.keys.refresh' },
  { id: 'help', scope: 'everywhere', key: '?', words: 'frame.keys.help' },
  { id: 'theme', scope: 'everywhere', key: 'T', words: 'frame.keys.theme' },
  { id: 'list.next', scope: 'lists', key: 'j', words: 'frame.keys.list.next' },
  { id: 'list.prev', scope: 'lists', key: 'k', words: 'frame.keys.list.prev' },
  { id: 'list.open', scope: 'lists', key: 'o', words: 'frame.keys.list.open' },
  { id: 'list.favorite', scope: 'lists', key: 's', words: 'frame.keys.list.favorite' },
  { id: 'list.read', scope: 'lists', key: 'm', words: 'frame.keys.list.read' },
  { id: 'list.pick', scope: 'lists', key: 'x', words: 'frame.keys.list.pick' },
  { id: 'reader.next', scope: 'reader', key: 'j', words: 'frame.keys.reader.next' },
  { id: 'reader.prev', scope: 'reader', key: 'k', words: 'frame.keys.reader.prev' },
  { id: 'reader.open', scope: 'reader', key: 'o', words: 'frame.keys.reader.open' },
  { id: 'reader.favorite', scope: 'reader', key: 's', words: 'frame.keys.reader.favorite' },
  { id: 'reader.unread', scope: 'reader', key: 'm', words: 'frame.keys.reader.unread' },
  { id: 'reader.highlight', scope: 'reader', key: 'h', words: 'frame.keys.reader.highlight' },
  { id: 'reader.listen', scope: 'reader', key: 'l', words: 'frame.keys.reader.listen' },
  { id: 'reader.whole', scope: 'reader', key: 'f', words: 'frame.keys.reader.whole' },
  { id: 'reader.task', scope: 'reader', key: 't', words: 'frame.keys.reader.task' },
  { id: 'reader.view', scope: 'reader', key: 'v', words: 'frame.keys.reader.view' },
]);
const BY_ID = new Map(BINDINGS.map((b) => [b.id, b]));

/** Keys that keep their own jobs. */
const RESERVED = new Set(['Enter', 'Escape', ' ', 'Tab', '+', '-', '=', '−', ...'123456789']);

/** Your keys, as changed. @returns {Record<string, string>} */
const mine = () => { const m = pref('keyboard.map'); return m && typeof m === 'object' ? /** @type {Record<string, string>} */ (m) : {}; };

/** The key for an action, as you set it or as it comes. @param {string} id */
export function keyOf(id) {
  const k = mine()[id];
  return typeof k === 'string' && k.length === 1 ? k : (BY_ID.get(id)?.key ?? '');
}

/** The actions a key does in a scope (and everywhere), for the handlers. @param {Scope} scope @param {string} key */
export const actionOf = (scope, key) => BINDINGS.find((b) => b.scope === scope && keyOf(b.id) === key)?.id ?? null;

/**
 * Why a key can't go to an action, or null when it can: not one character, kept for
 * something else, or already used by another action where it works.
 * @param {string} id @param {string} key
 * @returns {{ why: 'notOne' | 'reserved' | 'taken', by?: Binding } | null}
 */
export function refuse(id, key) {
  const b = BY_ID.get(id);
  if (!b) return { why: 'notOne' };
  if (key.length !== 1 || /\s/.test(key)) return { why: RESERVED.has(key) ? 'reserved' : 'notOne' };
  if (RESERVED.has(key)) return { why: 'reserved' };
  // Everywhere's keys meet every scope's; a list's and the reader's never meet each other.
  const meets = (/** @type {Binding} */ o) => o.scope === b.scope || o.scope === 'everywhere' || b.scope === 'everywhere';
  const by = BINDINGS.find((o) => o.id !== id && meets(o) && keyOf(o.id) === key);
  return by ? { why: 'taken', by } : null;
}

/** Sets an action's key (refused as refuse() says). @param {string} id @param {string} key */
export async function bind(id, key) {
  if (refuse(id, key)) return false;
  const next = { ...mine(), [id]: key };
  if (BY_ID.get(id)?.key === key) delete next[id];
  await setPref('keyboard.map', next);
  return true;
}

/** Every key as it comes again. */
export const resetKeys = () => setPref('keyboard.map', {});
