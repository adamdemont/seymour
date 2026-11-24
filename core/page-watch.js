// Pages without feeds (6.10): a page watched for changes. Each check reads the page's main
// text (or all of it, where there's no article in it), splits it into paragraphs and keeps
// a short fingerprint of each; when they differ from last time, what's new is told apart
// from what stayed. Pure; app/page-watch.js fetches and keeps.

/** At most this many paragraphs' fingerprints are kept (synced with the source). */
export const KEPT = 400;

/** A text's paragraphs worth comparing: trimmed, spaces evened out, the empty and the tiny left out. @param {string} text */
export const paragraphsOf = (text) => String(text ?? '').split(/\n\s*\n|\n/).map((p) => p.replace(/\s+/g, ' ').trim()).filter((p) => p.length >= 3);

/** A page's paragraphs from its cleaned markup: one a block (paragraph, heading, list item, row), its words only. @param {string} html */
export const paragraphsOfHtml = (html) => paragraphsOf(String(html ?? '')
  .replace(/<\/(p|li|h[1-6]|tr|div|blockquote|pre|dd|dt|figcaption|section|article)>|<br\s*\/?>/gi, '\n')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'"));

/** A short fingerprint (FNV-1a, 32 bits) of a paragraph, as 8 hex characters. Numbers that change on every load (a clock, a counter) still count. @param {string} s */
export function fingerprint(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

/**
 * What changed since the fingerprints kept: the paragraphs that are new, how many went,
 * and the fingerprints to keep now. Nothing kept yet: the first look, no change.
 * @param {string[] | null | undefined} was
 * @param {string[]} paragraphs
 * @returns {{ first: boolean, same: boolean, added: string[], gone: number, prints: string[] }}
 */
export function compare(was, paragraphs) {
  const prints = paragraphs.map(fingerprint).slice(0, KEPT);
  if (!Array.isArray(was) || !was.length) return { first: true, same: false, added: [], gone: 0, prints };
  const before = new Set(was);
  const now = new Set(prints);
  const same = was.length === prints.length && was.every((p, i) => p === prints[i]);
  const added = paragraphs.slice(0, KEPT).filter((p, i) => !before.has(prints[i]));
  const gone = was.filter((p) => !now.has(p)).length;
  return { first: false, same, added, gone, prints };
}

/** The whole page's fingerprint: the id of this version of it. @param {string[]} prints */
export const versionOf = (prints) => fingerprint(prints.join(''));
