// Tasks' stats worked out (5.6.1; app/TaskStats.jsx): completed each day, by their due date,
// busiest projects, from posts, and the time the timer logged, by project.

export const DAY = 86_400_000;

/** The start of a day on this device. @param {number} at */
export const dayOf = (at) => { const d = new Date(at); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };

/**
 * The numbers, from what was completed and the time logged.
 * @param {{ at: number, dueAt: number | null, dueHasTime: number, project: string | null, fromPost: number }[]} done
 * @param {{ at: number, minutes: number | null, project: string | null }[]} time
 * @param {number} since the first day counted
 * @param {number} days how many
 */
export function taskStats(done, time, since, days) {
  const perDay = Array.from({ length: days }, (_, i) => ({ day: dayOf(since + i * DAY + DAY / 2), n: 0 }));
  for (const d of done) { const i = perDay.findIndex((p) => p.day === dayOf(d.at)); if (i >= 0) perDay[i].n += 1; }
  const due = done.filter((d) => d.dueAt != null);
  const onTime = due.filter((d) => d.at <= (d.dueHasTime ? /** @type {number} */ (d.dueAt) : dayOf(/** @type {number} */ (d.dueAt)) + DAY)).length;
  const count = (/** @type {(string | null)[]} */ names) => {
    /** @type {Map<string, number>} */ const m = new Map();
    for (const n of names) if (n) m.set(n, (m.get(n) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  /** @type {Map<string, number>} */ const minutesBy = new Map();
  for (const x of time) minutesBy.set(x.project ?? '', (minutesBy.get(x.project ?? '') ?? 0) + (x.minutes ?? 0));
  return {
    done: done.length,
    perDay,
    due: due.length,
    onTime,
    fromPosts: done.filter((d) => d.fromPost).length,
    busiest: count(done.map((d) => d.project)).slice(0, 3),
    minutes: time.reduce((n, x) => n + (x.minutes ?? 0), 0),
    timeBy: [...minutesBy].sort((a, b) => b[1] - a[1]).slice(0, 5),
  };
}

