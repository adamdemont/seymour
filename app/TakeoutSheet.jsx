// Take it all out (R15 step 5; prototype round 7): the sheet that says what the one zip
// holds, how much of each, the downloaded episodes to tick if you want them, then makes
// it (app/takeout.js) and saves it to your downloads.

import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { t, num } from '@core/catalog.js';
import { useWords } from './words.js';
import { Icon } from './Icon.jsx';
import { download } from './reading.js';
import { library } from './library.js';

export const takingOut = signal(false);

/** A size in words: 48 MB. @param {number} bytes */
const sizeWords = (bytes) => (bytes >= 1e9 ? t('frame.out.gb', { n: num(Math.round(bytes / 1e8) / 10) }) : t('frame.out.mb', { n: num(Math.max(1, Math.round(bytes / 1e6))) }));

/** The parts, in the zip's order, with the count each shows. */
const PARTS = /** @type {[string, string, string | null][]} */ ([
  ['README.html', 'readme', null], ['sources.opml', 'sources', 'sources'], ['notes/', 'notes', 'notes'], ['journal/', 'journal', 'journal'],
  ['tasks.csv · tasks.json', 'tasksCsv', 'tasks'], ['projects/', 'projects', null], ['events.ics', 'events', 'events'], ['favorites.html', 'favorites', 'favorites'], ['history.csv', 'history', 'history'],
]);

/** Drawn once its words are in (app/words.js). */
export function TakeoutSheet() {
  return useWords('takeout') ? <TakeoutSheetHere /> : null;
}

function TakeoutSheetHere() {
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const closing = useRef(0);
  const open = takingOut.value;
  const [counts, setCounts] = useState(/** @type {Record<string, number> | null} */ (null));
  const [media, setMedia] = useState(false);
  const [step, setStep] = useState(/** @type {string | null} */ (null));
  const [done, setDone] = useState(/** @type {string | null} */ (null));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) { closing.current += 1; d.close(); }
    setStep(null); setDone(null); setFailed(false); setMedia(false); setCounts(null);
    if (open) library.query('takeout.counts').then((/** @type {any} */ c) => setCounts(c), () => setCounts({}));
  }, [open]);
  const close = () => { if (!step) takingOut.value = false; };
  const closed = () => { if (closing.current > 0) { closing.current -= 1; return; } takingOut.value = false; };
  const go = async () => {
    setFailed(false);
    try {
      const { takeAllOut } = await import('./takeout.js'); // the zip's writer loads only when it's wanted
      const made = await takeAllOut({ media, onStep: setStep });
      download(made.name, made.blob, 'application/zip');
      setDone(made.name);
    } catch (e) {
      console.error('Take it all out', e);
      setFailed(true);
    }
    setStep(null);
  };
  return (
    <dialog ref={ref} class="fr-sheet" aria-labelledby="fr-out-title" onClose={closed} onCancel={(e) => { if (step) e.preventDefault(); else close(); }}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-out-title">{t('frame.out.title')}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={close} disabled={Boolean(step)}><Icon name="close" /></button>
      </div>
      <div class="fr-sheet__body">
        <p>{t('frame.out.lead')}</p>
        <ul class="fr-out-parts">
          {PARTS.map(([file, key, count]) => (
            <li key={file}>
              <code>{file}</code>
              <span class="fr-hint">{t(`frame.out.part.${key}`)}{count && counts ? ` ${t('frame.out.count', { n: counts[count] ?? 0 })}` : ''}</span>
            </li>
          ))}
        </ul>
        {Boolean(counts?.audio) && (
          <label class="fr-setrow fr-out-media">
            <input type="checkbox" checked={media} disabled={Boolean(step)} onChange={(e) => setMedia(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
            <span>{t('frame.out.media', { n: counts?.audio ?? 0, size: sizeWords(counts?.audioBytes ?? 0) })}</span>
          </label>
        )}
        <p class="fr-hint">{t('frame.out.never')} {t('frame.out.backupHint')}</p>
        {step && <p class="fr-hint" role="status" aria-busy="true">{t('frame.out.making', { what: step })}</p>}
        {done && <p role="status">{t('frame.out.done', { name: done })}</p>}
        {failed && <p class="fr-error" role="alert">{t('frame.out.failed')}</p>}
        <div class="fr-toolbar">
          <button type="button" class="fr-btn fr-btn--primary" onClick={go} disabled={Boolean(step) || !counts}>{t('frame.out.go')}</button>
          <button type="button" class="fr-btn fr-btn--quiet" onClick={close} disabled={Boolean(step)}>{done ? t('frame.close') : t('frame.post.cancel')}</button>
        </div>
      </div>
    </dialog>
  );
}
