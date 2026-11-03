// Items: the sidebar (quick views, types, categories, tags, Trash) and the list in the
// Table layout (docs/screens.md, Items). Counts come from the running totals; rows from
// items.view, newest first, 200 at a time.

import { t, num } from '@core/catalog.js';
import { route } from '@core/router.js';
import { useQuery } from '@core/use-query.js';
import { Icon } from '../components/Icon.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { ItemRow } from '../components/ItemRow.jsx';
import { Reader } from './Reader.jsx';
import { Sidebar as Side, MenuButton } from '../components/Drawer.jsx';
import { checkNow, markRead } from '@core/actions.js';
import { setting } from '@core/settings.js';

const VIEWS = ['unread', 'all', 'today', 'favorites', 'saved', 'halfFinished', 'uncategorized', 'offline'];

/** @param {any[]} totals @param {string} kind */
function count(totals, kind, key = '') {
  const row = totals.find((/** @type {any} */ r) => r.kind === kind && r.key === key);
  if (!row) return '';
  const n = kind === 'unread' || kind === 'type' || kind === 'feed' || kind === 'category' || kind === 'tag' ? row.unread : row.items;
  return n ? num(n) : '';
}

/** @param {{ totals: any[], view: string }} props */
function Sidebar({ totals, view }) {
  const types = totals.filter((/** @type {any} */ r) => r.kind === 'type' && r.items > 0).sort((/** @type {any} */ a, /** @type {any} */ b) => String(a.key).localeCompare(String(b.key)));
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
          <a key={r.key} href={`/items/type/${encodeURIComponent(r.key)}`} class="body" aria-current={view === `type:${r.key}` ? 'page' : undefined}>
            <span class="sy-side__name">{t(`type.${r.key}`)}</span>
            <span class="sy-count caption sy-num">{r.unread ? num(r.unread) : ''}</span>
          </a>
        ))}
      </div>
    </Side>
  );
}

export function ItemsScreen() {
  const view = VIEWS.includes(route.value.params.view ?? '') ? /** @type {string} */ (route.value.params.view) : 'unread';
  const itemKey = route.value.params.key ?? null;
  const totals = useQuery('totals.sidebar');
  const items = useQuery('items.view', { view });
  const fresh = /** @type {any[]} */ (items.result.value ?? []);
  // The open item stays in the list while it's open, even once it no longer fits the view
  // (opening marks it read, and this is Unread), so next and previous still work.
  const opened = useQuery('items.one', { key: itemKey ?? '' });
  const openRow = /** @type {any} */ (itemKey ? opened.result.value : null);
  const inList = fresh.some((r) => r.key === itemKey);
  const rows = !itemKey || inList || !openRow ? fresh : [...fresh, openRow].sort((a, b) => b.publishedAt - a.publishedAt);
  const all = /** @type {any[]} */ (totals.result.value ?? []);
  const title = t(`items.${view}`);
  const shown = setting('unread_counts') === false ? '' : count(all, view === 'unread' ? 'unread' : view);
  const listHref = `/items/${view}`;
  const at = itemKey ? rows.findIndex((r) => r.key === itemKey) : -1;
  const prevRow = rows[at - 1];
  const nextRow = at === -1 ? undefined : rows[at + 1];
  const neighbors = { prev: prevRow?.key ?? null, next: nextRow?.key ?? null };
  const unreadKeys = rows.filter((r) => r.unread).map((r) => r.key);
  return (
    <>
      <Sidebar totals={all} view={view} />
      <main class={`frame__main${itemKey ? ' frame__main--reading' : ''}`} aria-labelledby="screen-title">
        <div class="toolbar">
          <MenuButton />
          <h1 class="screen-title toolbar__title" id="screen-title">{title} <span class="meta toolbar__count sy-num">{shown}</span></h1>
          <span class="toolbar__gap" />
          {unreadKeys.length > 0 && <button class="sy-btn sy-btn--quiet label items__markAll" type="button" onClick={() => { if (confirm(t('items.markAllConfirm', { n: unreadKeys.length }))) markRead(unreadKeys, true, { quiet: false }); }}><Icon name="check" />{t('items.markAll')}</button>}
          <button class="sy-btn sy-btn--icon" type="button" aria-label={t('items.checkNow')} title={t('items.checkNow')} onClick={() => checkNow()}><Icon name="refresh" /></button>
          <a class="sy-btn sy-btn--primary label" href={`/add?back=${encodeURIComponent(listHref)}`}><Icon name="plus" />{t('items.add')}</a>
        </div>
        <div class="list">
          {items.loading.value ? null : rows.length === 0 ? (
            <EmptyState
              icon="inbox"
              title={t('items.empty.title')}
              text={t('items.empty.text')}
              note={t('items.empty.note')}
              actions={
                <>
                  <a class="sy-btn sy-btn--primary label" href="/add">{t('items.empty.addFeed')}</a>
                </>
              }
            />
          ) : (
            <table class="sy-table" aria-label={title}>
              <thead>
                <tr>
                  <th colSpan={2} class="label">{t('items.column.title')}</th>
                  <th class="label">{t('items.column.feed')}</th>
                  <th class="label items__date">{t('items.column.date')}</th>
                  <th><span class="sy-visually-hidden">{t('items.column.favorite')}</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => <ItemRow key={row.key} row={row} selected={row.key === itemKey} href={`${listHref}/${encodeURIComponent(row.key)}`} />)}
              </tbody>
            </table>
          )}
        </div>
      </main>
      {itemKey && <Reader itemKey={itemKey} listHref={listHref} neighbors={neighbors} />}
    </>
  );
}
