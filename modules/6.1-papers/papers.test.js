// The Papers module with the core (docs/modules/6.1-papers.md): detection by arXiv's and
// bioRxiv's addresses and by journals' DOIs (6.1), what it reads from each item (6.1.1:
// authors, DOI, PDF, journal, abstract), names last first, and citations as BibTeX and RIS.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setCatalog } from '../../core/catalog.js';
import { registerModule, resetModules, detectType, moduleWords, itemType, moduleSettings, moduleSections, refineItems, feedTypes } from '../../core/modules.js';
import { parseFeed } from '../../core/feed-parse.js';
import en from '../../app/catalog/en.js';
import blogs from '../1.1-blogs/module.js';
import papers from './module.js';
import settings from './settings.js';
import { paperOf, doiIn, arxivIdOf, abstractOf, lastNameFirst } from './paper.js';
import { bibtex, ris, citeKey } from './citation.js';

resetModules();
registerModule(blogs);
registerModule(papers);
setCatalog('en-US', { ...en, ...moduleWords() });

// arXiv's RSS since 2024: every author in one dc:creator, the abstract after its announcement.
const ARXIV = `<?xml version="1.0" encoding="UTF-8"?><rss xmlns:arxiv="http://arxiv.org/schemas/atom" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:atom="http://www.w3.org/2005/Atom" version="2.0">
<channel><title>cs.DL updates on arXiv.org</title><link>http://rss.arxiv.org/rss/cs.DL</link><description>cs.DL updates</description>
<item><title>Reading Feeds at Scale</title><link>https://arxiv.org/abs/2411.01234</link><description>arXiv:2411.01234v1 Announce Type: new
Abstract: We study how people read feeds &amp; why.</description><guid isPermaLink="false">oai:arXiv.org:2411.01234v1</guid><category>cs.DL</category><pubDate>Mon, 04 Nov 2026 00:00:00 -0500</pubDate><arxiv:announce_type>new</arxiv:announce_type><dc:creator>Ada Lovelace, Alan Turing, Grace Hopper</dc:creator></item>
<item><title>A Note</title><link>https://arxiv.org/abs/2411.05678</link><description>arXiv:2411.05678v2 Announce Type: replace
Abstract: Short.</description><guid isPermaLink="false">oai:arXiv.org:2411.05678v2</guid><pubDate>Mon, 04 Nov 2026 00:00:00 -0500</pubDate><dc:creator>Edsger Dijkstra</dc:creator></item>
</channel></rss>`;
// A journal's RSS 1.0 feed, with PRISM's elements (as Nature's are).
const JOURNAL = `<?xml version="1.0" encoding="UTF-8"?><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns="http://purl.org/rss/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:prism="http://prismstandard.org/namespaces/basic/2.0/">
<channel rdf:about="https://www.nature.example/journal.rss"><title>A Journal</title><link>https://www.nature.example/journal</link><description>Papers</description></channel>
${[1, 2, 3].map((n) => `<item rdf:about="https://www.nature.example/articles/s4158${n}"><title>Pitchers trap ${n === 1 ? '{many}' : 'more'} ants</title><link>https://www.nature.example/articles/s4158${n}</link><description>&lt;p&gt;Abstract ${n}.&lt;/p&gt;</description>
<dc:creator>María José Núñez</dc:creator><dc:creator>Ben Okafor</dc:creator><dc:date>2026-10-0${n}</dc:date><prism:doi>10.1038/s4158${n}-026-0001-${n}</prism:doi><prism:publicationName>A Journal</prism:publicationName><prism:volume>640</prism:volume><prism:number>8</prism:number><prism:startingPage>10${n}</prism:startingPage><prism:endingPage>11${n}</prism:endingPage></item>`).join('')}
</rdf:RDF>`;

test('6.1: arXiv\'s and bioRxiv\'s feeds are Papers by their address, a journal\'s by its DOIs; their items are Papers', () => {
  const arxiv = parseFeed(ARXIV, { url: 'https://rss.arxiv.org/rss/cs.DL' });
  assert.deepEqual(detectType({ url: 'https://rss.arxiv.org/rss/cs.DL', feed: arxiv }), { type: 'Papers', itemType: 'Paper', reason: 'arXiv’s new papers' });
  assert.equal(detectType({ url: 'http://export.arxiv.org/api/query?search_query=cat:cs.DL', feed: arxiv }).reason, 'arXiv’s new papers');
  assert.equal(detectType({ url: 'https://connect.biorxiv.org/biorxiv_xml/ecology', feed: arxiv }).reason, 'bioRxiv’s new preprints');
  const journal = parseFeed(JOURNAL, { url: 'https://www.nature.example/journal.rss' });
  assert.equal(detectType({ url: 'https://www.nature.example/journal.rss', feed: journal }).reason, 'DOIs on 3 of 3 items');
  const blog = parseFeed('<?xml version="1.0"?><rss version="2.0"><channel><title>B</title><item><title>a</title><link>https://b.example/1</link></item><item><title>b</title><link>https://b.example/2</link></item><item><title>c</title><link>https://doi.org/10.1000/xyz</link></item></channel></rss>');
  assert.equal(detectType({ url: 'https://b.example/feed', feed: blog }).type, 'Blogs', 'one DOI in three isn\'t a journal');
  assert.deepEqual(feedTypes().map((f) => f.type), ['Papers', 'Blogs']);
  assert.equal(itemType('Paper')?.layout, 'magazine');
  assert.equal(itemType('Paper')?.snippetSetting, 'papers_abstract');
});

test('6.1.1: each paper\'s authors, DOI, PDF and journal, and arXiv\'s abstract without its announcement', async () => {
  const arxiv = parseFeed(ARXIV, { url: 'https://rss.arxiv.org/rss/cs.DL' });
  await refineItems(arxiv.items, arxiv, { itemType: 'Paper', platform: null });
  const [first, second] = arxiv.items;
  assert.deepEqual(first.details, { paper: { authors: ['Ada Lovelace', 'Alan Turing', 'Grace Hopper'], doi: '10.48550/arXiv.2411.01234', pdf: 'https://arxiv.org/pdf/2411.01234', journal: 'arXiv', arxiv: '2411.01234', volume: null, issue: null, pages: null } });
  assert.equal(first.author, 'Ada Lovelace et al.');
  assert.equal(first.summary, 'We study how people read feeds &amp; why.'.replace('&amp;', '&'));
  assert.equal(second.author, 'Edsger Dijkstra');
  const journal = parseFeed(JOURNAL, { url: 'https://www.nature.example/journal.rss' });
  await refineItems(journal.items, journal, { itemType: 'Paper', platform: null });
  assert.deepEqual(/** @type {any} */ (journal.items[0].details).paper, { authors: ['María José Núñez', 'Ben Okafor'], doi: '10.1038/s41581-026-0001-1', pdf: null, journal: 'A Journal', arxiv: null, volume: '640', issue: '8', pages: '101–111' });
  assert.equal(journal.items[0].author, 'María José Núñez and Ben Okafor');
  // A blog's items are left alone.
  const blog = parseFeed(ARXIV);
  await refineItems(blog.items, blog, { itemType: 'Article', platform: null });
  assert.equal(blog.items[0].details, undefined);
  // The pieces.
  assert.equal(doiIn('doi:10.1000/182.'), '10.1000/182');
  assert.equal(doiIn('https://doi.org/10.1101%2F2026.01.01.123456'), '10.1101/2026.01.01.123456');
  assert.equal(arxivIdOf('https://arxiv.org/pdf/2411.01234v3'), '2411.01234');
  assert.equal(arxivIdOf('oai:arXiv.org:hep-th/9901001v1'), 'hep-th/9901001');
  assert.equal(abstractOf('Plain abstract.'), 'Plain abstract.');
  assert.equal(paperOf({ ...arxiv.items[0], url: 'https://www.biorxiv.org/content/10.1101/2026.01.01.123456v1', externalId: 'x', extra: {} }).pdf, 'https://www.biorxiv.org/content/10.1101/2026.01.01.123456v1.full.pdf');
  assert.equal(lastNameFirst('Ada Lovelace'), 'Lovelace, Ada');
  assert.equal(lastNameFirst('Martin Luther King Jr.'), 'King Jr., Martin Luther');
  assert.equal(lastNameFirst('Lovelace, Ada'), 'Lovelace, Ada');
  assert.equal(lastNameFirst('Plato'), 'Plato');
});

test('6.1.1: citations as BibTeX and RIS, with LaTeX\'s special characters escaped', () => {
  const paper = { authors: ['María José Núñez', 'Ben Okafor'], doi: '10.1038/s41581-026-0001-1', pdf: null, journal: 'A Journal & Co', arxiv: null, volume: '640', issue: '8', pages: '101–111' };
  const c = { title: 'Pitchers trap {many} ants: 100% of them_', url: 'https://www.nature.example/articles/s41581', publishedAt: Date.UTC(2026, 9, 1), summary: '<p>Abstract &amp; more.</p>', paper };
  assert.equal(citeKey(c), 'nunez2026pitchers');
  assert.equal(bibtex(c), `@article{nunez2026pitchers,
  title = {Pitchers trap \\{many\\} ants: 100\\% of them\\_},
  author = {María José Núñez and Ben Okafor},
  journal = {A Journal \\& Co},
  year = {2026},
  volume = {640},
  number = {8},
  pages = {101--111},
  doi = {10.1038/s41581-026-0001-1},
  url = {https://www.nature.example/articles/s41581}
}
`);
  assert.equal(ris(c), ['TY  - JOUR', 'TI  - Pitchers trap {many} ants: 100% of them_', 'AU  - María José Núñez', 'AU  - Ben Okafor', 'T2  - A Journal & Co', 'PY  - 2026', 'DA  - 2026/10/01', 'VL  - 640', 'IS  - 8', 'SP  - 101', 'EP  - 111', 'DO  - 10.1038/s41581-026-0001-1', 'UR  - https://www.nature.example/articles/s41581', 'AB  - Abstract & more.', 'ER  - ', ''].join('\r\n'));
  const preprint = bibtex({ title: 'Reading Feeds at Scale', url: 'https://arxiv.org/abs/2411.01234', publishedAt: Date.UTC(2026, 10, 4), paper: { authors: ['Ada Lovelace'], doi: '10.48550/arXiv.2411.01234', pdf: null, journal: 'arXiv', arxiv: '2411.01234', volume: null, issue: null, pages: null } });
  assert.match(preprint, /^@misc\{lovelace2026reading,/);
  assert.match(preprint, /eprint = \{2411\.01234\},\n {2}archivePrefix = \{arXiv\}/);
  assert.doesNotMatch(preprint, /journal =/);
});

test('6.1.1: the Papers settings and their defaults', () => {
  assert.deepEqual(settings.map((s) => [s.key, s.fallback]), [['papers_abstract', 'two'], ['papers_pdf', 'viewer'], ['papers_citation', 'bibtex'], ['papers_author_names', 'published']]);
  assert.ok(moduleSettings().every((s) => s.section === 'papers'));
  assert.deepEqual(moduleSections(), ['papers']);
});
