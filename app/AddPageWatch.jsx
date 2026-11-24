// Watch a page for changes (6.10; Add for Articles): a page with no feed, followed as a
// source that's read whole on each check (app/page-watch.js); what changes arrives in
// Articles. Or, where the page has a list of links (a blog's posts, a council's notices),
// that list followed like a feed instead (app/page-links.js). Loaded when it's chosen in Add.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { readPage, checkWatchedPage } from './page-watch.js';
import { paragraphsOfHtml } from '@core/page-watch.js';

const MINUTE = 60_000;

/** @typedef {{ path: string, entries: { title: string }[] }} FoundList */

/** @param {{ onClose: () => void, start?: string }} props (start: an address from Add, where it found no feed) */
export function AddPageWatch({ onClose, start = '' }) {
  const [address, setAddress] = useState(start);
  const [state, setState] = useState(/** @type {'idle' | 'busy' | 'failed'} */ ('idle'));
  const [found, setFound] = useState(/** @type {{ url: string, name: string, lines: string[], list: FoundList | null } | null} */ (null));
  const [what, setWhat] = useState(/** @type {'page' | 'links'} */ ('page'));
  const [name, setName] = useState('');
  const [done, setDone] = useState(/** @type {{ name: string, what: 'page' | 'links', n: number } | null} */ (null));
  const look = async (/** @type {Event | null} */ e, from = address) => {
    e?.preventDefault();
    let url = from.trim();
    if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
    try { url = new URL(url).href; } catch { setState('failed'); return; }
    setState('busy');
    const page = await readPage(url, { lists: true }).catch(() => ({ ok: false }));
    if (!page.ok) { setState('failed'); return; }
    const p = /** @type {any} */ (page);
    const title = p.title || new URL(p.finalUrl ?? url).hostname.replace(/^www\./, '');
    setFound({ url: p.finalUrl ?? url, name: title, lines: paragraphsOfHtml(p.html).slice(0, 3), list: p.list ?? null });
    setWhat('page');
    setName(title);
    setState('idle');
  };
  // Sent here from Add, where the address had no feed: look straight away.
  useEffect(() => { if (start.trim()) look(null, start); }, []);
  const watch = async () => {
    if (!found) return;
    setState('busy');
    const now = Date.now();
    const called = name.trim() || found.name;
    const links = what === 'links' && found.list;
    const s = await store.followSource({ section: 'Articles', kind: 'Site', name: called, address: found.url, format: 'Web page', now });
    await library.change([...s.changes, ...store.editSource(s.key, { options: links ? { watchPage: true, links: { path: found.list?.path } } : { watchPage: true } })]);
    // The page as it is now (or the list's newest links), the first; what's new comes with the checks after.
    const first = await checkWatchedPage({ key: s.key, name: called, address: found.url, errors: 0, health: 'Fine' }, 60 * MINUTE, now).catch(() => null);
    setDone({ name: called, what: links ? 'links' : 'page', n: first?.added ?? 0 });
    setState('idle');
  };
  if (done) {
    return (
      <div class="fr-sheet__body" role="status">
        <p class="fr-sheet__lead">{t(done.what === 'links' ? 'frame.watchPage.doneLinks' : 'frame.watchPage.done', { name: done.name })}</p>
        <p class="fr-hint">{done.what === 'links' ? t('frame.watchPage.doneLinksHow', { n: done.n }) : t('frame.watchPage.doneHow')}</p>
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
          {found.list && (
            <div class="fr-field">
              <span class="fr-field__label" id="fr-watchpage-what">{t('frame.watchPage.what')}</span>
              <div class="fr-seg" role="radiogroup" aria-labelledby="fr-watchpage-what">
                <button type="button" role="radio" aria-checked={what === 'page'} onClick={() => setWhat('page')}>{t('frame.watchPage.what.page')}</button>
                <button type="button" role="radio" aria-checked={what === 'links'} onClick={() => setWhat('links')}>{t('frame.watchPage.what.links')}</button>
              </div>
              <p class="fr-hint">{what === 'page' ? t('frame.watchPage.what.pageHow') : t('frame.watchPage.what.linksHow', { n: found.list.entries.length })}</p>
              {what === 'links' && <ul class="fr-watchpage__links">{found.list.entries.slice(0, 3).map((e, i) => <li key={i}>{e.title}</li>)}</ul>}
            </div>
          )}
          <label class="fr-field">
            <span class="fr-field__label">{t('frame.watchPage.name')}</span>
            <input class="fr-input" value={name} onInput={(e) => setName(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
          </label>
          <div class="fr-toolbar">
            <button type="button" class="fr-btn fr-btn--primary" disabled={state === 'busy'} aria-busy={state === 'busy'} onClick={watch}>{t(what === 'links' && found.list ? 'frame.watchPage.follow' : 'frame.watchPage.watch')}</button>
          </div>
        </section>
      )}
    </div>
  );
}
