// Is this feed a stream of papers? (6.1; docs/modules/6.1-papers.md) arXiv's feeds by
// their address, bioRxiv's and medRxiv's too, and a journal's by its items: most of them
// carry a DOI (PRISM's or Dublin Core's elements, or a doi.org link).

import { t } from '../../core/catalog.js';
import { paperOf } from './paper.js';

/** @param {import('../../core/modules.js').DetectAbout} about */
export function detect({ url, feed }) {
  let host = '';
  let path = '';
  try { const u = new URL(url); host = u.hostname.toLowerCase(); path = u.pathname; } catch { /* not an address */ }
  if (/^(rss\.|export\.)?arxiv\.org$/.test(host) && /^\/(rss|atom|api)\b/.test(path)) return t('papers.reason.arxiv');
  if (/^connect\.(biorxiv|medrxiv)\.org$/.test(host)) return t('papers.reason.preprints', { site: host.includes('medrxiv') ? 'medRxiv' : 'bioRxiv' });
  const total = feed.items.length;
  if (total < 3) return null;
  const withDoi = feed.items.filter((it) => paperOf(it).doi !== null).length;
  return withDoi * 10 >= total * 6 ? t('papers.reason.doi', { n: withDoi, total }) : null;
}
