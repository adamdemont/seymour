// Add one article from a link (modules/articles.md, Add; prototype round 1): paste its
// address and Seymour fetches its title, author, date, text and picture from the page
// (app/full-text.js). You can change the title and author, file it, keep it as a favorite
// (on, as Read later is the Favorites filter) or mark it read. Also follow, offered when the
// page names its blog's feed, starts unticked. An article already in your library opens
// instead of being added twice.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { exact } from '@core/time.js';
import { completeAddress } from '@core/addresses.js';
import { urlKey } from '@db/v2/links.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from './library.js';
import { navigate } from './router.js';
import { articlePath } from './articles.js';
import { fetchFeed } from './checker.js';

/** @typedef {Awaited<ReturnType<typeof import('./full-text.js').articleAt>>} Got */

/**
 * @param {{ start?: string, onFollow: (url: string, feed: any, result: any) => any, onClose: () => void }} props
 *   start: an address pasted elsewhere in the sheet; onFollow: how the sheet follows a feed
 */
export function AddArticle({ start = '', onFollow, onClose }) {
  const [url, setUrl] = useState(start);
  const [phase, setPhase] = useState(/** @type {'idle' | 'fetching' | 'found' | 'failed' | 'have' | 'done'} */ ('idle'));
  const [got, setGot] = useState(/** @type {Got | null} */ (null));
  const [have, setHave] = useState(/** @type {{ key: string, title: string } | null} */ (null));
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [fav, setFav] = useState(true);
  const [read, setRead] = useState(false);
  const [cat, setCat] = useState('');
  const [also, setAlso] = useState(false);
  const [added, setAdded] = useState(/** @type {{ key: string, title: string, followed: boolean } | null} */ (null));
  const cats = /** @type {{ key: string, parentKey: string | null, name: string }[]} */ (useQuery('panel.categories').result.value ?? []);
  const tops = cats.filter((c) => !c.parentKey).sort((a, b) => a.name.localeCompare(b.name));
  const address = completeAddress(url.trim());

  const fetchIt = async (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!address) { setPhase('failed'); setGot(null); return; }
    const page = urlKey(address);
    const already = page ? /** @type {any} */ (await library.query('articles.byUrl', { url: page })) : null;
    if (already) { setHave(already); setPhase('have'); return; }
    setPhase('fetching');
    const { articleAt } = await import('./full-text.js');
    const r = await articleAt(address);
    // A blog you already follow isn't offered again.
    if (r.ok && r.feeds.length) {
      const known = await Promise.all(r.feeds.map((f) => library.query('frame.sourceByAddress', { address: f.url })));
      r.feeds = r.feeds.filter((_, i) => !known[i]);
    }
    setGot(r);
    setTitle(r.ok ? r.title ?? '' : '');
    setAuthor(r.ok ? r.byline ?? '' : '');
    setAlso(false);
    setPhase(r.ok ? 'found' : 'failed');
  };

  const add = async () => {
    if (!address || !title.trim()) return;
    const now = Date.now();
    const ok = got?.ok ? got : null;
    const a = await store.addArticle({ url: ok?.finalUrl ?? address, title: title.trim(), author: author.trim() || null, publishedAt: ok?.publishedAt ?? now,
      html: ok?.html ?? null, excerpt: ok?.excerpt ?? null, imageUrl: ok?.image ?? null, words: ok?.words ?? null, favorite: fav, read, categoryKey: cat || null, now });
    await library.change(a.changes);
    let followed = false;
    const feed = ok?.feeds[0];
    if (also && feed) {
      const r = await fetchFeed({ url: feed.url, fresh: true });
      if (r.ok && r.feed) { await onFollow(r.finalUrl ?? feed.url, r.feed, r); followed = true; }
    }
    setAdded({ key: a.key, title: title.trim(), followed });
    setPhase('done');
  };

  if (phase === 'done' && added) {
    return (
      <div class="fr-sheet__body" role="status">
        <p class="fr-sheet__lead">{t('frame.addArticle.done', { title: added.title })}</p>
        {added.followed && <p class="fr-hint">{t('frame.addArticle.followedToo')}</p>}
        <div class="fr-toolbar">
          <button type="button" class="fr-btn fr-btn--primary" onClick={() => { onClose(); navigate(articlePath(added.key)); }}>{t('frame.addArticle.readNow')}</button>
          <button type="button" class="fr-btn" onClick={onClose}>{t('frame.add.close')}</button>
        </div>
      </div>
    );
  }
  const ok = got?.ok ? got : null;
  const site = ok ? ok.siteName ?? new URL(ok.finalUrl).hostname.replace(/^www\./, '') : '';
  return (
    <div class="fr-sheet__body">
      <p class="fr-hint">{t('frame.addArticle.lead')}</p>
      <form class="fr-addform" onSubmit={fetchIt}>
        <input class="fr-input" type="text" inputMode="url" autoComplete="off" autoCapitalize="off" spellcheck={false} value={url}
          placeholder={t('frame.addArticle.placeholder')} aria-label={t('frame.addArticle.address')}
          onInput={(e) => { setUrl(/** @type {HTMLInputElement} */ (e.currentTarget).value); if (phase !== 'fetching') setPhase('idle'); }} />
        <button type="submit" class="fr-btn" disabled={phase === 'fetching'}>{phase === 'fetching' ? t('frame.addArticle.fetching') : t('frame.addArticle.fetch')}</button>
      </form>
      {phase === 'have' && have && (
        <div class="fr-card" role="status">
          <p class="fr-card__text">{t('frame.addArticle.have', { title: have.title })}</p>
          <div class="fr-toolbar"><button type="button" class="fr-btn" onClick={() => { onClose(); navigate(articlePath(have.key)); }}>{t('frame.addArticle.open')}</button></div>
        </div>
      )}
      {phase === 'failed' && <p class="fr-error" role="alert">{address ? t('frame.addArticle.failed') : t('frame.add.error.invalid')}</p>}
      {ok && phase === 'found' && (
        <div class="fr-card fr-found">
          <p class="fr-label">{t('frame.add.foundLabel')}</p>
          <p class="fr-card__title">{ok.title}</p>
          <p class="fr-hint">{[site, ok.byline, ok.publishedAt ? exact(ok.publishedAt) : null, t('frame.addArticle.words', { n: ok.words })].filter(Boolean).join(' · ')}</p>
        </div>
      )}
      {(phase === 'found' || (phase === 'failed' && address)) && (
        <div class="fr-addarticle">
          <label class="fr-setrow"><span class="fr-setrow__label">{t('frame.addArticle.title')}</span>
            <input class="fr-input" value={title} required onInput={(e) => setTitle(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
          </label>
          <label class="fr-setrow"><span class="fr-setrow__label">{t('frame.addArticle.author')}</span>
            <input class="fr-input" value={author} placeholder={t('frame.addArticle.optional')} onInput={(e) => setAuthor(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
          </label>
          <label class="fr-setrow"><span class="fr-setrow__label">{t('frame.addArticle.category')}</span>
            <select class="fr-select" value={cat} onChange={(e) => setCat(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
              <option value="">{t('frame.addArticle.unfiled')}</option>
              {tops.flatMap((c) => [
                <option key={c.key} value={c.key}>{c.name}</option>,
                ...cats.filter((s) => s.parentKey === c.key).sort((a, b) => a.name.localeCompare(b.name)).map((s) => <option key={s.key} value={s.key}>{t('frame.addArticle.sub', { parent: c.name, name: s.name })}</option>),
              ])}
            </select>
          </label>
          <label class="fr-setrow"><span class="fr-setrow__label">{t('frame.addArticle.favorite')}</span>
            <input type="checkbox" class="fr-switch" checked={fav} onChange={(e) => setFav(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
          </label>
          <label class="fr-setrow"><span class="fr-setrow__label">{t('frame.addArticle.read')}</span>
            <input type="checkbox" class="fr-switch" checked={read} onChange={(e) => setRead(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
          </label>
          {Boolean(ok?.feeds.length) && (
            <label class="fr-setrow"><span class="fr-setrow__label">{t('frame.addArticle.also', { name: ok?.feeds[0].title || site })}</span>
              <input type="checkbox" class="fr-switch" checked={also} onChange={(e) => setAlso(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
            </label>
          )}
          {phase === 'failed' && <p class="fr-hint">{t('frame.addArticle.byHand')}</p>}
          <div class="fr-toolbar">
            <button type="button" class="fr-btn fr-btn--primary" disabled={!title.trim()} onClick={add}>{t('frame.addArticle.add')}</button>
            <button type="button" class="fr-btn fr-btn--quiet" onClick={onClose}>{t('frame.cancel')}</button>
          </div>
        </div>
      )}
    </div>
  );
}
