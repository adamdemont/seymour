// Add, for Podcasts (modules/podcasts.md, Add; prototype round 1). Follow a show: type its
// name and Seymour searches the open podcast index (through the relay, with Seymour's key),
// or paste its feed or an Apple Podcasts link; you choose whether its past episodes arrive
// unplayed or already played. Add one episode from a link: a direct audio file, or an
// episode's page that names its audio; Also follow the show is offered when the page names
// its feed.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { completeAddress, feedLinks } from '@core/addresses.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { fetchFeed, fetchPage, fetchText } from './checker.js';
import { inertDocument } from './inert.js';
import { cleanForLibrary } from '@core/clean.js';
import { navigate } from './router.js';
import { enqueue } from './player.js';
import { Icon } from './Icon.jsx';

const AUDIO = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac)(\?|#|$)/i;

/** A show from Apple Podcasts' link, as its feed address. @param {string} url */
async function appleFeed(url) {
  const id = url.match(/podcasts\.apple\.com\/.*\bid(\d+)/)?.[1];
  if (!id) return null;
  const r = await fetchText({ url: `https://itunes.apple.com/lookup?id=${id}&entity=podcast` });
  if (!r.ok) return null;
  try { return JSON.parse(r.text).results?.[0]?.feedUrl ?? null; } catch { return null; }
}

/** Shows by name from the open podcast index, through the relay. @param {string} q */
async function search(q) {
  try {
    const r = await fetch(`/api/svc/podcastIndex/search?q=${encodeURIComponent(q)}`, { credentials: 'omit', headers: { accept: 'application/json' } });
    if (!r.ok) return { ok: false, feeds: [] };
    return { ok: true, feeds: /** @type {any[]} */ ((await r.json()).feeds ?? []) };
  } catch { return { ok: false, feeds: [] }; }
}

/**
 * Following a show: search or paste, then Follow.
 * @param {{ onFollow: (f: { url: string, feed: any, result: any }, played: boolean) => any, onClose: () => void }} props
 */
export function FollowShow({ onFollow, onClose }) {
  const [text, setText] = useState('');
  const [phase, setPhase] = useState(/** @type {'idle' | 'finding' | 'found' | 'done'} */ ('idle'));
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const [results, setResults] = useState(/** @type {any[]} */ ([]));
  const [past, setPast] = useState('unplayed');
  const [busy, setBusy] = useState('');
  const [done, setDone] = useState(/** @type {{ name: string, added: number, key: string } | null} */ (null));

  const find = async (/** @type {Event} */ e) => {
    e.preventDefault();
    const q = text.trim();
    if (!q) return;
    setPhase('finding');
    setError(null);
    const looksLikeLink = /^(https?:\/\/|[\w-]+\.[\w.-]+\/?)/i.test(q) && !/\s/.test(q);
    if (/open\.spotify\.com/i.test(q)) { setError('spotify'); setPhase('idle'); return; }
    if (looksLikeLink) {
      const address = completeAddress(q);
      const feedUrl = (address && /podcasts\.apple\.com/i.test(address) ? await appleFeed(address) : null) ?? address;
      if (!feedUrl) { setError('invalid'); setPhase('idle'); return; }
      const r = await fetchFeed({ url: feedUrl, fresh: true });
      if (!r.ok || !r.feed) { setError('notFeed'); setPhase('idle'); return; }
      setResults([{ title: r.feed.title, url: r.finalUrl ?? feedUrl, author: r.feed.author ?? null, image: r.feed.image ?? null, episodeCount: r.feed.items?.length ?? null, fetched: r }]);
      setPhase('found');
      return;
    }
    const s = await search(q);
    if (!s.ok) setError('search');
    else if (!s.feeds.length) setError('noShows');
    setResults(s.feeds);
    setPhase(s.feeds.length ? 'found' : 'idle');
  };

  const follow = async (/** @type {any} */ f) => {
    setBusy(f.url);
    const r = f.fetched ?? await fetchFeed({ url: f.url, fresh: true });
    if (!r.ok || !r.feed) { setError('notFeed'); setBusy(''); return; }
    setDone(await onFollow({ url: r.finalUrl ?? f.url, feed: r.feed, result: r }, past === 'played'));
    setBusy('');
    setPhase('done');
  };

  if (phase === 'done' && done) {
    return (
      <div class="fr-sheet__body" role="status">
        <p class="fr-sheet__lead">{t('frame.add.done', { name: done.name, section: t('frame.section.podcasts') })}</p>
        <p class="fr-hint">{past === 'played' ? t('frame.addPodcast.cameIn', { n: done.added }) : t('frame.add.came', { n: done.added })}</p>
        <div class="fr-toolbar">
          <button type="button" class="fr-btn fr-btn--primary" onClick={onClose}>{t('frame.add.close')}</button>
          <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { onClose(); navigate(`/podcasts/source/${encodeURIComponent(done.key)}`); }}>{t('frame.addPodcast.showPage')}</button>
        </div>
      </div>
    );
  }
  return (
    <div class="fr-sheet__body">
      <p class="fr-hint">{t('frame.addPodcast.lead')}</p>
      <form class="fr-addform" onSubmit={find}>
        <input class="fr-input" type="text" autoComplete="off" autoCapitalize="off" spellcheck={false} value={text} placeholder={t('frame.addPodcast.placeholder')}
          aria-label={t('frame.addPodcast.what')} onInput={(e) => setText(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        <button type="submit" class="fr-btn fr-btn--primary" disabled={phase === 'finding'}>{phase === 'finding' ? t('frame.add.finding') : t('frame.add.find')}</button>
      </form>
      {error && <p class="fr-error" role="alert">{t(`frame.addPodcast.error.${error}`)}</p>}
      {results.length > 0 && (
        <>
          <label class="fr-setrow">
            <span class="fr-setrow__label">{t('frame.addPodcast.past')}</span>
            <select class="fr-select" value={past} onChange={(e) => setPast(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
              <option value="unplayed">{t('frame.addPodcast.past.unplayed')}</option>
              <option value="played">{t('frame.addPodcast.past.played')}</option>
            </select>
          </label>
          <ul class="fr-rows" aria-label={t('frame.add.foundLabel')}>
            {results.map((f) => (
              <li key={f.url} class="fr-rows__row">
                {f.image ? <img class="fr-ep__art" src={f.image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span class="fr-ep__art fr-ep__art--none" />}
                <div class="fr-rows__body">
                  <p class="fr-rows__title">{f.title}</p>
                  <p class="fr-rows__meta">{[f.author, f.episodeCount ? t('frame.addPodcast.episodes', { n: f.episodeCount }) : null].filter(Boolean).join(' · ')}</p>
                </div>
                <button type="button" class="fr-btn fr-btn--primary" disabled={!!busy} onClick={() => follow(f)}>{busy === f.url ? t('frame.add.finding') : t('frame.add.follow')}</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** What a page or a link says about one episode. @param {string} address */
async function episodeAt(address) {
  if (AUDIO.test(address)) {
    const name = decodeURIComponent(new URL(address).pathname.split('/').pop() ?? '').replace(AUDIO, '').replace(/[-_]+/g, ' ').trim();
    return { ok: true, audioUrl: address, pageUrl: null, title: name || address, author: null, image: null, html: null, feeds: [] };
  }
  const r = await fetchPage({ url: address });
  if (!r.ok || !r.html) return { ok: false };
  const doc = inertDocument(r.html);
  const meta = (/** @type {string} */ sel) => doc.querySelector(sel)?.getAttribute('content')?.trim() || null;
  const base = r.finalUrl ?? address;
  const whole = (/** @type {string | null} */ u) => { try { return u ? new URL(u, base).href : null; } catch { return null; } };
  const audio = whole(meta('meta[property="og:audio"]') ?? meta('meta[property="og:audio:url"]') ?? meta('meta[name="twitter:player:stream"]')
    ?? doc.querySelector('audio[src]')?.getAttribute('src') ?? doc.querySelector('audio source[src]')?.getAttribute('src')
    ?? [...doc.querySelectorAll('a[href]')].map((a) => a.getAttribute('href') ?? '').find((h) => AUDIO.test(h)) ?? null);
  if (!audio) return { ok: false };
  const description = meta('meta[property="og:description"]') ?? meta('meta[name="description"]');
  return {
    ok: true, audioUrl: audio, pageUrl: base, title: meta('meta[property="og:title"]') ?? doc.title?.trim() ?? audio,
    author: meta('meta[property="og:site_name"]'), image: whole(meta('meta[property="og:image"]')),
    html: description ? cleanForLibrary(`<p>${description.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c] ?? c)}</p>`, base).html : null,
    feeds: feedLinks(r.html, base),
  };
}

/**
 * One episode from a link.
 * @param {{ onFollow: (f: { url: string, feed: any, result: any }, played: boolean) => any, onClose: () => void }} props
 */
export function AddEpisode({ onFollow, onClose }) {
  const [url, setUrl] = useState('');
  const [phase, setPhase] = useState(/** @type {'idle' | 'fetching' | 'found' | 'failed' | 'done'} */ ('idle'));
  const [got, setGot] = useState(/** @type {any} */ (null));
  const [title, setTitle] = useState('');
  const [queue, setQueue] = useState(true);
  const [also, setAlso] = useState(false);
  const [added, setAdded] = useState(/** @type {string | null} */ (null));
  const fetchIt = async (/** @type {Event} */ e) => {
    e.preventDefault();
    const address = completeAddress(url.trim());
    if (!address) { setPhase('failed'); return; }
    setPhase('fetching');
    const r = await episodeAt(address);
    // A show you already follow isn't offered again.
    if (r.ok && r.feeds?.length) {
      const known = await Promise.all(r.feeds.map((f) => library.query('frame.sourceByAddress', { address: f.url })));
      r.feeds = r.feeds.filter((_, i) => !known[i]);
    }
    setGot(r);
    setTitle(r.ok ? r.title ?? '' : '');
    setAlso(false);
    setPhase(r.ok ? 'found' : 'failed');
  };
  const add = async () => {
    if (!got?.ok || !title.trim()) return;
    const now = Date.now();
    const ep = await store.addEpisode({ audioUrl: got.audioUrl, pageUrl: got.pageUrl, title: title.trim(), author: got.author, html: got.html, imageUrl: got.image, now });
    await library.change(ep.changes);
    if (queue) await enqueue(ep.key);
    if (also && got.feeds[0]) {
      const r = await fetchFeed({ url: got.feeds[0].url, fresh: true });
      if (r.ok && r.feed) await onFollow({ url: r.finalUrl ?? got.feeds[0].url, feed: r.feed, result: r }, false);
    }
    setAdded(ep.key);
    setPhase('done');
  };
  if (phase === 'done' && added) {
    return (
      <div class="fr-sheet__body" role="status">
        <p class="fr-sheet__lead">{t('frame.addPodcast.added', { title: title.trim() })}</p>
        <div class="fr-toolbar">
          <button type="button" class="fr-btn fr-btn--primary" onClick={() => { onClose(); navigate(`/podcasts/item/${encodeURIComponent(added)}`); }}>{t('frame.addPodcast.open')}</button>
          <button type="button" class="fr-btn" onClick={onClose}>{t('frame.add.close')}</button>
        </div>
      </div>
    );
  }
  return (
    <div class="fr-sheet__body">
      <p class="fr-hint">{t('frame.addPodcast.episodeLead')}</p>
      <form class="fr-addform" onSubmit={fetchIt}>
        <input class="fr-input" type="text" inputMode="url" autoComplete="off" autoCapitalize="off" spellcheck={false} value={url} placeholder={t('frame.addPodcast.episodePlaceholder')}
          aria-label={t('frame.addPodcast.episodeAddress')} onInput={(e) => setUrl(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        <button type="submit" class="fr-btn" disabled={phase === 'fetching'}>{phase === 'fetching' ? t('frame.addArticle.fetching') : t('frame.addArticle.fetch')}</button>
      </form>
      {phase === 'failed' && <p class="fr-error" role="alert">{t('frame.addPodcast.noAudio')}</p>}
      {phase === 'found' && got?.ok && (
        <div class="fr-addarticle">
          <label class="fr-setrow"><span class="fr-setrow__label">{t('frame.addArticle.title')}</span>
            <input class="fr-input" value={title} onInput={(e) => setTitle(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
          </label>
          <label class="fr-setrow"><span class="fr-setrow__label">{t('frame.addPodcast.queue')}</span>
            <input type="checkbox" class="fr-switch" checked={queue} onChange={(e) => setQueue(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
          </label>
          {Boolean(got.feeds.length) && (
            <label class="fr-setrow"><span class="fr-setrow__label">{t('frame.addArticle.also', { name: got.feeds[0].title || got.author || t('frame.addPodcast.theShow') })}</span>
              <input type="checkbox" class="fr-switch" checked={also} onChange={(e) => setAlso(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
            </label>
          )}
          <div class="fr-toolbar">
            <button type="button" class="fr-btn fr-btn--primary" disabled={!title.trim()} onClick={add}><Icon name="plus" />{t('frame.addPodcast.addIt')}</button>
            <button type="button" class="fr-btn fr-btn--quiet" onClick={onClose}>{t('frame.cancel')}</button>
          </div>
        </div>
      )}
    </div>
  );
}
