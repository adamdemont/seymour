// A yearly date's first year (core/event-form.js, db/v2/store.js addPersonDate), kept apart
// so the library's store doesn't load the whole event form with the app.

/**
 * The year a yearly event starts in: as typed, unless that's more than a year back (a
 * birthday given with the year someone was born), when it's this year. A repeat is worked
 * out from its first date for twenty years at most (core/recurrence.js), so 1990 would show
 * nothing. A February 29 stays on the latest leap year so far.
 * @param {number} y @param {number} m @param {number} d @param {number} now
 */
export function yearlyFrom(y, m, d, now) {
  const year = new Date(now).getFullYear();
  if (y >= year - 1) return y;
  if (m === 2 && d === 29) { let x = year; while (!(x % 4 === 0 && (x % 100 !== 0 || x % 400 === 0))) x--; return x; }
  return year;
}
