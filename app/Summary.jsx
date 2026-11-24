// Summaries on the device (8.2.2 a thread's new replies; 6.9 an article): a few points by
// the browser's own summarizer (Chrome and Edge on a computer have one), never through
// Seymour's servers or anyone else's. Where the browser has none, or can't run it, there's
// no button. Its summarizer is a large download the first time, so that's asked first.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { Icon } from './Icon.jsx';
import { pointsOf } from './thread-summary.js';

const api = () => /** @type {any} */ (globalThis).Summarizer;
const OPTIONS = { type: 'key-points', format: 'plain-text', length: 'short' };

/**
 * @typedef {{ button: string, working: string, title: string, note: string }} SummaryWords
 * @param {{ on: string, context: string, text: () => string, words: SummaryWords, cls: string, titleId: string }} props
 *   on: what's summarized, so a new one starts over; context: what the summarizer is told it reads;
 *   cls: the class its button row and its points take (cls + '__summarize', cls + '__summary').
 */
export function Summary({ on, context, text, words, cls, titleId }) {
  const [can, setCan] = useState(/** @type {'no' | 'yes' | 'download'} */ ('no'));
  const [state, setState] = useState(/** @type {'idle' | 'asking' | 'working' | 'failed'} */ ('idle'));
  const [got, setGot] = useState(/** @type {number | null} */ (null));
  const [points, setPoints] = useState(/** @type {string[] | null} */ (null));
  useEffect(() => {
    let alive = true;
    setPoints(null);
    setState('idle');
    const S = api();
    if (typeof S?.availability !== 'function') { setCan('no'); return undefined; }
    S.availability(OPTIONS).then((/** @type {string} */ a) => { if (alive) setCan(a === 'unavailable' ? 'no' : a === 'available' ? 'yes' : 'download'); }).catch(() => { if (alive) setCan('no'); });
    return () => { alive = false; };
  }, [on]);
  if (can === 'no') return null;
  const go = async () => {
    setState('working');
    try {
      const s = await api().create({ ...OPTIONS, sharedContext: context,
        monitor: (/** @type {EventTarget} */ m) => m.addEventListener('downloadprogress', (/** @type {any} */ e) => setGot(Math.round((e.loaded ?? 0) * 100))) });
      setCan('yes');
      setGot(null);
      try {
        setPoints(pointsOf(String(await s.summarize(text()))));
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
      <section class={`${cls}__summary`} aria-labelledby={titleId}>
        <h2 class="fr-label" id={titleId}>{words.title}</h2>
        <ul>{points.map((p, i) => <li key={i}>{p}</li>)}</ul>
        <p class="fr-hint">{words.note}</p>
      </section>
    );
  }
  if (state === 'asking') {
    return (
      <div class={`${cls}__summarize`} role="group" aria-label={words.button}>
        <p class="fr-hint">{t('frame.thread.summaryDownload')}</p>
        <button type="button" class="fr-btn" onClick={go}>{t('frame.thread.summaryGetIt')}</button>
        <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setState('idle')}>{t('frame.thread.summaryNotNow')}</button>
      </div>
    );
  }
  return (
    <p class={`${cls}__summarize`}>
      <button type="button" class="fr-btn fr-btn--quiet" aria-busy={state === 'working'} disabled={state === 'working'} onClick={can === 'download' ? () => setState('asking') : go}>
        <Icon name="digest" />{state !== 'working' ? words.button : got != null ? t('frame.thread.summaryGetting', { n: got }) : words.working}
      </button>
      {state === 'failed' && <span class="fr-hint" role="status">{t('frame.thread.summaryFailed')}</span>}
    </p>
  );
}
