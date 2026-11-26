// The times stats count from (reading stats, listening stats): this week, this month, and
// how many days this month had something in them. Never a streak: a run of days in a row is
// one of Seymour's hard lines (the plan's Excluded tab), since missing a day reads as failing.

/** The start of this week, Monday, in this device's time zone. */
export function weekStart(now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** How many different days, from a time on, had something in them, in this device's time zone. @param {number[]} times @param {number} since */
export function daysSince(times, since) {
  const day = (/** @type {number} */ ms) => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
  return new Set(times.filter((x) => x >= since).map(day)).size;
}

/** The first of this month, in this device's time zone. */
export function monthStart(now = new Date()) {
  return new Date(now.getFullYear(), now.getMonth(), 1).getTime();
}
