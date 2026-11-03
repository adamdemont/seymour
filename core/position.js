// Sort order among siblings as a string (Categories.Position, Tags.Position): a new
// position fits between two others without renumbering the rest, so two devices that
// reorder at once still merge. Base-36 digits read as a fraction, compared as text.

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';
const idx = (/** @type {string} */ c) => DIGITS.indexOf(c);

/** A position after `a` and before `b` ('' = no neighbor on that side). */
export function between(a = '', b = '') {
  let out = '';
  for (let i = 0; ; i++) {
    const da = i < a.length ? idx(a[i]) : 0;
    const db = b === '' ? 36 : i < b.length ? idx(b[i]) : 0;
    if (db - da > 1) return out + DIGITS[Math.floor((da + db) / 2)];
    out += DIGITS[da];
    // Once a's digit is below b's, anything after it stays below b: the top is open.
    if (db === da + 1) b = '';
  }
}

/** Positions for a whole list in order, evenly spread. */
export const spread = (/** @type {number} */ n) => Array.from({ length: n }, (_, i) => (n <= 34 ? DIGITS[1 + Math.floor((i * 34) / n)] : DIGITS[1 + Math.floor(i / 35)] + DIGITS[1 + (i % 35)]));
