// The list of what changed, kept to a sensible size. Not a screen.
// Every step of the last three months stays as it was. Before that, only what still has a use is kept: when a record was added, and the last change to
// each of its fields, by you and by Seymour. That is what a record's History shows, what "Put back" needs, and what opening a saved copy compares.
import { clock } from './dates.js';

export const KEEP_DAYS = 92; export const MOST = 20000; const A_TIME = 6000; const DAY = 864e5;
const mine = (c) => c.ChangedBy !== 'Rule' && c.ChangedBy !== 'Sync';
const at = (c) => Number(c.ChangedAt ?? c.CreatedAt) || 0;
/** The rows that can go: { changes: [IDs], batches: [IDs] }. Nothing that can still be undone is ever in it. */
export function oldHistory(s, { days = KEEP_DAYS, most = MOST } = {}) {
  const all = [...s.data.get('RecordChanges').rows.values()]; const steps = s.data.get('ChangeBatches').rows; const open = (id) => !!s.undoable?.has(id); let from = clock.now() - days * DAY;
  // A very busy stretch counts sooner than three months, but the last week always stays whole.
  if (all.length > most) from = Math.max(from, Math.min(clock.now() - 7 * DAY, all.map(at).sort((a, b) => b - a)[most]));
  const last = new Map(); const undone = (c) => !!steps.get(c.ChangeBatchID)?.UndoneAt; const nameOf = (c) => `${c.EntityType}|${c.EntityKey}|${c.ChangeType === 'Changed' ? c.FieldName : c.ChangeType === 'Added' ? '+' : 'bin'}|${mine(c) ? 1 : 0}`;
  for (const c of all) if (!undone(c)) { const k = nameOf(c); const o = last.get(k); if (!o || at(c) > at(o) || (at(c) === at(o) && c.ID > o.ID)) last.set(k, c); }
  const changes = []; const used = new Set(); for (const c of all) { const gone = at(c) < from && !open(c.ChangeBatchID) && (undone(c) || !s.byKey(c.EntityType, c.EntityKey) || last.get(nameOf(c)) !== c); if (gone && changes.length < A_TIME) changes.push(c.ID); else used.add(c.ChangeBatchID); }
  const batches = [...steps.values()].filter((b) => !used.has(b.ID) && !open(b.ID) && (Number(b.StartedAt ?? b.CreatedAt) || 0) < from).map((b) => b.ID); return { changes, batches };
}
/** Lets them go for good, with every link to them. Returns how many lines went. */
export function foldHistory(s, o) {
  const { changes, batches } = oldHistory(s, o); if (!changes.length && !batches.length) return 0; const gone = { RecordChanges: new Set(changes), ChangeBatches: new Set(batches) }; const was = [s.recording, s.quiet]; s.recording = false; s.quiet = true;
  try {
    for (const [table, ids] of Object.entries(gone)) if (ids.size) for (const { table: from, col } of s.incoming.get(table) ?? []) for (const r of s.data.get(from).rows.values()) if (ids.has(r[col]) && !gone[from]?.has(r.ID)) { r[col] = null; s.touched?.(from, r.Key); }
    for (const [table, ids] of Object.entries(gone)) for (const id of ids) s.drop(table, id);
  } finally { [s.recording, s.quiet] = was; }
  s.changed(null); return changes.length + batches.length;
}
