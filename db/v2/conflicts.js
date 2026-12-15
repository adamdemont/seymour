// Changed on two devices (R16, docs/r16-plan.md): which groups a clash is shown for, and
// how one is recognized as a sync log is applied (workers/library-ops.js, applyLog).
//
// A device finds clashes between its own changes and another device's. Applying a set from
// device D to a counted group whose newest change is this device's own, with different
// values:
//   - D's change is older (hybrid clock) and new here: neither had seen the other's;
//     this device's change stays, and D's is kept in Conflicts.
//   - D's change is newer and D's log file says it hadn't yet seen this device's change
//     (its header's `seen`): D's change wins, and this device's is kept in Conflicts.
// Anything else is a later decision, or a change applied before (a file read again).

/** The groups a person would notice two devices disagreeing about, by table. */
export const COUNTED = /** @type {Record<string, string[]>} */ ({
  Categories: ['name'],
  Tags: ['name', 'note'],
  Sources: ['name'],
  Items: ['title'], // only sets: titles from a source arrive as puts
  People: ['name', 'note'],
  Highlights: ['text'],
  SavedViews: ['name'],
  Projects: ['name', 'notes', 'due'],
  Tasks: ['title', 'notes', 'dates', 'project'],
  JournalEntries: ['title', 'body', 'date'],
});

/** Long text, where Keep both is offered: a journal entry's, a task's or project's notes. */
export const LONG = /** @type {Record<string, string[]>} */ ({ JournalEntries: ['body'], Tasks: ['notes'], Projects: ['notes'] });

export const counted = (/** @type {string} */ t, /** @type {string} */ group) => Boolean(COUNTED[t]?.includes(group));
export const isLong = (/** @type {string} */ t, /** @type {string} */ group) => Boolean(LONG[t]?.includes(group));

/** The one key both devices give a clash. @param {string} t @param {string} k @param {string} group @param {string} a @param {string} b the two stamps */
export const conflictKey = (t, k, group, a, b) => [t, k, group, ...[a, b].sort()].join(':');

/** Two values the same, as a change and the library hold them (numbers, text, null). */
export const sameValue = (/** @type {unknown} */ a, /** @type {unknown} */ b) => (a ?? null) === (b ?? null) || (a != null && b != null && String(a) === String(b));

/** Whether a set's values for these columns differ from what the row had. @param {Record<string, unknown>} next @param {Record<string, unknown>} before @param {string[]} cols */
export const differs = (next, before, cols) => cols.some((c) => c in next && !sameValue(next[c], before[c]));

/**
 * Which of a clash's two changes stays, given this device's and the incoming one.
 * @param {{ mine: string, incoming: string, isNew: boolean | null, seenMine: string | null }} o
 *   mine and incoming: the two stamps; isNew: the incoming change wasn't applied here before
 *   (null when its file doesn't say); seenMine: the newest of this device's changes the
 *   incoming change's writer had applied when it wrote its file (null when it doesn't say)
 * @returns {'mine' | 'incoming' | null} the one that stays, or null for no clash
 */
export function clash({ mine, incoming, isNew, seenMine }) {
  if (incoming < mine) return isNew === true ? 'mine' : null;
  if (incoming > mine) return seenMine != null && seenMine < mine ? 'incoming' : null;
  return null;
}
