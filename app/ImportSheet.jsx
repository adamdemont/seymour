// The drop zone and the import sheet (R15 step 1; prototype round 7, approved November 19):
// drop or choose any export file; Seymour works out what it is (app/imports.js) and shows
// what lands where before anything changes; optional parts can be left out; Bring it in
// goes through the import ledger, and Recent imports can undo it for 30 days. A Seymour
// backup goes on to Restore, movie and show history to Movies and shows.

import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { t } from '@core/catalog.js';
import { useWords } from './words.js';
import { when } from '@core/time.js';
import { Icon } from './Icon.jsx';
import { SwitchingButton, SwitchingSheet } from './Switching.jsx';
import { say } from './toast.jsx';
import { navigate } from './router.js';
import { useQuery } from './library.js';
import { addOpen } from './add-open.js';
import { readAny, bringIn, undoImport, OUT_BY_DEFAULT } from './imports.js';

/** The file being brought in, while the sheet is open. */
export const importing = signal(/** @type {File | null} */ (null));
/** A backup dropped here, handed on to Restore (app/BackupCard.jsx). */
export const restoreWith = signal(/** @type {File | null} */ (null));

/** Where an import's things are, to open after. */
const GO = /** @type {Record<string, string>} */ ({ opml: '/following', tasks: '/tasks', links: '/saved', history: '/podcasts', journal: '/journal' });

/** Drawn once its words are in (app/words.js). */
export function DropZone() {
  return useWords('imports') ? <DropZoneHere /> : null;
}

/** Drop an export file here, or choose one. */
function DropZoneHere() {
  const [over, setOver] = useState(false);
  const take = (/** @type {FileList | null | undefined} */ files) => { const f = files?.[0]; if (f) importing.value = f; };
  return (
    <>
      <label class={`fr-drop${over ? ' is-over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer?.files); }}>
        <span class="fr-drop__icon" aria-hidden="true"><Icon name="plus" /></span>
        <span class="fr-drop__text">
          <span class="fr-drop__title">{t('frame.imp.drop')}</span>
          <span class="fr-hint">{t('frame.imp.dropHelp')}</span>
        </span>
        <input type="file" class="sy-visually-hidden" onChange={(e) => { const input = /** @type {HTMLInputElement} */ (e.currentTarget); take(input.files); input.value = ''; }} />
      </label>
      <div class="fr-toolbar"><SwitchingButton /></div>
      <ImportSheet />
      <SwitchingSheet />
    </>
  );
}

/** Drawn once its words are in (app/words.js). */
export function RecentImports() {
  return useWords('imports') ? <RecentImportsHere /> : null;
}

/** Recent imports, each with Undo, for 30 days. */
function RecentImportsHere() {
  const rows = /** @type {any[]} */ (useQuery('imports.recent', { now: Math.floor(Date.now() / 3_600_000) * 3_600_000 }).result.value ?? []);
  const undo = async (/** @type {any} */ r) => {
    const done = /** @type {any} */ (await undoImport(r.id).catch(() => null));
    say(done?.applied ? t('frame.imp.undone', { app: r.app, n: done.trashed ?? 0 }) : t('frame.imp.undoFailed'));
  };
  return (
    <>
      <h3 class="fr-setcard__sub">{t('frame.imp.recent')}</h3>
      {rows.length ? (
        <ul class="fr-sync-devices">
          {rows.map((r) => (
            <li key={r.id} class="fr-setrow">
              <span class="fr-setrow__text">
                <span class="fr-setrow__label">{r.app}</span>
                <span class="fr-setrow__help">{[r.what, when(r.at), r.undoneAt ? t('frame.imp.wasUndone') : ''].filter(Boolean).join(' · ')}</span>
              </span>
              {!r.undoneAt && <button type="button" class="fr-btn fr-btn--quiet" onClick={() => undo(r)}>{t('frame.imp.undo')}</button>}
            </li>
          ))}
        </ul>
      ) : <p class="fr-setrow__help">{t('frame.imp.none')}</p>}
      <p class="fr-setrow__help">{t('frame.imp.undoHelp')}</p>
    </>
  );
}

/** Drawn once its words are in (app/words.js). */
export function ImportSheet() {
  return useWords('imports') ? <ImportSheetHere /> : null;
}

/** What an import would do, then Bring it in. */
function ImportSheetHere() {
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  /** Closes this sheet made itself: a dialog's close event comes late, so one of those mustn't close the next file's sheet. */
  const closing = useRef(0);
  const file = importing.value;
  const [plan, setPlan] = useState(/** @type {import('./imports.js').Plan | null | undefined} */ (undefined));
  const [off, setOff] = useState(/** @type {Record<string, boolean>} */ ({}));
  const [done, setDone] = useState(/** @type {any} */ (null));
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (file && !d.open) d.showModal();
    if (!file && d.open) { closing.current += 1; d.close(); }
    setPlan(undefined); setDone(null); setOff({});
    if (file) readAny(file).then(setPlan, () => setPlan(null));
  }, [file]);
  const close = () => { importing.value = null; };
  const closed = () => { if (closing.current > 0) { closing.current -= 1; return; } importing.value = null; };
  const isOff = (/** @type {string} */ k) => off[k] ?? OUT_BY_DEFAULT.has(k);
  const bring = async () => {
    if (!plan || !file) return;
    setBusy(true);
    const r = await bringIn(plan, Object.fromEntries((plan.lands ?? []).filter((l) => l.option).map((l) => [/** @type {string} */ (l.option), isOff(/** @type {string} */ (l.option))])), file.name).catch(() => null);
    setBusy(false);
    if (!r?.applied) { say(t('frame.imp.failed')); return; }
    setDone({ ...r, reader: plan.reader });
  };
  const handoff = () => {
    if (!plan || !file) return;
    if (plan.handoff === 'backup') { restoreWith.value = file; navigate('/settings/io'); }
    if (plan.handoff === 'watch') addOpen.value = { section: 'videos', mode: 'movie' };
    close();
  };
  const reading = file && plan === undefined;
  return (
    <dialog ref={ref} class="fr-sheet" aria-labelledby="fr-imp-title" onClose={closed} onCancel={close}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-imp-title">{done ? t('frame.imp.broughtTitle') : plan?.reader === 'unknown' ? t('frame.imp.whatTitle') : plan?.app ? t('frame.imp.fromTitle', { app: plan.app }) : t('frame.imp.title')}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={close}><Icon name="close" /></button>
      </div>
      <div class="fr-sheet__body">
        {reading && <p class="fr-hint" role="status" aria-busy="true">{t('frame.imp.reading')}</p>}
        {file && plan === null && (
          <>
            <p class="fr-error" role="alert">{t('frame.imp.unknown', { file: file.name })}</p>
            <p class="fr-hint">{t('frame.imp.unknownHelp')}</p>
          </>
        )}
        {file && plan && !done && (
          <div class="fr-sync-there">
            <p class="fr-setrow__label">{file.name}</p>
            <p class="fr-hint">{t('frame.imp.found', { kind: plan.kind })}</p>
          </div>
        )}
        {plan?.reader === 'unknown' && (
          <>
            <p>{t('frame.imp.whatHelp')}</p>
            <ul class="fr-options">
              {(plan.choices ?? []).map((c) => (
                <li key={c}><button type="button" class="fr-option" onClick={() => setPlan(/** @type {any} */ (plan.as)?.[c])}><Icon name={c === 'tasks' ? 'tasks' : 'saved'} /><span class="fr-option__text"><span class="fr-option__title">{t(`frame.imp.as.${c}`)}</span></span></button></li>
              ))}
            </ul>
          </>
        )}
        {plan?.handoff && (
          <>
            <p>{t(`frame.imp.handoff.${plan.handoff}`)}</p>
            <div class="fr-toolbar"><button type="button" class="fr-btn fr-btn--primary" onClick={handoff}>{t(`frame.imp.handoffGo.${plan.handoff}`)}</button></div>
          </>
        )}
        {plan?.build && !done && (
          <>
            <h3 class="fr-label">{t('frame.imp.lands')}</h3>
            <ul class="fr-sync-devices">
              {plan.lands.map((l) => (
                <li key={l.where} class="fr-setrow">
                  <span class="fr-setrow__text">
                    <span class="fr-setrow__label"><strong>{l.n}</strong> · {l.where}</span>
                    {l.detail && <span class="fr-setrow__help">{l.detail}</span>}
                  </span>
                  {l.option && <button type="button" class={isOff(l.option) ? 'fr-btn fr-btn--quiet' : 'fr-btn'} aria-pressed={!isOff(l.option)} onClick={() => setOff({ ...off, [/** @type {string} */ (l.option)]: !isOff(/** @type {string} */ (l.option)) })}>{isOff(l.option) ? t('frame.imp.leaveOut') : t('frame.imp.bring')}</button>}
                </li>
              ))}
            </ul>
            {plan.history.length > 0 && (
              <>
                <h3 class="fr-label">{t('frame.imp.history')}</h3>
                <ul class="fr-imp-history">{plan.history.map((h) => <li key={h}>{h}</li>)}</ul>
              </>
            )}
            {plan.dupes > 0 && <p class="fr-hint">{t('frame.imp.dupes', { n: plan.dupes })}</p>}
            {plan.sample.length > 0 && (
              <>
                <h3 class="fr-label">{t('frame.imp.first')}</h3>
                <ul class="fr-sync-devices">{plan.sample.map((r, i) => <li key={i} class="fr-setrow"><span class="fr-setrow__text"><span class="fr-setrow__label">{r.title}</span><span class="fr-setrow__help">{r.meta}</span></span></li>)}</ul>
              </>
            )}
            <p class="fr-hint">{t('frame.imp.nothingYet')}</p>
            <div class="fr-toolbar">
              <button type="button" class="fr-btn fr-btn--primary" disabled={busy} onClick={bring}>{busy ? t('frame.sync.passWorking') : t('frame.imp.bringGo')}</button>
              <button type="button" class="fr-btn fr-btn--quiet" onClick={close}>{t('frame.sync.cancel')}</button>
            </div>
          </>
        )}
        {done && (
          <>
            <p class="fr-sheet__lead">{t('frame.imp.brought', { what: done.what })}</p>
            <p class="fr-hint">{t('frame.imp.broughtHelp')}</p>
            <div class="fr-toolbar">
              {GO[done.reader] && <button type="button" class="fr-btn fr-btn--primary" onClick={() => { close(); navigate(GO[done.reader]); }}>{t(`frame.imp.open.${done.reader}`)}</button>}
              <button type="button" class="fr-btn fr-btn--quiet" onClick={async () => { const u = /** @type {any} */ (await undoImport(done.id).catch(() => null)); close(); say(u?.applied ? t('frame.imp.undone', { app: plan?.app ?? '', n: u.trashed ?? 0 }) : t('frame.imp.undoFailed')); }}>{t('frame.imp.undo')}</button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
