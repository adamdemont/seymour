// Items: the sidebar (quick views, types, categories, tags, Trash) and the list in the
// Table layout (docs/screens.md, Items). Counts come from the running totals; rows from
// items.view, newest first, 200 at a time.

import { Fragment } from 'preact';
import { useState, useEffect, useRef } from 'preact/hooks';
import { t, num } from '@core/catalog.js';
import { route } from '@core/router.js';
import { useQuery } from '@core/use-query.js';
import { Icon } from '../components/Icon.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { ItemRow } from '../components/ItemRow.jsx';
import { Reader } from './Reader.jsx';
import { Sidebar as Side, MenuButton } from '../components/Drawer.jsx';
import { checkNow, markRead, trashItems, favorite } from '@core/actions.js';
const favoriteRow = (/** @type {any} */ r) => favorite(r.key, !r.favorite);
import { toMatch } from '@core/search.js';
import { navigate } from '@core/router.js';
import { fileItems } from '@core/taxonomy.js';
import { CategoryPicker } from '../components/Filing.jsx';
import { setHandlers } from '@core/shortcuts.js';
import { ItemCard } from '../components/ItemCard.jsx';
import { OwnLayout } from '../components/OwnLayout.jsx';
import { collapseDuplicates, sortRows, openFirst } from '@core/duplicates.js';
import { toCsv, toJson, download } from '@core/export-view.js';
import { exact } from '@core/time.js';
import { setSetting } from '@core/settings.js';
import { load } from '@core/player.js';
import { ResumeMarker } from '../components/Player.jsx';
import { keepOffline } from '@core/offline.js';
import { listShowing } from '@core/shown.js';
import { itemType, itemTypeOff } from '@core/modules.js';

const LAYOUTS = ['table', 'list', 'cards', 'magazine'];
import { ask } from '@core/dialog.js';
import { FilterPanel, SavedSearches, filtersFrom, hrefFor } from '../components/Filters.jsx';
import { setting } from '@core/settings.js';
import { tree, colorOf } from '@core/taxonomy.js';

const PAGE = 200;
// A list opens with this many, more than a screenful, then widens to a page (0.7.10: a
// list opens in under 10 ms at 100,000 items; 50 rows take 0.3 to 3 ms here, 200 take 4
// to 7, and a Pixel 3a is about five times slower).
const FIRST = 50;
const VIEWS = ['unread', 'all', 'today', 'favorites', 'saved', 'halfFinished', 'uncategorized', 'offline'];

/** @param {any[]} totals @param {string} kind */
function count(totals, kind, key = '') {
  const row = totals.find((/** @type {any} */ r) => r.kind === kind && r.key === key);
  if (!row) return '';
  const n = kind === 'unread' || kind === 'type' || kind === 'feed' || kind === 'category' || kind === 'tag' ? row.unread : row.items;
  return n ? num(n) : '';
}

/** Types whose part-played items the sidebar lists under them (0.7.28). */
const PLAYED_TYPES = new Set(['Episode', 'Video']);

/**
 * A type's half-finished items, under its sidebar entry (0.7.28): open at first, closed
 * by its button; selecting one opens it and plays from where it stopped.
 * @param {{ type: string }} props
 */
function HalfFinished({ type }) {
  const q = useQuery('items.halfFinished', { type, limit: 5 });
  const rows = /** @type {any[]} */ (q.result.value ?? []);
  const [open, setOpen] = useState(true);
  if (!rows.length) return null;
  const id = `half-${type}`;
  return (
    <>
      <button class="caption side__toggle" type="button" aria-expanded={open ? 'true' : 'false'} aria-controls={id} onClick={() => setOpen(!open)}>
        <Icon name={open ? 'down' : 'next'} />{t('items.halfFinishedOf', { n: rows.length })}
      </button>
      {open && (
        <ul class="side__sub" id={id} aria-label={t('items.halfFinishedIn', { type: t(`type.${type}`) })}>
          {rows.map((r) => (
            <li key={r.key}>
              <a class="caption side__subItem" href={`/items/type/${encodeURIComponent(type)}/${encodeURIComponent(r.key)}`} onClick={() => { load(r.key, { play: true, from: 'resume' }); }}>
                <span class="side__subName">{r.name}</span>
                <ResumeMarker position={r.position} duration={r.duration} />
              </a>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** @param {{ node: any, depth: number, view: string, colors: Map<string, string | null>, threads: boolean }} props */
function CategoryLink({ node, depth, view, colors, threads }) {
  const color = colors.get(node.key);
  return (
    <>
      <a href={`/items/category/${encodeURIComponent(node.key)}`} class="body side__cat" style={`--depth:${depth}`} aria-current={view === `category:${node.key}` ? 'page' : undefined}>
        {threads && <span class="sy-thread side__thread" style={color ? `--uc:${color}` : undefined} />}
        <span class="sy-side__name">{node.name}</span>
        <span class="sy-count caption sy-num">{node.unread ? num(node.unread) : ''}</span>
      </a>
      {node.children.map((/** @type {any} */ c) => <CategoryLink key={c.key} node={c} depth={depth + 1} view={view} colors={colors} threads={threads} />)}
    </>
  );
}

/** @param {{ totals: any[], view: string, categories: any[], tags: any[], colors: Map<string, string | null>, savedKey?: string | null }} props */
function Sidebar({ totals, view, categories, tags, colors, savedKey = null }) {
  // A switched-off module's types leave the sidebar; their items stay in the quick views (0.13.1).
  const types = totals.filter((/** @type {any} */ r) => r.kind === 'type' && r.items > 0 && !itemTypeOff(String(r.key))).sort((/** @type {any} */ a, /** @type {any} */ b) => String(a.key).localeCompare(String(b.key)));
  const threads = setting('color_threads') !== false;
  const roots = tree(categories);
  return (
    <Side label={t('items.title')} title={t('items.title')} foot={
      <a href="/trash" class="body side__trash">
        <Icon name="trash" />
        <span class="sy-side__name">{t('rail.trash')}</span>
        <span class="sy-count caption sy-num">{count(totals, 'trash')}</span>
      </a>
    }>
      <div class="sy-side side__list">
        {VIEWS.map((v) => (
          <a key={v} href={`/items/${v}`} class="body" aria-current={view === v ? 'page' : undefined}>
            <span class="sy-side__name">{t(`items.${v}`)}</span>
            <span class="sy-count caption sy-num">{count(totals, v === 'unread' ? 'unread' : v)}</span>
          </a>
        ))}
        {types.length > 0 && <div class="sy-side__group caption">{t('items.types')}</div>}
        {types.map((r) => (
          <Fragment key={r.key}>
            <a href={`/items/type/${encodeURIComponent(r.key)}`} class="body" aria-current={view === `type:${r.key}` ? 'page' : undefined}>
              <span class="sy-side__name">{t(`type.${r.key}`)}</span>
              <span class="sy-count caption sy-num">{r.unread ? num(r.unread) : ''}</span>
            </a>
            {PLAYED_TYPES.has(r.key) && <HalfFinished type={r.key} />}
          </Fragment>
        ))}
        <div class="sy-side__group caption side__groupRow"><span>{t('items.categories')}</span><a href="/organize/categories" class="caption side__organize">{t('items.organize')}</a></div>
        {roots.map((node) => <CategoryLink key={node.key} node={node} depth={0} view={view} colors={colors} threads={threads} />)}
        <SavedSearches current={view === 'filter' ? savedKey : null} />
        {tags.length > 0 && <div class="sy-side__group caption">{t('items.tags')}</div>}
        {tags.map((g) => (
          <a key={g.key} href={`/items/tag/${encodeURIComponent(g.key)}`} class="body" aria-current={view === `tag:${g.key}` ? 'page' : undefined}>
            <span class="sy-dot side__dot" style={g.color ? `--uc:${g.color}` : undefined} />
            <span class="sy-side__name">{g.name}</span>
            <span class="sy-count caption sy-num">{g.unread ? num(g.unread) : ''}</span>
          </a>
        ))}
      </div>
    </Side>
  );
}

/** Which list the address names: a quick view, a category, a tag, a type, a search or a filter set. */
function whichView(/** @type {Record<string, string>} */ p, /** @type {URLSearchParams} */ query, /** @type {any[]} */ searches = []) {
  if (p.view === 'filter') {
    const savedKey = query.get('saved');
    const saved = savedKey ? searches.find((r) => r.key === savedKey) : null;
    let filters = filtersFrom(query);
    if (saved) { try { const f = JSON.parse(saved.filters); filters = filtersFrom(new URLSearchParams(Object.entries(f).filter(([, v]) => v != null && v !== '' && v !== false).map(([k, v]) => [k, v === true ? '1' : String(v)]))); } catch { /* keep the address's */ } }
    return { view: 'filter', query: 'items.filtered', params: filters, href: savedKey ? `/items/filter?saved=${encodeURIComponent(savedKey)}` : hrefFor(filters), q: '', savedKey, savedName: saved?.name ?? null };
  }
  const q = query.get('q')?.trim();
  if (p.view === 'search' && q) {
    const match = toMatch(q, { titlesOnly: query.get('in') === 'titles' });
    return { view: 'search', query: 'items.search', params: { match: match ?? '"\u2060"' }, href: `/items/search?q=${encodeURIComponent(q)}`, q };
  }
  if (p.ckey) return { view: `category:${p.ckey}`, query: 'items.category', params: { categoryKey: p.ckey }, href: `/items/category/${encodeURIComponent(p.ckey)}`, q: '' };
  if (p.tkey) return { view: `tag:${p.tkey}`, query: 'items.tag', params: { tagKey: p.tkey }, href: `/items/tag/${encodeURIComponent(p.tkey)}`, q: '' };
  if (p.type) return { view: `type:${p.type}`, query: 'items.type', params: { type: p.type }, href: `/items/type/${encodeURIComponent(p.type)}`, q: '' };
  const view = VIEWS.includes(p.view ?? '') ? p.view : 'unread';
  if (view === 'offline') return { view, query: 'items.offline', params: {}, href: '/items/offline', q: '' };
  return { view, query: 'items.view', params: { view }, href: `/items/${view}`, q: '' };
}

export function ItemsScreen() {
  const searches = useQuery('searches.all');
  const which = whichView(route.value.params, route.value.query, /** @type {any[]} */ (searches.result.value ?? []));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const view = which.view;
  const itemKey = route.value.params.key ?? null;
  const totals = useQuery('totals.sidebar');
  const categories = useQuery('categories.all');
  const tags = useQuery('tags.all');
  // Loading more (0.7.9): a list opens with its first 50, widens to 200 as soon as they
  // show, and Load more widens it by 200. While a wider query runs, the rows already
  // showing stay, so nothing blinks.
  const [pages, setPages] = useState(1);
  useEffect(() => { setPages(1); }, [view, which.q]);
  const listKey = JSON.stringify([which.query, which.params]);
  const [widened, setWidened] = useState('');
  const items = useQuery(which.query, { ...which.params, limit: widened === listKey ? pages * PAGE : FIRST });
  const got = /** @type {any[] | undefined} */ (items.result.value);
  const showing = useRef({ key: '', rows: /** @type {any[]} */ ([]) });
  if (got) showing.current = { key: listKey, rows: got };
  useEffect(() => { if (got && got.length >= FIRST && widened !== listKey) setWidened(listKey); }, [got, listKey, widened]);
  const cats = /** @type {any[]} */ (categories.result.value ?? []);
  const colors = new Map(cats.map((c) => [c.key, colorOf(c.key, cats)]));
  const loaded = got ?? (showing.current.key === listKey ? showing.current.rows : []);
  // Duplicates fold into one (0.7.12); a column sort reorders what's loaded (0.7.18).
  const [sortBy, setSortBy] = useState(/** @type {{ column: string, asc: boolean } | null} */ (null));
  const folded = setting('collapse_duplicates') !== false ? collapseDuplicates(loaded) : loaded;
  // A type's list can show what's still open first (alerts and incidents that haven't ended).
  const openFirstKey = view.startsWith('type:') ? itemType(view.slice(5))?.openFirstSetting : undefined;
  const ordered = openFirstKey && setting(openFirstKey) !== false ? openFirst(folded, Date.now()) : folded;
  const fresh = sortBy ? sortRows(folded, sortBy.column, sortBy.asc) : ordered;
  const columns = /** @type {{ feed?: boolean, date?: boolean, length?: boolean }} */ (setting('columns') ?? {});
  const showCol = (/** @type {'feed' | 'date' | 'length'} */ c) => columns[c] !== false && (c !== 'length' || columns.length === true);
  const sortHeader = (/** @type {string} */ column, /** @type {string} */ label, cls = '', span = 1) => (
    <th colSpan={span} class={`label items__sortable ${cls}`} aria-sort={sortBy?.column === column ? (sortBy.asc ? 'ascending' : 'descending') : 'none'}>
      <button type="button" class="items__sortBtn" onClick={() => setSortBy(sortBy?.column === column ? (sortBy.asc ? null : { column, asc: true }) : { column, asc: false })}>{label}{sortBy?.column === column && <Icon name={sortBy.asc ? 'up' : 'down'} />}</button>
    </th>
  );
  // The open item stays in the list while it's open, even once it no longer fits the view
  // (opening marks it read, and this is Unread), so next and previous still work.
  const opened = useQuery('items.one', { key: itemKey ?? '' });
  const openRow = /** @type {any} */ (itemKey ? opened.result.value : null);
  const inList = fresh.some((r) => r.key === itemKey);
  const rows = !itemKey || inList || !openRow ? fresh : [...fresh, openRow].sort((a, b) => b.publishedAt - a.publishedAt);
  const all = /** @type {any[]} */ (totals.result.value ?? []);
  const [kind, key] = view.includes(':') ? view.split(':') : ['view', view];
  const title = kind === 'category' ? (cats.find((c) => c.key === key)?.name ?? '') : kind === 'tag' ? (/** @type {any[]} */ (tags.result.value ?? []).find((g) => g.key === key)?.name ?? '') : kind === 'type' ? t(`type.${key}`) : view === 'search' ? t('search.title', { q: which.q }) : view === 'filter' ? (which.savedName ?? t('filters.title')) : t(`items.${view}`);
  const shown = setting('unread_counts') === false ? '' : view === 'search' || view === 'filter' ? num(rows.length) : kind === 'view' ? count(all, view === 'unread' ? 'unread' : view) : count(all, kind, key);
  // Selecting rows for bulk actions (0.7.9): the checkbox column appears once one is ticked.
  const [picked, setPicked] = useState(/** @type {Set<string>} */ (new Set()));
  useEffect(() => { setPicked(new Set()); }, [view]);
  const chosen = rows.filter((r) => picked.has(r.key));
  const toggle = (/** @type {string} */ k) => { const n = new Set(picked); if (n.has(k)) n.delete(k); else n.add(k); setPicked(n); };
  const [searchText, setSearchText] = useState(which.q);
  useEffect(() => { setSearchText(which.q); }, [which.q]);
  const listHref = which.href;
  // The layout (0.7.1), per type when a type's page is showing (0.7.2).
  const typeShown = kind === 'type' ? key : null;
  const byType = /** @type {Record<string, string>} */ (setting('layout_by_type') ?? {});
  // A type of pictures adds the gallery (2.3.1), a type with a layout of its own adds that
  // (2.1.1: Social's timeline), and its own setting picks its layout until you do.
  const shownPlug = typeShown ? itemType(typeShown) : null;
  const ownLayout = shownPlug?.ownLayout ?? null;
  const layouts = [...LAYOUTS, ...(shownPlug?.gallery ? ['gallery'] : []), ...(ownLayout ? [ownLayout.id] : [])];
  const typeLayout = shownPlug?.layoutSetting ? String(setting(shownPlug.layoutSetting) ?? '') : shownPlug?.layout;
  const chosenLayout = (typeShown && byType[typeShown]) || typeLayout || String(setting('layout') ?? 'table');
  const layout = layouts.includes(chosenLayout) ? chosenLayout : 'table';
  const gallerySize = shownPlug?.gallerySizeSetting ? String(setting(shownPlug.gallerySizeSetting) ?? 'medium') : 'medium';
  const pickLayout = (/** @type {string} */ l) => (typeShown ? setSetting('layout_by_type', { ...byType, [typeShown]: l }) : setSetting('layout', l));
  // The list's shortcuts: j/k walk the list when nothing is open, o opens, r checks (core/shortcuts.js).
  const [cursor, setCursorState] = useState(/** @type {string | null} */ (null));
  // Keys can come faster than a render, so the handlers read everything from refs and
  // are registered once, with no gap between renders.
  const live = useRef({ rows, listHref, itemKey, cursor: /** @type {string | null} */ (null) });
  live.current.rows = rows; live.current.listHref = listHref; live.current.itemKey = itemKey;
  const setCursor = (/** @type {string | null} */ k) => { live.current.cursor = k; setCursorState(k); };
  useEffect(() => setHandlers({
    next: () => { const { rows: rs, cursor: c, itemKey: open } = live.current; if (open) return; const i = rs.findIndex((r) => r.key === c); setCursor(rs[Math.min(i + 1, rs.length - 1)]?.key ?? null); },
    previous: () => { const { rows: rs, cursor: c, itemKey: open } = live.current; if (open) return; const i = rs.findIndex((r) => r.key === c); setCursor(rs[Math.max(i - 1, 0)]?.key ?? null); },
    open: () => { const { cursor: c, listHref: href, itemKey: open } = live.current; if (!open && c) navigate(`${href}/${encodeURIComponent(c)}`); },
    star: () => { const { rows: rs, cursor: c, itemKey: open } = live.current; const r = !open && rs.find((x) => x.key === c); if (r) favoriteRow(r); },
    toggleRead: () => { const { rows: rs, cursor: c, itemKey: open } = live.current; const r = !open && rs.find((x) => x.key === c); if (r) markRead([r.key], !!r.unread); },
    delete: () => { const { cursor: c, itemKey: open } = live.current; if (!open && c) trashItems([c]); },
    checkNow: () => { checkNow(); },
  }), []);
  const at = itemKey ? rows.findIndex((r) => r.key === itemKey) : -1;
  const prevRow = rows[at - 1];
  const nextRow = at === -1 ? undefined : rows[at + 1];
  const neighbors = { prev: prevRow?.key ?? null, next: nextRow?.key ?? null };
  const unreadKeys = rows.filter((r) => r.unread).map((r) => r.key);
  // The list on screen, for the players' next and previous and the types that show more
  // in lists (DeArrow's titles for videos, core/shown.js).
  const shownKeys = rows.map((r) => r.key).join(' ');
  useEffect(() => { listShowing(listHref, rows); }, [listHref, shownKeys]);
  return (
    <>
      <Sidebar totals={all} view={view} categories={cats} tags={/** @type {any[]} */ (tags.result.value ?? [])} colors={colors} savedKey={which.savedKey ?? null} />
      <main class={`frame__main${itemKey ? ' frame__main--reading' : ''}`} aria-labelledby="screen-title">
        <div class="toolbar">
          <MenuButton />
          <h1 class="screen-title toolbar__title" id="screen-title">{title} <span class="meta toolbar__count sy-num">{shown}</span></h1>
          <span class="toolbar__gap" />
          <form class="sy-search items__search" role="search" onSubmit={(e) => { e.preventDefault(); const q = searchText.trim(); if (q) navigate(`/items/search?q=${encodeURIComponent(q)}`); }}>
            <Icon name="search" />
            <input type="search" class="body" value={searchText} placeholder={t('search.placeholder')} aria-label={t('search.label')} onInput={(e) => setSearchText(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
            {view === 'search' && <a class="sy-btn sy-btn--quiet sy-btn--icon" href="/items/unread" aria-label={t('search.clear')}><Icon name="close" /></a>}
          </form>
          <span class="sy-select toolbar__layout"><select class="body" aria-label={t('layout.label')} title={typeShown ? t('layout.forType', { type: t(`type.${typeShown}`) }) : t('layout.label')} value={layout} onChange={(e) => pickLayout(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>{layouts.map((l) => <option key={l} value={l}>{t(`layout.${l}`)}</option>)}</select><Icon name="down" /></span>
          {rows.length > 0 && <details class="columns toolbar__export"><summary class="sy-btn sy-btn--quiet sy-btn--icon" aria-label={t('items.export')} title={t('items.export')}><Icon name="share" /></summary>
            <div class="sy-menu columns__menu">
              {/** @type {const} */ (['csv', 'json']).map((fmt) => <button key={fmt} class="sy-menu__item body" type="button" onClick={() => {
                const cols = [{ key: 'name', label: t('items.column.title') }, ...(showCol('feed') ? [{ key: 'feedName', label: t('items.column.feed') }] : []), ...(showCol('date') ? [{ key: 'published', label: t('items.column.date') }] : []), ...(showCol('length') ? [{ key: 'words', label: t('items.column.length') }] : []), { key: 'url', label: t('feeds.address') }];
                const data = rows.map((r) => ({ ...r, published: exact(r.publishedAt), url: r.url ?? '' }));
                download(`seymour-${view.replace(/\W+/g, '-')}.${fmt}`, fmt === 'csv' ? toCsv(cols, data) : toJson(cols, data), fmt === 'csv' ? 'text/csv' : 'application/json');
              }}><span class="sy-menu__label">{t(`items.export.${fmt}`)}</span></button>)}
            </div>
          </details>}
          <button class="sy-btn sy-btn--quiet label" type="button" aria-pressed={filtersOpen || view === 'filter' ? 'true' : 'false'} aria-expanded={filtersOpen ? 'true' : 'false'} onClick={() => setFiltersOpen(!filtersOpen)}><Icon name="filter" />{t('filters.title')}</button>
          {unreadKeys.length > 0 && <button class="sy-btn sy-btn--quiet label items__markAll" type="button" onClick={async () => { if (await ask({ title: t('items.markAll'), text: t('items.markAllConfirm', { n: unreadKeys.length }), yes: t('items.markAll') })) markRead(unreadKeys, true, { quiet: false }); }}><Icon name="check" />{t('items.markAll')}</button>}
          <button class="sy-btn sy-btn--icon" type="button" aria-label={t('items.checkNow')} title={t('items.checkNow')} onClick={() => checkNow()}><Icon name="refresh" /></button>
          <a class="sy-btn sy-btn--primary label" href={`/add?back=${encodeURIComponent(listHref)}`}><Icon name="plus" />{t('items.add')}</a>
        </div>
        {filtersOpen && <FilterPanel current={view === 'filter' ? which.params : {}} raw={route.value.query} onClose={() => setFiltersOpen(false)} />}
        {chosen.length > 0 && (
          <div class="bulk" role="toolbar" aria-label={t('bulk.label')}>
            <span class="label">{t('bulk.selected', { n: chosen.length })}</span>
            <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => setPicked(new Set(rows.map((r) => r.key)))}>{t('bulk.selectAll')}</button>
            <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => setPicked(new Set())}>{t('bulk.clear')}</button>
            <span class="toolbar__gap" />
            <button class="sy-btn label" type="button" onClick={() => { markRead(chosen.map((r) => r.key), true, { quiet: false }); setPicked(new Set()); }}><Icon name="check" />{t('reader.markRead')}</button>
            <button class="sy-btn label" type="button" onClick={() => { markRead(chosen.map((r) => r.key), false, { quiet: false }); setPicked(new Set()); }}>{t('reader.markUnread')}</button>
            <button class="sy-btn label" type="button" onClick={() => { keepOffline(chosen.map((r) => r.key)); setPicked(new Set()); }}><Icon name="offline" />{t('offline.keep')}</button>
            <CategoryPicker id="bulk-filing" value={null} compact onChange={(k) => { const name = k ? (cats.find((c) => c.key === k)?.name ?? '') : t('filing.none.Category'); fileItems(chosen.map((r) => r.key), k, name, chosen.map((r) => ({ key: r.key, categoryKey: r.categoryKey ?? null }))); setPicked(new Set()); }} />
            <button class="sy-btn sy-btn--danger label" type="button" onClick={() => { trashItems(chosen.map((r) => r.key)); setPicked(new Set()); }}><Icon name="trash" />{t('reader.delete')}</button>
          </div>
        )}
        <div class="list">
          {items.loading.value ? null : rows.length === 0 ? (view === 'offline' ? (
            <EmptyState icon="offline" title={t('offline.empty.title')} text={t('offline.empty.text')} actions={<a class="sy-btn label" href="/settings/storage">{t('offline.empty.storage')}</a>} />
          ) : (
            <EmptyState
              icon="inbox"
              title={t('items.empty.title')}
              text={t('items.empty.text')}
              note={t('items.empty.note')}
              actions={
                <>
                  <a class="sy-btn sy-btn--primary label" href="/add">{t('items.empty.addFeed')}</a>
                  <a class="sy-btn label" href="/add?what=item">{t('items.empty.addItem')}</a>
                  <a class="sy-btn label" href="/add?what=import">{t('items.empty.import')}</a>
                </>
              }
            />
          )) : layout === (ownLayout?.id ?? '') && ownLayout ? (
            <OwnLayout plug={ownLayout} rows={rows} selected={itemKey ?? cursor} label={title} hrefOf={(row) => (view === 'search' || view === 'filter' ? `/items/all/${encodeURIComponent(row.key)}` : `${listHref}/${encodeURIComponent(row.key)}`)} />
          ) : layout === 'cards' || layout === 'magazine' || layout === 'gallery' ? (
            <div class={`cards${layout === 'magazine' ? ' cards--magazine' : ''}${layout === 'gallery' ? ` cards--gallery cards--${gallerySize}` : ''}`} aria-label={title}>
              {rows.map((row) => <ItemCard key={row.key} row={row} selected={row.key === itemKey || row.key === cursor} magazine={layout === 'magazine'} gallery={layout === 'gallery'} href={view === 'search' || view === 'filter' ? `/items/all/${encodeURIComponent(row.key)}` : `${listHref}/${encodeURIComponent(row.key)}`} color={row.categoryKey ? colors.get(row.categoryKey) ?? null : null} />)}
            </div>
          ) : (
            <table class={`sy-table${layout === 'list' ? ' sy-table--list' : ''}`} aria-label={title}>
              <thead>
                <tr>
                  <th class="items__pick"><label class="sy-check"><input type="checkbox" aria-label={t('bulk.selectAll')} checked={picked.size > 0 && chosen.length === rows.length} onChange={(e) => setPicked(/** @type {HTMLInputElement} */ (e.currentTarget).checked ? new Set(rows.map((r) => r.key)) : new Set())} /><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg></span></label></th>
                  {sortHeader('title', t('items.column.title'), '', 2)}
                  {showCol('feed') && sortHeader('feed', t('items.column.feed'))}
                  {showCol('date') && sortHeader('date', t('items.column.date'), 'items__date')}
                  {showCol('length') && sortHeader('length', t('items.column.length'), 'items__date')}
                  <th class="items__columns">
                    <details class="columns">
                      <summary class="sy-btn sy-btn--quiet sy-btn--icon" aria-label={t('items.columns')} title={t('items.columns')}><Icon name="more" /></summary>
                      <div class="sy-menu columns__menu">
                        {/** @type {const} */ (['feed', 'date', 'length']).map((c) => <label key={c} class="sy-check body sy-menu__item"><input type="checkbox" checked={showCol(c)} onChange={(e) => setSetting('columns', { ...columns, [c]: /** @type {HTMLInputElement} */ (e.currentTarget).checked })} /><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg></span>{t(`items.column.${c}`)}</label>)}
                      </div>
                    </details>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => <ItemRow key={row.key} row={row} selected={row.key === itemKey || row.key === cursor} href={view === 'search' || view === 'filter' ? `/items/all/${encodeURIComponent(row.key)}` : `${listHref}/${encodeURIComponent(row.key)}`} color={row.categoryKey ? colors.get(row.categoryKey) ?? null : null} picked={picked.has(row.key)} onPick={() => toggle(row.key)} picking={picked.size > 0} columns={{ feed: showCol('feed'), date: showCol('date'), length: showCol('length') }} />)}
              </tbody>
            </table>
          )}
          {pages * PAGE <= rows.length && <div class="list__more"><button class="sy-btn label" type="button" onClick={() => setPages(pages + 1)}>{t('items.loadMore')}</button></div>}
        </div>
      </main>
      {itemKey && <Reader itemKey={itemKey} listHref={listHref} neighbors={neighbors} />}
    </>
  );
}
