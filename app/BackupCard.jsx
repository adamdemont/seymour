// Settings → Import and export → Backup (R14 step 4; prototype round 6): the whole library
// as one file, Back up now and Restore, with Last backup. Back up now makes the file
// first and shows what's in it, then Download saves it. Restore shows what's in the file
// chosen before anything changes; the library is replaced only once the whole file checks
// out. On a device that syncs, Restore replaces the library on every device: the others
// start again from it at their next sync (docs/sync.md, "Restoring a backup").

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when, formatDate } from '@core/time.js';
import { Icon } from './Icon.jsx';
import { say } from './toast.jsx';
import { library, useQuery } from './library.js';
import { useSync, syncNow } from './sync.js';
import { restoreWith } from './ImportSheet.jsx';
import { sizeWords } from './sizes.js';

/** "Seymour backup 2026-11-19.seymour" @param {number} ms */
const fileNameFor = (ms) => { const d = new Date(ms); const p = (/** @type {number} */ n) => String(n).padStart(2, '0'); return `Seymour backup ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.seymour`; };

/** What a backup holds, in a line. @param {{ sources: number, items: number, favorites: number, tasks: number, journal: number }} c */
const countsLine = (c) => ['sources', 'items', 'favorites', 'tasks', 'journal'].map((k) => t(`frame.backup.n.${k}`, { n: /** @type {any} */ (c)[k] })).join(' · ');

/** Offers a file to save. @param {string} name @param {Blob} blob */
function save(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function BackupCard() {
  const status = /** @type {any} */ (useQuery('backup.status').result.value);
  const last = Number(status?.lastBackup) || 0;
  const [sheet, setSheet] = useState(/** @type {'backup' | 'restore' | null} */ (null));
  // A backup dropped in Bring things in comes here, to Restore.
  useEffect(() => { if (restoreWith.value) setSheet('restore'); }, [restoreWith.value]);
  return (
    <section class="fr-setcard" aria-labelledby="group-backup">
      <h2 class="fr-setcard__title" id="group-backup">{t('frame.backup.title')}</h2>
      <div class="fr-setrow">
        <span class="fr-setrow__text">
          <span class="fr-setrow__label">{t('frame.backup.whole')}</span>
          <span class="fr-setrow__help">{t('frame.backup.wholeHelp')}</span>
        </span>
        <span class="fr-toolbar">
          <button type="button" class="fr-btn" aria-haspopup="dialog" onClick={() => setSheet('backup')}>{t('frame.backup.now')}</button>
          <button type="button" class="fr-btn fr-btn--quiet" aria-haspopup="dialog" onClick={() => setSheet('restore')}>{t('frame.backup.restore')}</button>
        </span>
      </div>
      <p class="fr-setrow__help">{last ? t('frame.backup.last', { when: when(last) }) : t('frame.backup.never')}</p>
      <BackupSheet open={sheet === 'backup'} onClose={() => setSheet(null)} />
      <RestoreSheet open={sheet === 'restore'} onClose={() => setSheet(null)} />
    </section>
  );
}

/** A sheet that opens and closes with `open`. @param {boolean} open */
function useDialog(open) {
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return ref;
}

/** Back up now: the file made, what's in it, then Download. @param {{ open: boolean, onClose: () => void }} props */
function BackupSheet({ open, onClose }) {
  const ref = useDialog(open);
  const s = useSync();
  const [made, setMade] = useState(/** @type {{ blob: Blob, made: number, counts: any } | null} */ (null));
  const [problem, setProblem] = useState('');
  useEffect(() => {
    setMade(null); setProblem('');
    if (!open) return;
    library.backupOut({ device: s.folder?.deviceName ?? '' }).then((r) => {
      if (r?.blob) setMade(r); else setProblem(t('frame.backup.cantMake'));
    }).catch(() => setProblem(t('frame.backup.cantMake')));
  }, [open]);
  const download = () => {
    if (!made) return;
    save(fileNameFor(made.made), made.blob);
    onClose();
    say(t('frame.backup.saved'));
  };
  return (
    <dialog ref={ref} class="fr-sheet" aria-labelledby="fr-backup-title" onClose={onClose} onCancel={onClose}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-backup-title">{t('frame.backup.nowTitle')}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={onClose}><Icon name="close" /></button>
      </div>
      <div class="fr-sheet__body">
        <p>{t('frame.backup.what')}</p>
        {made && (
          <div class="fr-sync-there">
            <p class="fr-setrow__label">{fileNameFor(made.made)}</p>
            <p class="fr-hint">{[sizeWords(made.blob.size), countsLine(made.counts)].join(' · ')}</p>
          </div>
        )}
        {!made && problem && <p class="fr-error" role="alert">{problem}</p>}
        {!made && !problem && <p class="fr-hint" role="status" aria-busy="true">{t('frame.backup.making')}</p>}
        <p class="fr-hint">{t('frame.backup.plain')}</p>
        <div class="fr-toolbar">
          <button type="button" class="fr-btn fr-btn--primary" disabled={!made} onClick={download}>{t('frame.backup.download')}</button>
          <button type="button" class="fr-btn fr-btn--quiet" onClick={onClose}>{t('frame.sync.cancel')}</button>
        </div>
      </div>
    </dialog>
  );
}

/** Restore: choose a file, see what's in it, then replace this library. @param {{ open: boolean, onClose: () => void }} props */
function RestoreSheet({ open, onClose }) {
  const ref = useDialog(open);
  const s = useSync();
  const [file, setFile] = useState(/** @type {File | null} */ (null));
  const [peek, setPeek] = useState(/** @type {{ made: number, device: string, counts: any } | null} */ (null));
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const look = async (/** @type {File} */ f) => {
    setProblem(''); setPeek(null);
    const r = await library.backupPeek(f).catch(() => ({ backup: null, error: { code: 'not-backup' } }));
    if (!r?.backup) { setProblem(t(`frame.backup.error.${r?.error?.code ?? 'not-backup'}`)); return; }
    setFile(f);
    setPeek(r.backup);
  };
  useEffect(() => {
    setFile(null); setPeek(null); setProblem('');
    if (open && restoreWith.value) { const f = restoreWith.value; restoreWith.value = null; look(f); }
  }, [open]);
  const choose = async (/** @type {Event} */ e) => {
    const input = /** @type {HTMLInputElement} */ (e.currentTarget);
    const f = input.files?.[0] ?? null;
    input.value = '';
    if (f) await look(f);
  };
  const go = async () => {
    if (!file) return;
    setBusy(true);
    const r = await library.restoreBackup(file).catch(() => ({ applied: false, error: { code: 'unreadable' } }));
    setBusy(false);
    if (!r?.applied) { setProblem(t(`frame.backup.error.${r?.error?.code ?? 'unreadable'}`)); return; }
    onClose();
    say(t(r.everywhere ? 'frame.backup.restoredEverywhere' : 'frame.backup.restored'));
    if (r.everywhere) syncNow();
  };
  const day = peek ? formatDate({ month: 'long', day: 'numeric', year: new Date(peek.made).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }, new Date(peek.made)) : '';
  return (
    <dialog ref={ref} class="fr-sheet" aria-labelledby="fr-restore-title" onClose={onClose} onCancel={onClose}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-restore-title">{t(peek ? 'frame.backup.restoreAsk' : 'frame.backup.restoreTitle')}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={onClose}><Icon name="close" /></button>
      </div>
      <div class="fr-sheet__body">
        {peek && file && (
          <>
            <div class="fr-sync-there">
              <p class="fr-setrow__label">{file.name}</p>
              <p class="fr-hint">{[peek.device ? t('frame.backup.madeOn', { day, device: peek.device }) : t('frame.backup.made', { day }), countsLine(peek.counts)].join(' · ')}</p>
            </div>
            <p>{s.connected ? <strong>{t('frame.backup.replacesEverywhere', { library: s.folder.library, day })}</strong> : t('frame.backup.replaces', { day })}</p>
            <p class="fr-hint">{t('frame.backup.checked')}</p>
          </>
        )}
        {!peek && (
          <>
            <p>{t('frame.backup.choose')}</p>
            <label class="fr-btn fr-btn--primary fr-file">{t('frame.backup.chooseFile')}<input type="file" accept=".seymour" onChange={choose} /></label>
          </>
        )}
        {problem && <p class="fr-error" role="alert">{problem}</p>}
        <div class="fr-toolbar">
          {peek && file && <button type="button" class="fr-btn fr-btn--danger" disabled={busy} onClick={go}>{busy ? t('frame.sync.passWorking') : t(s.connected ? 'frame.backup.replaceEverywhere' : 'frame.backup.replaceGo')}</button>}
          <button type="button" class="fr-btn fr-btn--quiet" onClick={onClose}>{t('frame.sync.cancel')}</button>
        </div>
      </div>
    </dialog>
  );
}
