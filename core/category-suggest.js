// Category suggestions (0.21): a category offered for a source you haven't filed, learned
// on this device from where you filed the others. Each filed source lends its words (its
// name, description, site and its newest items' titles) to its category; a new source's
// words then score each category, rarer words counting more. Only a clear winner is
// offered. Pure: the source page asks the library for the words (source.suggestWords).

/** Words too common to tell categories apart. */
const STOP = new Set(('the a an and or of to in on for with from by at as is are was were be it its this that these those your you our we they their '
  + 'how what why when who new news blog feed rss podcast podcasts show episode episodes video videos channel official daily weekly com www org net '
  + 'http https html index page home about more all not but can will just one two get has have had into over out up').split(' '));

/** A category's name as topic-words.json keys it. @param {string} name */
export const topicName = (name) => name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();

/** A text's words worth comparing: lowercased, letters and digits, three letters or more. @param {string | null | undefined} text */
export function wordsOf(text) {
  return String(text ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3 && !STOP.has(w) && !/^\d+$/.test(w));
}

/** A source's words: its name and description, its site's name, and its items' titles. @param {{ name?: string | null, description?: string | null, address?: string | null, titles?: string | null }} s */
export function sourceWords(s) {
  let host = '';
  try { host = new URL(String(s.address ?? '')).hostname.replace(/^(www|feeds?|rss|blog)\./, '').split('.').slice(0, -1).join(' '); } catch { /* a handle, not an address */ }
  // The name and site say the most: they count three times.
  const strong = wordsOf(`${s.name ?? ''} ${host}`);
  return [...strong, ...strong, ...strong, ...wordsOf(s.description), ...wordsOf(s.titles)];
}

/**
 * The category to offer for a source, or null: the one whose filed sources share the most
 * of its rarer words, when it clearly beats the next.
 * @param {{ name?: string | null, description?: string | null, address?: string | null, titles?: string | null }} source
 * @param {{ categoryKey: string, name?: string | null, description?: string | null, address?: string | null, titles?: string | null }[]} filed
 * @param {{ key: string, name: string, plain?: string }[]} categories the ones that can be offered (not in the Trash); plain is
 *   the category's own name when name is a label ("Entertainment › Movies")
 * @param {Record<string, string[]>} [topicWords] core/topic-words.json's words: what commons' standard topics of the
 *   same name cover, lent to a category as its name is, so a new library gets useful suggestions
 * @returns {{ key: string, name: string, score: number } | null}
 */
export function suggestCategory(source, filed, categories, topicWords = {}) {
  const names = new Map(categories.map((c) => [c.key, c.name]));
  /** @type {Map<string, Map<string, number>>} word → category → count */
  const by = new Map();
  /** @param {string} cat @param {string[]} words */
  const lend = (cat, words) => {
    for (const w of new Set(words)) {
      const m = by.get(w) ?? new Map();
      m.set(cat, (m.get(cat) ?? 0) + 1);
      by.set(w, m);
    }
  };
  for (const f of filed) if (names.has(f.categoryKey)) lend(f.categoryKey, sourceWords(f));
  // A category's own name is a word it owns, and so are the words of the standard topic of that name.
  for (const c of categories) lend(c.key, [...wordsOf(c.name), ...(topicWords[topicName(c.plain ?? c.name)] ?? [])]);
  const cats = names.size;
  if (!cats) return null;
  /** @type {Map<string, number>} */ const score = new Map();
  const mine = sourceWords(source);
  const counts = new Map();
  for (const w of mine) counts.set(w, (counts.get(w) ?? 0) + 1);
  for (const [w, n] of counts) {
    const m = by.get(w);
    if (!m) continue;
    // Rarer across categories counts more; a word in every category says nothing.
    const idf = Math.log((cats + 1) / m.size);
    if (idf <= 0) continue;
    for (const [cat, k] of m) score.set(cat, (score.get(cat) ?? 0) + Math.min(n, 3) * Math.log(1 + k) * idf);
  }
  const ranked = [...score].sort((a, b) => b[1] - a[1]);
  const [best, second] = ranked;
  if (!best || best[1] < 1.5 || (second && best[1] < second[1] * 1.5)) return null;
  return { key: best[0], name: /** @type {string} */ (names.get(best[0])), score: Math.round(best[1] * 100) / 100 };
}
