// Watch a page for changes (6.10; Add for Articles): a page with no feed, followed as a
// source that's read whole on each check (app/page-watch.js); what changes arrives in
// Articles. Loaded when it's chosen in Add.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { readPage, checkWatchedPage } from './page-watch.js';
import { paragraphsOfHtml } from '@core/page-watch.js';

const MINUTE = 60_000;

/** @param {{ onClose: () => void }} props */
export function AddPageWatch({ onClose }) {
  const [address, setAddress] = useState('');
  const [state, setState] = useState(/** @type {'idle' | 'busy' | 'failed'} */ ('idle'));
  const [found, setFound] = useState(/** @type {{ url: string, name: string, lines: string[] } | null} */ (null));
  const [name, setName] = useState('');
  const [done, setDone] = useState(/** @type {string | null} */ (null));
  const look = async (/** @type {Event} */ e) => {
    e.preventDefault();
    let url = address.trim();
    if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
    try { url = new URL(url).href; } catch { setState('failed'); return; }
    setState('busy');
    const page = await readPage(url).catch(() => ({ ok: false }));
    if (!page.ok) { setState('failed'); return; }
    const p = /** @type {any} */ (page);
    const title = p.title || new URL(p.finalUrl ?? url).hostname.replace(/^www\./, '');
    setFound({ url: p.finalUrl ?? url, name: title, lines: paragraphsOfHtml(p.html).slice(0, 3) });
    setName(title);
    setState('idle');
  };
  const watch = async () => {
    if (!found) return;
    setState('busy');
    const now = Date.now();
    const s = await store.followSource({ section: 'Articles', kind: 'Site', name: name.trim() || found.name, address: found.url, format: 'Web page', now });
    await library.change([...s.changes, ...store.editSource(s.key, { options: { watchPage: true } })]);
    // The page as it is now, the first item; changes come with the checks after.
    await checkWatchedPage({ key: s.key, name: name.trim() || found.name, address: found.url, errors: 0, health: 'Fine' }, 60 * MINUTE, now).catch(() => null);
    setDone(name.trim() || found.name);
    setState('idle');
  };
  if (done) {
    return (
      <div class="fr-sheet__body" role="status">
        <p class="fr-sheet__lead">{t('frame.watchPage.done', { name: done })}</p>
        <p class="fr-hint">{t('frame.watchPage.doneHow')}</p>
        <div class="fr-toolbar"><button type="button" class="fr-btn fr-btn--primary" onClick={onClose}>{t('frame.add.close')}</button></div>
      </div>
    );
  }
  return (
    <div class="fr-sheet__body">
      <form onSubmit={look}>
        <p class="fr-sheet__lead">{t('frame.watchPage.lead')}</p>
        <label class="fr-field">
          <span class="fr-field__label">{t('frame.watchPage.address')}</span>
          <input class="fr-input" type="url" inputMode="url" value={address} placeholder="https://example.com/hours" onInput={(e) => { setAddress(/** @type {HTMLInputElement} */ (e.currentTarget).value); setFound(null); setState('idle'); }} />
        </label>
        {state === 'failed' && <p class="fr-error" role="status">{t('frame.watchPage.failed')}</p>}
        <div class="fr-toolbar">
          <button type="submit" class="fr-btn" disabled={!address.trim() || state === 'busy'} aria-busy={state === 'busy' && !found}>{t('frame.watchPage.look')}</button>
        </div>
      </form>
      {found && (
        <section class="fr-watchpage" aria-labelledby="fr-watchpage-found">
          <h3 class="fr-label" id="fr-watchpage-found">{t('frame.watchPage.found')}</h3>
          <blockquote class="fr-watchpage__lines">{found.lines.map((l, i) => <p key={i}>{l}</p>)}</blockquote>
          <label class="fr-field">
            <span class="fr-field__label">{t('frame.watchPage.name')}</span>
            <input class="fr-input" value={name} onInput={(e) => setName(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
          </label>
          <div class="fr-toolbar">
            <button type="button" class="fr-btn fr-btn--primary" disabled={state === 'busy'} aria-busy={state === 'busy'} onClick={watch}>{t('frame.watchPage.watch')}</button>
          </div>
        </section>
      )}
    </div>
  );
}
