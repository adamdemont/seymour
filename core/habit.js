// Gentle habits (5.3.6; the module research, Journal and routines top idea 14): a task you
// mean to do so many times a week, not every day. Each day can be Done, Skip (not today, on
// purpose) or Rest (a day off that's planned); a skip or a rest lowers that week's target by
// one. How it's going is the share of recent weeks you kept, never a streak: a bad week is
// one week, not a reset. Days are YYYY-MM-DD on this device. Pure.

export const KINDS = /** @type {const} */ (['Done', 'Skip', 'Rest']);

/** A YYYY-MM-DD as a local date. @param {string} day */
const dateOf = (day) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d); };
/** A local date as YYYY-MM-DD. @param {Date} d */
export const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The seven days of the week a day falls in, first day first. @param {string} day @param {number} weekStart 0 Sunday, 1 Monday, 6 Saturday */
export function weekOf(day, weekStart) {
  const d = dateOf(day);
  const back = (d.getDay() - weekStart + 7) % 7;
  return Array.from({ length: 7 }, (_, i) => dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - back + i)));
}

/**
 * A week's tally: done, the target after skips and rests (at least one), and whether it's kept.
 * @param {string[]} week @param {Record<string, string>} marks day → Done, Skip or Rest @param {number} perWeek
 */
export function tally(week, marks, perWeek) {
  let done = 0; let off = 0;
  for (const d of week) { if (marks[d] === 'Done') done += 1; else if (marks[d] === 'Skip' || marks[d] === 'Rest') off += 1; }
  const need = Math.max(1, Math.min(7, perWeek) - off);
  return { done, need, kept: done >= need };
}

/**
 * How it's going: of the last `weeks` whole weeks since it began (this week left out while
 * it's under way), how many were kept. Null until a whole week has passed.
 * @param {{ today: string, weekStart: number, perWeek: number, since: string, marks: Record<string, string>, weeks?: number }} p
 */
export function keptWeeks(p) {
  const n = p.weeks ?? 8;
  const thisWeek = weekOf(p.today, p.weekStart);
  let kept = 0; let counted = 0;
  for (let i = 1; i <= n; i += 1) {
    const first = dateOf(thisWeek[0]);
    const week = weekOf(dayKey(new Date(first.getFullYear(), first.getMonth(), first.getDate() - 7 * i)), p.weekStart);
    if (week[6] < p.since) break; // before it began
    counted += 1;
    if (tally(week, p.marks, p.perWeek).kept) kept += 1;
  }
  return counted ? { kept, of: counted } : null;
}
