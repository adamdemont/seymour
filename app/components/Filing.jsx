// Filing an item, a feed or a title (0.5.1, 0.5.4, 3.0.4): category, subcategory and topic
// as cascading dropdowns, each ending with "Add a…", which makes one on the spot and
// applies it. Tags as a row of toggles with "Add a tag".

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { useQuery } from '@core/use-query.js';
import { addCategory, addTag, tagItem, tagTitle } from '@core/taxonomy.js';
import { Icon } from './Icon.jsx';
import { askText } from '@core/dialog.js';

const ADD = '__add__';

/**
 * @param {{ value: string | null, onChange: (key: string | null) => void, id: string, compact?: boolean }} props
 * value: the lowest level picked (a category, subcategory or topic key), or null.
 */
export function CategoryPicker({ value, onChange, id, compact = false }) {
  const q = useQuery('categories.all');
  const rows = /** @type {any[]} */ (q.result.value ?? []);
  const byKey = new Map(rows.map((r) => [r.key, r]));
  // The chain from the picked row up to its category.
  const chain = [];
  for (let r = value ? byKey.get(value) : null; r; r = r.parentKey ? byKey.get(r.parentKey) : null) chain.unshift(r);
  const [cat, sub, topic] = [chain.find((r) => r.level === 'Category') ?? null, chain.find((r) => r.level === 'Subcategory') ?? null, chain.find((r) => r.level === 'Topic') ?? null];
  const children = (/** @type {string | null} */ parent) => rows.filter((r) => (r.parentKey ?? null) === parent);

  async function pick(/** @type {'Category' | 'Subcategory' | 'Topic'} */ level, /** @type {string} */ picked, /** @type {string | null} */ parent) {
    if (picked === ADD) {
      const name = await askText({ title: t(`filing.add.${level}`), label: t('organize.nameLabel'), yes: t('organize.add') });
      if (!name) return;
      const key = await addCategory({ name, parentKey: parent }, rows);
      onChange(key);
      return;
    }
    onChange(picked || parent);
  }

  /** @param {'Category' | 'Subcategory' | 'Topic'} level @param {any} current @param {string | null} parent */
  const Level = (level, current, parent) => {
    const options = children(parent);
    if (level !== 'Category' && !parent) return null;
    return (
      <span class="sy-select filing__level">
        <select id={`${id}-${level}`} class="body" aria-label={t(`filing.level.${level}`)} value={current?.key ?? ''} onChange={(e) => pick(level, /** @type {HTMLSelectElement} */ (e.currentTarget).value, parent)}>
          <option value="">{t(`filing.none.${level}`)}</option>
          {options.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}
          <option value={ADD}>{t(`filing.add.${level}`)}</option>
        </select>
        <Icon name="down" />
      </span>
    );
  };
  return (
    <div class={`filing${compact ? ' filing--compact' : ''}`}>
      {Level('Category', cat, null)}
      {Level('Subcategory', sub, cat?.key ?? null)}
      {Level('Topic', topic, sub?.key ?? null)}
    </div>
  );
}

/** An item's tags, or a title's (titleKey). @param {{ itemKey?: string, titleKey?: string }} props */
export function TagPicker({ itemKey, titleKey }) {
  const all = useQuery('tags.all');
  const mine = useQuery(titleKey ? 'title.tags' : 'item.tags', { key: titleKey ?? itemKey });
  const tag = (/** @type {string} */ tagKey, /** @type {boolean} */ on) => (titleKey ? tagTitle(titleKey, tagKey, on) : tagItem(/** @type {string} */ (itemKey), tagKey, on));
  const tags = /** @type {any[]} */ (all.result.value ?? []);
  const on = new Set(/** @type {any[]} */ (mine.result.value ?? []).map((r) => r.key));
  const [busy, setBusy] = useState(false);
  async function add() {
    const name = await askText({ title: t('filing.add.Tag'), label: t('organize.nameLabel'), yes: t('organize.add') });
    if (!name) return;
    setBusy(true);
    try { const key = await addTag(name, tags); await tag(key, true); } finally { setBusy(false); }
  }
  return (
    <div class="tags" role="group" aria-label={t('filing.tags')}>
      {tags.map((g) => (
        <button key={g.key} type="button" class={`sy-tag label${on.has(g.key) ? ' is-on' : ''}`} aria-pressed={on.has(g.key) ? 'true' : 'false'} style={g.color ? `--uc:${g.color}` : undefined} onClick={() => tag(g.key, !on.has(g.key))}>
          <span class="sy-dot" />{g.name}
        </button>
      ))}
      <button type="button" class="sy-btn sy-btn--quiet label" disabled={busy} onClick={add}><Icon name="plus" />{t('filing.addTag')}</button>
    </div>
  );
}
