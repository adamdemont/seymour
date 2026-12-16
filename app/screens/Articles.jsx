// Articles (/articles; modules/articles.md, Table; prototype round 1): every post from the
// sites you follow, unread only and newest first unless you choose otherwise, as a table
// or as rows with an excerpt. Search inside Articles, Unread only, Favorites and a source;
// a column's header sorts by it. Mark all as read marks what the list shows, with Undo.
// A title opens the reader.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { t, countWords, num } from '@core/catalog.js';
import { LIST_CAP } from 'virtual:query-tables';
import { when, exact } from '@core/time.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { pref, setPref } from '../prefs.js';
import { colHead, orderedCols, shownWith } from '../col-menu.js';
import { href } from '../router.js';
import { filters, setFilters, listParams, listed, readMinutes, minutesWords, articlePath, noteOpened, splitPick, shownAnyway, MORE_FILTERS, FILTERS_START, budget, fitBudget } from '../articles.js';
import { ArticleView } from './Reader.jsx';
import { compileMutes, mutedFor } from '@db/v2/muted.js';
import { ScreenHead, Empty, useMenuDismiss, SearchEverything } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { rowOf } from '../rows.js';
import { ShowDone, DoneMark, useFromSaved } from '../favorites.jsx';
import { addOpen } from '../add-open.js';
import { say } from '../toast.jsx';
import { ArticleStats, statsOpen } from '../ArticleStats.jsx';
import { useCategoryFilter, CategoryChip, titleWith } from '../category-filter.jsx';
import { SinceNote, SinceLine, withLine } from '../Since.jsx';
import { newClass, lineAt } from '../since.js';
import { pileOpen, pileFor } from '../pile-open.js';
import { remembering } from '../history-pause.js';
import { Filters, changedFilters, phone } from '../Filters.jsx';
import { ViewMenu } from '../ViewMenu.jsx';
import { HeadMore } from '../HeadMore.jsx';

/** When an article arrived in the library (New since you were last here). @param {any} a */
const arrived = (a) => a.fetchedAt;

const MORE = 200;
/** Every column the table can show after Title (modules/articles.md, Table), in order, and which way each sorts first. */
const COLUMNS = /** @type {[string, boolean][]} */ ([['source', true], ['published', false], ['time', true], ['author', true], ['category', true], ['tags', true],
  ['favorite', false], ['done', false], ['state', true], ['fetched', false], ['updated', false], ['words', false], ['images', false], ['comments', false], ['kind', true]]);
const NUMERIC = new Set(['time', 'words', 'comments']);
/** The kinds the Kind filter offers. */
const KINDS = ['Post', 'Newsletter issue', 'Liveblog', 'Paywalled', 'You'];
const narrow = typeof matchMedia === 'function' ? matchMedia('(max-width: 599px)') : null;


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
  if (!a.progress || a.progress >= 1000) return null;
  return <span class="fr-muted fr-num fr-art__progress">{t('frame.articles.progress', { n: Math.round(a.progress / 10) })}</span>;
}

/** A favorite's mark. @param {any} a */
function Fav({ a }) {
  if (!a.favoritedAt) return null;
  return <span class="fr-art__fav"><Icon name="saved" /><span class="sy-visually-hidden">{t('frame.articles.favorite')}</span><DoneMark x={a} /></span>;
}

/** The source's name, which opens its page. @param {{ a: any }} props */
function SourceButton({ a }) {
  if (!a.sourceKey) return <span class="fr-muted">{t('frame.articles.yours')}</span>;
  return <a class="fr-link" href={href(`/articles/source/${encodeURIComponent(a.sourceKey)}`)}>{a.sourceName}</a>;
}

/** A row a muted word folded: one line naming the word, and Show anyway. @param {{ a: any, as?: 'li' | 'div' }} props */
function Folded({ a, as = 'li' }) {
  const Tag = as;
  return (
    <Tag class="fr-rows__row fr-art-folded">
      <span class="fr-muted">{t('frame.articles.folded', { word: a.mutedBy, source: a.sourceName ?? t('frame.articles.yours') })}</span>
      <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { shownAnyway.value = [...shownAnyway.value, a.key]; }}>{t('frame.articles.showAnyway')}</button>
    </Tag>
  );
}

/** The other source carrying the same story. @param {{ a: any }} props */
function AlsoIn({ a }) {
  if (a.alsoIn == null) return null;
  return <span class="fr-muted fr-art__also">{t('frame.articles.alsoIn', { source: a.alsoIn || t('frame.articles.yours') })}</span>;
}

/** One cell of the table. @param {{ a: any, col: string, now: number }} props */
function Cell({ a, col, now }) {
  const m = readMinutes(a.words);
  switch (col) {
    case 'source': return <td><SourceButton a={a} /></td>;
    case 'published': return <td class="fr-muted"><time dateTime={new Date(a.publishedAt).toISOString()} title={exact(a.publishedAt)}>{when(a.publishedAt, now)}</time></td>;
    case 'time': return <td class="fr-num fr-muted">{m ? minutesWords(m) : ''}</td>;
    case 'author': return <td>{a.author ? <button type="button" class="fr-link" onClick={() => setFilters({ author: a.author, limit: MORE })}>{a.author}</button> : null}</td>;
    case 'category': return <td class="fr-muted">{a.categoryName ?? ''}</td>;
    case 'tags': return <td class="fr-muted">{a.tags ?? ''}</td>;
    case 'favorite': return <td>{a.favoritedAt ? <Fav a={a} /> : null}</td>;
    case 'done': return <td class="fr-muted">{a.favoritedAt && a.doneAt ? <time dateTime={new Date(a.doneAt).toISOString()} title={exact(a.doneAt)}>{when(a.doneAt, now)}</time> : ''}</td>;
    case 'state': return <td class="fr-muted">{a.readAt ? t('frame.articles.state.read') : a.progress ? t('frame.articles.progress', { n: Math.round(a.progress / 10) }) : t('frame.articles.state.unread')}</td>;
    case 'fetched': return <td class="fr-muted">{when(a.fetchedAt, now)}</td>;
    case 'updated': return <td class="fr-muted">{a.changedAt ? when(a.changedAt, now) : ''}</td>;
    case 'words': return <td class="fr-num fr-muted">{a.words ? num(a.words) : ''}</td>;
    case 'images': return <td class="fr-muted">{a.images ? t('frame.articles.yes') : ''}</td>;
    case 'comments': return <td class="fr-num fr-muted">{a.comments ? num(a.comments) : ''}</td>;
    case 'kind': return <td class="fr-muted">{a.addedBy === 'You' ? t('frame.articles.kind.You') : t(`frame.articles.kind.${a.kind}`)}</td>;
    default: return <td />;
  }
}

/** @param {{ rows: any[], now: number, line?: number }} props */
function ArticleTable({ rows, now, line = -1 }) {
  const f = filters.value;
  const cols = /** @type {string[]} */ (pref('articles.columns'));
  const shownCols = orderedCols(cols, COLUMNS);
  const head = (/** @type {string} */ id, /** @type {boolean} */ up) => (
    <th key={id} scope="col" class={NUMERIC.has(id) ? 'fr-num' : undefined} aria-sort={f.sort === id ? (f.asc ? 'ascending' : 'descending') : undefined}
      {...colHead({ id, prefKey: id === 'title' ? undefined : 'articles.columns', sort: { asc: f.sort === id ? f.asc : null, set: (asc) => setFilters({ sort: id, asc }) } })}>
      <button type="button" class="fr-sort" onClick={() => setFilters(f.sort === id ? { asc: !f.asc } : { sort: id, asc: up })}>
        {t(`frame.articles.col.${id}`)}
        {f.sort === id && <Icon name={f.asc ? 'up' : 'down'} />}
      </button>
    </th>
  );
  return (
    <div class="fr-tablewrap">
      <table class="fr-table fr-art-table">
        <caption class="sy-visually-hidden">{t('frame.section.articles')}</caption>
        <thead>
          <tr>
            {head('title', true)}
            {shownCols.map(([id, up]) => head(id, up))}
          </tr>
        </thead>
        <tbody>
          {withLine(rows, line, <SinceLine key="fr-since" section="articles" cols={shownCols.length + 1} />, (a) => {
            if (a.mutedBy) return <tr key={a.key} class="fr-art-folded-row"><td colSpan={shownCols.length + 1}><Folded a={a} as="div" /></td></tr>;
            return (
            <tr key={a.key} class={`${a.readAt ? 'is-read' : 'is-unread'}${newClass('articles', a.fetchedAt)}`} {...rowOf(a.key, 'articles', a.private)}>
              <th scope="row" class="fr-table__title fr-art__title">
                <Badge a={a} />
                <a href={href(articlePath(a.key))}>{a.title}</a>
                <Fav a={a} />
                <Progress a={a} />
                <AlsoIn a={a} />
              </th>
              {shownCols.map(([id]) => <Cell key={id} a={a} col={id} now={now} />)}
            </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const BUDGETS = [10, 20, 30, 60];

/** I have N minutes: the unread articles that fit, shortest first (6.3). */
function BudgetMenu() {
  const ref = useRef(/** @type {HTMLDetailsElement | null} */ (null));
  useMenuDismiss(ref);
  const pick = (/** @type {number} */ m) => { budget.value = m; if (ref.current) ref.current.open = false; };
  return (
    <details class="fr-menu" ref={ref}>
      <summary class={`fr-btn ${budget.value ? 'is-on' : ''}`}><Icon name="eye" />{budget.value ? t('frame.readTime.on', { time: minutesWords(budget.value) }) : t('frame.readTime.button')}</summary>
      <div class="fr-menu__body" role="group" aria-label={t('frame.readTime.label')}>
        {BUDGETS.map((m) => <button key={m} type="button" class="fr-menu__item" aria-pressed={budget.value === m} onClick={() => pick(m)}>{minutesWords(m)}</button>)}
        {Boolean(budget.value) && <button type="button" class="fr-menu__item" onClick={() => pick(0)}>{t('frame.readTime.off')}</button>}
      </div>
    </details>
  );
}

/** Which columns the table shows, on this device. */
function ColumnsMenu() {
  const cols = /** @type {string[]} */ (pref('articles.columns'));
  const flip = (/** @type {string} */ id, /** @type {boolean} */ on) => setPref('articles.columns', on ? shownWith(cols, id, COLUMNS.map(([c]) => c)) : cols.filter((c) => c !== id));
  const ref = useRef(/** @type {HTMLDetailsElement | null} */ (null));
  useMenuDismiss(ref);
  return (
    <details class="fr-menu" ref={ref} data-columns-menu>
      <summary class="fr-btn fr-btn--quiet"><Icon name="columns" />{t('frame.articles.columns')}</summary>
      <fieldset class="fr-menu__body">
        <legend class="sy-visually-hidden">{t('frame.articles.columns')}</legend>
        {COLUMNS.map(([id]) => (
          <label key={id} class="fr-menu__item">
            <input type="checkbox" checked={cols.includes(id)} onChange={(e) => flip(id, /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
            {t(`frame.articles.col.${id}`)}
          </label>
        ))}
      </fieldset>
    </details>
  );
}

/** @param {{ rows: any[], now: number, line?: number }} props */
function ArticleRows({ rows, now, line = -1 }) {
  const ref = useRef(/** @type {HTMLUListElement | null} */ (null));
  useReadWhenPast(ref, rows, pref('reading.markScrolled') === true);
  return (
    <ul class="fr-rows fr-art-rows" ref={ref}>
      {withLine(rows, line, <SinceLine key="fr-since" section="articles" />, (a) => {
        if (a.mutedBy) return <Folded key={a.key} a={a} />;
        return (
          <li key={a.key} class={`fr-rows__row ${a.readAt ? 'is-read' : 'is-unread'}${newClass('articles', a.fetchedAt)}`} data-key={a.key} data-unread={a.readAt ? '0' : '1'} data-swipe={a.key} data-swipe-section="articles" {...rowOf(a.key, 'articles', a.private)}>
            <div class="fr-rows__body">
              <h2 class="fr-rows__title"><Badge a={a} /><a href={href(articlePath(a.key))}>{a.title}</a><Fav a={a} /></h2>
              {a.excerpt && <p class="fr-art__excerpt">{a.excerpt}</p>}
              <Meta a={a} now={now} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** The six views (modules/articles.md, 6.1.1); the Reader view needs a wide screen. */
const VIEWS = ['table', 'rows', 'cards', 'reader', 'magazine', 'digest'];
const VIEW_ICON = /** @type {Record<string, string>} */ ({ table: 'table', rows: 'rows', cards: 'cards', reader: 'articles', magazine: 'magazine', digest: 'digest' });

/** The view you chose on this device, else a table on a wide screen and rows on a phone. */
function viewNow() {
  const v = pref('articles.view');
  if (v === 'reader' && narrow?.matches) return 'rows';
  if (VIEWS.includes(v)) return v;
  return narrow?.matches ? 'rows' : 'table';
}

/** A line under a title: source, author, when, read time and progress. @param {{ a: any, now: number }} props */
function Meta({ a, now }) {
  const m = readMinutes(a.words);
  return (
    <p class="fr-rows__meta">
      <SourceButton a={a} />
      {a.author && <span>{` · ${a.author}`}</span>}
      <span>{` · ${when(a.publishedAt, now)}`}</span>
      {m && <span>{` · ${minutesWords(m)}`}</span>}
      <Progress a={a} />
      <AlsoIn a={a} />
    </p>
  );
}

/** The article's own picture, or a band of its source's color. @param {{ a: any, big?: boolean }} props */
function Picture({ a, big = false }) {
  if (!a.imageUrl) return null;
  return <img class={`fr-art-card__img ${big ? 'fr-art-card__img--big' : ''}`} src={a.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />;
}

/** @param {{ rows: any[], now: number, line?: number }} props */
function ArticleCards({ rows, now, line = -1 }) {
  const ref = useRef(/** @type {HTMLUListElement | null} */ (null));
  useReadWhenPast(ref, rows, pref('reading.markScrolled') === true);
  return (
    <ul class="fr-art-cards" ref={ref}>
      {withLine(rows, line, <SinceLine key="fr-since" section="articles" />, (a) => {
        if (a.mutedBy) return <Folded key={a.key} a={a} />;
        return (
        <li key={a.key} class={`fr-art-card ${a.readAt ? 'is-read' : 'is-unread'}${newClass('articles', a.fetchedAt)}`} data-key={a.key} data-unread={a.readAt ? '0' : '1'} data-swipe={a.key} data-swipe-section="articles" {...rowOf(a.key, 'articles', a.private)}>
          <Picture a={a} />
          <div class="fr-art-card__body">
            <h2 class="fr-art-card__title"><Badge a={a} /><a href={href(articlePath(a.key))}>{a.title}</a><Fav a={a} /></h2>
            {a.excerpt && <p class="fr-art__excerpt">{a.excerpt}</p>}
            <Meta a={a} now={now} />
          </div>
        </li>
        );
      })}
    </ul>
  );
}

/** The newest as a lead, the rest in a grid beneath. @param {{ rows: any[], now: number, line?: number }} props */
function ArticleMagazine({ rows, now }) {
  const at = rows.findIndex((r) => !r.mutedBy);
  if (at === -1) return <ArticleCards rows={rows} now={now} />;
  const lead = rows[at];
  const rest = rows.filter((_, i) => i !== at);
  return (
    <div class="fr-art-mag">
      <article class={`fr-art-card fr-art-card--lead ${lead.readAt ? 'is-read' : 'is-unread'}${newClass('articles', lead.fetchedAt)}`} {...rowOf(lead.key, 'articles', lead.private)}>
        <Picture a={lead} big />
        <div class="fr-art-card__body">
          <h2 class="fr-art-card__title fr-art-card__title--lead"><Badge a={lead} /><a href={href(articlePath(lead.key))}>{lead.title}</a><Fav a={lead} /></h2>
          {lead.excerpt && <p class="fr-art__excerpt fr-art__excerpt--lead">{lead.excerpt}</p>}
          <Meta a={lead} now={now} />
        </div>
      </article>
      {rest.length > 0 && <ArticleCards rows={rest} now={now} />}
    </div>
  );
}

/**
 * Marks an article read once its bottom goes up past the top of the screen (scrolled past):
 * the Digest view always, rows and cards with Settings, Reading, Read as I scroll past
 * (round 11). Each one stays in the list until you leave it, as one you opened does, so
 * nothing jumps. Rows carry data-key and data-unread.
 * @param {{ current: HTMLElement | null }} ref @param {any[]} rows @param {boolean} on
 */
function useReadWhenPast(ref, rows, on) {
  useEffect(() => {
    const box = ref.current;
    const main = document.getElementById('fr-main');
    if (!on || !box || !main || typeof IntersectionObserver !== 'function') return undefined;
    /** @type {Set<string>} */ const due = new Set();
    let timer = 0;
    const flush = () => { timer = 0; const keys = [...due]; due.clear(); if (keys.length && remembering()) { keys.forEach(noteOpened); library.change(store.markRead(keys, Date.now())); } };
    // An article whose bottom has gone up past the top of the screen was scrolled past.
    const seen = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const el = /** @type {HTMLElement} */ (e.target);
        if (!e.isIntersecting && e.boundingClientRect.bottom <= (e.rootBounds?.top ?? 0) && el.dataset.unread === '1') due.add(el.dataset.key ?? '');
      }
      if (due.size && !timer) timer = window.setTimeout(flush, 600);
    }, { root: main, threshold: 0 });
    for (const el of box.querySelectorAll('[data-key]')) seen.observe(el);
    return () => { seen.disconnect(); clearTimeout(timer); flush(); };
  }, [rows, on]);
}

/**
 * Each article's opening, one after another, to read down the page. Scrolling past one
 * marks it read: only this view does (modules/articles.md, Checks).
 * @param {{ rows: any[], now: number, line?: number }} props
 */
function ArticleDigest({ rows, now, line = -1 }) {
  const ref = useRef(/** @type {HTMLDivElement | null} */ (null));
  useReadWhenPast(ref, rows, true);
  return (
    <div class="fr-art-digest" ref={ref}>
      {withLine(rows, line, <SinceLine key="fr-since" section="articles" as="div" />, (a) => {
        if (a.mutedBy) return <Folded key={a.key} a={a} as="div" />;
        return (
        <article key={a.key} class={`fr-art-dig ${a.readAt ? 'is-read' : 'is-unread'}${newClass('articles', a.fetchedAt)}`} data-key={a.key} data-unread={a.readAt ? '0' : '1'} aria-labelledby={`dig-${a.key}`} {...rowOf(a.key, 'articles', a.private)}>
          <Meta a={a} now={now} />
          <h2 class="fr-art-dig__title" id={`dig-${a.key}`}><Badge a={a} /><a href={href(articlePath(a.key))}>{a.title}</a><Fav a={a} /></h2>
          {a.excerpt && <p class="fr-art-dig__text">{a.excerpt}</p>}
          <div class="fr-toolbar">
            <a class="fr-btn fr-btn--quiet" href={href(articlePath(a.key))}>{t('frame.articles.readOn')}</a>
            <button type="button" class="fr-btn fr-btn--quiet" onClick={() => library.change(store.markRead(a.key, a.readAt ? null : Date.now()))}>{a.readAt ? t('frame.reader.unread') : t('frame.articles.markRead')}</button>
            <button type="button" class="fr-btn fr-btn--quiet" aria-pressed={!!a.favoritedAt} onClick={() => library.change(store.favorite(a.key, a.favoritedAt ? null : Date.now()))}>{t('frame.reader.favorite')}</button>
          </div>
        </article>
        );
      })}
      <p class="fr-hint">{t('frame.articles.digestHint')}</p>
    </div>
  );
}

/** The list on the left, the article you pick on the right. @param {{ rows: any[], now: number, line?: number }} props */
function ArticleSplit({ rows, now, line = -1 }) {
  const pick = splitPick.value;
  const setPick = (/** @type {string} */ k) => { splitPick.value = k; };
  const pane = useRef(/** @type {HTMLDivElement | null} */ (null));
  const current = pick && rows.some((r) => r.key === pick) ? pick : (rows.find((r) => !r.mutedBy) ?? rows[0]).key;
  const choose = (/** @type {string} */ k) => { setPick(k); pane.current?.scrollTo(0, 0); };
  return (
    <div class="fr-art-split">
      <ul class="fr-rows fr-art-split__list" aria-label={t('frame.section.articles')}>
        {withLine(rows, line, <SinceLine key="fr-since" section="articles" />, (a) => {
          if (a.mutedBy) return <Folded key={a.key} a={a} />;
          return (
          <li key={a.key} class={`fr-rows__row ${a.readAt ? 'is-read' : 'is-unread'} ${a.key === current ? 'is-current' : ''}${newClass('articles', a.fetchedAt)}`} {...rowOf(a.key, 'articles', a.private)}>
            <div class="fr-rows__body">
              <h2 class="fr-rows__title">
                <Badge a={a} />
                <a href={href(articlePath(a.key))} aria-current={a.key === current ? 'true' : undefined} onClick={(e) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); choose(a.key); } }}>{a.title}</a>
                <Fav a={a} />
              </h2>
              <Meta a={a} now={now} />
            </div>
          </li>
          );
        })}
      </ul>
      <div class="fr-art-split__pane" ref={pane}>
        <ArticleView articleKey={current} go={choose} scroller={() => pane.current} inline />
      </div>
    </div>
  );
}

/** @param {{ view: string, rows: any[], now: number, line: number }} props */
function View({ view, rows, now, line }) {
  switch (view) {
    case 'table': return <ArticleTable rows={rows} now={now} line={line} />;
    case 'cards': return <ArticleCards rows={rows} now={now} line={line} />;
    case 'reader': return <ArticleSplit rows={rows} now={now} line={line} />;
    case 'magazine': return <ArticleMagazine rows={rows} now={now} />;
    case 'digest': return <ArticleDigest rows={rows} now={now} line={line} />;
    default: return <ArticleRows rows={rows} now={now} line={line} />;
  }
}

/**
 * Who wrote them: the commonest bylines, counted only while More filters is open (counting
 * every article's byline on every change cost the list its speed; Quality step 2).
 * @param {{ author: string }} props
 */
function AuthorPick({ author }) {
  const authors = /** @type {{ name: string }[]} */ (useQuery('articles.authors').result.value ?? []);
  // An author picked from a row who isn't among the commonest bylines still shows as picked.
  const elsewhere = Boolean(author) && !authors.some((a) => a.name.trim().toLowerCase() === author.trim().toLowerCase());
  return (
    <select class="fr-select" value={author} aria-label={t('frame.articles.author')} onChange={(e) => setFilters({ author: /** @type {HTMLSelectElement} */ (e.currentTarget).value, limit: MORE })}>
      <option value="">{t('frame.articles.anyAuthor')}</option>
      {elsewhere && <option value={author}>{author}</option>}
      {authors.map((a) => <option key={a.name} value={a.name}>{a.name}</option>)}
    </select>
  );
}

export function ArticlesScreen() {
  useFromSaved(setFilters, { unread: false });
  const now = Math.floor(Date.now() / 60_000) * 60_000;
  const f = filters.value;
  const cat = useCategoryFilter();
  const params = { ...listParams(f, Number(pref('articles.olderThan')) || 0), cat: cat.key };
  const hour = Math.floor(now / 3_600_000) * 3_600_000;
  const words = /** @type {any[]} */ (useQuery('muted.active', { now: hour }).result.value ?? []);
  const [moreOpen, setMoreOpen] = useState(MORE_FILTERS.some((k) => f[k]));
  // While new filters run, the list you were looking at stays (nothing flashes empty or
  // loses its place).
  const got = /** @type {any[] | undefined} */ (useQuery('articles.list', params).result.value);
  const last = useRef(/** @type {any[]} */ ([]));
  if (got) last.current = got;
  // A muted word folds a row to one line naming it (6.4.1); it never hides the row.
  const mutes = useMemo(() => compileMutes(words), [words]);
  const rows = useMemo(() => {
    const base = got ?? last.current;
    const hits = mutedFor(mutes, base.map((a) => ({ id: a.id, section: 'Articles', title: a.title, author: a.author, summary: a.excerpt })));
    // A source's own words fold its posts the same way (its rules, 6.5).
    /** @type {Map<string, ReturnType<typeof compileMutes>>} */ const bySource = new Map();
    for (const a of base) {
      if (!a.sourceSkip || hits.has(a.id)) continue;
      if (!bySource.has(a.sourceSkip)) bySource.set(a.sourceSkip, compileMutes((/** @type {string[]} */ (JSON.parse(a.sourceSkip))).map((w) => ({ Phrase: w, WholeWord: 1, Sections: null, ExpiresAt: null }))));
      const own = mutedFor(/** @type {any} */ (bySource.get(a.sourceSkip)), [{ id: a.id, section: 'Articles', title: a.title, author: a.author, summary: a.excerpt }]);
      const word = own.get(a.id);
      if (word) hits.set(a.id, word);
    }
    const anyway = shownAnyway.value;
    return hits.size ? base.map((a) => (hits.has(a.id) && !anyway.includes(a.key) ? { ...a, mutedBy: hits.get(a.id) } : a)) : base;
  }, [got, mutes, shownAnyway.value]);
  const totals = /** @type {{ items: number, unread: number } | null} */ (useQuery('articles.totals').result.value);
  const sources = /** @type {{ key: string, name: string }[]} */ (useQuery('articles.sources').result.value ?? []);
  const [q, setQ] = useState(f.q);
  const view = viewNow();
  const shownRows = useMemo(() => (budget.value ? fitBudget(rows, budget.value) : rows), [rows, budget.value]);
  useEffect(() => { listed.value = shownRows.map((r) => r.key); }, [shownRows]);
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
  const activeMore = MORE_FILTERS.filter((k) => f[k]).length;
  const narrowed = Boolean(f.q.trim() || f.source || f.favorites || activeMore);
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
  // The reading time covers the rows loaded: when there are more, it says it's for these (found November 23: "13 hr" for 1,000+).
  const readingWords = !reading ? '' : more ? t('frame.articles.readingSome', { time: minutesWords(reading), n: rows.length }) : t('frame.articles.reading', { time: minutesWords(reading) });
  // Nothing in the section yet: its empty screen says so, without "0 of 0" above it.
  const sub = totals?.items ? [t('frame.articles.sub', { n: countWords(shown, LIST_CAP), of: totals.items }), readingWords].filter(Boolean).join(' · ') : '';
  return (
    <div class={`fr-screen${totals?.items === 0 ? ' is-blank' : ''}`}>
      <ArticleStats />
      <ScreenHead
        title={titleWith('articles', cat.name)}
        sub={sub}
        actions={<>
          {/* With nothing in the section yet, "I have..." and the stats have nothing to work with. */}
          <HeadMore>
            {Boolean(totals?.items) && <BudgetMenu />}
            {pileFor(totals?.unread) && <button type="button" class="fr-btn" onClick={() => { pileOpen.value = 'articles'; }}>{t('frame.pileOpen')}</button>}
            {phone.value && Boolean(totals?.items) && <button type="button" class="fr-btn" onClick={() => { statsOpen.value = true; }}><Icon name="stats" />{t('frame.stats.title')}</button>}
          </HeadMore>
          {anyUnread && <button type="button" class="fr-btn" onClick={markAll}>{t('frame.articles.markAll')}</button>}
          <button type="button" class="fr-btn fr-btn--primary fr-head-add" onClick={() => { addOpen.value = { section: 'articles' }; }}><Icon name="plus" />{t('frame.add.title')}</button>
          {!phone.value && Boolean(totals?.items) && <button type="button" class="fr-iconbtn" aria-label={t('frame.stats.title')} title={t('frame.stats.title')} onClick={() => { statsOpen.value = true; }}><Icon name="stats" /></button>}
        </>}
      />
      <CategoryChip section="articles" name={cat.name} />
      <SinceNote section="articles" rows={shownRows} arrived={arrived} />
      <div class="fr-toolbar" role="search">
        <label class="fr-field">
          <Icon name="search" />
          <input type="search" value={q} placeholder={t('frame.articles.search')} aria-label={t('frame.articles.search')} onInput={(e) => setQ(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        </label>
        <SearchEverything q={q} />
        <Filters id="fr-articles-filters" on={changedFilters(f, FILTERS_START)}>
        {chip('unread')}
        {chip('favorites')}
        <ShowDone f={f} set={(v) => setFilters({ ...v, limit: MORE })} />
        <select class="fr-select" value={f.source} aria-label={t('frame.articles.source')} onChange={(e) => setFilters({ source: /** @type {HTMLSelectElement} */ (e.currentTarget).value, limit: MORE })}>
          <option value="">{t('frame.articles.everySource')}</option>
          {sources.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
        </select>
        <button type="button" class={`fr-btn fr-btn--quiet ${moreOpen ? 'is-on' : ''}`} aria-expanded={moreOpen} aria-controls="fr-art-more" onClick={() => setMoreOpen(!moreOpen)}>
          <Icon name="filter" />
          {t('frame.articles.moreFilters')}
          {Boolean(activeMore) && <span class="fr-count">{activeMore}</span>}
        </button>
        </Filters>
        <ViewMenu icon={VIEW_ICON[view]} name={t(`frame.articles.view.${view}`)}>
          <div class="fr-seg fr-art-views" role="radiogroup" aria-label={t('frame.articles.view')}>
            {VIEWS.filter((v) => v !== 'reader' || !narrow?.matches).map((v) => (
              <button key={v} type="button" role="radio" aria-checked={view === v} aria-label={t(`frame.articles.view.${v}`)} title={t(`frame.articles.view.${v}`)} onClick={() => setPref('articles.view', v)}>
                <Icon name={VIEW_ICON[v]} />
                <span class="fr-art-views__name" aria-hidden="true">{t(`frame.articles.view.${v}`)}</span>
              </button>
            ))}
          </div>
        </ViewMenu>
        {view === 'table' && <ColumnsMenu />}
      </div>
      {moreOpen && (
        <div class="fr-toolbar fr-art-more" id="fr-art-more" role="group" aria-label={t('frame.articles.moreFilters')}>
          <AuthorPick author={f.author} />
          <select class="fr-select" value={f.kind} aria-label={t('frame.articles.kind')} onChange={(e) => setFilters({ kind: /** @type {HTMLSelectElement} */ (e.currentTarget).value, limit: MORE })}>
            <option value="">{t('frame.articles.anyKind')}</option>
            {KINDS.map((k) => <option key={k} value={k}>{t(`frame.articles.kinds.${k}`)}</option>)}
          </select>
          <span class="fr-muted fr-art-more__label" id="fr-art-time">{t('frame.articles.readTime')}</span>
          <div class="fr-toolbar" role="group" aria-labelledby="fr-art-time">
            {['short', 'mid', 'long'].map((b) => (
              <button key={b} type="button" class={`fr-chip ${f.time === b ? 'is-on' : ''}`} aria-pressed={f.time === b} onClick={() => setFilters({ time: f.time === b ? '' : b, limit: MORE })}>{t(`frame.articles.time.${b}`)}</button>
            ))}
          </div>
          {(/** @type {const} */ (['images', 'updated'])).map((k) => (
            <button key={k} type="button" class={`fr-chip ${f[k] ? 'is-on' : ''}`} aria-pressed={f[k]} onClick={() => setFilters({ [k]: !f[k], limit: MORE })}>{f[k] && <Icon name="check" />}{t(`frame.articles.filter.${k}`)}</button>
          ))}
        </div>
      )}
      {totals && totals.items === 0 && (
        <Empty title={t('frame.articles.none')} text={t('frame.articles.noneText')}>
          <span class="fr-toolbar fr-empty__actions">
            <button type="button" class="fr-btn fr-btn--primary" onClick={() => { addOpen.value = { section: 'articles' }; }}><Icon name="plus" />{t('frame.add.title')}</button>
            <button type="button" class="fr-btn" onClick={() => { addOpen.value = { section: 'articles', mode: 'starters' }; }}>{t('frame.add.starters')}</button>
          </span>
        </Empty>
      )}
      {Boolean(totals?.items) && !rows.length && (f.unread && !narrowed
        ? <Empty title={t('frame.articles.caughtUp')} text={t('frame.articles.caughtUpText')} />
        : (
          <Empty title={t('frame.articles.noMatch')} text={t('frame.articles.noMatchText')}>
            <button type="button" class="fr-btn" onClick={() => { setQ(''); filters.value = FILTERS_START; }}>{t('frame.articles.clear')}</button>
          </Empty>
        ))}
      {Boolean(budget.value) && (
        <p class="fr-reader__note" role="status">
          {shownRows.length ? t('frame.readTime.fits', { n: shownRows.length, time: minutesWords(shownRows.reduce((n, a) => n + (readMinutes(a.words) ?? 0), 0)) }) : t('frame.readTime.none')}
          <button type="button" class="fr-link fr-budget__off" onClick={() => { budget.value = 0; }}>{t('frame.readTime.off')}</button>
        </p>
      )}
      {shownRows.length > 0 && <View view={view} rows={shownRows} now={now} line={f.sort === 'published' && !f.asc ? lineAt('articles', shownRows, arrived) : -1} />}
      {Boolean(more) && !budget.value && (
        <button type="button" class="fr-btn fr-more-btn" onClick={() => setFilters({ limit: f.limit + MORE })}>{t('frame.articles.more', { n: Math.min(MORE, more) })}</button>
      )}
      {/* The Digest has an end (module research: a finite read people can finish), never a count of what's left. */}
      {view === 'digest' && Boolean(shownRows.length) && !more && !budget.value && (
        <section class="fr-digest-end" aria-labelledby="fr-digest-end">
          <h2 class="fr-label" id="fr-digest-end">{t('frame.articles.digestEnd')}</h2>
          <p class="fr-hint">{t('frame.articles.digestEndText')}</p>
          <a class="fr-btn" href={href('/home')}>{t('frame.section.home')}</a>
        </section>
      )}
    </div>
  );
}
