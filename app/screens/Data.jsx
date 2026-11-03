// Settings → Sync and data (0.2.1, 0.2.5, 0.2.7, 13.1 to 13.5): where this device syncs
// (docs/sync.md) — Google Drive, Dropbox, OneDrive, Box, or a folder on this computer —
// a backup with a checkbox per table, restoring one, and settings files.

import { useState, useEffect } from 'preact/hooks';
import { t, num } from '@core/catalog.js';
import { setSetting } from '@core/settings.js';
import { notify } from '@core/notices.js';
import { ask } from '@core/dialog.js';
import { useQuery } from '@core/use-query.js';
import { when, exact } from '@core/time.js';
import { folderSupported, chooseFolder, connectFolder, reconnect, stopSyncing, syncNow, cloudChoices, cloudSignIn, connectCloud, lockLibrary, unlockLibrary, changePassphrase } from '@core/sync.js';
import { BACKUP_TABLES, withNeeds } from '@core/backup-tables.js';
import { Icon } from '../components/Icon.jsx';

const backup = () => import('@core/backup.js');
const parse = (/** @type {unknown} */ s) => { try { return s ? JSON.parse(String(s)) : null; } catch { return null; } };

/** Problems that read differently for cloud storage than for a folder. */
const CLOUD_WORDS = new Set(['permission', 'unreachable', 'full', 'other-library']);
/**
 * What stopped a sync, in words (also for /connect/done).
 * @param {string} code @param {string} detail @param {string | null} provider the cloud storage's name, or null for a folder
 */
export function syncProblem(code, detail, provider = null) {
  return provider && CLOUD_WORDS.has(code) ? t(`data.sync.cloudError.${code}`, { provider, detail }) : t(`data.sync.error.${code}`, { detail });
}

/**
 * Where this device can sync: each cloud storage Seymour's relay has ready, then a folder
 * on this computer where the browser has one, each with what Seymour can see there.
 * @param {{ busy: boolean, onCloud: (kind: string) => void, onFolder: () => void }} props
 */
function Choices({ busy, onCloud, onFolder }) {
  const [clouds, setClouds] = useState(/** @type {string[] | null} */ (null));
  useEffect(() => { cloudChoices().then(setClouds, () => setClouds([])); }, []);
  if (clouds === null) return null;
  const folder = folderSupported();
  if (!clouds.length && !folder) return <p class="meta">{t('data.sync.none')}</p>;
  return (
    <ul class="data__places" aria-label={t('data.sync.choices')}>
      {clouds.map((kind) => (
        <li key={kind}>
          <button class="sy-btn label" type="button" disabled={busy} onClick={() => onCloud(kind)}><Icon name="plus" />{t(`data.sync.cloud.${kind}`)}</button>
          <span class="caption muted">{t(`data.sync.sees.${kind}`)}</span>
        </li>
      ))}
      <li>
        {folder && <button class="sy-btn label" type="button" disabled={busy} onClick={() => onFolder()}><Icon name="plus" />{t('data.sync.choose')}</button>}
        <span class="caption muted">{folder ? t('data.sync.sees.folder') : t('data.sync.unsupported')}</span>
      </li>
    </ul>
  );
}

/**
 * The library's passphrase (docs/sync.md, "Encryption"): an optional one to lock a new
 * library in a folder on this computer with, the one that unlocks a locked library here, a
 * new one for an unlocked library, or a change. Before one is set, it says a forgotten
 * passphrase means a lost cloud copy, and asks for it twice. A new library's passphrase
 * goes up to the panel as it's typed (null while the two don't match); the others have
 * their own button.
 * @param {{ mode: 'new' | 'unlock' | 'lock' | 'change', busy: boolean, onSubmit?: (passphrase: string, current: string) => any, onChange?: (passphrase: string | null) => void }} props
 */
function Passphrase({ mode, busy, onSubmit, onChange }) {
  const [open, setOpen] = useState(mode === 'unlock');
  const [value, setValue] = useState('');
  const [again, setAgain] = useState('');
  const [current, setCurrent] = useState('');
  const setting = mode !== 'unlock';
  const mismatch = setting && again !== value;
  const ready = !!value && !mismatch && (mode !== 'change' || !!current);
  if (!open) return <div class="add__actions"><button class="sy-btn sy-btn--quiet label" type="button" disabled={busy} onClick={() => setOpen(true)}>{t(`data.sync.passphrase.${mode}`)}</button></div>;
  /** @param {string} v @param {string} a */
  const typed = (v, a) => { setValue(v); setAgain(a); onChange?.(v === a ? v : null); };
  const submit = (/** @type {Event} */ e) => { e.preventDefault(); if (!ready || !onSubmit) return; onSubmit(value, current); setValue(''); setAgain(''); setCurrent(''); };
  /** @param {string} id @param {string} label @param {string} v @param {(s: string) => void} set */
  const field = (id, label, v, set) => (
    <label class="sy-field" for={id}><span class="label">{label}</span><input id={id} class="sy-input body" type="password" autocomplete={id === 'sync-current' || mode === 'unlock' ? 'current-password' : 'new-password'} value={v} onInput={(e) => set(/** @type {HTMLInputElement} */ (e.currentTarget).value)} /></label>
  );
  return (
    <form class="data__passphrase" onSubmit={submit}>
      <p class="meta">{setting ? <><Icon name="warn" />{t('data.sync.passphrase.warning')}</> : t('data.sync.passphrase.unlockText')}</p>
      {mode === 'new' && <p class="caption muted">{t('data.sync.passphrase.newText')}</p>}
      {mode === 'change' && field('sync-current', t('data.sync.passphrase.current'), current, setCurrent)}
      {field('sync-passphrase', t(mode === 'change' ? 'data.sync.passphrase.newLabel' : 'data.sync.passphrase.label'), value, (v) => typed(v, again))}
      {setting && field('sync-again', t('data.sync.passphrase.again'), again, (a) => typed(value, a))}
      {mismatch && again && <p class="sy-field__error meta">{t('data.sync.passphrase.mismatch')}</p>}
      {mode !== 'new' && <div class="add__actions"><button class="sy-btn sy-btn--primary label" type="submit" disabled={busy || !ready}>{t(`data.sync.passphrase.${mode}Do`)}</button></div>}
    </form>
  );
}

/** Where this device syncs, who it's signed in as, when it last did, what's waiting, what went wrong, and its passphrase. */
function SyncPanel() {
  const status = useQuery('sync.status');
  const [busy, setBusy] = useState(false);
  const s = /** @type {any} */ (status.result.value) ?? {};
  const folder = parse(s.folder);
  const error = parse(s.error);
  const syncedAt = Number(s.syncedAt) || 0;
  /** @type {[string | null, (p: string | null) => void]} */ const [passphrase, setPassphrase] = useState(/** @type {string | null} */ (''));
  // The folder or cloud storage chosen holds a locked library: its passphrase, then it
  // connects (the library worker remembers this until it does, or another is chosen).
  const needs = !folder && !!s.needsPassphrase;
  // Which cloud storage and account, from this device's encrypted store; read again when
  // the connection or what stopped it changes.
  const [signedIn, setSignedIn] = useState(/** @type {Awaited<ReturnType<typeof cloudSignIn>>} */ (null));
  useEffect(() => {
    let live = true;
    if (folder) cloudSignIn().then((x) => { if (live) setSignedIn(x); });
    else setSignedIn(null);
    return () => { live = false; };
  }, [folder?.connectedAt ?? 0, error?.code ?? '']);
  const provider = folder && signedIn ? t(`data.sync.cloud.${signedIn.kind}`) : null;
  const account = signedIn?.account?.email || signedIn?.account?.name || '';
  /** @param {() => any} fn an action that returns a promise */
  const run = async (fn) => { setBusy(true); try { await fn(); } catch { notify(t('data.sync.failed'), { kind: 'warn' }); } finally { setBusy(false); } };
  /** @param {any} r what the library worker answered @param {(r: any) => string} [ok] what to say if it worked */
  const said = (r, ok) => {
    if (!r) return;
    if (r.error) notify(syncProblem(r.error.code ?? 'unreachable', r.error.detail ?? '', provider), { kind: 'warn' });
    else if (ok) notify(ok(r), { kind: 'ok' });
  };
  /** @param {string} [unlocking] the passphrase of the locked library already chosen */
  const choose = (unlocking) => run(async () => {
    const r = unlocking ? await connectFolder(unlocking) : await chooseFolder(passphrase ?? '');
    if (r?.connected) setPassphrase('');
    said(r, (x) => (x.connected ? t('data.sync.connected', { library: x.library }) : ''));
  });
  // The page goes to the provider's sign-in page, and comes back to /connect/done.
  const signIn = (/** @type {string} */ kind) => run(() => connectCloud(kind));
  const stop = async () => {
    const title = provider ? t('data.sync.signOut') : t('data.sync.stop');
    const text = provider ? t('data.sync.signOutConfirm', { provider, where: folder.where }) : t('data.sync.stopConfirm', { where: folder.where });
    if (await ask({ title, text, yes: title })) await run(stopSyncing);
  };
  const mode = !folder?.locked ? 'lock' : error?.code === 'locked' ? 'unlock' : 'change';
  /** @param {string} value @param {string} current */
  const passphraseDone = (value, current) => run(async () => said(await (mode === 'lock' ? lockLibrary(value) : mode === 'unlock' ? unlockLibrary(value) : changePassphrase(current, value)), () => t(`data.sync.passphrase.${mode}Done`)));
  return (
    <section class="data" aria-labelledby="sync-title">
      <h2 class="section-title" id="sync-title">{t('data.sync.title')}</h2>
      <div class="sy-panel storage__meter">
        {folder ? (
          <>
            <p class="body">{t('data.sync.where', { library: folder.library, where: folder.where })}</p>
            {provider && <p class="meta data__account">{account ? t('data.sync.account', { provider, account }) : t('data.sync.signedIn', { provider })}</p>}
            <p class="meta data__sync" aria-live="polite">
              <span title={syncedAt ? exact(syncedAt) : undefined}>{syncedAt ? t('data.sync.last', { when: when(syncedAt) }) : t('data.sync.never')}</span>
              <span>{t('data.sync.waiting', { n: Number(s.outbox ?? 0) })}</span>
            </p>
            {error && <p class="sy-field__error meta"><Icon name="warn" />{syncProblem(error.code, error.detail ?? '', provider)}</p>}
            {error?.code === 'no-folder' && <Choices busy={busy} onCloud={signIn} onFolder={() => choose()} />}
            <div class="add__actions">
              {error?.code === 'permission' ? <button class="sy-btn sy-btn--primary label" type="button" disabled={busy} onClick={() => run(reconnect)}><Icon name="check" />{provider ? t('data.sync.reconnectCloud') : t('data.sync.reconnect')}</button>
                : error?.code === 'no-folder' ? null
                : <button class="sy-btn sy-btn--primary label" type="button" disabled={busy} onClick={() => run(syncNow)}><Icon name="refresh" />{t('data.sync.now')}</button>}
              <button class="sy-btn sy-btn--quiet label" type="button" disabled={busy} onClick={stop}>{provider ? t('data.sync.signOut') : t('data.sync.stop')}</button>
            </div>
            {folder.locked && <p class="meta">{t('data.sync.passphrase.locked')}</p>}
            <Passphrase key={mode} mode={mode} busy={busy} onSubmit={passphraseDone} />
          </>
        ) : (
          <>
            <p class="body">{t('data.sync.text')}</p>
            {needs ? (
              <>
                <Passphrase key="unlock" mode="unlock" busy={busy} onSubmit={(value) => choose(value)} />
                <div class="add__actions"><button class="sy-btn sy-btn--quiet label" type="button" disabled={busy} onClick={() => run(stopSyncing)}>{t('data.sync.passphrase.other')}</button></div>
              </>
            ) : (
              <>
                {folderSupported() && <Passphrase key="new" mode="new" busy={busy} onChange={setPassphrase} />}
                <Choices busy={busy || passphrase === null} onCloud={signIn} onFolder={() => choose()} />
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}

export function DataPanel() {
  const [picked, setPicked] = useState(new Set(BACKUP_TABLES));
  const [busy, setBusy] = useState(false);
  const effective = withNeeds([...picked]);
  const toggle = (/** @type {string} */ tb) => { const n = new Set(picked); if (n.has(tb)) n.delete(tb); else n.add(tb); setPicked(n); };
  /**
   * @param {Event} e
   * @param {(file: any) => any} run
   */
  async function readFile(e, run) {
    const input = /** @type {HTMLInputElement} */ (e.currentTarget);
    const file = input.files?.[0];
    if (!file) return;
    setBusy(true);
    try { await run(JSON.parse(await file.text())); } catch (err) { notify(t('data.badFile'), { kind: 'warn' }); } finally { setBusy(false); input.value = ''; }
  }
  return (
    <>
      <SyncPanel />
      <section class="data" aria-labelledby="data-title">
        <h2 class="section-title" id="data-title">{t('data.backup.title')}</h2>
        <div class="sy-panel storage__meter">
          <p class="body">{t('data.backup.text')}</p>
          <div class="data__tables">
            {BACKUP_TABLES.map((tb) => (
              <label key={tb} class="sy-check body"><input type="checkbox" checked={picked.has(tb)} onChange={() => toggle(tb)} /><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg></span>{t(`data.table.${tb}`)}{!picked.has(tb) && effective.includes(tb) ? <span class="caption muted"> {t('data.needed')}</span> : null}</label>
            ))}
          </div>
          <div class="add__actions">
            <button class="sy-btn sy-btn--primary label" type="button" disabled={busy || !effective.length} onClick={async () => { setBusy(true); try { const n = await (await backup()).downloadBackup(effective); notify(t('data.backup.done', { n }), { kind: 'ok' }); } finally { setBusy(false); } }}><Icon name="download" />{t('data.backup.make')}</button>
            <label class="sy-btn label"><Icon name="plus" />{t('data.backup.restore')}<input type="file" accept="application/json,.json" hidden disabled={busy} onChange={(e) => readFile(e, async (file) => {
              const rows = Object.values(file?.tables ?? {}).reduce((a, r) => a + (/** @type {any[]} */ (r)).length, 0);
              if (!(await ask({ title: t('data.backup.restore'), text: t('data.backup.restoreConfirm', { n: rows }), yes: t('data.backup.restore') }))) return;
              const n = await (await backup()).restoreBackup(file);
              notify(t('data.backup.restored', { n }), { kind: 'ok' });
            })} /></label>
          </div>
        </div>
        <h2 class="section-title">{t('data.settings.title')}</h2>
        <div class="sy-panel storage__meter">
          <p class="body">{t('data.settings.text')}</p>
          <div class="add__actions">
            <button class="sy-btn label" type="button" disabled={busy} onClick={async () => { await (await backup()).downloadSettings(); notify(t('data.settings.done'), { kind: 'ok' }); }}><Icon name="download" />{t('data.settings.make')}</button>
            <label class="sy-btn label"><Icon name="plus" />{t('data.settings.restore')}<input type="file" accept="application/json,.json" hidden disabled={busy} onChange={(e) => readFile(e, async (file) => { const n = await (await backup()).restoreSettings(file, setSetting); notify(t('data.settings.restored', { n: num(n) }), { kind: 'ok' }); })} /></label>
          </div>
        </div>
      </section>
    </>
  );
}
