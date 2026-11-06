// Split (0.5.5): moves chosen items and feeds out of a category into a new one under
// it, with quick picks by feed, date range and title text; the count updates as you
// choose, and Undo puts everything back.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library } from '@core/library.js';
import { useQuery } from '@core/use-query.js';
import { addCategory } from '@core/taxonomy.js';
import { notify } from '@core/notices.js';
import { Icon } from './Icon.jsx';

/** @param {{ category: any, rows: any[], onDone: () => void }} props */
export function SplitPanel({ category, rows, onDone }) {
  const feeds = useQuery('feeds.names');
  const [name, setName] = useState('');
  const [feedKey, setFeedKey] = useState('');
  const [from, setFrom] = useState('');
  const [until, setUntil] = useState('');
  const [text, setText] = useState('');
  const [hits, setHits] = useState(/** @type {any[]} */ ([]));
  const inCategory = /** @type {any[]} */ (feeds.result.value ?? []).filter((f) => f.categoryKey === category.key && !f.trashedAt);
  useEffect(() => {
    let alive = true;
    (async () => {
      const items = await library.query('items.filtered', { categoryKey: category.key, feedKey: feedKey || null, from: from ? Date.parse(from) : null, until: until ? Date.parse(until) + 86400000 : null, limit: 100000 });
      const q = text.trim().toLowerCase();
      if (alive) setHits(q ? items.filter((/** @type {any} */ i) => String(i.name).toLowerCase().includes(q)) : items);
    })();
    return () => { alive = false; };
  }, [category.key, feedKey, from, until, text]);
  async function split(/** @type {Event} */ e) {
    e.preventDefault();
    if (!name.trim() || category.level === 'Topic') return;
    const key = await addCategory({ name, parentKey: category.key }, rows);
    /** @type {import('@core/library.js').LocalChange[]} */ const changes = [];
    if (hits.length) changes.push({ o: 'set', t: 'Items', ks: hits.map((i) => i.key), v: { CategoryID: key, FiledBy: 'You' } });
    if (feedKey) changes.push({ o: 'set', t: 'Feeds', k: feedKey, v: { CategoryID: key } });
    if (changes.length) await library.change(changes);
    await library.logEvent('organize.moved', { count: hits.length, to: name.trim() }, {});
    notify(t('split.done', { n: hits.length, name: name.trim() }), {
      undo: () => library.change([
        ...(hits.length ? [{ o: /** @type {const} */ ('set'), t: 'Items', ks: hits.map((i) => i.key), v: { CategoryID: category.key, FiledBy: 'You' } }] : []),
        ...(feedKey ? [{ o: /** @type {const} */ ('set'), t: 'Feeds', k: feedKey, v: { CategoryID: category.key } }] : []),
        { o: /** @type {const} */ ('set'), t: 'Categories', k: key, v: { TrashedAt: Date.now(), TrashedWith: null } },
      ]),
    });
    onDone();
  }
  return (
    <form class="split sy-panel" onSubmit={split} aria-label={t('split.title', { name: category.name })}>
      <h3 class="section-title">{t('split.title', { name: category.name })}</h3>
      <div class="filters__row">
        <label class="label filters__field"><span>{t('split.newName')}</span><input class="sy-input body" type="text" required value={name} onInput={(e) => setName(/** @type {HTMLInputElement} */ (e.currentTarget).value)} /></label>
        <label class="label filters__field"><span>{t('filters.feed')}</span><span class="sy-select"><select class="body" value={feedKey} onChange={(e) => setFeedKey(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}><option value="">{t('filters.any')}</option>{inCategory.map((f) => <option key={f.key} value={f.key}>{f.name}</option>)}</select><Icon name="down" /></span></label>
        <label class="label filters__field"><span>{t('filters.from')}</span><input class="sy-input body" type="date" value={from} onChange={(e) => setFrom(/** @type {HTMLInputElement} */ (e.currentTarget).value)} /></label>
        <label class="label filters__field"><span>{t('filters.until')}</span><input class="sy-input body" type="date" value={until} onChange={(e) => setUntil(/** @type {HTMLInputElement} */ (e.currentTarget).value)} /></label>
        <label class="label filters__field"><span>{t('split.titleText')}</span><input class="sy-input body" type="text" value={text} onInput={(e) => setText(/** @type {HTMLInputElement} */ (e.currentTarget).value)} /></label>
      </div>
      <p class="body split__count" aria-live="polite">{t('split.count', { n: hits.length, feeds: feedKey ? 1 : 0 })}</p>
      <div class="add__actions">
        <button class="sy-btn sy-btn--primary label" type="submit" disabled={!name.trim() || (!hits.length && !feedKey)}><Icon name="organize" />{t('split.go')}</button>
        <button class="sy-btn sy-btn--quiet label" type="button" onClick={onDone}>{t('rules.cancel')}</button>
      </div>
    </form>
  );
}
