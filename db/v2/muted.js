// Muted words (0.12): a phrase, everywhere or in some sections, for good or until a date.
// An item that matches folds to one line in its section's list ("Muted: 1 post about
// election"), and stays out of Home and the counts' "new" lines. Matching is on the title,
// the author and the summary, ignoring case and accents; whole words unless you ask for
// any match. Lists call `mutedFor` on the rows they show, so nothing is stored per item.

/** @typedef {{ Phrase: string, WholeWord: number, Sections: string | null, ExpiresAt: number | null }} MutedWord */

const fold = (/** @type {string} */ s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const escape = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The muted words in force now, compiled once per list.
 * @param {any} db
 * @param {number} now
 * @returns {{ phrase: string, sections: string[] | null, re: RegExp }[]}
 */
export function activeMutes(db, now) {
  return compileMutes(db.selectObjects('SELECT Phrase, WholeWord, Sections, ExpiresAt FROM MutedWords WHERE TrashedAt IS NULL AND (ExpiresAt IS NULL OR ExpiresAt > ?)', [now]));
}

/**
 * Muted words as read from the library (the page reads them with the muted.active query),
 * ready to match.
 * @param {MutedWord[]} words
 * @returns {{ phrase: string, sections: string[] | null, re: RegExp }[]}
 */
export function compileMutes(words) {
  return words
    .map((/** @type {MutedWord} */ m) => {
      const p = escape(fold(m.Phrase.trim()));
      return { phrase: m.Phrase.trim(), sections: m.Sections ? JSON.parse(m.Sections) : null, re: new RegExp(m.WholeWord ? `(?<![\\p{L}\\p{N}])${p}(?![\\p{L}\\p{N}])` : p, 'u') };
    })
    .filter((m) => m.phrase);
}

/**
 * Which of these rows are muted, and by which phrase.
 * @param {{ phrase: string, sections: string[] | null, re: RegExp }[]} mutes from activeMutes
 * @param {{ id: number, section: string, title: string, author?: string | null, summary?: string | null }[]} rows
 * @returns {Map<number, string>} item id -> the phrase that muted it
 */
export function mutedFor(mutes, rows) {
  const out = new Map();
  if (!mutes.length) return out;
  for (const r of rows) {
    const text = fold(`${r.title}\n${r.author ?? ''}\n${(r.summary ?? '').replace(/<[^>]+>/g, ' ')}`);
    const hit = mutes.find((m) => (!m.sections || m.sections.includes(r.section)) && m.re.test(text));
    if (hit) out.set(r.id, hit.phrase);
  }
  return out;
}
