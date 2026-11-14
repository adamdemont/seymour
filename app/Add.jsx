// Add (0.7; screens.md, Add; prototype round 1): paste a link and Seymour finds the feed
// there, says which section it goes in (you can change it), and follows it; what it holds
// comes in at once. The same sheet from anywhere: the panel, the phone's header, and each
// section's own Add (which starts it in that section). Social handles, channel names and
// podcast search come with their sections' slices.

import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when } from '@core/time.js';
import { completeAddress, feedLinks } from '@core/addresses.js';
import { sectionOf } from '@db/v2/opml.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { fetchFeed, storeNew, noteChecked } from './checker.js';
import { navigate } from './router.js';
import { CONTENT } from './sections.js';
import { Icon } from './Icon.jsx';
import { AddArticle } from './AddArticle.jsx';
import { FollowShow, AddEpisode } from './AddPodcast.jsx';

/** Open with the section it was opened from, if any; null when closed. */
export const addOpen = signal(/** @type {null | { section?: string }} */ (null));

/** The ways into a section's Add, when it has more than one: mode, icon, words. */
const PICKS = /** @type {Record<string, ['feed' | 'article' | 'show' | 'episode', string, string][]>} */ ({
  articles: [['feed', 'articles', 'frame.addArticle.pick.feed'], ['article', 'ext', 'frame.addArticle.pick.article']],
  podcasts: [['show', 'podcasts', 'frame.addPodcast.pick.show'], ['episode', 'ext', 'frame.addPodcast.pick.episode']],
});

const KIND = { articles: 'Site', events: 'Calendar', forums: 'Forum', social: 'Account', podcasts: 'Show', videos: 'Channel' };
const WELL_KNOWN = ['/feed', '/rss', '/feed.xml', '/rss.xml', '/atom.xml', '/index.xml', '/feed.json'];

/** @typedef {{ url: string, feed: any, result: any, section: string, platform: string | null, following: { key: string, section: string } | null }} Found */

/** The feeds at what was pasted: the address itself, the feeds a page names, then the usual places. @param {string} raw */
async function find(raw) {
  // A YouTube handle on its own ("@name") is its channel's page.
  const handle = /^@[\w.-]{3,}$/.test(raw.trim()) ? `https://www.youtube.com/${raw.trim()}` : null;
  const address = handle ?? completeAddress(raw);
  if (!address) return { error: 'invalid', found: [] };
  const first = await fetchFeed({ url: address, fresh: true });
  /** @type {{ url: string, r: any }[]} */ let hits = [];
  if (first.ok && first.feed) hits = [{ url: first.finalUrl ?? address, r: first }];
  else if (first.code !== 'feed.not-a-feed') return { error: 'unreachable', found: [] };
  else {
    const base = first.finalUrl ?? address;
    const named = first.html ? feedLinks(first.html, base).map((l) => l.url) : [];
    const tries = named.length ? named.slice(0, 8) : WELL_KNOWN.map((p) => new URL(p, new URL(base).origin).href);
    const results = await Promise.all(tries.map(async (url) => ({ url, r: await fetchFeed({ url, fresh: true }) })));
    hits = results.filter((x) => x.r.ok && x.r.feed).map((x) => ({ url: x.r.finalUrl ?? x.url, r: x.r }));
  }
  /** @type {Found[]} */ const found = [];
  for (const h of hits) {
    if (found.some((f) => f.url === h.url)) continue;
    const guess = sectionOf(h.url, h.r.feed.title ?? '');
    const following = /** @type {any} */ (await library.query('frame.sourceByAddress', { address: h.url }));
    found.push({ url: h.url, feed: h.r.feed, result: h.r, section: guess.section.toLowerCase(), platform: guess.platform, following });
  }
  return { error: found.length ? null : 'none', found };
}

/** Follows a feed that was found, in the section chosen, and brings what it holds. @param {Found} f */
export async function followFound(f) {
  const now = Date.now();
  const name = f.feed.title || new URL(f.url).hostname;
  const s = await store.followSource({ section: /** @type {any} */ ({ articles: 'Articles', events: 'Events', forums: 'Forums', social: 'Social', podcasts: 'Podcasts', videos: 'Videos' })[f.section],
    kind: /** @type {any} */ (KIND)[f.section], name, address: f.url, format: f.feed.format === 'RSS 1.0' ? 'RSS' : f.feed.format, website: f.feed.link ?? undefined,
    platform: f.platform ?? undefined, imageUrl: f.feed.image ?? undefined, now });
  await library.change(s.changes);
  const added = await storeNew({ key: s.key, section: f.section, kind: /** @type {any} */ (KIND)[f.section], name, address: f.url, platform: f.platform }, f.feed, now);
  await noteChecked(s.key, f.result, now);
  return { name, added, key: s.key, section: f.section };
}

export function AddSheet() {
  const open = addOpen.value;
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const [text, setText] = useState('');
  const [phase, setPhase] = useState(/** @type {'idle' | 'finding' | 'found' | 'done'} */ ('idle'));
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const [found, setFound] = useState(/** @type {Found[]} */ ([]));
  const [done, setDone] = useState(/** @type {{ name: string, added: number, key: string, section: string } | null} */ (null));
  // A section with more than one way in asks first (prototype round 1): Articles (a blog, or
  // one article from a link), Podcasts (a show, or one episode from a link).
  const [mode, setMode] = useState(/** @type {'pick' | 'feed' | 'article' | 'show' | 'episode'} */ ('feed'));
  const reset = () => { setText(''); setPhase('idle'); setError(null); setFound([]); setDone(null); setMode(PICKS[addOpen.value?.section ?? ''] ? 'pick' : 'feed'); };
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { reset(); d.showModal(); }
    if (!open && d.open) d.close();
  }, [open]);
  const close = () => { addOpen.value = null; };
  const submit = async (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setPhase('finding');
    setError(null);
    const r = await find(text.trim());
    const want = addOpen.value?.section;
    setFound(r.found.map((f) => (want && CONTENT.includes(want) ? { ...f, section: want } : f)));
    setError(r.error);
    setPhase(r.found.length ? 'found' : 'idle');
  };
  const follow = async (/** @type {Found} */ f) => {
    setDone(await followFound(f));
    setPhase('done');
  };
  const section = addOpen.value?.section ?? '';
  const picks = PICKS[section];
  const fromArticles = section === 'articles';
  const title = mode === 'article' ? t('frame.addArticle.heading') : mode === 'show' ? t('frame.addPodcast.showHeading') : mode === 'episode' ? t('frame.addPodcast.episodeHeading')
    : mode === 'feed' && fromArticles ? t('frame.addArticle.followHeading') : t('frame.add.title');
  const back = (picks && mode !== 'pick' && phase !== 'done') || (!picks && mode === 'article')
    ? <button type="button" class="fr-btn fr-btn--quiet fr-back" onClick={() => setMode(picks ? 'pick' : 'feed')}><Icon name="back" />{picks ? t('frame.addArticle.allWays') : t('frame.addArticle.backToFind')}</button>
    : null;
  const followShow = async (/** @type {{ url: string, feed: any, result: any }} */ f, /** @type {boolean} */ played) => {
    const d = await followFound({ ...f, section: 'podcasts', platform: null, following: null });
    // Past episodes as played: only what comes later arrives unplayed.
    if (played) {
      const keys = /** @type {{ key: string }[]} */ (await library.query('source.unreadKeys', { key: d.key })).map((r) => r.key);
      if (keys.length) await library.change(store.markRead(keys, Date.now()));
    }
    return d;
  };
  return (
    <dialog ref={ref} class="fr-sheet" aria-labelledby="fr-add-title" onClose={close} onCancel={close}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-add-title">{title}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={close}><Icon name="close" /></button>
      </div>
      {back}
      {mode === 'pick' && (
        <div class="fr-sheet__body">
          <ul class="fr-options">
            {(picks ?? []).map(([m, icon, words]) => (
              <li key={m}>
                <button type="button" class="fr-option" onClick={() => setMode(m)}>
                  <Icon name={icon} />
                  <span class="fr-option__text"><span class="fr-option__title">{t(words)}</span><span class="fr-hint">{t(`${words}.text`)}</span></span>
                  <Icon name="chev" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {mode === 'show' && <FollowShow onClose={close} onFollow={followShow} />}
      {mode === 'episode' && <AddEpisode onClose={close} onFollow={followShow} />}
      {mode === 'article' && <AddArticle start={text} onClose={close} onFollow={(url, feed, result) => followFound({ url, feed, result, section: 'articles', platform: null, following: null })} />}
      {mode !== 'feed' ? null : phase === 'done' && done ? (
        <div class="fr-sheet__body" role="status">
          <p class="fr-sheet__lead">{t('frame.add.done', { name: done.name, section: t(`frame.section.${done.section}`) })}</p>
          <p class="fr-hint">{t('frame.add.came', { n: done.added })}</p>
          <div class="fr-toolbar">
            <button type="button" class="fr-btn fr-btn--primary" onClick={close}>{t('frame.add.close')}</button>
            <button type="button" class="fr-btn" onClick={reset}>{t('frame.add.another')}</button>
            <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { close(); navigate('/following'); }}>{t('frame.screen.following')}</button>
          </div>
        </div>
      ) : (
        <div class="fr-sheet__body">
          <p class="fr-hint">{addOpen.value?.section ? t('frame.add.leadIn', { section: t(`frame.section.${addOpen.value.section}`) }) : t('frame.add.lead')}</p>
          <form class="fr-addform" onSubmit={submit}>
            <input class="fr-input" type="text" inputMode="url" autoComplete="off" autoCapitalize="off" spellcheck={false} value={text}
              placeholder={t('frame.add.placeholder')} aria-label={t('frame.add.what')} aria-describedby={error ? 'fr-add-error' : undefined}
              onInput={(e) => setText(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
            <button type="submit" class="fr-btn fr-btn--primary" disabled={phase === 'finding'}>{phase === 'finding' ? t('frame.add.finding') : t('frame.add.find')}</button>
          </form>
          {error && <p class="fr-error" id="fr-add-error" role="alert">{t(`frame.add.error.${error}`)}</p>}
          {error === 'none' && <button type="button" class="fr-btn" onClick={() => setMode('article')}>{t('frame.addArticle.instead')}</button>}
          {found.length > 0 && (
            <ul class="fr-rows" aria-label={t('frame.add.foundLabel')}>
              {found.map((f, i) => (
                <li key={f.url} class="fr-rows__row">
                  <div class="fr-rows__body">
                    <p class="fr-rows__title">{f.feed.title || f.url}</p>
                    <p class="fr-rows__meta">{t('frame.add.items', { n: f.feed.items?.length ?? 0 })}{f.feed.items?.[0]?.publishedAt ? ` · ${t('frame.add.newest', { when: when(Math.max(...f.feed.items.map((/** @type {any} */ x) => x.publishedAt || 0))) })}` : ''} · {f.url}</p>
                  </div>
                  {f.following ? (
                    <span class="fr-badge">{t('frame.add.already')}</span>
                  ) : (
                    <>
                      <select class="fr-select" value={f.section} aria-label={t('frame.add.section', { name: f.feed.title || f.url })}
                        onChange={(e) => setFound(found.map((x, j) => (j === i ? { ...x, section: /** @type {HTMLSelectElement} */ (e.currentTarget).value } : x)))}>
                        {CONTENT.map((id) => <option key={id} value={id}>{t(`frame.section.${id}`)}</option>)}
                      </select>
                      <button type="button" class="fr-btn fr-btn--primary" onClick={() => follow(f)}>{t('frame.add.follow')}</button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </dialog>
  );
}
