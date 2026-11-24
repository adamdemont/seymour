// Seymour's preview of a link (0.14.3; app/link-open.js): the page's article in a sheet,
// read through the relay like any page, nothing kept unless you choose Read in Seymour or
// Save to Articles. Open on the site goes there; and a site can always open there.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { urlKey } from '@db/v2/links.js';
import { library } from './library.js';
import { navigate } from './router.js';
import { pref, setPref } from './prefs.js';
import { say } from './toast.jsx';
import { Icon } from './Icon.jsx';
import { ItemText } from './components/ItemText.jsx';
import { linkPreview, hostOf } from './link-open.js';

/**
 * The page kept as an article (Added by you), or the one already kept; its key.
 * @param {string} url @param {any} [got] the page as articleAt read it, when it has been
 */
export async function keepLink(url, got = null) {
  const page = urlKey(url);
  const have = page ? /** @type {any} */ (await library.query('articles.byUrl', { url: page })) : null;
  if (have?.key) return { key: /** @type {string} */ (have.key), had: true };
  const r = got ?? await (await import('./full-text.js')).articleAt(url);
  const now = Date.now();
  const a = await store.addArticle({ url: r.ok ? r.finalUrl ?? url : url, title: (r.ok ? r.title : null) || url, author: r.ok ? r.byline ?? null : null,
    publishedAt: r.ok ? r.publishedAt ?? now : now, html: r.ok ? r.html ?? null : null, excerpt: r.ok ? r.excerpt ?? null : null,
    imageUrl: r.ok ? r.image ?? null : null, words: r.ok ? r.words ?? null : null, now });
  await library.change(a.changes);
  return { key: a.key, had: false };
}

/** A link opened in the reader: kept, then opened. @param {string} url */
export async function readHere(url) {
  const { key } = await keepLink(url);
  navigate(`/articles/item/${encodeURIComponent(key)}`);
}

export function LinkPreview() {
  const at = linkPreview.value;
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const [got, setGot] = useState(/** @type {any} */ (null));
  useEffect(() => {
    const d = ref.current;
    if (!d) return undefined;
    if (at && !d.open) d.showModal();
    if (!at && d.open) d.close();
    if (!at) return undefined;
    let alive = true;
    setGot(null);
    import('./full-text.js').then((m) => m.articleAt(at.url)).then((r) => { if (alive) setGot(r); }, () => { if (alive) setGot({ ok: false }); });
    return () => { alive = false; };
  }, [at?.url]);
  const close = () => { linkPreview.value = null; };
  if (!at) return <dialog ref={ref} class="fr-sheet fr-linkpreview" />;
  const host = hostOf(at.url);
  const sites = /** @type {Record<string, string>} */ (pref('reading.linkSites') ?? {});
  const site = () => window.open(at.url, '_blank', 'noopener,noreferrer');
  const keep = async (/** @type {boolean} */ open) => {
    const { key, had } = await keepLink(at.url, got);
    close();
    if (open) navigate(`/articles/item/${encodeURIComponent(key)}`);
    else say(had ? t('frame.post.alreadyArticle') : t('frame.post.addedArticle'));
  };
  const always = () => { setPref('reading.linkSites', { ...sites, [host]: 'browser' }); say(t('frame.links.alwaysSet', { site: host })); close(); site(); };
  return (
    <dialog ref={ref} class="fr-sheet fr-linkpreview" aria-labelledby="fr-linkpreview-title" onClose={close} onCancel={close}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-linkpreview-title">{got?.ok && got.title ? got.title : host}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={close}><Icon name="close" /></button>
      </div>
      <div class="fr-sheet__body">
        <p class="fr-hint">{[got?.siteName || host, got?.byline].filter(Boolean).join(' · ')}</p>
        <div class="fr-toolbar">
          <button type="button" class="fr-btn fr-btn--primary" onClick={() => keep(true)}><Icon name="articles" />{t('frame.post.readHere')}</button>
          <button type="button" class="fr-btn" onClick={() => keep(false)}>{t('frame.links.save')}</button>
          <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { close(); site(); }}><Icon name="ext" />{t('frame.links.onSite')}</button>
        </div>
        {!got && <p class="fr-hint" role="status">{t('frame.links.reading')}</p>}
        {got && !got.ok && <p class="fr-reader__note" role="status">{t('frame.links.noArticle')}</p>}
        {got?.ok && <div class="fr-reader__text fr-linkpreview__text"><ItemText html={got.html} base={got.finalUrl ?? at.url} /></div>}
        {host && sites[host] !== 'browser' && <p><button type="button" class="fr-link" onClick={always}>{t('frame.links.always', { site: host })}</button></p>}
      </div>
    </dialog>
  );
}
