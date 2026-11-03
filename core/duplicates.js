// The same story from several feeds (0.7.12): rows that share a story hash collapse into
// the newest one, which lists its sources. Pure, so the list and the tests share it.

/** @param {any[]} rows newest first */
export function collapseDuplicates(rows) {
  /** @type {Map<number, any>} */ const seen = new Map();
  /** @type {any[]} */ const out = [];
  for (const r of rows) {
    if (r.storyHash == null) { out.push(r); continue; }
    const first = seen.get(r.storyHash);
    if (first) { first.sources = [...(first.sources ?? [first.feedName]), r.feedName]; first.duplicateKeys = [...(first.duplicateKeys ?? []), r.key]; continue; }
    const copy = { ...r };
    seen.set(r.storyHash, copy);
    out.push(copy);
  }
  return out;
}

/** Sorts loaded rows by a column (0.7.18); the filter panel sorts in the library instead. */
export function sortRows(/** @type {any[]} */ rows, /** @type {string} */ column, asc = false) {
  const key = (/** @type {any} */ r) => (column === 'title' ? String(r.name ?? '').toLowerCase() : column === 'feed' ? String(r.feedName ?? '').toLowerCase() : column === 'length' ? Number(r.words ?? 0) : Number(r.publishedAt ?? 0));
  return [...rows].sort((a, b) => { const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * (asc ? 1 : -1); });
}
