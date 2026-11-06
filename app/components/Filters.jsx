// The filter panel (0.5.14) and saved searches (0.5.15): every filter narrows the list;
// the set lives in the address, so it can be bookmarked and saved with a name.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { navigate } from '@core/router.js';
import { useQuery } from '@core/use-query.js';
import { library } from '@core/library.js';
import { randomKey } from '@db/keys.js';
import { between } from '@core/position.js';
import { notify } from '@core/notices.js';
import { allModules } from '@core/modules.js';
import { Icon } from './Icon.jsx';
import { CategoryPicker } from './Filing.jsx';
import { askText } from '@core/dialog.js';

export const FILTER_KEYS = ['categoryKey', 'feedKey', 'tagKey', 'type', 'unread', 'favorites', 'saved', 'notes', 'from', 'until', 'author', 'sort'];
export const SORTS = ['newest', 'oldest', 'title', 'feed', 'author', 'longest', 'shortest'];

/** The filters an address carries. @returns {Record<string, any>} */
export function filtersFrom(/** @type {URLSearchParams} */ q) {
  /** @type {Record<string, any>} */ const f = {};
  for (const k of FILTER_KEYS) {
    const v = q.get(k);
    if (v == null || v === '') continue;
    if (['unread', 'favorites', 'saved', 'notes'].includes(k)) f[k] = v === '1';
    else if (k === 'from') f[k] = Date.parse(v) || null;
    else if (k === 'until') f[k] = Date.parse(v) ? Date.parse(v) + 24 * 3600_000 : null;
    else f[k] = v;
  }
  return f;
}

/** The address for a set of filters. */
export function hrefFor(/** @type {Record<string, any>} */ f) {
  const q = new URLSearchParams();
  for (const k of FILTER_KEYS) {
    const v = f[k];
    if (v == null || v === '' || v === false) continue;
    q.set(k, v === true ? '1' : String(v));
  }
  return `/items/filter?${q}`;
}

const day = (/** @type {number | null | undefined} */ ms) => (ms ? new Date(ms).toISOString().slice(0, 10) : '');

/** @param {{ current: Record<string, any>, raw: URLSearchParams, onClose: () => void }} props */
export function FilterPanel({ current, raw, onClose }) {
  const feeds = useQuery('feeds.names');
  const tags = useQuery('tags.all');
  const searches = useQuery('searches.all');
  const [draft, setDraft] = useState(/** @type {Record<string, any>} */ ({ ...current, from: raw.get('from') ?? '', until: raw.get('until') ?? '' }));
  const set = (/** @type {string} */ k, /** @type {any} */ v) => setDraft({ ...draft, [k]: v });
  const apply = () => navigate(hrefFor(draft));
  async function saveSearch() {
    const name = await askText({ title: t('filters.save'), label: t('filters.saveName'), yes: t('filters.save') });
    if (!name) return;
    const rows = /** @type {any[]} */ (searches.result.value ?? []);
    const last = rows.map((r) => r.position).sort().at(-1) ?? '';
    const key = randomKey();
    await library.change([{ o: 'put', t: 'SavedSearches', k: key, v: { Name: name.trim(), Filters: JSON.stringify(draft), Position: between(last, ''), CreatedAt: Date.now() } }]);
    notify(t('filters.savedNotice', { name: name.trim() }), { kind: 'ok' });
    navigate(hrefFor(draft));
  }
  const types = [...new Set(allModules().flatMap((m) => m.itemTypes.map((it) => it.type)))];
  return (
    <form class="filters" onSubmit={(e) => { e.preventDefault(); apply(); }} aria-label={t('filters.title')}>
      <div class="filters__row">
        <label class="label filters__field"><span>{t('filters.category')}</span><CategoryPicker id="filter-category" value={draft.categoryKey ?? null} compact onChange={(k) => set('categoryKey', k)} /></label>
        <label class="label filters__field"><span>{t('filters.feed')}</span><span class="sy-select"><select class="body" value={draft.feedKey ?? ''} onChange={(e) => set('feedKey', /** @type {HTMLSelectElement} */ (e.currentTarget).value || null)}><option value="">{t('filters.any')}</option>{/** @type {any[]} */ (feeds.result.value ?? []).filter((f) => !f.trashedAt).map((f) => <option key={f.key} value={f.key}>{f.name}</option>)}</select><Icon name="down" /></span></label>
        <label class="label filters__field"><span>{t('filters.tag')}</span><span class="sy-select"><select class="body" value={draft.tagKey ?? ''} onChange={(e) => set('tagKey', /** @type {HTMLSelectElement} */ (e.currentTarget).value || null)}><option value="">{t('filters.any')}</option>{/** @type {any[]} */ (tags.result.value ?? []).map((g) => <option key={g.key} value={g.key}>{g.name}</option>)}</select><Icon name="down" /></span></label>
        <label class="label filters__field"><span>{t('filters.type')}</span><span class="sy-select"><select class="body" value={draft.type ?? ''} onChange={(e) => set('type', /** @type {HTMLSelectElement} */ (e.currentTarget).value || null)}><option value="">{t('filters.any')}</option>{types.map((ty) => <option key={ty} value={ty}>{t(`type.${ty}`)}</option>)}</select><Icon name="down" /></span></label>
      </div>
      <div class="filters__row">
        {/** @type {const} */ (['unread', 'favorites', 'saved', 'notes']).map((k) => (
          <label key={k} class="sy-check body"><input type="checkbox" checked={!!draft[k]} onChange={(e) => set(k, /** @type {HTMLInputElement} */ (e.currentTarget).checked)} /><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg></span>{t(`filters.${k}`)}</label>
        ))}
        <label class="label filters__field"><span>{t('filters.from')}</span><input class="sy-input body" type="date" value={typeof draft.from === 'number' ? day(draft.from) : draft.from ?? ''} onChange={(e) => set('from', /** @type {HTMLInputElement} */ (e.currentTarget).value)} /></label>
        <label class="label filters__field"><span>{t('filters.until')}</span><input class="sy-input body" type="date" value={typeof draft.until === 'number' ? day(draft.until) : draft.until ?? ''} onChange={(e) => set('until', /** @type {HTMLInputElement} */ (e.currentTarget).value)} /></label>
        <label class="label filters__field"><span>{t('filters.author')}</span><input class="sy-input body" type="text" value={draft.author ?? ''} onInput={(e) => set('author', /** @type {HTMLInputElement} */ (e.currentTarget).value)} /></label>
        <label class="label filters__field"><span>{t('filters.sort')}</span><span class="sy-select"><select class="body" value={draft.sort ?? 'newest'} onChange={(e) => set('sort', /** @type {HTMLSelectElement} */ (e.currentTarget).value)}>{SORTS.map((o) => <option key={o} value={o}>{t(`filters.sort.${o}`)}</option>)}</select><Icon name="down" /></span></label>
      </div>
      <div class="filters__row">
        <button class="sy-btn sy-btn--primary label" type="submit"><Icon name="filter" />{t('filters.apply')}</button>
        <button class="sy-btn label" type="button" onClick={saveSearch}><Icon name="bookmark" />{t('filters.save')}</button>
        <a class="sy-btn sy-btn--quiet label" href="/items/unread">{t('filters.clear')}</a>
        <span class="toolbar__gap" />
        <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('notice.close')} onClick={onClose}><Icon name="close" /></button>
      </div>
    </form>
  );
}

/** The saved searches in the sidebar, with delete. */
export function SavedSearches({ current = /** @type {string | null} */ (null) }) {
  const q = useQuery('searches.all');
  const rows = /** @type {any[]} */ (q.result.value ?? []);
  if (!rows.length) return null;
  return (
    <>
      <div class="sy-side__group caption">{t('filters.savedSearches')}</div>
      {rows.map((r) => (
        <a key={r.key} href={`/items/filter?saved=${encodeURIComponent(r.key)}`} class="body side__search" aria-current={current === r.key ? 'page' : undefined}>
          <span class="sy-side__name">{r.name}</span>
          <button class="sy-btn sy-btn--quiet sy-btn--icon side__searchDelete" type="button" aria-label={t('organize.delete')} onClick={async (e) => { e.preventDefault(); e.stopPropagation(); await library.change([{ o: 'del', t: 'SavedSearches', k: r.key }]); notify(t('filters.deleted', { name: r.name })); }}><Icon name="close" /></button>
        </a>
      ))}
    </>
  );
}
