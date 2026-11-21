// Share as a page (round 9, item 5; app/reading-lists.js): on a tag's or a category's
// favorites in Saved. The sheet has the page's title, whether "Why I saved it" goes too,
// what anyone with the link sees, and Make the page; once shared, the link with Copy, Save
// changes and Stop sharing. Where the cloud can't make a link, Download the page instead.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { exact } from '@core/time.js';
import { Icon } from './Icon.jsx';
import { say } from './toast.jsx';
import { useSync, placeName, signInTo } from './sync.js';
import { download } from './reading.js';
import { sharedFrom, shareList, stopSharing, listFile } from './reading-lists.js';

/** Clouds that can make a link anyone can open (as for calendar feeds). */
const LINKS = new Set(['google', 'dropbox', 'box']);

/** The button, and its sheet. @param {{ from: 'tag' | 'cat', listKey: string, name: string, count: number }} props */
export function ShareListButton({ from, listKey, name, count }) {
  const [open, setOpen] = useState(false);
  const shared = sharedFrom(from, listKey);
  return (
    <>
      <button type="button" class="fr-btn fr-btn--quiet" disabled={!count && !shared} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Icon name="people" />{t(shared ? 'frame.list.shared' : 'frame.list.share')}
      </button>
      {open && <ShareSheet from={from} listKey={listKey} name={name} onClose={() => setOpen(false)} />}
    </>
  );
}

/** @param {{ from: 'tag' | 'cat', listKey: string, name: string, onClose: () => void }} props */
function ShareSheet({ from, listKey, name, onClose }) {
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const sync = useSync();
  const shared = sharedFrom(from, listKey);
  const provider = String(sync.folder?.provider ?? '');
  const canLink = Boolean(sync.connected && LINKS.has(provider));
  const [title, setTitle] = useState(shared?.title ?? name);
  const [notes, setNotes] = useState(shared?.notes ?? false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(/** @type {string | null} */ (null));
  useEffect(() => { ref.current?.showModal(); }, []);
  const how = () => ({ title: title.trim() || name, notes });
  const make = async () => {
    setBusy(true); setProblem(null);
    const r = await shareList(from, listKey, how());
    setBusy(false);
    if ('error' in r) { setProblem(r.error); return; }
    say(t(shared ? 'frame.list.saved' : 'frame.list.made', { place: placeName(provider) }));
  };
  const stop = async () => {
    if (!shared) return;
    setBusy(true);
    await stopSharing(shared.id);
    setBusy(false);
    say(t('frame.list.stopped', { place: placeName(provider) }));
    onClose();
  };
  const copy = async () => { try { await navigator.clipboard.writeText(shared?.link ?? ''); say(t('frame.list.copied')); } catch { say(t('frame.list.copyFailed')); } };
  const fileOut = async () => {
    const html = await listFile(from, listKey, how(), { by: t('frame.list.by'), updated: t('frame.list.updated', { day: exact(Date.now()) }), made: t('frame.list.madeWith') });
    download(`${how().title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Reading list'}.html`, html, 'text/html;charset=utf-8');
  };
  const changed = shared && (shared.title !== how().title || shared.notes !== notes);
  return (
    <dialog ref={ref} class="fr-sheet" aria-labelledby="fr-list-title" onClose={onClose} onCancel={onClose}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-list-title">{t('frame.list.sheetTitle', { name })}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={onClose}><Icon name="close" /></button>
      </div>
      <div class="fr-sheet__body">
        <p>{canLink ? t('frame.list.lead', { place: placeName(provider) }) : sync.connected ? t('frame.list.leadNoLink', { place: placeName(provider) }) : t('frame.list.leadNoCloud')}</p>
        <label class="fr-list-field">
          <span class="fr-label">{t('frame.list.titleLabel')}</span>
          <input class="fr-input" value={title} maxLength={120} onInput={(e) => setTitle(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        </label>
        <div class="fr-setrow">
          <span class="fr-setrow__text">
            <label class="fr-setrow__label" for="fr-list-notes">{t('frame.list.notes')}</label>
            <span class="fr-setrow__help" id="fr-list-notes-help">{t('frame.list.notesHelp')}</span>
          </span>
          <input type="checkbox" role="switch" class="fr-switch" id="fr-list-notes" checked={notes} aria-describedby="fr-list-notes-help" onChange={(e) => setNotes(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
        </div>
        <p class="fr-reader__note" role="note">{t(canLink ? 'frame.list.anyone' : 'frame.list.anyoneFile')}</p>
        {canLink && shared && (
          <>
            <label class="fr-list-field">
              <span class="fr-label">{t('frame.list.link')}</span>
              <input class="fr-input" readOnly value={shared.link} onFocus={(e) => /** @type {HTMLInputElement} */ (e.currentTarget).select()} />
            </label>
            <div class="fr-toolbar">
              <button type="button" class="fr-btn fr-btn--primary" onClick={copy}>{t('frame.list.copy')}</button>
              <a class="fr-btn" href={shared.link} target="_blank" rel="noopener noreferrer">{t('frame.list.open')}</a>
              {changed && <button type="button" class="fr-btn" disabled={busy} onClick={make}>{t('frame.list.saveChanges')}</button>}
              <button type="button" class="fr-btn fr-btn--danger" disabled={busy} onClick={stop}>{t('frame.list.stop')}</button>
            </div>
          </>
        )}
        {canLink && !shared && (
          <div class="fr-toolbar">
            <button type="button" class="fr-btn fr-btn--primary" disabled={busy} onClick={make}>{busy ? t('frame.list.making') : t('frame.list.make')}</button>
            <button type="button" class="fr-btn fr-btn--quiet" onClick={fileOut}>{t('frame.list.download')}</button>
          </div>
        )}
        {!canLink && (
          <div class="fr-toolbar">
            <button type="button" class="fr-btn fr-btn--primary" onClick={fileOut}>{t('frame.list.download')}</button>
          </div>
        )}
        {problem === 'scope' && (
          <div class="fr-sync-there">
            <p>{t('frame.list.scope')}</p>
            <button type="button" class="fr-btn fr-btn--primary" onClick={() => signInTo('dropbox', 'sharing')}>{t('frame.cal.scopeGo')}</button>
          </div>
        )}
        {problem && problem !== 'scope' && <p class="fr-error" role="alert">{t('frame.list.failed')}</p>}
      </div>
    </dialog>
  );
}
