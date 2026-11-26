// Remember this (3.5.4; the module research, Knowledge top idea 8, its second half): when a
// highlight or note you're remembering comes back in Look again. Plain spacing, kept in the
// open: Forgot brings it back tomorrow and starts its gap over; Hard makes the gap a little
// longer; Got it about two and a half times; Easy four times. A first Got it is three days,
// a first Easy a week; no gap passes a year. Days are this device's days, so a card comes
// back in the morning, not at the hour you last saw it. Pure: `now` is passed in.

const DAY = 86_400_000;
export const GRADES = /** @type {const} */ (['forgot', 'hard', 'good', 'easy']);
export const MAX_GAP = 365;

/**
 * The card after you answer it.
 * @param {{ gapDays?: number | null, reps?: number | null, lapses?: number | null }} card
 * @param {typeof GRADES[number]} grade
 * @param {number} now
 * @returns {{ gapDays: number, dueAt: number, reps: number, lapses: number, lastAt: number }}
 */
export function nextReview(card, grade, now) {
  const gap = Math.max(0, Number(card.gapDays) || 0);
  const reps = (Number(card.reps) || 0) + 1;
  let lapses = Number(card.lapses) || 0;
  let next;
  if (grade === 'forgot') { next = 1; lapses += 1; }
  else if (grade === 'hard') next = gap ? Math.max(gap + 1, Math.round(gap * 1.2)) : 1;
  else if (grade === 'good') next = gap ? Math.max(gap + 1, Math.round(gap * 2.5)) : 3;
  else if (grade === 'easy') next = gap ? Math.max(gap + 2, Math.round(gap * 4)) : 7;
  else throw new Error(`Not an answer: ${grade}`);
  next = Math.min(MAX_GAP, next);
  return { gapDays: next, dueAt: dayAfter(now, next), reps, lapses, lastAt: now };
}

/** The start of the day `n` days after `now`'s, here. @param {number} now @param {number} n */
export function dayAfter(now, n) {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime();
}

/** How long until it comes back, in days, for its button ("3 days"). @param {{ gapDays?: number | null }} card @param {typeof GRADES[number]} grade */
export const gapFor = (card, grade) => nextReview(card, grade, 0).gapDays;

