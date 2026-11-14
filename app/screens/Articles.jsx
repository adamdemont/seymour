// Articles (/articles; modules/articles.md, Table; prototype round 1): every post from the
// sites you follow, unread only and newest first unless you choose otherwise, as a table
// or as rows with an excerpt. Search inside Articles, Unread only, Favorites and a source;
// a column's header sorts by it. Mark all as read marks what the list shows, with Undo.
// A title opens the reader.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when, exact } from '@core/time.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { pref, setPref } from '../prefs.js';
import { href } from '../router.js';
import { filters, setFilters, listParams, listed, readMinutes, articlePath, FILTERS_START } from '../articles.js';
import { ScreenHead, Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { addOpen } from '../Add.jsx';
import { say } from '../toast.jsx';

const MORE = 200;
/** The sorts the table offers, and which way each starts. */
const COLUMNS = /** @type {const} */ ([['title', true], ['source', true], ['published', false], ['time', true]]);
const narrow = typeof matchMedia === 'function' ? matchMedia('(max-width: 599px)') : null;

/** Minutes as words: "12 min", "1 hr 5 min". @param {number} m */
export function minutesWords(m) {
  if (m < 60) return t('frame.minutes', { n: m });
  return t('frame.hours', { h: Math.floor(m / 60), m: m % 60 });
}

/** The badge an article gets for its kind, if any. @param {any} a */
function Badge({ a }) {
  if (a.addedBy === 'You') return <span class="fr-badge">{t('frame.articles.badge.added')}</span>;
  if (a.kind === 'Newsletter issue') return <span class="fr-badge">{t('frame.articles.badge.newsletter')}</span>;
  if (a.kind === 'Liveblog') return <span class="fr-badge fr-badge--live">{t('frame.articles.badge.live')}</span>;
  if (a.paywalled || a.kind === 'Paywalled') return <span class="fr-badge">{t('frame.articles.badge.paywall')}</span>;
  return null;
}

/** How far into it you are, while you're partway. @param {any} a */
function Progress({ a }) {
  if (a.readAt || !a.progress || a.progress >= 1000) return null;
  return <span class="fr-muted fr-num fr-art__progress">{t('frame.articles.progress', { n: Math.round(a.progress / 10) })}</span>;
}

/** A favorite's mark. @param {any} a */
function Fav({ a }) {
  if (!a.favoritedAt) return null;
  return <span class="fr-art__fav"><Icon name="saved" /><span class="sy-visually-hidden">{t('frame.articles.favorite')}</span></span>;
}

/** The source's name, which filters the list to it. @param {{ a: any }} props */
function SourceButton({ a }) {
  if (!a.sourceKey) return <span class="fr-muted">{t('frame.articles.yours')}</span>;
  return <button type="button" class="fr-link" onClick={() => setFilters({ source: a.sourceKey, limit: MORE })}>{a.sourceName}</button>;
}

/** @param {{ rows: any[], now: number }} props */
function ArticleTable({ rows, now }) {
  const f = filters.value;
  return (
    <div class="fr-tablewrap">
      <table class="fr-table fr-art-table">
        <caption class="sy-visually-hidden">{t('frame.section.articles')}</caption>
        <thead>
          <tr>
            {COLUMNS.map(([id, up]) => (
              <th key={id} scope="col" class={id === 'time' ? 'fr-num' : undefined} aria-sort={f.sort === id ? (f.asc ? 'ascending' : 'descending') : undefined}>
                <button type="button" class="fr-sort" onClick={() => setFilters(f.sort === id ? { asc: !f.asc } : { sort: id, asc: up })}>
                  {t(`frame.articles.col.${id}`)}
                  {f.sort === id && <Icon name={f.asc ? 'up' : 'down'} />}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((a) => {
            const m = readMinutes(a.words);
            return (
              <tr key={a.key} class={a.readAt ? 'is-read' : 'is-unread'}>
                <th scope="row" class="fr-table__title fr-art__title">
                  <Badge a={a} />
                  <a href={href(articlePath(a.key))}>{a.title}</a>
                  <Fav a={a} />
                  <Progress a={a} />
                </th>
                <td><SourceButton a={a} /></td>
                <td class="fr-muted"><time dateTime={new Date(a.publishedAt).toISOString()} title={exact(a.publishedAt)}>{when(a.publishedAt, now)}</time></td>
                <td class="fr-num fr-muted">{m ? minutesWords(m) : ''}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** @param {{ rows: any[], now: number }} props */
function ArticleRows({ rows, now }) {
  return (
    <ul class="fr-rows fr-art-rows">
      {rows.map((a) => {
        const m = readMinutes(a.words);
        return (
          <li key={a.key} class={`fr-rows__row ${a.readAt ? 'is-read' : 'is-unread'}`}>
            <div class="fr-rows__body">
              <h2 class="fr-rows__title"><Badge a={a} /><a href={href(articlePath(a.key))}>{a.title}</a><Fav a={a} /></h2>
              {a.excerpt && <p class="fr-art__excerpt">{a.excerpt}</p>}
              <p class="fr-rows__meta">
                <SourceButton a={a} />
                {a.author && <span>{` · ${a.author}`}</span>}
                <span>{` · ${when(a.publishedAt, now)}`}</span>
                {m && <span>{` · ${minutesWords(m)}`}</span>}
                <Progress a={a} />
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Table or rows: the one you chose on this device, else a table on a wide screen and rows on a phone. */
function viewNow() {
  const v = pref('articles.view');
  if (v === 'table' || v === 'rows') return v;
  return narrow?.matches ? 'rows' : 'table';
}

export function ArticlesScreen() {
  const now = Math.floor(Date.now() / 60_000) * 60_000;
  const f = filters.value;
  const params = listParams(f);
  const rows = /** @type {any[]} */ (useQuery('articles.list', params).result.value ?? []);
  const totals = /** @type {{ items: number, unread: number } | null} */ (useQuery('articles.totals').result.value);
  const sources = /** @type {{ key: string, name: string }[]} */ (useQuery('articles.sources').result.value ?? []);
  const [q, setQ] = useState(f.q);
  const view = viewNow();
  useEffect(() => { listed.value = rows.map((r) => r.key); }, [rows]);
  // Typing searches after a pause, so each key doesn't run a query.
  useEffect(() => {
    if (q === f.q) return undefined;
    const timer = setTimeout(() => setFilters({ q, limit: MORE }), 200);
    return () => clearTimeout(timer);
  }, [q]);
  const shown = rows[0]?.shown ?? 0;
  const reading = rows.filter((a) => !a.readAt).reduce((n, a) => n + (readMinutes(a.words) ?? 0), 0);
  const anyUnread = rows.some((a) => !a.readAt);
  const more = Math.max(0, shown - rows.length);
  const narrowed = Boolean(f.q.trim() || f.source || f.favorites);
  const markAll = async () => {
    const keys = /** @type {{ key: string }[]} */ (await library.query('articles.unreadKeys', params)).map((r) => r.key);
    if (!keys.length) return;
    await library.change(store.markRead(keys, Date.now()));
    say(t('frame.articles.markedRead', { n: keys.length }), () => library.change(store.markRead(keys, null)));
  };
  const chip = (/** @type {'unread' | 'favorites'} */ id) => (
    <button type="button" class={`fr-chip ${f[id] ? 'is-on' : ''}`} aria-pressed={f[id]} onClick={() => setFilters({ [id]: !f[id], limit: MORE })}>
      {f[id] && <Icon name="check" />}
      {t(`frame.articles.filter.${id}`)}
    </button>
  );
  const sub = totals ? [t('frame.articles.sub', { n: shown, of: totals.items }), reading ? t('frame.articles.reading', { time: minutesWords(reading) }) : ''].filter(Boolean).join(' · ') : '';
  return (
    <div class="fr-screen">
      <ScreenHead
        title={t('frame.section.articles')}
        sub={sub}
        actions={<>
          {anyUnread && <button type="button" class="fr-btn" onClick={markAll}>{t('frame.articles.markAll')}</button>}
          <button type="button" class="fr-btn fr-btn--primary" onClick={() => { addOpen.value = { section: 'articles' }; }}><Icon name="plus" />{t('frame.add.title')}</button>
        </>}
      />
      <div class="fr-toolbar" role="search">
        <label class="fr-field">
          <Icon name="search" />
          <input type="search" value={q} placeholder={t('frame.articles.search')} aria-label={t('frame.articles.search')} onInput={(e) => setQ(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        </label>
        {chip('unread')}
        {chip('favorites')}
        <select class="fr-select" value={f.source} aria-label={t('frame.articles.source')} onChange={(e) => setFilters({ source: /** @type {HTMLSelectElement} */ (e.currentTarget).value, limit: MORE })}>
          <option value="">{t('frame.articles.everySource')}</option>
          {sources.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
        </select>
        <div class="fr-seg" role="radiogroup" aria-label={t('frame.articles.view')}>
          {['table', 'rows'].map((v) => (
            <button key={v} type="button" role="radio" aria-checked={view === v} onClick={() => setPref('articles.view', v)}>
              <Icon name={v} />
              {t(`frame.articles.view.${v}`)}
            </button>
          ))}
        </div>
      </div>
      {totals && totals.items === 0 && (
        <Empty title={t('frame.articles.none')} text={t('frame.articles.noneText')}>
          <button type="button" class="fr-btn fr-btn--primary" onClick={() => { addOpen.value = { section: 'articles' }; }}><Icon name="plus" />{t('frame.add.title')}</button>
        </Empty>
      )}
      {Boolean(totals?.items) && !rows.length && (f.unread && !narrowed
        ? <Empty title={t('frame.articles.caughtUp')} text={t('frame.articles.caughtUpText')} />
        : (
          <Empty title={t('frame.articles.noMatch')} text={t('frame.articles.noMatchText')}>
            <button type="button" class="fr-btn" onClick={() => { setQ(''); filters.value = FILTERS_START; }}>{t('frame.articles.clear')}</button>
          </Empty>
        ))}
      {rows.length > 0 && (view === 'table' ? <ArticleTable rows={rows} now={now} /> : <ArticleRows rows={rows} now={now} />)}
      {Boolean(more) && (
        <button type="button" class="fr-btn fr-more-btn" onClick={() => setFilters({ limit: f.limit + MORE })}>{t('frame.articles.more', { n: Math.min(MORE, more) })}</button>
      )}
    </div>
  );
}
