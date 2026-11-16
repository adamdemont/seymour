// The Journal as Markdown (R12 step 2; modules/journal.md, 14.3): each entry under its day,
// oldest first, with its title, status, tags and what it links to, its text as written.

/**
 * @typedef {{ title?: string | null, date: string, status: string, body: string, tags?: string[], links?: { name: string | null, url: string }[] }} JournalOut
 */

/** One entry. @param {JournalOut} e */
function entry(e) {
  const out = [`## ${e.date}${e.title?.trim() ? ` · ${e.title.trim()}` : ''}`, ''];
  const facts = [];
  if (e.status === 'Draft') facts.push('Draft');
  if (e.tags?.length) facts.push(e.tags.map((g) => `#${g}`).join(' '));
  if (facts.length) out.push(`*${facts.join(' · ')}*`, '');
  if (e.body.trim()) out.push(e.body.trim(), '');
  if (e.links?.length) out.push('Linked to:', ...e.links.map((l) => `- [${(l.name ?? l.url).replace(/[[\]]/g, '')}](${l.url})`), '');
  return out.join('\n');
}

/**
 * Entries as one Markdown file, oldest day first.
 * @param {JournalOut[]} entries @param {{ title?: string }} [o]
 */
export function journalMarkdown(entries, { title = 'Journal' } = {}) {
  const sorted = [...entries].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return [`# ${title}`, '', ...sorted.map(entry)].join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}
