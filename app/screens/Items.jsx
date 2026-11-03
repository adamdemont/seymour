// Items: the sidebar (quick views, types, categories, tags, Trash) and the list in the
// Table layout (docs/screens.md, Items). Counts come from the running totals; rows from
// items.view, newest first, 200 at a time.

import { t, num } from '@core/catalog.js';
import { route } from '@core/router.js';
import { useQuery } from '@core/use-query.js';
import { Icon } from '../components/Icon.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { ItemRow } from '../components/ItemRow.jsx';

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
    <aside class="frame__side" aria-label={t('items.title')}>
      <div class="section-title side__title">{t('items.title')}</div>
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
      <a href="/trash" class="body side__trash">
        <Icon name="trash" />
        <span class="sy-side__name">{t('rail.trash')}</span>
        <span class="sy-count caption sy-num">{count(totals, 'trash')}</span>
      </a>
    </aside>
  );
}

export function ItemsScreen() {
  const view = route.value.params.view ?? 'unread';
  const totals = useQuery('totals.sidebar');
  const items = useQuery('items.view', { view: VIEWS.includes(view) ? view : 'unread' });
  const rows = /** @type {any[]} */ (items.result.value ?? []);
  const all = /** @type {any[]} */ (totals.result.value ?? []);
  const title = VIEWS.includes(view) ? t(`items.${view}`) : t('items.unread');
  const shown = count(all, view === 'unread' ? 'unread' : view);
  return (
    <>
      <Sidebar totals={all} view={view} />
      <main class="frame__main" aria-labelledby="screen-title">
        <div class="toolbar">
          <h1 class="screen-title toolbar__title" id="screen-title">{title} <span class="meta toolbar__count sy-num">{shown}</span></h1>
          <span class="toolbar__gap" />
          <button class="sy-btn sy-btn--icon" type="button" aria-label={t('items.checkNow')} title={t('items.checkNow')}><Icon name="refresh" /></button>
          <a class="sy-btn sy-btn--primary label" href="/add"><Icon name="plus" />{t('items.add')}</a>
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
                  <a class="sy-btn label" href="/add?what=item">{t('items.empty.addItem')}</a>
                  <a class="sy-btn label" href="/add?what=import">{t('items.empty.import')}</a>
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
                {rows.map((row) => <ItemRow key={row.key} row={row} />)}
              </tbody>
            </table>
          )}
        </div>
      </main>
    </>
  );
}
