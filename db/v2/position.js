// Fractional positions (Up next, dragged panel rows, tasks): a string that sorts between
// its neighbors in plain text order, so moving one row changes one row, and two devices
// moving different rows never clash. Digits 0-9, A-Z, a-z, in their ASCII order.

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const MID = DIGITS[DIGITS.length >> 1];

/**
 * A position after a and before b (either may be null for the ends).
 * @param {string | null} a @param {string | null} b
 * @returns {string}
 */
export function between(a, b) {
  if (a != null && b != null && a >= b) throw new Error(`No position between ${a} and ${b}`);
  let out = '';
  for (let i = 0; ; i++) {
    const lo = a != null && i < a.length ? DIGITS.indexOf(a[i]) : 0;
    const hi = b != null && i < b.length ? DIGITS.indexOf(b[i]) : DIGITS.length;
    if (lo === -1 || hi === -1) throw new Error('Not a position');
    if (hi - lo > 1) return out + DIGITS[(lo + hi) >> 1];
    out += DIGITS[lo];
    // Past b's end only a's digits bound us; once below b's prefix, b stops binding.
    if (b != null && lo < hi) b = null;
  }
}

/** A position before every one in the list (sorted). @param {string[]} sorted */
export const first = (sorted) => between(null, sorted[0] ?? null);
/** A position after every one in the list (sorted). @param {string[]} sorted */
export const last = (sorted) => between(sorted.at(-1) ?? null, null);
export { MID };
