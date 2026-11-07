// What this module reads from a paper feed's items as they arrive (core/modules.js,
// refine): each paper's authors, DOI, PDF, journal and arXiv number, kept in
// ItemBodies.Details (6.1.1); arXiv's abstracts without the announcement before them;
// and the author column as a list's line reads best, the first author and "et al." past
// two. Runs for every feed's items, so anything not a paper is left alone.

import { t } from '../../core/catalog.js';
import { paperOf, abstractOf } from './paper.js';

/**
 * @param {import('../../core/feed-parse.js').ParsedItem} item
 * @param {import('../../core/feed-parse.js').ParsedFeed} _feed
 * @param {import('../../core/modules.js').RefineAbout} about
 * @returns {Partial<import('../../core/feed-parse.js').ParsedItem> | null}
 */
export default function refine(item, _feed, about) {
  if (about?.itemType !== 'Paper') return null;
  const paper = paperOf(item);
  const [first, second] = paper.authors;
  const author = paper.authors.length > 2 ? t('papers.etAl', { first }) : paper.authors.length === 2 ? t('papers.twoAuthors', { first, second }) : (first ?? item.author);
  return { details: { paper }, author, summary: abstractOf(item.summary), content: abstractOf(item.content) };
}
