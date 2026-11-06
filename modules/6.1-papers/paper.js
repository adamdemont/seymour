// What a paper's feed item says about it (6.1.1): its authors, DOI, PDF, journal and
// arXiv number, from arXiv's feeds, bioRxiv's and medRxiv's, and journals' feeds with
// PRISM or Dublin Core elements (Nature, Elsevier, Springer, Wiley, PLOS...). Kept in
// ItemBodies.Details. Small and with no imports, since detection uses it.

/** @typedef {{ authors: string[], doi: string | null, pdf: string | null, journal: string | null, arxiv: string | null, volume: string | null, issue: string | null, pages: string | null }} Paper */

/** An element's words, however the reader kept it (a string, a text node, a list of them). */
export function textOf(/** @type {unknown} */ v) {
  if (v == null) return null;
  if (Array.isArray(v)) return textOf(v[0]);
  if (typeof v === 'object') {
    const o = /** @type {Record<string, unknown>} */ (v);
    return textOf(o['#'] ?? o['#cdata'] ?? o['@rdf:resource'] ?? null);
  }
  const s = String(v).replace(/\s+/g, ' ').trim();
  return s || null;
}

/** A DOI in some text or an address: 10.1038/s41586-026-01234-5, without a trailing full stop. */
export function doiIn(/** @type {string | null | undefined} */ s) {
  if (!s) return null;
  let raw = String(s);
  try { raw = decodeURIComponent(raw); } catch { /* kept as it is */ }
  const m = /\b(10\.\d{4,9}\/[^\s"<>]+)/i.exec(raw);
  return m ? m[1].replace(/[.,;)\]]+$/, '') : null;
}

/** arXiv's number for a paper from its address or id: 2411.01234v2 is 2411.01234, and old ones like hep-th/9901001. */
export function arxivIdOf(/** @type {string | null | undefined} */ s) {
  if (!s) return null;
  const m = /arxiv\.org\/(?:abs|pdf|html)\/((?:\d{4}\.\d{4,5})|(?:[a-z-]+(?:\.[A-Z]{2})?\/\d{7}))(?:v\d+)?/i.exec(String(s)) ?? /^(?:oai:arXiv\.org:|arXiv:)((?:\d{4}\.\d{4,5})|(?:[a-z-]+(?:\.[A-Z]{2})?\/\d{7}))/i.exec(String(s));
  return m ? m[1] : null;
}

const PREPRINTS = /^(www\.)?(biorxiv|medrxiv)\.org$/i;

/**
 * A paper from a feed's item.
 * @param {import('../../core/feed-parse.js').ParsedItem} item
 * @returns {Paper}
 */
export function paperOf(item) {
  const x = /** @type {Record<string, unknown>} */ (item.extra ?? {});
  const arxiv = arxivIdOf(item.url) ?? arxivIdOf(item.externalId);
  /** @type {string[]} */ let authors = item.authors?.length ? [...item.authors] : [];
  if (!authors.length && item.author) {
    // arXiv names every author in one element, between commas; a journal's single name
    // can hold a comma itself ("Lovelace, Ada"), so only arXiv's are split.
    authors = arxiv ? item.author.split(/\s*,\s*(?:and\s+)?|\s+and\s+/).map((a) => a.trim()).filter(Boolean) : [item.author];
  }
  let host = '';
  try { host = item.url ? new URL(item.url).hostname : ''; } catch { /* no address */ }
  const pdfEnclosure = item.enclosure && /pdf/i.test(item.enclosure.type ?? item.enclosure.url) ? item.enclosure.url : null;
  return {
    authors: authors.slice(0, 500),
    doi: doiIn(textOf(x['prism:doi'])) ?? doiIn(textOf(x['dc:identifier'])) ?? (/^(dx\.)?doi\.org$/i.test(host) ? doiIn(item.url) : null) ?? (arxiv && !arxiv.includes('/') ? `10.48550/arXiv.${arxiv}` : null),
    pdf: pdfEnclosure ?? (arxiv ? `https://arxiv.org/pdf/${arxiv}` : null) ?? (PREPRINTS.test(host) && item.url ? `${item.url.replace(/[?#].*$/, '').replace(/\.full$/, '')}.full.pdf` : null),
    journal: textOf(x['prism:publicationName']) ?? textOf(x['dc:source']) ?? (arxiv ? 'arXiv' : PREPRINTS.test(host) ? (/medrxiv/i.test(host) ? 'medRxiv' : 'bioRxiv') : null),
    arxiv,
    volume: textOf(x['prism:volume']),
    issue: textOf(x['prism:number']),
    pages: [textOf(x['prism:startingPage']), textOf(x['prism:endingPage'])].filter(Boolean).join('–') || null,
  };
}

/**
 * arXiv's feeds start each abstract with its number and how it was announced; the
 * abstract itself is what's after "Abstract:".
 */
export function abstractOf(/** @type {string | null} */ summary) {
  if (!summary) return summary;
  const m = /^\s*(?:<p>)?\s*arXiv:\S+\s+Announce Type:\s*[\w-]+\s*(?:<br\s*\/?>)?\s*Abstract:\s*/i.exec(summary);
  return m ? summary.slice(m[0].length) : summary;
}

/** "Ada Lovelace" as "Lovelace, Ada"; a name that already has a comma is kept. */
export function lastNameFirst(/** @type {string} */ name) {
  const n = name.trim();
  if (n.includes(',') || !n.includes(' ')) return n;
  const parts = n.split(/\s+/);
  // A suffix stays with the last name: "Martin Luther King Jr." → "King Jr., Martin Luther".
  const suffix = /^(jr\.?|sr\.?|ii|iii|iv)$/i.test(parts[parts.length - 1]) && parts.length > 2 ? parts.pop() : null;
  const last = parts.pop();
  return `${last}${suffix ? ` ${suffix}` : ''}, ${parts.join(' ')}`;
}
