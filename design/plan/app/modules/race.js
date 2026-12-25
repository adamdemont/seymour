// The shape of a training plan, week by week, in half miles. Every promise the plan page makes is kept here and tested for 4 to 30 weeks. Not a module.
const down = (x) => Math.max(0.5, Math.floor(x * 2 + 1e-6) / 2);
const up = (x) => Math.ceil(x * 2 - 1e-6) / 2;
/** The most of a week's miles the long day may be, by how many days a week. */
export const SHARE = { 2: 0.6, 3: 0.5, 4: 0.45, 5: 0.4 };
/** 10 percent, or half a mile for each run when that is more. */
export const mostLong = (x) => Math.max(x * 1.1, x + 0.5);
export const mostWeek = (x, per) => Math.max(x * 1.1, x + 0.5 * per);
/** The part of the distance a longest day should reach before the event, and the least it can be to give a plan at all. */
export const ENOUGH = (goal) => goal * (goal < 7 ? 1 : goal < 14 ? 0.8 : 0.7);
export const LEAST = (goal) => (goal < 7 ? 0 : goal * 0.6);
const easing = (goal) => (goal >= 14 ? [0.65, 0.45] : goal >= 7 ? [0.6] : [0.7]);
const others = (long, per) => Math.max(0.5 * (per - 1), up(long / SHARE[per] - long));
const total = (long, per) => long + others(long, per);
/** Miles split over the easy days, the longer ones first. */
const split = (miles, days) => { const half = Math.round(miles * 2); return Array.from({ length: days }, (_, i) => (Math.floor(half / days) + (i < half % days ? 1 : 0)) / 2); };
const grow = (long, per) => { let x = down(mostLong(long)); while (x > long + 0.5 && total(x, per) > mostWeek(total(long, per), per) + 1e-6) x -= 0.5; return x; };

/** goal: event miles. now: longest day lately. usual: miles in a usual week, or null when nobody said. */
export function racePlan({ goal, now, per, weeks, usual = null }) {
  const ease = easing(goal).slice(-Math.max(0, weeks - 1)).slice(0, Math.max(0, weeks - 1)); const build = weeks - ease.length - 1;
  const need = goal < 7 ? goal * 1.3 : goal < 14 ? Math.min(12, goal * 0.95) : Math.max(12, Math.min(20, goal * 0.77));
  const cap = down(Math.max(need, goal < 7 ? Math.min(now, 8) : 0));
  let most = Math.min(down(now), cap); while (usual > 0 && most > 0.5 && total(most, per) > mostWeek(usual, per) + 1e-6) most -= 0.5;
  // Counted back from the biggest week, so it is never a lighter one. The week after a lighter one goes back, not past.
  const back = build === 5 ? 2 : build % 4 === 1 ? 4 : 3; const lighter = (w) => w > 2 && w < build && (build - w - back) % 4 === 0 && build - w >= back; const mayGrow = (w) => w > 1 && !lighter(w) && !lighter(w - 1);
  const chances = Array.from({ length: Math.max(0, build) }, (_, i) => i + 1).filter(mayGrow).length;
  const stepsTo = (from) => { let n = 0; for (let x = from; x < cap; x = Math.min(cap, grow(x, per))) n++; return n; };
  // With time to spare, start under the longest day and build, instead of repeating the biggest week for months.
  let first = most; for (let x = Math.min(most, up(cap * 0.6)); x < most; x += 0.5) if (stepsTo(x) <= chances) { first = x; break; }
  // Someone who already goes further than the long day needs keeps those miles, on easy days no longer than three quarters of the long one.
  const fill = (x, part) => Math.max(others(x, per), usual > 0 ? Math.min(down(usual * part) - x, down(x * 0.75) * (per - 1)) : 0);
  const steps = Math.min(chances, stepsTo(first)); const out = []; let long = first; let turn = 0; let big = 0;
  for (let w = 1; w <= build; w++) {
    if (lighter(w)) { const x = down(long * 0.8); out.push({ kind: 'Lighter', long: x, easy: split(Math.max(others(x, per), Math.min(fill(x, 0.8), down(big * 0.9) - x)), per - 1) }); continue; }
    if (mayGrow(w)) { turn++; if (Math.floor((turn * steps) / chances) > Math.floor(((turn - 1) * steps) / chances)) long = Math.min(cap, grow(long, per)); }
    const rest = big ? Math.max(others(long, per), Math.min(fill(long, 1), down(out.at(-1)?.kind === 'Lighter' ? big : mostWeek(big, per)) - long)) : fill(long, 1); big = Math.max(big, long + rest);
    out.push({ kind: w === build ? 'Longest' : 'Build', long, easy: split(rest, per - 1) });
  }
  for (const f of ease) { const x = down(long * f); out.push({ kind: 'Ease', long: x, easy: split(fill(x, f), per - 1) }); }
  const last = out.at(-1); const days = Math.min(per - 1, 3); const each = Math.min(3, down((last ? Math.min(...last.easy) : long * 0.4) * 0.6)); out.push({ kind: 'Event', long: goal, easy: Array(days).fill(each) });
  for (const x of out) { x.before = x.easy.reduce((a, b) => a + b, 0); x.total = Math.round((x.before + x.long) * 10) / 10; }
  return { weeks: out, peak: long, first, cap, most, ease: ease.length };
}
/** Weeks from here to a longest day that is enough, or null when it is more than a year and a half. */
export function weeksNeeded(q) { for (let n = 2; n <= 80; n++) if (racePlan({ ...q, weeks: n }).peak >= Math.min(ENOUGH(q.goal), racePlan({ ...q, weeks: n }).cap) - 0.05) return n; return null; }
