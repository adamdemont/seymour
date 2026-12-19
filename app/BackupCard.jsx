// Settings → Import and export → Backup (R14 step 4; prototype round 6): the whole library
// as one file, Back up now and Restore, with Last backup. Back up now makes the file
// first and shows what's in it, then Download saves it. Restore shows what's in the file
// chosen before anything changes; the library is replaced only once the whole file checks
// out. On a device that syncs, Restore replaces the library on every device: the others
// start again from it at their next sync (docs/sync.md, "Restoring a backup"). Once a
// cloud is connected, backups are also made there on their own (round 9; app/cloud-backups.js):
// the switch, how often and how many, and the list, each with Restore. A file can be locked
// with a passphrase of its own (December 16): Restore asks for it.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when, formatDate } from '@core/time.js';
import { Icon } from './Icon.jsx';
import { say } from './toast.jsx';
import { library, useQuery } from './library.js';
import { useSync, syncNow, placeName } from './sync.js';
import { pref, setPref } from './prefs.js';
import { backupChoices, backupNow } from './cloud-backups.js';
import { restoreWith } from './ImportSheet.jsx';
import { refreshEventDates } from './event-dates.js';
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
      <CloudBackups />
      <BackupSheet open={sheet === 'backup'} onClose={() => setSheet(null)} />
      <RestoreSheet open={sheet === 'restore'} onClose={() => setSheet(null)} />
    </section>
  );
}

/** A seg of a few choices, as Settings draws them. @param {{ id: string, value: number, options: number[], words: string, set: (v: number) => void }} props */
function Seg({ id, value, options, words, set }) {
  return (
    <div class="fr-seg" role="radiogroup" aria-labelledby={id}>
      {options.map((o) => <button key={o} type="button" role="radio" aria-checked={value === o} onClick={() => set(o)}>{t(`${words}.${o}`)}</button>)}
    </div>
  );
}

/** Automatic backups in the cloud, once one is connected: on or off, how often, how many, and each one with Restore. */
function CloudBackups() {
  const s = useSync();
  const { on, every, keep } = backupChoices();
  const [list, setList] = useState(/** @type {{ name: string, size: number, day: string }[] | null} */ (null));
  const [busy, setBusy] = useState(false);
  const newest = pref('backup.newest');
  const connected = Boolean(s.connected && s.folder);
  const load = () => library.cloudBackups({}).then((r) => setList(/** @type {any} */ (r)?.backups ?? [])).catch(() => setList([]));
  useEffect(() => { if (connected) load(); }, [connected, JSON.stringify(newest)]);
  if (!connected) return null;
  const place = placeName(s.folder.provider);
  const now = async () => {
    setBusy(true);
    const r = await backupNow(s.folder.deviceName ?? '');
    setBusy(false);
    say(r?.made ? t('frame.backup.cloudMade', { place }) : t('frame.backup.cloudFailed'));
    if (r?.made) load();
  };
  const restore = async (/** @type {string} */ name) => {
    const r = /** @type {any} */ (await library.cloudBackupRead(name).catch(() => null));
    if (r?.file) restoreWith.value = new File([r.file], name, { type: 'application/octet-stream' });
    else say(t('frame.backup.readFailed'));
  };
  const dayWords = (/** @type {string} */ day) => formatDate({ weekday: 'long', month: 'long', day: 'numeric' }, new Date(`${day}T12:00:00`));
  return (
    <>
      <div class="fr-setrow">
        <span class="fr-setrow__text">
          <label class="fr-setrow__label" for="fr-backup-auto">{t('frame.backup.auto')}</label>
          <span class="fr-setrow__help" id="fr-backup-auto-help">{t(s.folder.locked ? 'frame.backup.autoHelpLocked' : 'frame.backup.autoHelp', { place })}</span>
        </span>
        <input type="checkbox" role="switch" class="fr-switch" id="fr-backup-auto" checked={on} aria-describedby="fr-backup-auto-help" onChange={(e) => setPref('backup.auto', /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
      </div>
      {on && (
        <>
          <div class="fr-setrow">
            <span class="fr-setrow__text"><span class="fr-setrow__label" id="fr-backup-every">{t('frame.backup.every')}</span></span>
            <Seg id="fr-backup-every" value={every} options={[1, 7, 30]} words="frame.backup.everyIs" set={(v) => setPref('backup.every', v)} />
          </div>
          <div class="fr-setrow">
            <span class="fr-setrow__text">
              <span class="fr-setrow__label" id="fr-backup-keep">{t('frame.backup.keep')}</span>
              <span class="fr-setrow__help">{t('frame.backup.keepHelp')}</span>
            </span>
            <Seg id="fr-backup-keep" value={keep} options={[2, 4, 8]} words="frame.backup.keepIs" set={(v) => setPref('backup.keep', v)} />
          </div>
        </>
      )}
      <h3 class="fr-setcard__sub">{t('frame.backup.inPlace', { place })}</h3>
      {list && list.length > 0 && (
        <ul class="fr-rows fr-backups" aria-label={t('frame.backup.inPlace', { place })}>
          {list.map((b, i) => (
            <li key={b.name} class="fr-rows__row">
              <div class="fr-rows__body">
                <p class="fr-rows__title">{dayWords(b.day)}{i === 0 ? <span class="fr-badge">{t('frame.backup.newest')}</span> : null}</p>
                <p class="fr-rows__meta">{sizeWords(b.size)}</p>
              </div>
              <button type="button" class="fr-btn fr-btn--quiet" aria-label={t('frame.backup.restoreDay', { day: dayWords(b.day) })} onClick={() => restore(b.name)}>{t('frame.backup.restore')}</button>
            </li>
          ))}
        </ul>
      )}
      {list && !list.length && <p class="fr-setrow__help">{t(on ? 'frame.backup.noneYet' : 'frame.backup.noneOff')}</p>}
      {!list && <p class="fr-setrow__help" aria-busy="true">{t('frame.backup.looking')}</p>}
      <p class="fr-toolbar"><button type="button" class="fr-btn" disabled={busy} onClick={now}>{busy ? t('frame.backup.making') : t('frame.backup.cloudNow', { place })}</button></p>
    </>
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

/** The shortest passphrase a backup file takes. */
const SHORTEST = 10;

/**
 * Back up now: the file made, what's in it, then Download. Protect it with a passphrase, and
 * Download makes it again, encrypted with a key from that passphrase alone (December 16).
 * @param {{ open: boolean, onClose: () => void }} props
 */
function BackupSheet({ open, onClose }) {
  const ref = useDialog(open);
  const s = useSync();
  const [made, setMade] = useState(/** @type {{ blob: Blob, made: number, counts: any } | null} */ (null));
  const [problem, setProblem] = useState('');
  const [guard, setGuard] = useState(false);
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [passProblem, setPassProblem] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setMade(null); setProblem(''); setGuard(false); setPass(''); setAgain(''); setPassProblem(''); setBusy(false);
    if (!open) return;
    library.backupOut({ device: s.folder?.deviceName ?? '' }).then((r) => {
      if (r?.blob) setMade(r); else setProblem(t('frame.backup.cantMake'));
    }).catch(() => setProblem(t('frame.backup.cantMake')));
  }, [open]);
  const download = async () => {
    if (!made) return;
    let file = made;
    if (guard) {
      if (pass.length < SHORTEST) { setPassProblem(t('frame.backup.passShort', { n: SHORTEST })); return; }
      if (pass !== again) { setPassProblem(t('frame.backup.passDiffer')); return; }
      setBusy(true);
      const r = await library.backupOut({ device: s.folder?.deviceName ?? '', passphrase: pass }).catch(() => null);
      setBusy(false);
      if (!r?.blob) { setProblem(t('frame.backup.cantMake')); return; }
      file = r;
    }
    save(fileNameFor(file.made), file.blob);
    setPass(''); setAgain('');
    onClose();
    say(t(guard ? 'frame.backup.savedLocked' : 'frame.backup.saved'));
  };
  const field = (/** @type {string} */ id, /** @type {string} */ words, /** @type {string} */ value, /** @type {(v: string) => void} */ set) => (
    <label class="fr-field" for={id}>
      <span class="fr-field__label">{t(words)}</span>
      <input id={id} class="fr-input" type="password" autoComplete="new-password" value={value} aria-invalid={passProblem ? 'true' : undefined}
        aria-describedby="fr-backup-pass-help" onInput={(e) => { set(/** @type {HTMLInputElement} */ (e.currentTarget).value); setPassProblem(''); }} />
    </label>
  );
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
        <label class="fr-check">
          <input type="checkbox" checked={guard} onChange={(e) => { setGuard(/** @type {HTMLInputElement} */ (e.currentTarget).checked); setPassProblem(''); }} />
          <span>{t('frame.backup.guard')}</span>
        </label>
        {guard && (
          <div class="fr-backup__pass">
            {field('fr-backup-pass', 'frame.backup.pass', pass, setPass)}
            {field('fr-backup-again', 'frame.backup.passAgain', again, setAgain)}
          </div>
        )}
        <p class="fr-hint" id="fr-backup-pass-help">{t(guard ? 'frame.backup.locked' : 'frame.backup.plain')}</p>
        {passProblem && <p class="fr-error" role="alert">{passProblem}</p>}
        {made && problem && <p class="fr-error" role="alert">{problem}</p>}
        <div class="fr-toolbar">
          <button type="button" class="fr-btn fr-btn--primary" disabled={!made || busy} aria-busy={busy} onClick={download}>{busy ? t('frame.backup.locking') : t('frame.backup.download')}</button>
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
  const [peek, setPeek] = useState(/** @type {{ made: number, device: string, counts: any, locked?: boolean } | null} */ (null));
  const [pass, setPass] = useState('');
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
    setFile(null); setPeek(null); setProblem(''); setPass('');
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
    const r = await library.restoreBackup(file, peek?.locked ? pass : '').catch(() => ({ applied: false, error: { code: 'unreadable' } }));
    setBusy(false);
    if (!r?.applied) { setProblem(t(`frame.backup.error.${r?.error?.code ?? 'unreadable'}`)); return; }
    setPass('');
    onClose();
    // Event dates are worked out on each device and never kept in a backup: work them out for what came back.
    refreshEventDates().catch(() => 0);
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
            {peek.locked && (
              <label class="fr-field" for="fr-restore-pass">
                <span class="fr-field__label">{t('frame.backup.passOpen')}</span>
                <input id="fr-restore-pass" class="fr-input" type="password" autoComplete="current-password" value={pass} onInput={(e) => { setPass(/** @type {HTMLInputElement} */ (e.currentTarget).value); setProblem(''); }} />
              </label>
            )}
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
          {peek && file && <button type="button" class="fr-btn fr-btn--danger" disabled={busy || (peek.locked && !pass)} onClick={go}>{busy ? t('frame.sync.passWorking') : t(s.connected ? 'frame.backup.replaceEverywhere' : 'frame.backup.replaceGo')}</button>}
          <button type="button" class="fr-btn fr-btn--quiet" onClick={onClose}>{t('frame.sync.cancel')}</button>
        </div>
      </div>
    </dialog>
  );
}
