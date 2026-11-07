// A thread's messages as a conversation (2.2.1): each reply under the message it answers,
// indented one step deeper, siblings oldest or newest first (Order within a conversation);
// or, with Group messages into conversations off, every message in the order it was
// written. A reply whose message isn't there any more joins the conversation's top.

/** @typedef {import('./threads.js').Message} Message */
/** @typedef {{ message: Message, depth: number, replies: number }} Shown a message, how deep it sits, and how many replies are under it */

/**
 * @param {Message[]} messages oldest first
 * @param {{ grouped: boolean, newestFirst: boolean }} how
 * @returns {Shown[]}
 */
export function conversation(messages, { grouped, newestFirst }) {
  const order = (/** @type {Message[]} */ list) => (newestFirst ? [...list].reverse() : list);
  if (!grouped) return order(messages).map((message) => ({ message, depth: 0, replies: 0 }));
  const ids = new Set(messages.map((m) => m.id));
  /** @type {Map<string | null, Message[]>} */ const children = new Map();
  for (const m of messages) {
    const parent = m.parent && ids.has(m.parent) && m.parent !== m.id ? m.parent : null;
    const list = children.get(parent) ?? [];
    list.push(m);
    children.set(parent, list);
  }
  /** @type {Map<string, number>} */ const counts = new Map();
  const count = (/** @type {string} */ id, /** @type {Set<string>} */ seen) => {
    if (counts.has(id)) return /** @type {number} */ (counts.get(id));
    seen.add(id);
    let n = 0;
    for (const c of children.get(id) ?? []) if (!seen.has(c.id)) n += 1 + count(c.id, seen);
    counts.set(id, n);
    return n;
  };
  /** @type {Shown[]} */ const out = [];
  /** @type {Set<string>} */ const placed = new Set();
  const walk = (/** @type {string | null} */ parent, /** @type {number} */ depth) => {
    for (const m of order(children.get(parent) ?? [])) {
      if (placed.has(m.id)) continue;
      placed.add(m.id);
      out.push({ message: m, depth, replies: count(m.id, new Set()) });
      walk(m.id, depth + 1);
    }
  };
  walk(null, 0);
  // Anything a loop of replies kept out, at the top.
  for (const m of messages) if (!placed.has(m.id)) out.push({ message: m, depth: 0, replies: 0 });
  return out;
}

/** The depth past which replies fold (Collapse replies deeper than), or Infinity for never. */
export const foldDepth = (/** @type {unknown} */ v) => (v === 'never' || v == null ? Infinity : Math.max(1, Math.min(10, Number(v) || 4)));
