// Add, for Forums (modules/forums.md, Add; 8.6; prototype round 1): Follow a forum from any
// address on it, its platform named ("Self-Hosted Forum (Discourse) · 14 boards"), all its
// boards or the ones you pick, and its latest five threads as a preview; or by name, from
// Stack Exchange, Lemmy and the sites the name search finds. Add one thread from its link:
// read whole, tracked without following the forum. Reddit, and a site with no feed, say why
// Seymour can't follow them.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when } from '@core/time.js';
import { givesOf } from '@core/forum-platform.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { fetchFeed, storeNew, noteChecked } from './checker.js';
import { href } from './router.js';
import { isName, searchByName } from './name-search.js';
import { findForum, threadToAdd, forumsByName } from './forum-finder.js';
import { threadAt } from '@core/forum-threads.js';
import { forumOf, forumName } from '@core/forum-platform.js';
import { threadPath } from './screens/Forums.jsx';

/** @typedef {import('./forum-finder.js').FoundForum} FoundForum */

/** What Seymour reads of a platform's threads, in a line. @param {string | null} platform */
export function givesWords(platform) {
  const g = givesOf(platform);
  if (!g.whole) return t('frame.addForum.gives.feed');
  return [t('frame.addForum.gives.whole'), g.solved ? t('frame.addForum.gives.solved') : '', g.nested ? t('frame.addForum.gives.nested') : '', g.search ? t('frame.addForum.gives.search') : ''].filter(Boolean).join(' · ');
}

/**
 * Follows a forum found: by its name without "Latest topics", the boards you picked kept with it.
 * @param {FoundForum} f @param {string[] | null} boards null = all of them
 */
export async function followForum(f, boards) {
  const now = Date.now();
  const s = await store.followSource({ section: 'Forums', kind: 'Forum', name: f.name, address: f.url, format: f.feed.format === 'RSS 1.0' ? 'RSS' : f.feed.format,
    website: f.feed.link ?? undefined, platform: f.platform ?? undefined, imageUrl: f.feed.image ?? undefined, now });
  await library.change([...s.changes, ...(boards ? store.editSource(s.key, { options: { boards } }) : [])]);
  const added = await storeNew({ key: s.key, section: 'forums', kind: 'Forum', name: f.name, address: f.url, platform: f.platform, boards }, f.feed, now);
  await noteChecked(s.key, f.result, now);
  return { key: s.key, name: f.name, added };
}

/** @param {{ onClose: () => void, onThread: (address: string) => void }} props */
export function FollowForum({ onClose, onThread }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const [found, setFound] = useState(/** @type {FoundForum | null} */ (null));
  const [thread, setThread] = useState(/** @type {string | null} */ (null));
  const [named, setNamed] = useState(/** @type {{ forums: import('./forum-finder.js').NamedForum[], sites: any[] } | null} */ (null));
  const [pick, setPick] = useState(/** @type {string[] | null} */ (null));
  const [done, setDone] = useState(/** @type {{ key: string, name: string, added: number } | null} */ (null));
  const at = async (/** @type {string} */ address) => {
    setBusy(true);
    setError(null);
    setFound(null);
    setThread(null);
    setPick(null);
    try {
      const r = await findForum(address);
      setFound(r.forum);
      setThread(r.thread);
      setError(r.error);
    } catch (e) { console.error('Add a forum', e); setError('unreachable'); } finally { setBusy(false); }
  };
  const submit = async (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setNamed(null);
    if (!isName(text)) { await at(text.trim()); return; }
    setBusy(true);
    setError(null);
    setFound(null);
    try {
      const [forums, sites] = await Promise.all([forumsByName(text).catch(() => []), searchByName(text, 'forums').then((n) => n.sites).catch(() => [])]);
      setNamed({ forums, sites });
      if (!forums.length && !sites.length) setError('noNames');
    } finally { setBusy(false); }
  };
  const followNamed = async (/** @type {string} */ url, /** @type {string} */ name) => {
    setBusy(true);
    try {
      const r = await fetchFeed({ url, fresh: true });
      if (!r.ok || !r.feed) { setError('unreachable'); return; }
      const at_ = r.finalUrl ?? url;
      const platform = forumOf(at_, r.feed);
      setDone(await followForum({ url: at_, feed: r.feed, result: r, platform: platform ?? null, name: name || forumName(r.feed.title) || new URL(at_).hostname, boards: [] }, null));
    } catch (e) { console.error('Add a forum', e); setError('unreachable'); } finally { setBusy(false); }
  };
  if (done) {
    return (
      <div class="fr-sheet__body" role="status">
        <p class="fr-sheet__lead">{t('frame.add.done', { name: done.name, section: t('frame.section.forums') })}</p>
        <p class="fr-hint">{t('frame.addForum.came', { n: done.added })}</p>
        <div class="fr-toolbar">
          <button type="button" class="fr-btn fr-btn--primary" onClick={onClose}>{t('frame.add.close')}</button>
          <button type="button" class="fr-btn" onClick={() => { setDone(null); setFound(null); setNamed(null); setText(''); }}>{t('frame.add.another')}</button>
        </div>
      </div>
    );
  }
  const boards = found?.boards ?? [];
  const chosen = pick ?? boards.map((b) => b.name);
  return (
    <div class="fr-sheet__body">
      <p class="fr-hint">{t('frame.addForum.lead')}</p>
      <form class="fr-addform" onSubmit={submit}>
        <input class="fr-input" type="text" inputMode="url" autoComplete="off" autoCapitalize="off" spellcheck={false} value={text}
          placeholder={t('frame.addForum.placeholder')} aria-label={t('frame.addForum.what')} aria-describedby={error ? 'fr-addforum-error' : undefined}
          onInput={(e) => setText(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        <button type="submit" class="fr-btn fr-btn--primary" disabled={busy}>{busy ? t('frame.add.finding') : t('frame.add.find')}</button>
      </form>
      {error && <p class="fr-error" id="fr-addforum-error" role="alert">{t(`frame.addForum.error.${error}`)}</p>}
      {thread && !found && <button type="button" class="fr-btn" onClick={() => onThread(thread ?? text.trim())}>{t('frame.addForum.justThread')}</button>}
      {found && (
        <section class="fr-forumfound" aria-labelledby="fr-forumfound-name">
          <p class="fr-rows__title" id="fr-forumfound-name">{found.name}{found.platform ? ` (${found.platform === 'Forum' ? t('frame.addForum.someForum') : found.platform})` : ''}{boards.length ? ` · ${t('frame.addForum.boards', { n: boards.length })}` : ''}</p>
          <p class="fr-hint">{givesWords(found.platform)}</p>
          {boards.length > 1 && (
            <div class="fr-seg" role="radiogroup" aria-label={t('frame.addForum.whatToFollow')}>
              <button type="button" role="radio" aria-checked={pick === null} onClick={() => setPick(null)}>{t('frame.addForum.allBoards')}</button>
              <button type="button" role="radio" aria-checked={pick !== null} onClick={() => setPick(pick ?? boards.map((b) => b.name))}>{t('frame.addForum.pickBoards')}</button>
            </div>
          )}
          {pick !== null && (
            <fieldset class="fr-forumfound__boards">
              <legend class="sy-visually-hidden">{t('frame.addForum.pickBoards')}</legend>
              {boards.map((b) => (
                <label key={b.name} class="fr-menu__item">
                  <input type="checkbox" checked={chosen.includes(b.name)} onChange={(e) => {
                    const on = /** @type {HTMLInputElement} */ (e.currentTarget).checked;
                    setPick(on ? [...chosen, b.name] : chosen.filter((n) => n !== b.name));
                  }} />
                  {b.name}{b.threads != null ? <span class="fr-hint">{t('frame.forums.sub', { n: b.threads })}</span> : null}
                </label>
              ))}
            </fieldset>
          )}
          <h3 class="fr-label">{t('frame.addForum.preview')}</h3>
          <ul class="fr-rows">
            {(found.feed.items ?? []).slice(0, 5).map((/** @type {any} */ i) => (
              <li key={i.externalId} class="fr-rows__row">
                <div class="fr-rows__body">
                  <p class="fr-rows__title">{i.name}</p>
                  <p class="fr-rows__meta">{[i.categories?.[0], i.publishedAt ? when(i.publishedAt) : null].filter(Boolean).join(' · ')}</p>
                </div>
              </li>
            ))}
          </ul>
          <div class="fr-toolbar">
            <button type="button" class="fr-btn fr-btn--primary" disabled={busy || (pick !== null && !pick.length)}
              onClick={async () => { setBusy(true); try { setDone(await followForum(found, pick)); } catch (e) { console.error('Add a forum', e); setError('unreachable'); } finally { setBusy(false); } }}>
              {t('frame.add.follow')}
            </button>
            {thread && <button type="button" class="fr-btn" onClick={() => onThread(thread ?? text.trim())}>{t('frame.addForum.justThread')}</button>}
          </div>
        </section>
      )}
      {named && named.forums.length > 0 && (
        <section aria-labelledby="fr-named-forums">
          <h3 class="fr-label" id="fr-named-forums">{t('frame.addForum.named')}</h3>
          <ul class="fr-rows">
            {named.forums.map((f) => (
              <li key={f.url} class="fr-rows__row">
                <div class="fr-rows__body">
                  <p class="fr-rows__title">{f.name}</p>
                  <p class="fr-rows__meta">{[f.by, f.about, f.count ? t('frame.addForum.members', { n: f.count }) : null].filter(Boolean).join(' · ')}</p>
                </div>
                {f.look
                  ? <button type="button" class="fr-btn" disabled={busy} onClick={() => { setNamed(null); at(f.url); }}>{t('frame.addForum.findForum')}</button>
                  : <button type="button" class="fr-btn fr-btn--primary" disabled={busy} onClick={() => followNamed(f.url, f.name)}>{t('frame.add.follow')}</button>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {named && named.sites.length > 0 && (
        <section aria-labelledby="fr-named-forum-sites">
          <h3 class="fr-label" id="fr-named-forum-sites">{t('frame.add.named.sites')}</h3>
          <ul class="fr-rows">
            {named.sites.map((s) => (
              <li key={s.url} class="fr-rows__row">
                <div class="fr-rows__body"><p class="fr-rows__title">{s.title}</p><p class="fr-rows__meta">{s.url}</p></div>
                <button type="button" class="fr-btn" disabled={busy} onClick={() => { setNamed(null); at(s.url); }}>{t('frame.addForum.findForum')}</button>
              </li>
            ))}
          </ul>
          <p class="fr-hint">{t('frame.add.named.credit')}</p>
        </section>
      )}
    </div>
  );
}

/** Adds a thread read from its link (its page reads its posts when it opens). @param {NonNullable<Awaited<ReturnType<typeof threadToAdd>>>} x */
export async function addThreadFrom(x) {
  const a = await store.addThread({ ...x, now: Date.now() });
  await library.change(a.changes);
  return a.key;
}

/** @param {{ onClose: () => void, start?: string }} props */
export function AddThread({ onClose, start = '' }) {
  const [text, setText] = useState(start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const [found, setFound] = useState(/** @type {Awaited<ReturnType<typeof threadToAdd>>} */ (null));
  const [added, setAdded] = useState(/** @type {string | null} */ (null));
  const submit = async (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setError(null);
    setFound(null);
    try {
      const r = await threadToAdd(text.trim());
      setFound(r);
      if (!r) setError(threadAt({ url: text.trim() }) ? 'threadGone' : 'notThread');
    } catch (err) { console.error('Add a thread', err); setError('unreachable'); } finally { setBusy(false); }
  };
  if (added) {
    return (
      <div class="fr-sheet__body" role="status">
        <p class="fr-sheet__lead">{t('frame.addForum.tracking', { title: found?.title ?? '' })}</p>
        <div class="fr-toolbar">
          <a class="fr-btn fr-btn--primary" href={href(threadPath(added))} onClick={onClose}>{t('frame.addForum.openThread')}</a>
          <button type="button" class="fr-btn" onClick={onClose}>{t('frame.add.close')}</button>
        </div>
      </div>
    );
  }
  return (
    <div class="fr-sheet__body">
      <p class="fr-hint">{t('frame.addForum.threadLead')}</p>
      <form class="fr-addform" onSubmit={submit}>
        <input class="fr-input" type="text" inputMode="url" autoComplete="off" autoCapitalize="off" spellcheck={false} value={text}
          placeholder={t('frame.addForum.threadPlaceholder')} aria-label={t('frame.addForum.threadWhat')} aria-describedby={error ? 'fr-addthread-error' : undefined}
          onInput={(e) => setText(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        <button type="submit" class="fr-btn fr-btn--primary" disabled={busy}>{busy ? t('frame.add.finding') : t('frame.add.find')}</button>
      </form>
      {error && <p class="fr-error" id="fr-addthread-error" role="alert">{t(`frame.addForum.error.${error}`)}</p>}
      {found && (
        <div class="fr-rows">
          <div class="fr-rows__row">
            <div class="fr-rows__body">
              <p class="fr-rows__title">{found.title}</p>
              <p class="fr-rows__meta">{[found.forum, t('frame.forums.replies', { n: found.replies }), found.author ? t('frame.addForum.by', { author: found.author }) : null].filter(Boolean).join(' · ')}</p>
            </div>
            <button type="button" class="fr-btn fr-btn--primary" disabled={busy}
              onClick={async () => { setBusy(true); try { setAdded(await addThreadFrom(found)); } catch (err) { console.error('Add a thread', err); setError('unreachable'); } finally { setBusy(false); } }}>
              {t('frame.addForum.addThread')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
