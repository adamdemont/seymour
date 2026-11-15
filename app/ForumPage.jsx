// A forum's page, its own part (modules/forums.md, A forum's page; 8.5): the platform and
// what Seymour reads of it, its boards with a switch each (the threads of boards you turn
// off stop coming), and Search this forum where its platform allows, each thread found to
// follow without following anything else.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when } from '@core/time.js';
import { discourseBoards, searchAddress, searchResults, givesOf, historyAddress } from '@core/forum-platform.js';
import { urlKey } from '@db/v2/links.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { fetchText } from './checker.js';
import { href } from './router.js';
import { givesWords, addThreadFrom } from './AddForum.jsx';
import { threadToAdd } from './forum-finder.js';
import { threadPath } from './screens/Forums.jsx';
import { say } from './toast.jsx';
import { loadOlderThreads } from './forum-history.js';
import { END } from './youtube-history.js';

const json = async (/** @type {string} */ url) => {
  const r = await fetchText({ url });
  if (!r.ok) return null;
  try { return JSON.parse(r.text); } catch { return null; }
};

/** @param {{ s: any, options: any, change: (options: any) => void }} props */
export function ForumFacts({ s, options, change }) {
  const platform = s.platform ?? null;
  const [boards, setBoards] = useState(/** @type {{ name: string, threads: number | null }[]} */ ([]));
  useEffect(() => {
    if (platform !== 'Discourse') return undefined;
    let gone = false;
    const origin = new URL(s.address).origin;
    json(`${origin}/categories.json`).then((j) => { if (!gone) setBoards(discourseBoards(j, origin)); }).catch(() => 0);
    return () => { gone = true; };
  }, [s.key, platform]);
  const chosen = Array.isArray(options.boards) && options.boards.length ? /** @type {string[]} */ (options.boards.map(String)) : null;
  const flip = (/** @type {string} */ name, /** @type {boolean} */ on) => {
    const all = boards.map((b) => b.name);
    const now = chosen ?? all;
    const next = on ? [...new Set([...now, name])] : now.filter((/** @type {string} */ n) => n !== name);
    // Every board on is the whole forum; none on keeps the last one (turn the forum off with Pause).
    if (!next.length) return;
    change({ ...options, boards: next.length >= all.length && all.every((n) => next.includes(n)) ? null : next });
  };
  return (
    <>
      <section class="fr-setcard" aria-labelledby="src-forum">
        <h2 class="fr-setcard__title" id="src-forum">{t('frame.forumPage.title')}</h2>
        <p class="fr-setrow__help">{platform ? t('frame.forumPage.runs', { platform: platform === 'Forum' ? t('frame.addForum.someForum') : platform }) : t('frame.forumPage.feedOnly')} {givesWords(platform)}</p>
        {boards.length > 0 && (
          <fieldset class="fr-forumpage__boards">
            <legend class="fr-setrow__label">{t('frame.forumPage.boards')}</legend>
            {boards.map((b) => (
              <label key={b.name} class="fr-setrow">
                <span class="fr-setrow__text"><span class="fr-setrow__label">{b.name}</span>{b.threads != null && <span class="fr-setrow__help">{t('frame.forums.sub', { n: b.threads })}</span>}</span>
                <input type="checkbox" role="switch" class="fr-switch" checked={!chosen || chosen.includes(b.name)} onChange={(e) => flip(b.name, /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
              </label>
            ))}
          </fieldset>
        )}
      </section>
      {Boolean(historyAddress(platform, s.address, 1)) && <ForumHistory s={s} options={options} />}
      {givesOf(platform).search && <ForumSearch s={s} platform={platform} />}
    </>
  );
}

/** Search this forum (8.5): its own search, each thread found to follow. @param {{ s: any, platform: string | null }} props */
function ForumSearch({ s, platform }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');
  const [results, setResults] = useState(/** @type {ReturnType<typeof searchResults> | null} */ (null));
  const [added, setAdded] = useState(/** @type {Record<string, string>} */ ({}));
  const search = async (/** @type {Event} */ e) => {
    e.preventDefault();
    const url = searchAddress(platform, s.address, q);
    if (!url) return;
    setBusy('search');
    try { setResults(searchResults(platform, await json(url), s.address)); } finally { setBusy(''); }
  };
  const follow = async (/** @type {{ url: string, title: string }} */ r) => {
    setBusy(r.url);
    try {
      // Already here (from the forum's feed, or added before): followed. Otherwise read and added.
      const have = /** @type {any} */ (await library.query('forums.byUrl', { urlKey: urlKey(r.url) }));
      if (have) { await library.change(store.followThread(have.key, Date.now())); setAdded({ ...added, [r.url]: have.key }); return; }
      const x = await threadToAdd(r.url);
      if (!x) { say(t('frame.forumPage.couldNot')); return; }
      const key = await addThreadFrom(x);
      setAdded({ ...added, [r.url]: key });
    } catch (err) { console.error('Follow a thread', err); say(t('frame.forumPage.couldNot')); } finally { setBusy(''); }
  };
  return (
    <section class="fr-setcard" aria-labelledby="src-forum-search">
      <h2 class="fr-setcard__title" id="src-forum-search">{t('frame.forumPage.search')}</h2>
      <form class="fr-addform" role="search" onSubmit={search}>
        <input class="fr-input" type="search" value={q} aria-label={t('frame.forumPage.searchWhat', { name: s.name })} placeholder={t('frame.forumPage.searchPlaceholder')}
          onInput={(e) => setQ(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        <button type="submit" class="fr-btn" disabled={busy === 'search'}>{busy === 'search' ? t('frame.add.finding') : t('frame.forumPage.searchGo')}</button>
      </form>
      {results && !results.length && <p class="fr-hint">{t('frame.forumPage.nothing')}</p>}
      {results && results.length > 0 && (
        <ul class="fr-rows" aria-label={t('frame.forumPage.found')}>
          {results.map((r) => (
            <li key={r.url} class="fr-rows__row">
              <div class="fr-rows__body">
                <p class="fr-rows__title">{added[r.url] ? <a href={href(threadPath(added[r.url]))}>{r.title}</a> : r.title}</p>
                <p class="fr-rows__meta">{[r.author, r.replies != null ? t('frame.forums.replies', { n: r.replies }) : null, r.at ? when(r.at) : null].filter(Boolean).join(' · ')}</p>
              </div>
              {added[r.url]
                ? <span class="fr-badge fr-badge--going">{t('frame.forums.following')}</span>
                : <button type="button" class="fr-btn" disabled={Boolean(busy)} onClick={() => follow(r)}>{busy === r.url ? t('frame.add.finding') : t('frame.thread.follow')}</button>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** A forum's older threads, a page at a time (8.3.2). @param {{ s: any, options: any }} props */
function ForumHistory({ s, options }) {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState('');
  const load = async () => {
    setBusy(true);
    try {
      const r = await loadOlderThreads({ key: s.key, name: s.name, address: s.address, platform: s.platform ?? null, cursor: s.cursor, boards: options.boards ?? null });
      setSaid(!r.ok ? t('frame.forumPage.olderError') : [r.added ? t('frame.forumPage.olderAdded', { n: r.added }) : '', r.more ? '' : t('frame.forumPage.olderAll')].filter(Boolean).join(' ') || t('frame.forumPage.olderNone'));
    } finally { setBusy(false); }
  };
  return (
    <section class="fr-source__older" aria-labelledby="src-forum-older">
      <p class="fr-hint" id="src-forum-older">{t('frame.forumPage.olderHelp')}</p>
      <div class="fr-toolbar">
        {s.cursor !== END && <button type="button" class="fr-btn" disabled={busy} onClick={load}>{busy ? t('frame.forumPage.olderBusy') : t('frame.forumPage.older')}</button>}
        {Boolean(said) && <p class="fr-hint" role="status">{said}</p>}
        {s.cursor === END && !said && <p class="fr-hint">{t('frame.forumPage.olderAll')}</p>}
      </div>
    </section>
  );
}
