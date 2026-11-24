// The times stats count from (reading stats, listening stats): this week, this month, and
// a streak of days in a row.

/** The start of this week, Monday, in this device's time zone. */
export function weekStart(now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** Days in a row with something read, up to today (or yesterday, if nothing yet today). @param {number[]} times */
export function streak(times, now = new Date()) {
  const day = (/** @type {number} */ ms) => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
  const days = new Set(times.map(day));
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!days.has(day(d.getTime()))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(day(d.getTime()))) { n += 1; d.setDate(d.getDate() - 1); }
  return n;
}

/** The first of this month, in this device's time zone. */
export function monthStart(now = new Date()) {
  return new Date(now.getFullYear(), now.getMonth(), 1).getTime();
}
