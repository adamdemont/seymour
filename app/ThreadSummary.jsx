// Summarize new replies (8.2.2): a hot thread's new replies in a few points instead of
// reading them all, by the browser's own summarizer, on the device (app/Summary.jsx).
// Offered from three new replies.

import { t } from '@core/catalog.js';
import { Summary } from './Summary.jsx';
import { repliesText, AT_LEAST } from './thread-summary.js';

/** @param {{ title: string, replies: { author: string | null, html: string }[] }} props */
export function ThreadSummary({ title, replies }) {
  const n = replies.length;
  if (n < AT_LEAST) return null;
  return (
    <Summary on={`${title}:${n}`} context={`New replies in the forum thread "${title}"`} text={() => repliesText(replies)} cls="fr-thread" titleId="fr-summary-title"
      words={{ button: t('frame.thread.summarize', { n }), working: t('frame.thread.summarizing'), title: t('frame.thread.summaryTitle', { n }), note: t('frame.thread.summaryNote') }} />
  );
}
