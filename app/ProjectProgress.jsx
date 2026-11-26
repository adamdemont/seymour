// A project's progress bar and how it's doing (4.2.2), shared by Projects, a project's page
// and Goals (app/Goals.jsx), which counts a goal's the same way.

const DAY = 86_400_000;
export const projectPath = (/** @type {string} */ key) => `/projects/${encodeURIComponent(key)}`;

/**
 * How a project is doing (4.2.2): overdue (its due date or a task's has passed), at risk
 * (due within a week with less than half done), stalled (open tasks, nothing done in two
 * weeks), or on track.
 * @param {any} p @param {ReturnType<typeof import('./tasks.js').days>} at
 */
export function healthOf(p, at) {
  if (p.status === 'Done' || p.status === 'Archived' || !p.total) return null;
  if (p.overdue || (p.dueAt != null && p.dueAt < at.today && p.open)) return 'overdue';
  if (p.dueAt != null && p.dueAt < at.today + 7 * DAY && p.done / p.total < 0.5) return 'risk';
  if (p.open && p.lastDone && p.lastDone < at.now - 14 * DAY) return 'stalled';
  return 'onTrack';
}
/** A project's progress bar. @param {{ pct: number, label: string }} props */
export function Progress({ pct, label }) {
  return (
    <span class="fr-progress" role="img" aria-label={label}>
      <span class="fr-progress__bar"><i style={{ width: `${pct}%` }} /></span>
      <span class="fr-num fr-muted" aria-hidden="true">{`${pct}%`}</span>
    </span>
  );
}
