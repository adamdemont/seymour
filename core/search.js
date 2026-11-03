// Search (0.6.1): what you type, turned into FTS5's syntax. Words match as prefixes,
// "quoted phrases" match in order, -word leaves items out, and title: limits a word to
// titles. Accents are ignored by the index itself (db/schema.sql, ItemSearch).

/** @returns {string | null} the MATCH expression, or null when there's nothing to search for */
export function toMatch(/** @type {string} */ text, { titlesOnly = false } = {}) {
  /** @type {string[]} */ const positive = [];
  /** @type {string[]} */ const negative = [];
  const re = /(-)?(?:(title):)?(?:"([^"]*)"|(\S+))/g;
  for (const m of text.matchAll(re)) {
    const [, minus, column, phrase, word] = m;
    let term;
    if (phrase != null) { const clean = phrase.replace(/"/g, '').trim(); if (!clean) continue; term = `"${clean}"`; }
    else { const clean = String(word).replace(/["*(){}:^]/g, '').trim(); if (!clean) continue; term = `"${clean}"*`; }
    if (column === 'title' || titlesOnly) term = `{Name} : ${term}`;
    (minus ? negative : positive).push(term);
  }
  if (!positive.length) return null;
  let out = positive.join(' ');
  for (const n of negative) out = `(${out}) NOT ${n}`;
  return out;
}
