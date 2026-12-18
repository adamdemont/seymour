// Posts (was Feeds; the prototype Adam approved, December 16; Round 3, December 17: Feeds split
// into Sources and Posts): what the sites, forums, newsletters and people you follow posted, in
// one list, in the order they were published, with nothing hidden or boosted. Articles, Videos,
// Social and Forums are its views, each with its own screen; Saved and Highlights are tabs here
// too, so the panel shows one module. What you follow is Sources (Following and Categories, below).

import { useState } from 'preact/hooks';
import { t, num } from '@core/catalog.js';
import { when } from '@core/time.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { ScreenHead, Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { say } from '../toast.jsx';
import { href } from '../router.js';
import { addOpen } from '../add-open.js';
import { readMinutes } from '../articles.js';
import { SourcesTab, TaxonomyTab } from '../Panel.jsx';

/** The three sections Feeds keeps, as Posts.Section names them and as their screens' ids. */
const VIEWS = /** @type {const} */ (['articles', 'forums', 'social']);
const SECTION_ID = /** @type {Record<string, string>} */ ({ Articles: 'articles', Forums: 'forums', Social: 'social' });

export function FeedsScreen() {
  const totals = /** @type {{ sources: number, unread: number, posts: number } | undefined} */ (useQuery('feeds.totals').result.value);
  const sub = totals ? t('frame.feeds.sub', { sources: num(totals.sources), unread: num(totals.unread) }) : '';
  return (
    <div class="fr-screen fr-feeds fr-g-personal">
      <ScreenHead add={{ label: t('frame.feeds.add'), onClick: () => { addOpen.value = { section: 'articles' }; } }} title={t('frame.section.feeds')} sub={sub} actions={<>
      </>} />
      <Latest empty={totals ? totals.sources === 0 : false} />
    </div>
  );
}

/**
 * Sources > Following (Round 3: Feeds split into Sources and Posts): every site, forum, account,
 * channel, podcast and calendar you follow, by kind, with its health.
 */
export function FollowedView() {
  return (
    <div class="fr-feeds__sources fr-r3view">
      <section class="fr-card" aria-labelledby="fr-feeds-src">
        <h2 class="fr-card__title" id="fr-feeds-src">{t('frame.feeds.sourcesTitle')}</h2>
        <SourcesTab />
      </section>
    </div>
  );
}

/** Sources > Categories and tags: what you file sources and posts under. */
export function CategoriesView() {
  return (
    <div class="fr-feeds__sources fr-r3view">
      <section class="fr-card" aria-labelledby="fr-feeds-cat">
        <h2 class="fr-card__title" id="fr-feeds-cat">{t('frame.feeds.categoriesTitle')}</h2>
        <TaxonomyTab />
      </section>
    </div>
  );
}

/** Latest: what arrived, newest first, from every source or one; unread only if you like. @param {{ empty: boolean }} props */
function Latest({ empty }) {
  const [source, setSource] = useState(/** @type {string | null} */ (null));
  const [unread, setUnread] = useState(false);
  const [limit, setLimit] = useState(100);
  const rows = /** @type {any[] | undefined} */ (useQuery('feeds.latest', { unread, source, limit }).result.value);
  const sources = /** @type {any[]} */ (useQuery('panel.sources').result.value ?? []).filter((s) => VIEWS.includes(s.section));
  const totals = /** @type {{ unread: number, posts: number } | undefined} */ (useQuery('feeds.totals').result.value);
  if (empty) {
    return (
      <Empty title={t('frame.feeds.empty.title')} text={t('frame.feeds.empty.text')}>
        <button type="button" class="fr-btn fr-btn--primary" onClick={() => { addOpen.value = { section: 'articles' }; }}><Icon name="plus" />{t('frame.feeds.add')}</button>
        {' '}<button type="button" class="fr-btn" onClick={() => { addOpen.value = { section: 'articles', mode: 'starters' }; }}>{t('frame.add.starters')}</button>
      </Empty>
    );
  }
  const markAll = async () => {
    const keys = /** @type {{ key: string }[]} */ (await library.query('feeds.unreadKeys', { source })).map((r) => r.key);
    if (!keys.length) return;
    await library.change(store.markRead(keys, Date.now()));
    say(t('frame.feeds.markedRead', { n: keys.length }), () => library.change(store.markRead(keys, null)));
  };
  const pick = (/** @type {string | null} */ key, /** @type {boolean} */ onlyUnread) => { setSource(key); setUnread(onlyUnread); setLimit(100); };
  return (
    <div class="fr-feeds__split">
      <nav class="fr-feeds__list" aria-label={t('frame.feeds.which')}>
        <button type="button" class={`fr-feeds__pick ${!source && !unread ? 'is-on' : ''}`} aria-pressed={!source && !unread} onClick={() => pick(null, false)}>
          <span>{t('frame.feeds.all')}</span><span class="fr-num">{num(totals?.posts ?? 0)}</span>
        </button>
        <button type="button" class={`fr-feeds__pick ${!source && unread ? 'is-on' : ''}`} aria-pressed={!source && unread} onClick={() => pick(null, true)}>
          <span>{t('frame.feeds.unread')}</span><span class="fr-num">{num(totals?.unread ?? 0)}</span>
        </button>
        {VIEWS.map((id) => {
          const mine = sources.filter((s) => s.section === id);
          if (!mine.length) return null;
          return (
            <div key={id} class="fr-feeds__group">
              <p class="fr-label"><a class="fr-link" href={href(`/${id}`)}>{t(`frame.section.${id}`)}</a></p>
              {mine.map((s) => (
                <button key={s.key} type="button" class={`fr-feeds__pick ${source === s.key ? 'is-on' : ''}`} aria-pressed={source === s.key} onClick={() => pick(s.key, false)}>
                  <span class="fr-feeds__name">{s.name}</span>{s.unread > 0 && <span class="fr-num">{num(s.unread)}</span>}
                </button>
              ))}
            </div>
          );
        })}
      </nav>
      <div class="fr-feeds__posts">
        <div class="fr-toolbar">
          <button type="button" class="fr-btn" onClick={markAll}><Icon name="check" />{t('frame.feeds.markAll')}</button>
        </div>
        {rows === undefined ? null : rows.length === 0 ? (
          <p class="fr-muted">{unread ? t('frame.feeds.noneUnread') : t('frame.feeds.none')}</p>
        ) : (
          <ul class="fr-rows">
            {rows.map((r) => {
              const view = SECTION_ID[r.section] ?? 'articles';
              const mins = readMinutes(r.words);
              return (
                <li key={r.key} class={`fr-rows__row ${r.readAt ? 'is-read' : 'is-unread'}`}>
                  <div class="fr-rows__body">
                    <p class="fr-rows__title"><a href={href(`/${view}/item/${encodeURIComponent(r.key)}`)}>{r.title}</a></p>
                    <p class="fr-rows__meta">{[r.source, when(r.at), mins ? t('frame.feeds.minutes', { n: mins }) : null, t(`frame.section.${view}`)].filter(Boolean).join(' · ')}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {rows && rows.length === limit && <button type="button" class="fr-btn" onClick={() => setLimit(limit + 100)}>{t('frame.feeds.more')}</button>}
      </div>
    </div>
  );
}
