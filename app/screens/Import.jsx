// Add → Import (8.1.1): an OPML file from any reader. Folders become categories; feeds
// you follow are skipped; each one is fetched as it's added, so the first items arrive.
// Below it (8.1.2), saved articles from Pocket, Instapaper or Omnivore (core/saved-files.js).

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { navigate, route } from '@core/router.js';
import { library } from '@core/library.js';
import { addCategory } from '@core/taxonomy.js';
import { notify } from '@core/notices.js';
import { Icon } from '../components/Icon.jsx';

export function ImportPanel() {
  const [feeds, setFeeds] = useState(/** @type {import('@core/opml.js').OpmlFeed[]} */ ([]));
  const [picked, setPicked] = useState(/** @type {Set<string>} */ (new Set()));
  const [followed, setFollowed] = useState(/** @type {Set<string>} */ (new Set()));
  const [state, setState] = useState(/** @type {'idle' | 'bad' | 'ready' | 'running' | 'done'} */ ('idle'));
  const [progress, setProgress] = useState({ done: 0, added: 0, failed: 0 });

  async function chose(/** @type {Event} */ e) {
    const file = /** @type {HTMLInputElement} */ (e.currentTarget).files?.[0];
    if (!file) return;
    try {
      const { readOpml } = await import('@core/opml.js'); // loaded only when a file is chosen
      const list = readOpml(await file.text());
      const have = new Set();
      for (const f of list) { const row = await library.query('feeds.byUrl', { url: f.url }); if (row && !row.trashedAt) have.add(f.url); }
      setFeeds(list);
      setFollowed(have);
      setPicked(new Set(list.filter((f) => !have.has(f.url)).map((f) => f.url)));
      setState('ready');
    } catch { setState('bad'); }
  }
  async function run() {
    setState('running');
    let done = 0, added = 0, failed = 0;
    /** @type {Map<string, string>} */ const folders = new Map();
    for (const f of feeds) {
      if (!picked.has(f.url)) continue;
      let categoryKey = null;
      try {
        for (let i = 0; i < f.folder.length; i++) {
          const path = f.folder.slice(0, i + 1).join('\n');
          if (!folders.has(path)) {
            const rows = await library.query('categories.all');
            folders.set(path, await addCategory({ name: f.folder[i], parentKey: i ? folders.get(f.folder.slice(0, i).join('\n')) ?? null : null }, rows));
          }
          categoryKey = folders.get(path) ?? null;
        }
        const r = await library.request('subscribe', { url: f.url, name: f.title || null, categoryKey }, { write: true });
        if (r.ok || r.already) added += 1; else failed += 1;
      } catch { failed += 1; }
      done += 1;
      setProgress({ done, added, failed });
    }
    setState('done');
    await library.logEvent('data.imported', { imported: added, file: 'OPML' }, {});
    notify(t('import.done', { n: added, failed }), { kind: failed ? 'warn' : 'ok', href: '/feeds' });
    navigate(route.value.query.get('back') ?? '/feeds');
  }
  const toggle = (/** @type {string} */ u) => { const n = new Set(picked); if (n.has(u)) n.delete(u); else n.add(u); setPicked(n); };
  return (
    <>
    <div class="add__form">
      <label class="label" for="import-file">{t('import.file')}</label>
      <input id="import-file" class="body" type="file" accept=".opml,.xml,text/xml,application/xml,text/x-opml" onChange={chose} />
      <p class="caption muted add__help">{t('import.help')}</p>
      {state === 'bad' && <div class="sy-banner sy-banner--danger body" role="alert"><Icon name="warn" /><span class="sy-banner__text">{t('import.bad')}</span></div>}
      {(state === 'ready' || state === 'running' || state === 'done') && (
        <section class="add__results" aria-labelledby="import-found">
          <h2 class="section-title" id="import-found">{t('import.found', { n: feeds.length, followed: followed.size })}</h2>
          <ul class="add__list import__list">
            {feeds.map((f) => (
              <li key={f.url} class="import__row">
                <label class="sy-check body">
                  <input type="checkbox" checked={picked.has(f.url)} disabled={followed.has(f.url) || state !== 'ready'} onChange={() => toggle(f.url)} />
                  <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg></span>
                  <span class="import__name">{f.title || f.url}</span>
                </label>
                <span class="caption muted import__meta">{followed.has(f.url) ? t('add.following') : f.folder.join(' › ')}</span>
              </li>
            ))}
          </ul>
          <div class="add__actions">
            <button class="sy-btn sy-btn--primary label" type="button" disabled={state !== 'ready' || !picked.size} onClick={run}><Icon name="plus" />{state === 'running' ? t('import.running', { done: progress.done, n: picked.size }) : t('import.start', { n: picked.size })}</button>
            {state === 'ready' && <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => setPicked(new Set(feeds.filter((f) => !followed.has(f.url)).map((f) => f.url)))}>{t('bulk.selectAll')}</button>}
            {state === 'ready' && <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => setPicked(new Set())}>{t('bulk.clear')}</button>}
          </div>
        </section>
      )}
    </div>
    <SavedImport />
    </>
  );
}

/** Saved articles from a read-later app's export file (8.1.2). */
function SavedImport() {
  const [file, setFile] = useState(/** @type {import('@core/saved-files.js').SavedFile | null} */ (null));
  const [counts, setCounts] = useState({ fresh: 0, already: 0, read: 0 });
  const [state, setState] = useState(/** @type {'idle' | 'bad' | 'ready' | 'running' | 'done'} */ ('idle'));
  const [progress, setProgress] = useState({ done: 0, of: 0 });
  async function chose(/** @type {Event} */ e) {
    const picked = /** @type {HTMLInputElement} */ (e.currentTarget).files?.[0];
    if (!picked) return;
    setState('idle');
    try {
      const { readSavedFile } = await import('@core/saved-files.js'); // loaded only when a file is chosen
      const read = await readSavedFile({ name: picked.name, bytes: new Uint8Array(await picked.arrayBuffer()) });
      if (!read?.articles.length) { setState('bad'); return; }
      const { sortSaved } = await import('@core/saved-import.js');
      const sorted = await sortSaved(read.articles);
      setFile(read);
      setCounts({ fresh: sorted.fresh.length, already: sorted.already, read: sorted.fresh.filter((p) => p.a.read).length });
      setState('ready');
    } catch { setState('bad'); }
  }
  async function run() {
    if (!file) return;
    setState('running');
    const { importSaved } = await import('@core/saved-import.js');
    const r = await importSaved(file, { onProgress: (done, of) => setProgress({ done, of }) });
    setState('done');
    notify(t('import.saved.done', { n: r.added, app: file.app }), { kind: 'ok', href: '/items/saved' });
  }
  return (
    <div class="add__form import__saved">
      <h2 class="section-title" id="import-saved-title">{t('import.saved.title')}</h2>
      <label class="label" for="import-saved-file">{t('import.saved.file')}</label>
      <input id="import-saved-file" class="body" type="file" accept=".csv,.html,.htm,.zip,.json,text/csv,text/html,application/zip,application/json" onChange={chose} aria-describedby="import-saved-help" />
      <p class="caption muted add__help" id="import-saved-help">{t('import.saved.help')}</p>
      {state === 'bad' && <div class="sy-banner sy-banner--danger body" role="alert"><Icon name="warn" /><span class="sy-banner__text">{t('import.saved.bad')}</span></div>}
      {file && state !== 'idle' && state !== 'bad' && (
        <section class="add__results" aria-labelledby="import-saved-found">
          <p class="body" id="import-saved-found">{t('import.saved.found', { n: file.articles.length, app: file.app, fresh: counts.fresh, read: counts.read, already: counts.already })}</p>
          <div class="add__actions">
            <button class="sy-btn sy-btn--primary label" type="button" disabled={state !== 'ready' || !counts.fresh} onClick={run}><Icon name="plus" />{state === 'running' ? t('import.running', { done: progress.done, n: counts.fresh }) : t('import.saved.start', { n: counts.fresh })}</button>
          </div>
        </section>
      )}
    </div>
  );
}
