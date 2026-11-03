// Search (0.6.1): what you type, turned into FTS5's syntax. Words match whole words,
// secu* matches as a prefix, "quoted phrases" match in order, -word leaves items out,
// and title: limits a word to titles. Accents are ignored by the index itself
// (db/schema.sql, ItemSearch).
//
// A prefix is only what you ask for with *: making every word a prefix had FTS5 expand
// and merge every word that starts with it, which took a short common word from 61 ms
// to 369 ms here at 100,000 items (well past the 300 ms target on the Pixel 3a).

/** @returns {string | null} the MATCH expression, or null when there's nothing to search for */
export function toMatch(/** @type {string} */ text, { titlesOnly = false } = {}) {
  /** @type {string[]} */ const positive = [];
  /** @type {string[]} */ const negative = [];
  const re = /(-)?(?:(title):)?(?:"([^"]*)"|(\S+))/g;
  for (const m of text.matchAll(re)) {
    const [, minus, column, phrase, word] = m;
    let term;
    if (phrase != null) { const clean = phrase.replace(/"/g, '').trim(); if (!clean) continue; term = `"${clean}"`; }
    else {
      const prefix = /\*$/.test(String(word));
      const clean = String(word).replace(/["*(){}:^]/g, '').trim();
      if (!clean) continue;
      term = prefix ? `"${clean}"*` : `"${clean}"`;
    }
    if (column === 'title' || titlesOnly) term = `{Name} : ${term}`;
    (minus ? negative : positive).push(term);
  }
  if (!positive.length) return null;
  let out = positive.join(' ');
  for (const n of negative) out = `(${out}) NOT ${n}`;
  return out;
}
