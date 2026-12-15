// Forums (/forums; modules/forums.md, Table; prototype round 1): one row a thread, never a
// reply, from the forums you follow and the threads you added from a link; unread first,
// by last activity, followed threads above the rest. A table (on a computer), a list (the
// phone's default) or by forum, each forum with its unread threads and Mark all read.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { t } from '@core/catalog.js';
import { when, exact } from '@core/time.js';
import { parseQuery, ftsQuery } from '@db/v2/search.js';
import { compileMutes, mutedFor } from '@db/v2/muted.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { pref, setPref } from '../prefs.js';
import { colHead, orderedCols, shownWith } from '../col-menu.js';
import { href } from '../router.js';
import { useSourceLink } from '../source-link.js';
import { ScreenHead, Empty, useMenuDismiss, SearchEverything } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { rowOf } from '../rows.js';
import { ShowDone, DoneMark, doneOf, useFromSaved } from '../favorites.jsx';
import { addOpen } from '../add-open.js';
import { say } from '../toast.jsx';
import { useCategoryFilter, CategoryChip, titleWith } from '../category-filter.jsx';
import { SinceNote } from '../Since.jsx';
import { newClass } from '../since.js';
import { pileOpen, pileFor } from '../pile-open.js';
import { Filters, changedFilters } from '../Filters.jsx';
import { ViewMenu } from '../ViewMenu.jsx';

/** When something arrived in the library (New since you were last here). @param {any} x */
const arrived = (x) => x.arrivedAt;

const MORE = 200;
const VIEWS = ['table', 'list', 'forum'];
const VIEW_ICON = /** @type {Record<string, string>} */ ({ table: 'table', list: 'rows', forum: 'forums' });
const SORTS = ['activity', 'new', 'newest', 'replies'];
/** The table's columns after Title, and the sort each header gives (null: none). */
const COLUMNS = /** @type {[string, string | null, boolean][]} */ ([
  ['forum', 'forum', true], ['replies', 'replies', false], ['activity', 'activity', false], ['startedBy', 'by', true], ['category', null, true],
  ['board', null, true], ['tags', null, true], ['favorite', null, true], ['following', null, true], ['solved', null, true], ['mine', null, true], ['activity7', null, true],
  ['muted', null, true],
]);
const narrow = typeof matchMedia === 'function' ? matchMedia('(max-width: 599px)') : null;
const START = { unread: true, favorites: false, following: false, mine: false, quiet: true, solved: '', source: '', board: '', q: '', sort: 'activity', asc: false, limit: MORE };
const DAY = 86_400_000;
const filters = signal(START);
const setFilters = (/** @type {Partial<typeof START>} */ v) => { filters.value = { ...filters.value, ...v }; };
/** Threads a muted word folded that you chose to see anyway, this session. */
const shownAnyway = signal(/** @type {string[]} */ ([]));
/** Threads opened from the list this session stay in it under Unread. */
const kept = signal(/** @type {string[]} */ ([]));
export const keepThread = (/** @type {string} */ key) => { if (!kept.value.includes(key)) kept.value = [...kept.value, key]; };

export const threadPath = (/** @type {string} */ key) => `/forums/item/${encodeURIComponent(key)}`;
export const forumPath = (/** @type {string} */ key) => `/forums/source/${encodeURIComponent(key)}`;

/** "42 replies · 7 new". @param {{ replies: number, newReplies: number }} x */
export const repliesWords = (x) => [t('frame.forums.replies', { n: x.replies ?? 0 }), x.newReplies ? t('frame.forums.new', { n: x.newReplies }) : ''].filter(Boolean).join(' · ');

/** Following, Solved, You're in it, Muted. @param {{ x: any }} props */
export function ThreadBadges({ x }) {
  return (
    <>
      {Boolean(x.followedAt) && <span class="fr-badge fr-badge--going" title={t('frame.forums.followingHelp')}>{t('frame.forums.following')}</span>}
      {Boolean(x.solved) && <span class="fr-badge fr-badge--solved">{t('frame.forums.solved')}</span>}
      {Boolean(x.youreIn) && <span class="fr-badge">{t('frame.forums.mine')}</span>}
      {Boolean(x.mutedAt) && <span class="fr-badge" title={t('frame.forums.mutedHelp')}>{t('frame.forums.muted')}</span>}
    </>
  );
}

/** Follow a thread, or stop: new replies float a followed one up (8.2.1). @param {{ x: any }} props */
export function FollowButton({ x }) {
  const on = Boolean(x.followedAt);
  return (
    <button type="button" class={`fr-iconbtn ${on ? 'is-on' : ''}`} aria-pressed={on} aria-label={t(on ? 'frame.forums.unfollowThis' : 'frame.forums.followThis', { title: x.title })}
      title={t(on ? 'frame.forums.unfollow' : 'frame.forums.follow')} onClick={() => library.change(store.followThread(x.key, on ? null : Date.now()))}>
      <Icon name="eye" />
    </button>
  );
}

/** @param {{ x: any }} props */
function TitleLink({ x }) {
  return (
    <>
      <a href={href(threadPath(x.key))} onClick={() => keepThread(x.key)}>{x.title}</a>
      {x.alsoIn ? <span class="fr-hint fr-thread__also">{t('frame.forums.alsoIn', { names: x.alsoIn })}</span> : null}
    </>
  );
}

/** Replies on each of the last seven days, as bars. @param {{ x: any }} props */
export function Activity({ x }) {
  /** @type {number[]} */ let days = [];
  try { days = x.activity ? JSON.parse(x.activity) : []; } catch { days = []; }
  if (!days.length || !days.some(Boolean)) return null;
  const most = Math.max(1, ...days);
  const words = t('frame.forums.activityWords', { list: days.join(', ') });
  return (
    <span class="fr-spark" role="img" aria-label={words} title={words}>
      {days.map((n, i) => <i key={i} style={{ height: `${Math.max(10, Math.round((n / most) * 100))}%` }} class={n ? undefined : 'is-none'} />)}
    </span>
  );
}

/** A row a muted word folded: one line naming the word, and Show anyway. @param {{ x: any, as?: 'li' | 'div' }} props */
function Folded({ x, as = 'li' }) {
  const Tag = as;
  return (
    <Tag class="fr-rows__row fr-art-folded">
      <span class="fr-muted">{t('frame.articles.folded', { word: x.mutedBy, source: x.forum ?? t('frame.articles.yours') })}</span>
      <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { shownAnyway.value = [...shownAnyway.value, x.key]; }}>{t('frame.articles.showAnyway')}</button>
    </Tag>
  );
}

/** @param {{ rows: any[], now: number }} props */
function ThreadTable({ rows, now }) {
  const f = filters.value;
  const cols = /** @type {string[]} */ (pref('forums.columns'));
  const shown = orderedCols(cols, COLUMNS);
  /** @param {string} sort */
  const sorting = (sort) => ({ asc: f.sort === sort ? f.asc : null, set: (/** @type {boolean} */ asc) => setFilters({ sort, asc }) });
  const sortButton = (/** @type {string} */ sort, /** @type {boolean} */ up, /** @type {string} */ words) => (
    <button type="button" class="fr-sort" onClick={() => setFilters(f.sort === sort ? { asc: !f.asc } : { sort, asc: up })}>
      {words}{f.sort === sort && <Icon name={f.asc ? 'up' : 'down'} />}
    </button>
  );
  const yes = (/** @type {any} */ v, /** @type {string} */ words) => (v ? <><Icon name="check" /><span class="sy-visually-hidden">{words}</span></> : null);
  /** @param {any} x @param {string} id */
  const cell = (x, id) => {
    switch (id) {
      case 'forum': return <td>{x.sourceKey ? <a class="fr-link fr-plain" href={href(forumPath(x.sourceKey))}>{x.forum}</a> : x.forum}{x.board ? <span class="fr-hint fr-thread__board">{x.board}</span> : null}</td>;
      case 'replies': return <td class="fr-num">{x.replies ?? 0}{x.newReplies ? <b class="fr-thread__new"> · {t('frame.forums.new', { n: x.newReplies })}</b> : null}</td>;
      case 'activity': return <td class="fr-muted"><time dateTime={new Date(x.lastActivityAt).toISOString()} title={exact(x.lastActivityAt)}>{when(x.lastActivityAt, now)}</time></td>;
      case 'startedBy': return <td class="fr-muted">{x.author ?? ''}</td>;
      case 'category': return <td class="fr-muted">{x.category ?? ''}</td>;
      case 'board': return <td class="fr-muted">{x.board ?? ''}</td>;
      case 'tags': return <td class="fr-muted">{x.tags ?? ''}</td>;
      case 'favorite': return <td>{x.favoritedAt ? <><Icon name="saved" /><span class="sy-visually-hidden">{t('frame.articles.col.favorite')}</span><DoneMark x={x} /></> : null}</td>;
      case 'following': return <td><FollowButton x={x} /></td>;
      case 'solved': return <td>{yes(x.solved, t('frame.forums.col.solved'))}</td>;
      case 'mine': return <td>{yes(x.youreIn, t('frame.forums.col.mine'))}</td>;
      case 'activity7': return <td><Activity x={x} /></td>;
      case 'muted': return <td>{yes(x.mutedAt, t('frame.forums.col.muted'))}</td>;
      default: return <td />;
    }
  };
  return (
    <div class="fr-tablewrap">
      <table class="fr-table fr-forums-table">
        <caption class="sy-visually-hidden">{t('frame.section.forums')}</caption>
        <thead>
          <tr>
            <th scope="col" aria-sort={f.sort === 'title' ? (f.asc ? 'ascending' : 'descending') : undefined} {...colHead({ id: 'title', sort: sorting('title') })}>{sortButton('title', true, t('frame.forums.col.title'))}</th>
            {shown.map(([id, sort, up]) => (
              <th key={id} scope="col" class={id === 'replies' ? 'fr-num' : undefined} aria-sort={sort && f.sort === sort ? (f.asc ? 'ascending' : 'descending') : undefined}
                {...colHead({ id, prefKey: 'forums.columns', sort: sort ? sorting(sort) : undefined })}>
                {sort ? sortButton(sort, up, t(`frame.forums.col.${id}`)) : t(`frame.forums.col.${id}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((x) => {
            if (x.mutedBy) return <tr key={x.key} class="fr-art-folded-row"><td colSpan={shown.length + 1}><Folded x={x} as="div" /></td></tr>;
            return (
            <tr key={x.key} class={`${x.readAt || x.mutedAt ? 'is-read' : 'is-unread'}${newClass('forums', x.arrivedAt)}`} {...rowOf(x.key, 'forums', x.private)}>
              <th scope="row" class="fr-table__title"><ThreadBadges x={x} /><TitleLink x={x} /></th>
              {shown.map(([id]) => <Cell key={id}>{cell(x, id)}</Cell>)}
            </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Renders its one child as it is (a keyed wrapper for a table cell). @param {{ children: any }} props */
function Cell({ children }) { return children; }

/** @param {{ rows: any[], now: number, forum?: boolean }} props */
function ThreadList({ rows, now, forum = true }) {
  return (
    <ul class="fr-rows fr-thread-list">
      {rows.map((x) => {
        if (x.mutedBy) return <Folded key={x.key} x={x} />;
        return (
        <li key={x.key} class={`fr-rows__row ${x.readAt || x.mutedAt ? 'is-read' : 'is-unread'}${newClass('forums', x.arrivedAt)}`} data-swipe={x.key} data-swipe-section="forums" {...rowOf(x.key, 'forums', x.private)}>
          <div class="fr-rows__body">
            <p class="fr-rows__title"><ThreadBadges x={x} /><TitleLink x={x} /></p>
            <p class="fr-rows__meta">
              {[forum ? x.forum : null, x.board, t('frame.forums.replies', { n: x.replies ?? 0 })].filter(Boolean).join(' · ')}
              {x.newReplies ? <b class="fr-thread__new"> · {t('frame.forums.new', { n: x.newReplies })}</b> : null}
              {' · '}<time dateTime={new Date(x.lastActivityAt).toISOString()} title={exact(x.lastActivityAt)}>{when(x.lastActivityAt, now)}</time>
            </p>
          </div>
          <Activity x={x} />
          <FollowButton x={x} />
        </li>
        );
      })}
    </ul>
  );
}

/** Marks every thread with new replies read, in one forum or all, with Undo. @param {string | null} source */
async function markAllRead(source, /** @type {string | null} */ cat = null) {
  const list = /** @type {{ key: string, replies: number }[]} */ (await library.query('forums.unreadKeys', { source, cat }));
  if (!list.length) return;
  await library.change(store.threadsRead(list, Date.now()));
  say(t('frame.forums.markedRead', { n: list.length }), () => library.change(list.flatMap((x) => store.markRead(x.key, null))));
}

/** @param {{ rows: any[], now: number, forums: any[] }} props */
function ByForum({ rows, now, forums }) {
  /** @type {Map<string, any[]>} */ const groups = new Map();
  for (const x of rows) { const k = x.sourceKey ?? ''; if (!groups.has(k)) groups.set(k, []); groups.get(k)?.push(x); }
  const about = new Map(forums.map((s) => [s.key, s]));
  return (
    <div class="fr-ep-shows">
      {[...groups.entries()].map(([k, list]) => {
        const s = about.get(k);
        return (
          <section key={k} class="fr-ep-show" aria-labelledby={`forum-${k}`}>
            <div class="fr-ep-show__head">
              <h2 class="fr-ep-show__name" id={`forum-${k}`}>{k ? <a href={href(forumPath(k))}>{s?.name ?? list[0].forum}</a> : t('frame.articles.yours')}</h2>
              <span class="fr-muted">{[s?.platform, t('frame.forums.unreadThreads', { n: s?.unread ?? 0 })].filter(Boolean).join(' · ')}</span>
              {Boolean(s?.unread) && <button type="button" class="fr-btn" onClick={() => markAllRead(k)}><Icon name="check" />{t('frame.forums.markAll')}</button>}
            </div>
            <ThreadList rows={list} now={now} forum={false} />
          </section>
        );
      })}
    </div>
  );
}

/** Which columns the table shows, on this device. */
function ColumnsMenu() {
  const cols = /** @type {string[]} */ (pref('forums.columns'));
  const flip = (/** @type {string} */ id, /** @type {boolean} */ on) => setPref('forums.columns', on ? shownWith(cols, id, COLUMNS.map(([c]) => c)) : cols.filter((c) => c !== id));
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
            {t(`frame.forums.col.${id}`)}
          </label>
        ))}
      </fieldset>
    </details>
  );
}

function viewNow() {
  const v = pref('forums.view');
  if (VIEWS.includes(v)) return v;
  return narrow?.matches ? 'list' : 'table';
}

export function ForumsScreen() {
  useFromSaved(setFilters, { unread: false, quiet: false });
  useSourceLink('forums', (source) => setFilters({ ...START, unread: false, quiet: false, source }));
  const now = Math.floor(Date.now() / 60_000) * 60_000;
  const f = filters.value;
  const fts = f.q.trim() ? ftsQuery(parseQuery(f.q)) : '';
  const quietDays = Number(pref('forums.quietAfter')) || 0;
  const cat = useCategoryFilter();
  const params = { cat: cat.key, unread: f.unread, favorites: f.favorites, done: doneOf(f), following: f.following, mine: f.mine, solved: f.solved || null, source: f.source || null, board: f.board || null,
    fts: fts || null, sort: f.sort, asc: f.asc, limit: f.limit, keep: kept.value, now, quietBefore: f.quiet && quietDays && !fts ? now - quietDays * DAY : null };
  const got = /** @type {any[] | undefined} */ (useQuery('forums.list', params).result.value);
  const last = useRef(/** @type {any[]} */ ([]));
  if (got) last.current = got;
  const words = /** @type {any[]} */ (useQuery('muted.active', { now: Math.floor(now / 3_600_000) * 3_600_000 }).result.value ?? []);
  const mutes = useMemo(() => compileMutes(words), [words]);
  // Muted words fold a thread to one line, as in Articles (0.12).
  const rows = useMemo(() => {
    const base = got ?? last.current;
    const hits = mutedFor(mutes, base.map((x) => ({ id: x.id, section: 'Forums', title: x.title, author: x.author })));
    const anyway = shownAnyway.value;
    return hits.size ? base.map((x) => (hits.has(x.id) && !anyway.includes(x.key) ? { ...x, mutedBy: hits.get(x.id) } : x)) : base;
  }, [got, mutes, shownAnyway.value]);
  const totals = /** @type {any} */ (useQuery('forums.totals').result.value);
  const forums = /** @type {any[]} */ (useQuery('forums.forums').result.value ?? []);
  const boards = /** @type {{ board: string }[]} */ (useQuery('forums.boards', { source: f.source || null }).result.value ?? []);
  const [q, setQ] = useState(f.q);
  useEffect(() => {
    if (q === f.q) return undefined;
    const timer = setTimeout(() => setFilters({ q, limit: MORE }), 200);
    return () => clearTimeout(timer);
  }, [q]);
  const view = viewNow();
  const shownAll = rows[0]?.shown ?? 0;
  const more = Math.max(0, shownAll - rows.length);
  const narrowed = Boolean(f.q.trim() || f.favorites || f.following || f.mine || f.solved || f.source || f.board);
  // Nothing in the section yet: its empty screen says so, without "0 of 0" above it.
  const sub = totals?.items ? [
    f.unread ? t('frame.forums.subUnread', { n: shownAll }) : t('frame.forums.sub', { n: shownAll }),
    totals.following ? t('frame.forums.followingCount', { n: totals.following }) : '',
    totals.mine ? t('frame.forums.mineCount', { n: totals.mine }) : '',
  ].filter(Boolean).join(' · ') : '';
  const chip = (/** @type {'unread' | 'favorites' | 'following' | 'mine' | 'quiet'} */ id) => (
    <button type="button" class={`fr-chip ${f[id] ? 'is-on' : ''}`} aria-pressed={f[id]} onClick={() => setFilters({ [id]: !f[id], limit: MORE })}>
      {f[id] && <Icon name="check" />}{t(`frame.forums.filter.${id}`, { n: quietDays })}
    </button>
  );
  const select = (/** @type {'solved' | 'source' | 'board' | 'sort'} */ id, /** @type {string} */ label, /** @type {[string, string][]} */ options) => (
    <select class="fr-select" value={f[id]} aria-label={label}
      onChange={(e) => { const v = /** @type {HTMLSelectElement} */ (e.currentTarget).value; setFilters({ [id]: v, ...(id === 'source' ? { board: '' } : {}), ...(id === 'sort' ? { asc: false } : {}), limit: MORE }); }}>
      {options.map(([v, words]) => <option key={v} value={v}>{words}</option>)}
    </select>
  );
  const add = () => { addOpen.value = { section: 'forums' }; };
  return (
    <div class={`fr-screen fr-forums${totals?.items === 0 ? ' is-blank' : ''}`}>
      <ScreenHead title={titleWith('forums', cat.name)} sub={sub} actions={<>
        {pileFor(totals?.unread) && <button type="button" class="fr-btn" onClick={() => { pileOpen.value = 'forums'; }}>{t('frame.pileOpen')}</button>}
        {Boolean(totals?.unread) && <button type="button" class="fr-btn" onClick={() => markAllRead(f.source || null, cat.key)}>{t('frame.forums.markAll')}</button>}
        <button type="button" class="fr-btn fr-btn--primary fr-head-add" onClick={add}><Icon name="plus" />{t('frame.add.title')}</button>
      </>} />
      <CategoryChip section="forums" name={cat.name} />
      <SinceNote section="forums" rows={rows} arrived={arrived} />
      <div class="fr-toolbar" role="search">
        <label class="fr-field">
          <Icon name="search" />
          <input type="search" value={q} placeholder={t('frame.forums.search')} aria-label={t('frame.forums.search')} onInput={(e) => setQ(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        </label>
        <SearchEverything q={q} />
        <ViewMenu icon={VIEW_ICON[view]} name={t(`frame.forums.view.${view}`)}>
          <div class="fr-seg fr-art-views" role="radiogroup" aria-label={t('frame.articles.view')}>
            {VIEWS.map((v) => (
              <button key={v} type="button" role="radio" aria-checked={view === v} aria-label={t(`frame.forums.view.${v}`)} title={t(`frame.forums.view.${v}`)} onClick={() => setPref('forums.view', v)}>
                <Icon name={VIEW_ICON[v]} />
                <span class="fr-art-views__name" aria-hidden="true">{t(`frame.forums.view.${v}`)}</span>
              </button>
            ))}
          </div>
        </ViewMenu>
        {select('sort', t('frame.forums.sortBy'), SORTS.map((s) => /** @type {[string, string]} */ ([s, t(`frame.forums.sort.${s}`)])))}
        {view === 'table' && <ColumnsMenu />}
      </div>
      <Filters id="fr-forums-filters" on={changedFilters(f, START)}>
        <div class="fr-toolbar fr-chips">
          {chip('unread')}
          {chip('favorites')}
          <ShowDone f={f} set={(v) => setFilters({ ...v, limit: MORE })} />
          {chip('following')}
          {chip('mine')}
          {select('solved', t('frame.forums.col.solved'), [['', t('frame.forums.solvedAny')], ['solved', t('frame.forums.solved')], ['open', t('frame.forums.stillOpen')]])}
          {forums.length > 1 && select('source', t('frame.forums.forum'), [['', t('frame.forums.everyForum')], ...forums.map((s) => /** @type {[string, string]} */ ([s.key, s.name]))])}
          {quietDays > 0 && chip('quiet')}
          {boards.length > 1 && select('board', t('frame.forums.col.board'), [['', t('frame.forums.everyBoard')], ...boards.map((b) => /** @type {[string, string]} */ ([b.board, b.board]))])}
        </div>
      </Filters>
      {totals && totals.items === 0 && (
        <Empty title={t('frame.forums.none')} text={t('frame.forums.noneText')}>
          <span class="fr-toolbar fr-empty__actions">
            <button type="button" class="fr-btn fr-btn--primary" onClick={add}><Icon name="plus" />{t('frame.add.title')}</button>
            <button type="button" class="fr-btn" onClick={() => { addOpen.value = { section: 'forums', mode: 'starters' }; }}>{t('frame.add.starters')}</button>
          </span>
        </Empty>
      )}
      {Boolean(totals?.items) && !rows.length && (f.unread && !narrowed
        ? (
          <Empty title={t('frame.forums.caughtUp')} text={t('frame.forums.caughtUpText')}>
            <button type="button" class="fr-btn" onClick={() => setFilters({ unread: false, limit: MORE })}>{t('frame.forums.showAll')}</button>
          </Empty>
        )
        : (
          <Empty title={t('frame.articles.noMatch')}>
            <button type="button" class="fr-btn" onClick={() => { setQ(''); filters.value = START; }}>{t('frame.articles.clear')}</button>
          </Empty>
        ))}
      {Boolean(rows.length) && view === 'table' && <ThreadTable rows={rows} now={now} />}
      {Boolean(rows.length) && view === 'list' && <ThreadList rows={rows} now={now} />}
      {Boolean(rows.length) && view === 'forum' && <ByForum rows={rows} now={now} forums={forums} />}
      {Boolean(more) && <button type="button" class="fr-btn fr-more-btn" onClick={() => setFilters({ limit: f.limit + MORE })}>{t('frame.articles.more', { n: Math.min(MORE, more) })}</button>}
    </div>
  );
}
