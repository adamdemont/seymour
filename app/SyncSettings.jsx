// Settings, Sync and devices (R14 step 1; prototype round 6, approved November 19): this
// device and its cloud (Sync now, Disconnect), Connect a cloud's sheet (pick a cloud or a
// folder, sign in, then a new library or the one there, with or without a passphrase),
// and the return from a cloud's sign-in page (/connect/done). Device-only mode is a plain
// setting under it (app/settings-list.js). The Passphrase card (R14 step 2): set or
// change it, or unlock this device when another one set it. The Devices card (step 3):
// each device with Last seen, Remove (and change the passphrase, for one lost), and Copy
// to my other devices; Remove the passphrase; Disconnect's three choices and deleting the
// cloud folder.

import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { t } from '@core/catalog.js';
import { Brand } from './Brand.jsx';
import { when } from '@core/time.js';
import { Icon } from './Icon.jsx';
import { say } from './toast.jsx';
import { navigate, route } from './router.js';
import { useSync, placeName, connectSheet, availablePlaces, signInTo, pickLocalFolder, lookAt, connect, disconnect, syncNow, syncing, deviceNameGuess, pendingPlace, forgetPending, finishCloudReturn, shortPassphrase, passphrase, removeDevice, copyToOtherDevices } from './sync.js';

/** Each place's own mark (Font Awesome Free; app/Brand.jsx). */
const PLACE_MARK = /** @type {Record<string, string>} */ ({ google: 'Google Drive', dropbox: 'Dropbox', microsoft: 'OneDrive', folder: 'Folder' });

/** The Set or Change the passphrase sheet: closed, or which. */
const passSheet = signal(/** @type {'set' | 'change' | 'remove' | null} */ (null));

export function SyncSettings() {
  const s = useSync();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  // Back from a cloud's sign-in page, or a folder picked: carry on connecting. Once the
  // status is in: a library already connected (back from giving Dropbox one more
  // permission) has nothing to carry on, so Connect a cloud doesn't open over it.
  useEffect(() => {
    if (!s.loaded) return;
    const p = pendingPlace();
    if (p && s.connected) forgetPending();
    else if (p && !connectSheet.value) lookAt(p.provider);
  }, [s.loaded, s.connected]);
  const now = async () => { setBusy(true); const r = await syncNow(); setBusy(false); say(r?.error ? t(`frame.sync.error.${r.error.code}`, { place: placeName(s.folder?.provider ?? 'folder') }) : t('frame.sync.synced')); };

  return (
    <>
    <section class="fr-setcard" aria-labelledby="group-sync-device">
      <h2 class="fr-setcard__title" id="group-sync-device">{t('frame.sync.thisDevice')}</h2>
      <p class="fr-setrow__help">{t('frame.sync.lead')}</p>
      {s.connected ? (
        <div class="fr-setrow">
          <span class="fr-setrow__text">
            <span class="fr-setrow__label">{t('frame.sync.connectedTo', { place: placeName(s.folder.provider), library: s.folder.library })}</span>
            <span class="fr-setrow__help">{[s.folder.deviceName, s.syncedAt ? t('frame.sync.syncedWhen', { when: when(s.syncedAt) }) : t('frame.sync.notYet'), t(s.folder.locked ? 'frame.sync.locked' : 'frame.sync.unlocked', { place: placeName(s.folder.provider) }),
              s.held ? t('frame.sync.held', { n: s.held }) : ''].filter(Boolean).join(' · ')}</span>
            {/* A library still connected to Box, which Seymour stopped offering before launch (December 3, 2026). */}
            {s.folder.provider === 'box' && <span class="fr-setrow__help fr-error" role="status">{t('frame.sync.boxGone')}</span>}
            {s.error && <span class="fr-setrow__help fr-error fr-sync-error" role="status">{t(`frame.sync.error.${s.error.code}`, { place: placeName(s.folder.provider) })}</span>}
            {/* What the cloud actually answered, for a person to read or send with feedback (November 23). */}
            {s.error?.detail && (
              <details class="fr-sync-said">
                <summary>{t('frame.sync.errorSaid', { place: placeName(s.folder.provider) })}</summary>
                <code>{String(s.error.detail)}</code>
              </details>
            )}
          </span>
          <span class="fr-toolbar">
            <button type="button" class="fr-btn" disabled={busy || syncing.value} onClick={now}>{syncing.value ? t('frame.sync.syncing') : t('frame.sync.now')}</button>
            <button type="button" class="fr-btn fr-btn--quiet" aria-haspopup="dialog" onClick={() => setAsking(true)}>{t('frame.sync.disconnect')}</button>
          </span>
        </div>
      ) : null}
      {s.connected ? <DisconnectSheet open={asking} place={placeName(s.folder.provider)} onClose={() => setAsking(false)} /> : null}
      {s.connected ? null : (

        <div class="fr-setrow">
          <span class="fr-setrow__text">
            <span class="fr-setrow__label">{t('frame.sync.none')}</span>
            {s.removedBy && <span class="fr-setrow__help fr-error" role="status">{t('frame.sync.removedHereWhen', { device: s.removedBy.by || t('frame.sync.anotherDevice'), when: when(s.removedBy.at) })}</span>}
            <span class="fr-setrow__help">{t('frame.sync.noneHelp')}</span>
          </span>
          <button type="button" class="fr-btn fr-btn--primary" onClick={() => { connectSheet.value = { step: 'pick', provider: '' }; }}>{t('frame.sync.connect')}</button>
        </div>
      )}
      <ConnectSheet />
    </section>
    {s.connected ? <PassphraseCard s={s} /> : null}
    {s.connected ? <DevicesCard s={s} /> : null}
    </>
  );
}

/**
 * Disconnect: keep everything, clear what came from other devices, or clear everything
 * (asked once more); and Also delete Seymour's folder, which stops the other devices too.
 * @param {{ open: boolean, place: string, onClose: () => void }} props
 */
function DisconnectSheet({ open, place, onClose }) {
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const [keep, setKeep] = useState(/** @type {'keep' | 'synced' | 'all'} */ ('keep'));
  const [deleteFolder, setDeleteFolder] = useState(false);
  const [sure, setSure] = useState(false);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    setKeep('keep'); setDeleteFolder(false); setSure(false); setProblem('');
  }, [open]);
  const go = async () => {
    if (keep === 'all' && !sure) { setSure(true); return; }
    setBusy(true);
    const code = await disconnect({ keep, deleteFolder });
    setBusy(false);
    if (code) { setProblem(t(`frame.sync.error.${code}`, { place })); return; }
    onClose();
    say(deleteFolder ? t('frame.sync.disconnectedDeleted', { place }) : t(keep === 'synced' ? 'frame.sync.disconnectedCleared' : 'frame.sync.disconnected'));
  };
  const option = (/** @type {'keep' | 'synced' | 'all'} */ v) => (
    <li key={v}>
      <button type="button" class="fr-option" aria-pressed={keep === v} onClick={() => { setKeep(v); setSure(false); }}>
        {keep === v ? <Icon name="check" /> : <span class="fr-steps__dot" aria-hidden="true" />}
        <span class="fr-option__text"><span class="fr-option__title">{t(`frame.sync.keep.${v}`)}</span><span class="fr-hint">{t(`frame.sync.keep.${v}Help`)}</span></span>
      </button>
    </li>
  );
  const danger = keep === 'all' || deleteFolder;
  return (
    <dialog ref={ref} class="fr-sheet" aria-labelledby="fr-disc-title" onClose={onClose} onCancel={onClose}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-disc-title">{t('frame.sync.disconnectTitle', { place })}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={onClose}><Icon name="close" /></button>
      </div>
      <div class="fr-sheet__body">
        <p class="fr-hint">{t('frame.sync.disconnectLead', { place })}</p>
        <ul class="fr-options">{option('keep')}{option('synced')}{option('all')}</ul>
        <label class="fr-check">
          <input type="checkbox" checked={deleteFolder} onChange={(e) => setDeleteFolder(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
          <span>{t('frame.sync.deleteFolder', { place })}</span>
        </label>
        {sure && <p class="fr-error" role="alert">{t('frame.sync.allSure')}</p>}
        {problem && <p class="fr-error" role="alert">{problem}</p>}
        <div class="fr-toolbar">
          <button type="button" class={danger ? 'fr-btn fr-btn--danger' : 'fr-btn fr-btn--primary'} disabled={busy} onClick={go}>{busy ? t('frame.sync.passWorking') : t(sure ? 'frame.sync.allGo' : 'frame.sync.disconnectGo')}</button>
          <button type="button" class="fr-btn fr-btn--quiet" onClick={onClose}>{t('frame.sync.cancel')}</button>
        </div>
      </div>
    </dialog>
  );
}

/** The library's passphrase: on or off, set or change it, or unlock here when another device set it. @param {{ s: ReturnType<typeof useSync> }} props */
function PassphraseCard({ s }) {
  const sheet = passSheet.value;
  const setSheet = (/** @type {'set' | 'change' | 'remove' | null} */ v) => { passSheet.value = v; };
  const [p1, setP1] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const place = placeName(s.folder.provider);
  const elsewhere = s.error?.code === 'locked';
  const unlock = async (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!p1) { setProblem(t('frame.sync.passNeeded')); return; }
    setBusy(true);
    const code = await passphrase('unlock', p1);
    setBusy(false);
    if (code) { setProblem(code === 'wrong-passphrase' ? t('frame.sync.passWrong') : t(`frame.sync.error.${code}`, { place })); return; }
    setP1(''); setProblem('');
    say(t('frame.sync.passUnlocked'));
  };
  return (
    <section class="fr-setcard" aria-labelledby="group-sync-pass">
      <h2 class="fr-setcard__title" id="group-sync-pass">{t('frame.sync.passTitle')}</h2>
      {elsewhere ? (
        <form class="fr-setrow fr-syncform" onSubmit={unlock}>
          <span class="fr-setrow__text">
            <span class="fr-setrow__label">{t('frame.sync.passElsewhere')}</span>
            <span class="fr-setrow__help">{t('frame.sync.passElsewhereHelp')}</span>
          </span>
          <label>
            <span class="fr-label">{t('frame.sync.passTheirs')}</span>
            <input class="fr-input" type="password" autoComplete="current-password" value={p1} onInput={(e) => setP1(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
          </label>
          {problem && <p class="fr-error" role="alert">{problem}</p>}
          <div class="fr-toolbar"><button type="submit" class="fr-btn fr-btn--primary" disabled={busy || !p1}>{busy ? t('frame.sync.passWorking') : t('frame.sync.unlock')}</button></div>
          <details class="fr-sync-forgot">
            <summary>{t('frame.sync.forgot')}</summary>
            <p class="fr-hint">{t('frame.sync.forgotHelp')}</p>
          </details>
        </form>
      ) : (
        <div class="fr-setrow">
          <span class="fr-setrow__text">
            <span class="fr-setrow__label">{t(s.folder.locked ? 'frame.sync.passOn' : 'frame.sync.passOff')}</span>
            <span class="fr-setrow__help">{t(s.folder.locked ? 'frame.sync.passOnHelp' : 'frame.sync.passOffHelp', { place })}</span>
          </span>
          <span class="fr-toolbar">
            {s.folder.locked
              ? <><button type="button" class="fr-btn fr-btn--quiet" onClick={() => setSheet('change')}>{t('frame.sync.passChange')}</button><button type="button" class="fr-btn fr-btn--quiet" onClick={() => setSheet('remove')}>{t('frame.sync.passRemove')}</button></>
              : <button type="button" class="fr-btn" onClick={() => setSheet('set')}>{t('frame.sync.passSet')}</button>}
          </span>
        </div>
      )}
      <PassphraseSheet what={sheet} place={place} onClose={() => setSheet(null)} />
    </section>
  );
}

/** The library's devices: this one, then the others with Last seen; Remove; Copy to my other devices. @param {{ s: ReturnType<typeof useSync> }} props */
function DevicesCard({ s }) {
  const [removing, setRemoving] = useState(/** @type {{ id: string, name: string } | null} */ (null));
  const nameOf = (/** @type {{ name: string }} */ d) => d.name || t('frame.sync.anotherDevice');
  const copy = async () => { await copyToOtherDevices(s.folder.deviceName); say(t('frame.sync.copySent')); };
  return (
    <section class="fr-setcard" aria-labelledby="group-sync-devices">
      <h2 class="fr-setcard__title" id="group-sync-devices">{t('frame.sync.devicesTitle')}</h2>
      <ul class="fr-sync-devices">
        <li class="fr-setrow">
          <span class="fr-setrow__text">
            <span class="fr-setrow__label">{s.folder.deviceName} <span class="fr-badge">{t('frame.sync.thisOne')}</span></span>
            <span class="fr-setrow__help">{t('frame.sync.now.here')}</span>
          </span>
        </li>
        {s.devices.map((d) => (
          <li class="fr-setrow" key={d.id}>
            <span class="fr-setrow__text">
              <span class="fr-setrow__label">{nameOf(d)}</span>
              <span class="fr-setrow__help">{[d.lastSeen ? t('frame.sync.lastSeen', { when: when(d.lastSeen) }) : '', d.removed ? t('frame.sync.removedNote', { device: d.removedBy || t('frame.sync.anotherDevice') }) : ''].filter(Boolean).join(' · ')}</span>
            </span>
            {d.removed ? null : <button type="button" class="fr-btn fr-btn--quiet" aria-label={t('frame.sync.removeNamed', { device: nameOf(d) })} onClick={() => setRemoving({ id: d.id, name: nameOf(d) })}>{t('frame.sync.remove')}</button>}
          </li>
        ))}
      </ul>
      {s.devices.length ? null : <p class="fr-setrow__help">{t('frame.sync.onlyOne')}</p>}
      <p class="fr-setrow__help">{t('frame.sync.conflicts')}</p>
      <div class="fr-setrow">
        <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.sync.copyTitle')}</span><span class="fr-setrow__help">{t('frame.sync.copyHelp')}</span></span>
        <button type="button" class="fr-btn fr-btn--quiet" onClick={copy}>{t('frame.sync.copyGo')}</button>
      </div>
      <RemoveDeviceSheet device={removing} locked={Boolean(s.folder.locked)} onClose={() => setRemoving(null)} />
    </section>
  );
}

/** Remove a device: what happens to it, then Remove, or Remove and change the passphrase. @param {{ device: { id: string, name: string } | null, locked: boolean, onClose: () => void }} props */
function RemoveDeviceSheet({ device, locked, onClose }) {
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (device && !d.open) d.showModal();
    if (!device && d.open) d.close();
  }, [device]);
  const go = async (/** @type {boolean} */ andChange) => {
    if (!device) return;
    const ok = await removeDevice(device.id);
    onClose();
    if (!ok) { say(t('frame.sync.error.not-connected')); return; }
    say(t('frame.sync.removedDone', { device: device.name }));
    if (andChange) passSheet.value = 'change';
  };
  return (
    <dialog ref={ref} class="fr-sheet" aria-labelledby="fr-rmdev-title" onClose={onClose} onCancel={onClose}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-rmdev-title">{device ? t('frame.sync.removeAsk', { device: device.name }) : ''}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={onClose}><Icon name="close" /></button>
      </div>
      <div class="fr-sheet__body">
        <p>{t('frame.sync.removeWhat')}</p>
        {locked && <p class="fr-hint">{t('frame.sync.removeLost')}</p>}
        <div class="fr-toolbar">
          <button type="button" class="fr-btn fr-btn--primary" onClick={() => go(false)}>{t('frame.sync.removeGo')}</button>
          {locked && <button type="button" class="fr-btn fr-btn--quiet" onClick={() => go(true)}>{t('frame.sync.removeAndChange')}</button>}
          <button type="button" class="fr-btn fr-btn--quiet" onClick={onClose}>{t('frame.sync.cancel')}</button>
        </div>
      </div>
    </dialog>
  );
}

/**
 * Set or change the passphrase. Nothing typed here is kept anywhere but the fields: a
 * passphrase never goes into a draft, and the fields empty when the sheet closes.
 * @param {{ what: 'set' | 'change' | 'remove' | null, place: string, onClose: () => void }} props
 */
function PassphraseSheet({ what, place, onClose }) {
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const [p0, setP0] = useState('');
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (what && !d.open) d.showModal();
    if (!what && d.open) d.close();
    setP0(''); setP1(''); setP2(''); setProblem('');
  }, [what]);
  const go = async (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!what) return;
    if (what !== 'set' && !p0) { setProblem(t('frame.sync.passNeedCurrent')); return; }
    if (what !== 'remove') {
      if (!p1) { setProblem(t('frame.sync.passNeedNew')); return; }
      if (shortPassphrase(p1)) { setProblem(t('frame.sync.passShort')); return; }
      if (p1 !== p2) { setProblem(t('frame.sync.passDiffer')); return; }
    }
    setBusy(true);
    const code = await passphrase(what, p1, p0);
    setBusy(false);
    if (code) { setProblem(code === 'wrong-passphrase' ? t('frame.sync.passCurrentWrong') : t(`frame.sync.error.${code}`, { place })); return; }
    onClose();
    say(t(what === 'set' ? 'frame.sync.passWasSet' : what === 'remove' ? 'frame.sync.passWasRemoved' : 'frame.sync.passWasChanged'));
  };
  const field = (/** @type {string} */ v, /** @type {(v: string) => void} */ set, /** @type {string} */ label, auto = 'new-password') => (
    <label>
      <span class="fr-label">{label}</span>
      <input class="fr-input" type="password" autoComplete={auto} value={v} onInput={(e) => set(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
    </label>
  );
  return (
    <dialog ref={ref} class="fr-sheet" aria-labelledby="fr-pass-title" onClose={onClose} onCancel={onClose}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-pass-title">{what ? t(`frame.sync.passSheet.${what}`) : ''}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={onClose}><Icon name="close" /></button>
      </div>
      <div class="fr-sheet__body">
        {what && (
          <form class="fr-syncform" onSubmit={go}>
            {what === 'remove'
              ? <p>{t('frame.sync.passRemoveLead', { place })}</p>
              : <p class="fr-hint">{what === 'change' ? t('frame.sync.passChangeLead') : t('frame.sync.passSetLead', { place })} <strong>{t('frame.sync.passLost')}</strong></p>}
            {what !== 'set' && field(p0, setP0, t('frame.sync.passCurrent'), 'current-password')}
            {what !== 'remove' && field(p1, setP1, t('frame.sync.passNew'))}
            {what !== 'remove' && field(p2, setP2, t('frame.sync.passAgain'))}
            {problem && <p class="fr-error" role="alert">{problem}</p>}
            <div class="fr-toolbar">
              <button type="submit" class={what === 'remove' ? 'fr-btn' : 'fr-btn fr-btn--primary'} disabled={busy}>{busy ? t('frame.sync.passWorking') : t(`frame.sync.pass${what === 'change' ? 'Change' : what === 'remove' ? 'Remove' : 'Set'}Go`)}</button>
              <button type="button" class="fr-btn fr-btn--quiet" onClick={onClose}>{t('frame.sync.cancel')}</button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}

/** Connect a cloud: pick, sign in or pick a folder, then a new library or the one there. */
function ConnectSheet() {
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const sheet = connectSheet.value;
  const [places, setPlaces] = useState(/** @type {string[] | null} */ (null));
  const [name, setName] = useState('');
  const [device, setDevice] = useState(deviceNameGuess());
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (sheet && !d.open) d.showModal();
    if (!sheet && d.open) d.close();
  }, [Boolean(sheet)]);
  useEffect(() => { if (sheet?.step === 'pick' && !places) availablePlaces().then(setPlaces); }, [sheet?.step]);
  useEffect(() => { setProblem(''); setP1(''); setP2(''); }, [sheet?.step]);
  const close = () => { connectSheet.value = null; if (sheet?.step !== 'arriving') forgetPending(); };
  const pick = async (/** @type {string} */ p) => {
    setProblem('');
    if (p !== 'folder') { setBusy(true); try { await signInTo(p); } catch { setProblem(t('frame.sync.error.notReady', { place: placeName(p) })); setBusy(false); } return; }
    if (await pickLocalFolder().catch(() => false)) lookAt('folder');
  };
  const start = async (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!sheet) return;
    if (p1 && shortPassphrase(p1)) { setProblem(t('frame.sync.passShort')); return; }
    if (p1 !== p2) { setProblem(t('frame.sync.passDiffer')); return; }
    setBusy(true);
    const code = await connect({ provider: sheet.provider, deviceName: device.trim() || deviceNameGuess(), passphrase: p1, name });
    setBusy(false);
    if (code) { setProblem(t(`frame.sync.error.${code}`, { place: placeName(sheet.provider) })); return; }
    connectSheet.value = null;
    say(t(p1 ? 'frame.sync.startedLocked' : 'frame.sync.started', { place: placeName(sheet.provider) }));
  };
  const join = async (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!sheet) return;
    setBusy(true);
    const code = await connect({ provider: sheet.provider, deviceName: device.trim() || deviceNameGuess(), passphrase: p1 });
    setBusy(false);
    if (code === 'wrong-passphrase') { setProblem(t('frame.sync.passWrong')); return; }
    if (code === 'locked') { setProblem(t('frame.sync.passNeeded')); return; }
    if (code) { setProblem(t(`frame.sync.error.${code}`, { place: placeName(sheet.provider) })); return; }
    connectSheet.value = { ...sheet, step: 'arriving' };
  };
  const there = sheet?.libraries?.[0];
  const deviceField = (
    <label>
      <span class="fr-label">{t('frame.sync.deviceName')}</span>
      <input class="fr-input" type="text" value={device} maxLength={60} onInput={(e) => setDevice(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
    </label>
  );
  const pass = (/** @type {string} */ v, /** @type {(v: string) => void} */ set, /** @type {string} */ label, auto = 'new-password') => (
    <label>
      <span class="fr-label">{label}</span>
      <input class="fr-input" type="password" autoComplete={auto} value={v} onInput={(e) => set(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
    </label>
  );
  return (
    <dialog ref={ref} class="fr-sheet" aria-labelledby="fr-sync-title" onClose={close} onCancel={close}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-sync-title">{sheet ? t(`frame.sync.step.${sheet.step}`, { place: placeName(sheet.provider || 'folder') }) : ''}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={close}><Icon name="close" /></button>
      </div>
      <div class="fr-sheet__body">
        {sheet?.step === 'pick' && (
          <>
            <p class="fr-hint">{t('frame.sync.pickLead')}</p>
            {places === null ? <p class="fr-hint" role="status">{t('frame.add.finding')}</p> : (
              <ul class="fr-options">
                {places.map((p) => (
                  <li key={p}>
                    <button type="button" class="fr-option" disabled={busy} onClick={() => pick(p)}>
                      <Brand name={PLACE_MARK[p]} class="fr-option__mark" />
                      <span class="fr-option__text"><span class="fr-option__title">{placeName(p)}</span><span class="fr-hint">{t(`frame.sync.reach.${p}`)}</span></span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {places && !places.includes('folder') && <p class="fr-hint">{t('frame.sync.folderWhere')}</p>}
          </>
        )}
        {sheet?.step === 'looking' && <p class="fr-hint" role="status" aria-busy="true">{t('frame.sync.looking', { place: placeName(sheet.provider) })}</p>}
        {sheet?.step === 'problem' && (
          <>
            <p class="fr-error" role="alert">{t(`frame.sync.error.${sheet.error}`, { place: placeName(sheet.provider) })}</p>
            <button type="button" class="fr-btn" onClick={() => { connectSheet.value = { step: 'pick', provider: '' }; }}>{t('frame.sync.pickAgain')}</button>
          </>
        )}
        {sheet?.step === 'new' && (
          <form class="fr-syncform" onSubmit={start}>
            <label>
              <span class="fr-label">{t('frame.sync.libraryName')}</span>
              <input class="fr-input" type="text" value={name} placeholder={t('frame.sync.libraryDefault')} maxLength={60} onInput={(e) => setName(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
            </label>
            {deviceField}
            <h3 class="fr-label">{t('frame.sync.passOptional')}</h3>
            <p class="fr-hint">{t('frame.sync.passWhy', { place: placeName(sheet.provider) })} <strong>{t('frame.sync.passLost')}</strong></p>
            {pass(p1, setP1, t('frame.sync.pass'))}
            {pass(p2, setP2, t('frame.sync.passAgain'))}
            {problem && <p class="fr-error" role="alert">{problem}</p>}
            <div class="fr-toolbar"><button type="submit" class="fr-btn fr-btn--primary" disabled={busy}>{busy ? t('frame.sync.connecting') : t('frame.sync.start')}</button></div>
          </form>
        )}
        {sheet?.step === 'join' && there && (
          <form class="fr-syncform" onSubmit={join}>
            <div class="fr-sync-there">
              <p class="fr-setrow__label">{there.name}</p>
              <p class="fr-hint">{[
                there.devices[0]?.lastSeen ? t('frame.sync.lastChanged', { when: when(there.devices[0].lastSeen), device: there.devices[0].name }) : '',
                t('frame.sync.devicesN', { n: there.devices.length }),
                there.locked ? t('frame.sync.lockedShort') : '',
              ].filter(Boolean).join(' · ')}</p>
            </div>
            {deviceField}
            {there.locked && pass(p1, setP1, t('frame.sync.passTheirs'), 'current-password')}
            {problem && <p class="fr-error" role="alert">{problem}</p>}
            <div class="fr-toolbar"><button type="submit" class="fr-btn fr-btn--primary" disabled={busy || (there.locked && !p1)}>{busy ? t('frame.sync.connecting') : t(there.locked ? 'frame.sync.unlock' : 'frame.sync.join')}</button></div>
            {there.locked && (
              <details class="fr-sync-forgot">
                <summary>{t('frame.sync.forgot')}</summary>
                <p class="fr-hint">{t('frame.sync.forgotHelp')}</p>
              </details>
            )}
          </form>
        )}
        {sheet?.step === 'arriving' && <Arriving />}
      </div>
    </dialog>
  );
}

/**
 * A second device's library arriving: ready once its first sync is done; search builds
 * after, and is ticked off once it's whole (November 23: it never was, so the sheet looked
 * stuck), at once when there was nothing to build.
 */
function Arriving() {
  const s = useSync();
  const ready = s.connected && s.syncedAt > 0;
  const searched = ready && !s.searchBuilding;
  return (
    <>
      <ol class="fr-steps" aria-live="polite">
        <li class={ready ? 'is-done' : 'is-now'}>{ready ? <Icon name="check" /> : <span class="fr-steps__dot" />}<span>{t(ready ? 'frame.sync.arrived' : 'frame.sync.arriving')}</span></li>
        <li class={searched ? 'is-done' : ready ? 'is-now' : ''}>{searched ? <Icon name="check" /> : <span class="fr-steps__dot" />}<span>{t(searched ? 'frame.sync.searchBuilt' : 'frame.sync.searchBuilds')}</span></li>
      </ol>
      <p class="fr-hint">{t('frame.sync.whenSyncs')}</p>
      <div class="fr-toolbar"><button type="button" class="fr-btn fr-btn--primary" onClick={() => { connectSheet.value = null; }}>{t('frame.add.close')}</button></div>
    </>
  );
}

/** The return from a cloud's sign-in page: finished here, then Settings, Sync and devices carries on. */
export function ConnectDoneScreen() {
  const [problem, setProblem] = useState(/** @type {string | null} */ (null));
  useEffect(() => {
    finishCloudReturn().then(() => navigate('/settings/sync', { replace: true })).catch((e) => {
      forgetPending();
      setProblem(t(`frame.sync.return.${['other-tab', 'stale', 'declined', 'no-lasting', 'not-ready'].includes(e?.code) ? e.code : 'failed'}`, { place: placeName(e?.kind || 'folder') }));
    });
  }, [route.value.path]);
  return (
    <div class="fr-screen" aria-busy={problem ? undefined : 'true'}>
      <h1 class="fr-player__title" id="fr-title" tabIndex={-1}>{t('frame.sync.connectTitle')}</h1>
      <p class="fr-hint" role="status">{problem ?? t('frame.connect.finishing')}</p>
      {problem && <a class="fr-btn" href="/settings/sync">{t('frame.settings.group.sync')}</a>}
    </div>
  );
}
