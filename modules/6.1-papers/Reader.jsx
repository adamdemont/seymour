// A paper's part of the reader (6.1.1): its authors, journal and year, DOI and PDF up
// front, above the abstract; and its citation, copied or saved as BibTeX or RIS (Citation
// format). The PDF opens as Open the PDF says: in the browser's viewer, on its site, or
// downloaded through Seymour's relay, so the browser saves it rather than opening it.

import { t } from '../../core/catalog.js';
import { setting } from '../../core/settings.js';
import { notify } from '../../core/notices.js';
import { saveToDevice } from '../../core/offline.js';
import { fileName } from '../../core/formats.js';
import { lastNameFirst } from './paper.js';
import { bibtex, ris } from './citation.js';

/** The paper the refinement kept, or nothing. */
function paperIn(/** @type {any} */ item) {
  try { return JSON.parse(item.details ?? 'null')?.paper ?? null; } catch { return null; }
}

/** @param {{ item: any }} props */
export default function PaperPart({ item }) {
  const paper = /** @type {import('./paper.js').Paper | null} */ (paperIn(item));
  if (!paper) return null;
  const lastFirst = setting('papers_author_names') === 'lastFirst';
  const names = paper.authors.map((a) => (lastFirst ? lastNameFirst(a) : a));
  const year = item.publishedAt ? new Date(item.publishedAt).getUTCFullYear() : null;
  const pdfHow = String(setting('papers_pdf') ?? 'viewer');
  const format = setting('papers_citation') === 'ris' ? 'ris' : 'bibtex';
  const citable = { title: item.name, url: item.url ?? null, publishedAt: item.publishedAt ?? null, summary: item.summary, paper };
  const citation = () => (format === 'ris' ? ris(citable) : bibtex(citable));
  const copy = async () => {
    try { await navigator.clipboard.writeText(citation()); notify(t('papers.reader.copied'), { kind: 'ok' }); } catch { /* no clipboard here: Save still works */ }
  };
  const save = () => saveToDevice(new Blob([citation()], { type: format === 'ris' ? 'application/x-research-info-systems' : 'application/x-bibtex' }), fileName(item.name, format === 'ris' ? 'ris' : 'bib'));
  return (
    <section class="paper" aria-label={t('papers.reader.citation')}>
      {names.length > 0 && <p class="body paper__authors"><span class="sy-visually-hidden">{t('papers.reader.authors')}: </span>{names.join(lastFirst ? '; ' : ', ')}</p>}
      {(paper.journal || year) && <p class="meta paper__journal">{[paper.journal, paper.volume && paper.issue ? `${paper.volume}(${paper.issue})` : paper.volume, paper.pages, year].filter(Boolean).join(' · ')}</p>}
      <div class="paper__links">
        {paper.doi && <a class="sy-btn sy-btn--quiet label" href={`https://doi.org/${encodeURI(paper.doi)}`} target="_blank" rel="noopener noreferrer">{t('papers.reader.doi', { doi: paper.doi })}</a>}
        {paper.pdf && pdfHow === 'viewer' && <a class="sy-btn label" href={paper.pdf} target="_blank" rel="noopener noreferrer">{t('papers.reader.pdf')}</a>}
        {paper.pdf && pdfHow === 'site' && item.url && <a class="sy-btn label" href={item.url} target="_blank" rel="noopener noreferrer">{t('papers.reader.pdfSite')}</a>}
        {paper.pdf && pdfHow === 'download' && <a class="sy-btn label" href={`/api/fetch?url=${encodeURIComponent(paper.pdf)}`} download={fileName(item.name, 'pdf')}>{t('papers.reader.pdfDownload')}</a>}
        <button class="sy-btn sy-btn--quiet label" type="button" onClick={copy}>{t('papers.reader.copy')}</button>
        <button class="sy-btn sy-btn--quiet label" type="button" onClick={save}>{t('papers.reader.save')}</button>
        <span class="caption muted">{format === 'ris' ? t('papers.reader.format.ris') : t('papers.reader.format.bibtex')}</span>
      </div>
    </section>
  );
}
