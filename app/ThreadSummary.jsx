// Summarize new replies (8.2.2): a hot thread's new replies in a few points instead of
// reading them all, by the browser's own summarizer, on the device (Chrome on a computer has
// one); never through Seymour's servers or anyone else's. Where the browser has none, or
// can't run it, there's no button. Offered from three new replies. The browser's summarizer
// is a large download the first time, so that's asked first.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { Icon } from './Icon.jsx';
import { repliesText, pointsOf, AT_LEAST } from './thread-summary.js';

const api = () => /** @type {any} */ (globalThis).Summarizer;
const OPTIONS = { type: 'key-points', format: 'plain-text', length: 'short' };
/** @param {{ title: string, replies: { author: string | null, html: string }[] }} props */
export function ThreadSummary({ title, replies }) {
  const [can, setCan] = useState(/** @type {'no' | 'yes' | 'download'} */ ('no'));
  const [state, setState] = useState(/** @type {'idle' | 'asking' | 'working' | 'failed'} */ ('idle'));
  const [got, setGot] = useState(/** @type {number | null} */ (null));
  const [points, setPoints] = useState(/** @type {string[] | null} */ (null));
  const n = replies.length;
  useEffect(() => {
    let alive = true;
    setPoints(null);
    setState('idle');
    const S = api();
    if (n < AT_LEAST || typeof S?.availability !== 'function') { setCan('no'); return undefined; }
    S.availability(OPTIONS).then((/** @type {string} */ a) => { if (alive) setCan(a === 'unavailable' ? 'no' : a === 'available' ? 'yes' : 'download'); }).catch(() => { if (alive) setCan('no'); });
    return () => { alive = false; };
  }, [title, n]);
  if (can === 'no') return null;
  const go = async () => {
    setState('working');
    try {
      const s = await api().create({ ...OPTIONS, sharedContext: `New replies in the forum thread "${title}"`,
        monitor: (/** @type {EventTarget} */ m) => m.addEventListener('downloadprogress', (/** @type {any} */ e) => setGot(Math.round((e.loaded ?? 0) * 100))) });
      setCan('yes');
      setGot(null);
      try {
        setPoints(pointsOf(String(await s.summarize(repliesText(replies)))));
        setState('idle');
      } finally {
        s.destroy?.();
      }
    } catch (e) {
      console.warn('Summarize:', /** @type {any} */ (e)?.message ?? String(e));
      setState('failed');
    }
  };
  if (points) {
    return (
      <section class="fr-thread__summary" aria-labelledby="fr-summary-title">
        <h2 class="fr-label" id="fr-summary-title">{t('frame.thread.summaryTitle', { n })}</h2>
        <ul>{points.map((p, i) => <li key={i}>{p}</li>)}</ul>
        <p class="fr-hint">{t('frame.thread.summaryNote')}</p>
      </section>
    );
  }
  if (state === 'asking') {
    return (
      <div class="fr-thread__summarize" role="group" aria-label={t('frame.thread.summarize', { n })}>
        <p class="fr-hint">{t('frame.thread.summaryDownload')}</p>
        <button type="button" class="fr-btn" onClick={go}>{t('frame.thread.summaryGetIt')}</button>
        <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setState('idle')}>{t('frame.thread.summaryNotNow')}</button>
      </div>
    );
  }
  return (
    <p class="fr-thread__summarize">
      <button type="button" class="fr-btn fr-btn--quiet" aria-busy={state === 'working'} disabled={state === 'working'} onClick={can === 'download' ? () => setState('asking') : go}>
        <Icon name="digest" />{state !== 'working' ? t('frame.thread.summarize', { n }) : got != null ? t('frame.thread.summaryGetting', { n: got }) : t('frame.thread.summarizing')}
      </button>
      {state === 'failed' && <span class="fr-hint" role="status">{t('frame.thread.summaryFailed')}</span>}
    </p>
  );
}
