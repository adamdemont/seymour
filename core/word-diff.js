// Two versions of a text, word by word (R16, Compare): which words of each the other
// doesn't have, by the longest run of words they share. Spaces and line breaks stay as
// they are, so paragraphs read as written. Pure, for the page and for tests.

/** @typedef {{ text: string, changed: boolean }} Piece */

/** Up to this many words a side: past it, the two are shown whole and marked as they come. */
const MOST = 4000;

/**
 * The pieces of `a` (words and the spaces between them), each marked when `b` lacks it;
 * runs of the same kind joined.
 * @param {string} a @param {string} b @returns {Piece[]}
 */
export function wordDiff(a, b) {
  const A = String(a ?? '').split(/(\s+)/).filter((x) => x !== '');
  const B = String(b ?? '').split(/(\s+)/).filter((x) => x !== '');
  const words = (/** @type {string[]} */ xs) => xs.filter((x) => /\S/.test(x));
  if (words(A).length > MOST || words(B).length > MOST) return [{ text: A.join(''), changed: A.join('') !== B.join('') }];
  const wa = A.map((x, i) => [x, i]).filter(([x]) => /\S/.test(/** @type {string} */ (x)));
  const wb = words(B);
  const n = wa.length;
  const m = wb.length;
  // Longest common run, from the end: L[i][j] is the length shared by wa[i..] and wb[j..].
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) for (let j = m - 1; j >= 0; j -= 1) L[i][j] = wa[i][0] === wb[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  /** @type {Set<number>} */ const kept = new Set();
  for (let i = 0, j = 0; i < n && j < m;) {
    if (wa[i][0] === wb[j]) { kept.add(/** @type {number} */ (wa[i][1])); i += 1; j += 1; } else if (L[i + 1][j] >= L[i][j + 1]) i += 1; else j += 1;
  }
  /** @type {Piece[]} */ const out = [];
  let prevChanged = false;
  A.forEach((x, i) => {
    // A space takes the side of the word before it, unless both sides around it changed.
    const isWord = /\S/.test(x);
    const changed = isWord ? !kept.has(i) : prevChanged && i + 1 < A.length && !kept.has(i + 1) && !/\n/.test(x);
    if (isWord) prevChanged = changed;
    const last = out[out.length - 1];
    if (last && last.changed === changed) last.text += x; else out.push({ text: x, changed });
  });
  return out;
}
