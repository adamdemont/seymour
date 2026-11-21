// New since you were last here, as a section shows it (round 9, item 4; app/since.js):
// a line under the heading with how many and Jump to where I left off, and the line drawn
// in a newest-first list where the new ones end.

import { t } from '@core/catalog.js';
import { when, exact } from '@core/time.js';
import { visitSince, isNew, deviceName } from './since.js';

/** When you were last here, in words, with the device when it was another. @param {string} section */
function lastWords(section) {
  const s = visitSince.value[section];
  if (!s) return '';
  return s.device && s.device !== deviceName ? t('frame.since.whenOn', { when: when(s.at), device: s.device }) : when(s.at);
}

/** Brings the line into view, or the last new row when there's no line. */
function jump() {
  const line = document.querySelector('.fr-since-line');
  const news = document.querySelectorAll('.is-new');
  const to = line ?? news[news.length - 1];
  to?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

/** Under a section's heading: how many arrived since you were last here. @param {{ section: string, rows: any[], arrived: (row: any) => number | null | undefined }} props */
export function SinceNote({ section, rows, arrived }) {
  const n = rows.filter((r) => isNew(section, arrived(r))).length;
  const s = visitSince.value[section];
  if (!n || !s) return null;
  return (
    <p class="fr-since-note" role="status">
      <span title={exact(s.at)}>{t('frame.since.note', { n, last: lastWords(section) })}</span>
      <button type="button" class="fr-link" onClick={jump}>{t('frame.since.jump')}</button>
    </p>
  );
}

/** The line where the new ones end: a list item, a table row across its columns, or a block. @param {{ section: string, cols?: number, as?: 'li' | 'div' }} props */
export function SinceLine({ section, cols, as = 'li' }) {
  const words = t('frame.since.line', { last: lastWords(section) });
  if (cols) return <tr class="fr-since-line" aria-label={words}><td colSpan={cols}><span>{words}</span></td></tr>;
  if (as === 'div') return <div class="fr-since-line" role="separator" aria-label={words}><span>{words}</span></div>;
  return <li class="fr-since-line" role="separator" aria-label={words}><span>{words}</span></li>;
}

/**
 * A list's rows with the line before row `line` (-1 for none), for a view's map.
 * @template T @param {T[]} rows @param {number} line @param {import('preact').JSX.Element} lineEl @param {(row: T, i: number) => any} render
 */
export function withLine(rows, line, lineEl, render) {
  return rows.map((r, i) => (i === line ? [lineEl, render(r, i)] : render(r, i)));
}
