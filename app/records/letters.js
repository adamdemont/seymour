// Cover letters (Résumé > Cover letters, December 16): a letter kept once with blanks that each
// application fills in. Blanks: {Organization}, {Job title}, {Hiring manager}, {Today} and
// {My name}. A blank with nothing to fill it stays as typed, so it's easy to spot.

export const BLANKS = ['{Organization}', '{Job title}', '{Hiring manager}', '{Today}', '{My name}'];

/**
 * A letter with its blanks filled in.
 * @param {string} text @param {{ org?: string | null, title?: string | null, manager?: string | null, me?: string | null, today?: Date }} v
 */
export function fillLetter(text, v) {
  const day = (v.today ?? new Date()).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  /** @type {Record<string, string | null | undefined>} */ const by = {
    '{organization}': v.org, '{job title}': v.title, '{hiring manager}': v.manager || 'Hiring Manager', '{today}': day, '{my name}': v.me,
  };
  return text.replace(/\{(organization|job title|hiring manager|today|my name)\}/gi, (m) => by[m.toLowerCase()] || m);
}
