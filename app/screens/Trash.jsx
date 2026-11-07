// The Trash (docs/screens.md, "Trash"): items, feeds, categories, tags, titles (3.0) and offline copies,
// each with Restore and Delete for good, one or several, and Empty Trash. Deleting for good
// asks first and says it can't be undone (0.1.1, 0.1.2). Offline copies are this device's
// own (0.3.10): their files stay until they're deleted for good, which says the space freed.

import { useState } from 'preact/hooks';
import { t, num } from '@core/catalog.js';
import { route } from '@core/router.js';
import { useQuery } from '@core/use-query.js';
import { when } from '@core/time.js';
import { restore, deleteForGood, emptyTrash } from '@core/actions.js';
import { library } from '@core/library.js';
import { ask } from '@core/dialog.js';
import { setting } from '@core/settings.js';
import { Icon } from '../components/Icon.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { Sidebar, MenuButton } from '../components/Drawer.jsx';
import { restoreCopies, deleteCopies, size } from '@core/offline.js';
import { titleSections } from '@core/modules.js';

const KINDS = /** @type {const} */ ([['items', 'Items', 'trash.items'], ['feeds', 'Feeds', 'trash.feeds'], ['categories', 'Categories', 'trash.categories'], ['tags', 'Tags', 'trash.tags'], ['titles', 'Titles', 'trash.titles'], ['offline', 'OfflineItems', 'offline.trash']]);
/** A title's section by name, as its module words it (Books), or as the library keeps it. */
const sectionName = (/** @type {string} */ section) => titleSections().find((s) => s.section === section)?.label() ?? section;
/** An offline copy row's copies, by number. */
const idsOf = (/** @type {any[]} */ list) => list.flatMap((r) => String(r.ids ?? '').split(',').map(Number).filter(Boolean));

export function TrashScreen() {
  const kind = KINDS.find((k) => k[0] === route.value.params.kind) ?? KINDS[0];
  const [, table, query] = kind;
  const trashDays = Number(setting('trash_empty_after_days')) || 0;
  const counts = useQuery('trash.counts');
  const q = useQuery(query);
  const rows = /** @type {any[]} */ (q.result.value ?? []);
  const c = /** @type {any} */ (counts.result.value ?? {});
  const [picked, setPicked] = useState(/** @type {Set<string>} */ (new Set()));
  const chosen = rows.filter((r) => picked.has(r.key));
  const keysOf = (/** @type {any[]} */ list) => list.map((r) => r.key);
  const offline = table === 'OfflineItems';
  const forGood = async (/** @type {any[]} */ list) => {
    if (!list.length) return;
    if (!(await ask({ title: t('trash.deleteForGood', { n: list.length }), text: offline ? t('trash.deleteCopiesConfirm', { n: list.length }) : t('trash.deleteConfirm', { n: list.length }), yes: t('trash.deleteOne'), danger: true }))) return;
    if (offline) await deleteCopies(idsOf(list)); else await deleteForGood(/** @type {any} */ (table), keysOf(list));
    setPicked(new Set());
  };
  const putBack = (/** @type {any[]} */ list) => (offline ? restoreCopies(idsOf(list), list.length) : restore(/** @type {any} */ (table), keysOf(list), rows));
  const empty = async () => {
    const total = (c.items ?? 0) + (c.feeds ?? 0) + (c.categories ?? 0) + (c.tags ?? 0) + (c.titles ?? 0) + (c.offline ?? 0);
    if (!total || !(await ask({ title: t('trash.empty'), text: t('trash.emptyConfirm', { n: total }), yes: t('trash.empty'), danger: true }))) return;
    const [items, feeds, categories, tags, titles, copies] = await Promise.all(['trash.items', 'trash.feeds', 'trash.categories', 'trash.tags', 'trash.titles', 'offline.trash'].map((name) => /** @type {Promise<any[]>} */ (library.query(name, { limit: 100000 }))));
    if (copies.length) await deleteCopies(idsOf(copies), { quiet: !!(items.length + feeds.length + categories.length + tags.length + titles.length) });
    await emptyTrash({ Items: keysOf(items), Feeds: keysOf(feeds), Categories: keysOf(categories), Tags: keysOf(tags), Titles: keysOf(titles) });
  };
  const toggle = (/** @type {string} */ key) => { const n = new Set(picked); if (n.has(key)) n.delete(key); else n.add(key); setPicked(n); };
  return (
    <>
      <Sidebar label={t('rail.trash')} title={t('rail.trash')}>
        <nav class="sy-side side__list" aria-label={t('rail.trash')}>
          {KINDS.map(([k]) => (
            <a key={k} href={`/trash/${k}`} class="body" aria-current={kind[0] === k ? 'page' : undefined}>
              <span class="sy-side__name">{t(`trash.kind.${k}`)}</span>
              <span class="sy-count caption sy-num">{c[k] ? num(c[k]) : ''}</span>
            </a>
          ))}
        </nav>
      </Sidebar>
      <main class="frame__main" aria-labelledby="screen-title">
        <div class="toolbar">
          <MenuButton />
          <h1 class="screen-title toolbar__title" id="screen-title">{t('rail.trash')} <span class="meta toolbar__count">{t(`trash.kind.${kind[0]}`)}</span></h1>
          <span class="toolbar__gap" />
          {chosen.length > 0 && <button class="sy-btn label" type="button" onClick={async () => { await putBack(chosen); setPicked(new Set()); }}><Icon name="undo" />{t('trash.restore', { n: chosen.length })}</button>}
          {chosen.length > 0 && <button class="sy-btn sy-btn--danger label" type="button" onClick={() => forGood(chosen)}><Icon name="trash" />{t('trash.deleteForGood', { n: chosen.length })}</button>}
          <button class="sy-btn sy-btn--quiet label" type="button" onClick={empty}>{t('trash.empty')}</button>
        </div>
        <div class="list">
          {q.loading.value ? null : rows.length === 0 ? (
            <EmptyState icon="trash" title={t('trash.empty.title')} text={trashDays > 0 ? t('trash.empty.textDays', { days: trashDays }) : t('trash.empty.text')} />
          ) : (
            <table class="sy-table" aria-label={t(`trash.kind.${kind[0]}`)}>
              <thead>
                <tr>
                  <th class="trash__pick"><label class="sy-check"><input type="checkbox" aria-label={t('bulk.selectAll')} checked={chosen.length === rows.length} onChange={(e) => setPicked(/** @type {HTMLInputElement} */ (e.currentTarget).checked ? new Set(keysOf(rows)) : new Set())} /><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg></span></label></th>
                  <th class="label">{t('feeds.column.name')}</th>
                  <th class="label">{t('trash.column.from')}</th>
                  <th class="label">{t('trash.column.when')}</th>
                  <th><span class="sy-visually-hidden">{t('trash.column.actions')}</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} class="sy-row" aria-selected={picked.has(r.key) ? 'true' : 'false'}>
                    <td class="trash__pick"><label class="sy-check"><input type="checkbox" aria-label={r.name} checked={picked.has(r.key)} onChange={() => toggle(r.key)} /><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg></span></label></td>
                    <td class="item-title">{r.name}</td>
                    <td class="meta">{r.feedName ?? (r.level ? t(`organize.level.${r.level}`) : r.type ? t(`feedType.${r.type}`) : r.section ? sectionName(r.section) : '')}{r.items ? ` · ${t('items.count', { n: r.items })}` : ''}{r.trashedWith ? ` · ${t('trash.withParent')}` : ''}{offline ? ` · ${size(r.bytes)}` : ''}</td>
                    <td class="meta">{when(r.trashedAt)}</td>
                    <td class="trash__actions">
                      <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => putBack([r])}>{t('trash.restoreOne')}</button>
                      <button class="sy-btn sy-btn--quiet label trash__forGood" type="button" onClick={() => forGood([r])}>{t('trash.deleteOne')}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </main>
    </>
  );
}
