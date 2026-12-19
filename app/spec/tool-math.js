// The sums the design's tools work out (app/spec/own/*.jsx), kept apart so they can be tested.

/** A tap in the newborn log. @typedef {{ at: number, kind: 'feed' | 'bottle' | 'wet' | 'dirty' | 'sleep' | 'wake', oz?: number }} Entry */

/**
 * A match as people write it: "50% up to 6%", "100% of the first 4%", "dollar for dollar up to 5%",
 * "up to 3%". Returns the share matched (1 = dollar for dollar) and the share of pay it stops at.
 * @param {unknown} text
 */
export function parseMatch(text) {
  const s = String(text ?? '').toLowerCase();
  const pcts = [...s.matchAll(/(\d+(?:\.\d+)?)\s*%/g)].map((m) => Number(m[1]));
  if (!pcts.length) return null;
  const upTo = pcts[pcts.length - 1];
  const rate = pcts.length > 1 ? pcts[0] / 100 : 1;
  return { rate, upTo };
}

/**
 * Full retirement age (Social Security Administration): 66 for 1943 to 1954, two months more for each
 * year from 1955, and 67 from 1960. In months.
 * @param {number} born
 */
export function fullAgeMonths(born) {
  if (born <= 1954) return 66 * 12;
  if (born >= 1960) return 67 * 12;
  return 66 * 12 + (born - 1954) * 2;
}

/**
 * A monthly benefit claimed at an age (in months), from the benefit at full retirement age: 5/9 of 1%
 * less a month for the first 36 months early and 5/12 of 1% for each month before that; 2/3 of 1%
 * more a month after it, up to 70.
 * @param {number} atFull @param {number} age @param {number} full
 */
export function benefitAt(atFull, age, full) {
  if (age < full) {
    const early = full - age;
    const cut = Math.min(early, 36) * (5 / 9) / 100 + Math.max(early - 36, 0) * (5 / 12) / 100;
    return atFull * (1 - cut);
  }
  return atFull * (1 + (Math.min(age, 70 * 12) - full) * (2 / 3) / 100);
}

/**
 * The last day's totals from a log: feeds, ounces from bottles, wet and dirty diapers, and hours
 * asleep (a sleep with no wake yet counts up to now).
 * @param {Entry[]} log @param {number} now
 */
export function dayTotals(log, now) {
  const day = log.filter((e) => e.at > now - 86_400_000);
  let asleep = 0; let from = 0;
  for (const e of [...log].sort((a, b) => a.at - b.at)) {
    if (e.kind === 'sleep') from = e.at;
    if (e.kind === 'wake' && from) { asleep += Math.max(0, e.at - Math.max(from, now - 86_400_000)); from = 0; }
  }
  if (from) asleep += now - Math.max(from, now - 86_400_000);
  return {
    feeds: day.filter((e) => e.kind === 'feed' || e.kind === 'bottle').length,
    oz: day.filter((e) => e.kind === 'bottle').reduce((s, e) => s + (Number(e.oz) || 0), 0),
    wet: day.filter((e) => e.kind === 'wet').length,
    dirty: day.filter((e) => e.kind === 'dirty').length,
    hours: Math.round((asleep / 3_600_000) * 10) / 10,
    sleeping: Boolean(from),
  };
}

/**
 * Each chore moves to the next person, in name order, so everyone takes a turn at every chore.
 * Returns the chore's key and who it goes to.
 * @param {{ key: string, AssignedPersonID?: string | null }[]} chores @param {string[]} people
 */
export function rotated(chores, people) {
  if (people.length < 2) return [];
  return chores.filter((c) => c.AssignedPersonID).map((c) => {
    const at = people.indexOf(/** @type {string} */ (c.AssignedPersonID));
    return { key: c.key, to: people[(at + 1) % people.length] };
  });
}
