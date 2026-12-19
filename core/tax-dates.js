// The federal tax dates for a tax year (Taxes, December 16), for people who file a US federal
// return: the filing deadline, the extended deadline, and the four estimated tax payments. Each
// is the IRS's usual date moved to the next business day when it falls on a weekend or a legal
// holiday in the District of Columbia (Internal Revenue Code section 7503), which is why
// Emancipation Day (April 16) can move April's deadline. State dates differ by state and aren't
// listed. Worked out on this device; nothing is fetched.

/** @param {number} y @param {number} m 1-12 @param {number} d */
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
/** Day of the week, 0 Sunday. @param {string} date */
const dow = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();
/** @param {string} date @param {number} n */
const plus = (date, n) => { const x = new Date(`${date}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

/** A fixed-date holiday as observed: a Saturday one on the Friday before, a Sunday one on the Monday after. @param {string} date */
const observed = (date) => (dow(date) === 6 ? plus(date, -1) : dow(date) === 0 ? plus(date, 1) : date);
/** The nth weekday of a month (Martin Luther King Jr. Day: the third Monday of January). @param {number} y @param {number} m @param {number} weekday @param {number} n */
const nth = (y, m, weekday, n) => { const first = iso(y, m, 1); return plus(first, ((weekday - dow(first) + 7) % 7) + (n - 1) * 7); };

/** The legal holidays that can land on or just after a tax date in a year. @param {number} y */
export function holidays(y) {
  return new Set([
    observed(iso(y, 1, 1)), nth(y, 1, 1, 3), // New Year's Day; Martin Luther King Jr. Day
    observed(iso(y, 4, 16)), // Emancipation Day (District of Columbia)
    observed(iso(y, 6, 19)), nth(y, 9, 1, 1), nth(y, 10, 1, 2), // Juneteenth; Labor Day; Columbus Day
  ]);
}

/** A date moved past weekends and legal holidays. @param {string} date */
export function businessDay(date) {
  let d = date;
  while (dow(d) === 0 || dow(d) === 6 || holidays(Number(d.slice(0, 4))).has(d)) d = plus(d, 1);
  return d;
}

/**
 * The federal dates for a tax year, in order.
 * @param {number} year the tax year (income earned in it)
 * @returns {{ id: 'q1' | 'q2' | 'q3' | 'file' | 'q4' | 'extended', date: string }[]}
 */
export function taxDates(year) {
  return /** @type {const} */ ([
    { id: 'q1', date: businessDay(iso(year, 4, 15)) },
    { id: 'q2', date: businessDay(iso(year, 6, 15)) },
    { id: 'q3', date: businessDay(iso(year, 9, 15)) },
    { id: 'q4', date: businessDay(iso(year + 1, 1, 15)) },
    { id: 'file', date: businessDay(iso(year + 1, 4, 15)) },
    { id: 'extended', date: businessDay(iso(year + 1, 10, 15)) },
  ]).slice().sort((a, b) => a.date.localeCompare(b.date));
}

/** The tax year you're gathering for on a day: last year's until its filing deadline has passed, then this year's. @param {string} today YYYY-MM-DD */
export function workingYear(today) {
  const y = Number(today.slice(0, 4));
  return today > businessDay(iso(y, 4, 15)) ? y : y - 1;
}
