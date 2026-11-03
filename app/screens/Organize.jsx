// Organize (docs/screens.md, "Organize"): the category tree and the tags, each with add,
// rename, recolor, move up and down, and delete to the Trash (0.5.3, 0.5.10). Rules and
// saved searches follow. An empty tree offers the starter set (0.5.9).

import { useState } from 'preact/hooks';
import { t, num } from '@core/catalog.js';
import { route } from '@core/router.js';
import { useQuery } from '@core/use-query.js';
import { tree, colorOf, addCategory, renameCategory, recolorCategory, moveCategory, trashCategory, addTag, renameTag, recolorTag, moveTag, trashTag, installDefaults } from '@core/taxonomy.js';
import { notify } from '@core/notices.js';
import { ask, askText } from '@core/dialog.js';
import { Icon } from '../components/Icon.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { Sidebar, MenuButton } from '../components/Drawer.jsx';
import { RulesPanel } from './Rules.jsx';
import { SplitPanel } from '../components/Split.jsx';

const KINDS = ['categories', 'tags', 'rules'];
const byPosition = (/** @type {any} */ a, /** @type {any} */ b) => String(a.position).localeCompare(String(b.position));

/** @param {{ name: string, color: string | null, shown: string | null, count: number, onRename: (n: string) => void, onColor: (c: string | null) => void, onUp: () => void, onDown: () => void, onDelete: () => void, onAdd?: () => void, addLabel?: string, href: string, depth?: number, onSplit?: () => void }} props */
function Row({ name, color, shown, count, onRename, onColor, onUp, onDown, onDelete, onAdd, addLabel, href, depth = 0, onSplit }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const id = `org-${href.replace(/\W/g, '')}`;
  return (
    <li class="org__row" style={`--depth:${depth}`}>
      <span class="sy-thread org__thread" style={shown ? `--uc:${shown}` : undefined} />
      {editing ? (
        <form class="org__edit" onSubmit={(e) => { e.preventDefault(); if (draft.trim() && draft.trim() !== name) onRename(draft); setEditing(false); }}>
          <input class="sy-input body" value={draft} onInput={(e) => setDraft(/** @type {HTMLInputElement} */ (e.currentTarget).value)} aria-label={t('organize.rename')} autoFocus onBlur={() => setEditing(false)} onKeyDown={(e) => { if (e.key === 'Escape') setEditing(false); }} />
        </form>
      ) : (
        <a class="body org__name" href={href}>{name}</a>
      )}
      <span class="caption sy-num muted org__count">{count ? num(count) : ''}</span>
      <label class="org__color" title={t('organize.color')}>
        <input type="color" value={color ?? shown ?? '#888888'} aria-label={t('organize.color')} onChange={(e) => onColor(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        <span class="sy-dot" style={`--uc:${shown ?? 'var(--rule-strong)'}`} />
      </label>
      {color && <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('organize.clearColor')} title={t('organize.clearColor')} onClick={() => onColor(null)}><Icon name="close" /></button>}
      <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('organize.rename')} title={t('organize.rename')} onClick={() => { setDraft(name); setEditing(true); }}><Icon name="more" /></button>
      <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('organize.up')} title={t('organize.up')} onClick={onUp}><Icon name="up" /></button>
      <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('organize.down')} title={t('organize.down')} onClick={onDown}><Icon name="down" /></button>
      {onAdd && <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={addLabel} title={addLabel} onClick={onAdd}><Icon name="plus" /></button>}
      {onSplit && <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('split.button')} title={t('split.button')} onClick={onSplit}><Icon name="organize" /></button>}
      <button class="sy-btn sy-btn--quiet sy-btn--icon org__delete" type="button" aria-label={t('organize.delete')} title={t('organize.delete')} onClick={onDelete} id={id}><Icon name="trash" /></button>
    </li>
  );
}

function Categories() {
  const [splitting, setSplitting] = useState(/** @type {any | null} */ (null));
  const q = useQuery('categories.all');
  const tagsQ = useQuery('tags.all');
  const rows = /** @type {any[]} */ (q.result.value ?? []);
  const roots = tree(rows);
  const LEVEL_BELOW = /** @type {Record<string, string>} */ ({ Category: 'Subcategory', Subcategory: 'Topic' });

  async function add(/** @type {string | null} */ parentKey, /** @type {string} */ level) {
    const name = await askText({ title: t(`filing.add.${level}`), label: t('organize.nameLabel'), yes: t('organize.add') });
    if (!name) return;
    await addCategory({ name, parentKey }, rows);
  }
  function move(/** @type {any} */ node, /** @type {number} */ dir) {
    const siblings = rows.filter((r) => (r.parentKey ?? null) === (node.parentKey ?? null)).sort(byPosition);
    const i = siblings.findIndex((r) => r.key === node.key);
    const target = dir < 0 ? siblings[i - 1] : siblings[i + 2];
    if (dir < 0 && i === 0) return;
    if (dir > 0 && i === siblings.length - 1) return;
    moveCategory(node.key, target?.key ?? null, rows);
  }
  async function del(/** @type {any} */ node) {
    const under = rows.filter((r) => r.parentKey === node.key).length;
    if (!(await ask({ title: t('organize.delete'), text: t('organize.deleteConfirm', { name: node.name, n: node.items, under }), yes: t('organize.delete'), danger: true }))) return;
    trashCategory(node.key, rows);
  }
  /** @param {any} node @param {number} depth */
  const render = (node, depth) => (
    <>
      <Row key={node.key} name={node.name} color={node.color} shown={colorOf(node.key, rows)} count={node.items} depth={depth} href={`/items/category/${encodeURIComponent(node.key)}`}
        onRename={(n) => renameCategory(node.key, n)} onColor={async (c) => { const under = rows.filter((r) => r.parentKey === node.key && !r.color).length; if (!under || await ask({ title: t('organize.color'), text: t('organize.recolorConfirm', { name: node.name, n: under }), yes: t('organize.recolor') })) recolorCategory(node.key, c); }} onUp={() => move(node, -1)} onDown={() => move(node, 1)} onDelete={() => del(node)} onSplit={node.level !== 'Topic' ? () => setSplitting(node) : undefined}
        onAdd={LEVEL_BELOW[node.level] ? () => add(node.key, LEVEL_BELOW[node.level]) : undefined} addLabel={LEVEL_BELOW[node.level] ? t(`filing.add.${LEVEL_BELOW[node.level]}`) : undefined} />
      {node.children.map((/** @type {any} */ c) => render(c, depth + 1))}
    </>
  );
  if (q.loading.value) return null;
  return (
    <>
      <div class="org__actions">
        <button class="sy-btn sy-btn--primary label" type="button" onClick={() => add(null, 'Category')}><Icon name="plus" />{t('filing.add.Category')}</button>
        <button class="sy-btn label" type="button" onClick={async () => { const n = await installDefaults(rows, /** @type {any[]} */ (tagsQ.result.value ?? [])); notify(t('organize.installed', { n }), { kind: 'ok' }); }}>{t('organize.installDefaults')}</button>
      </div>
      {splitting && <SplitPanel category={splitting} rows={rows} onDone={() => setSplitting(null)} />}
      {roots.length === 0 ? (
        <EmptyState icon="organize" title={t('organize.empty.title')} text={t('organize.empty.text')} />
      ) : (
        <ul class="org__list" aria-label={t('items.categories')}>{roots.map((n) => render(n, 0))}</ul>
      )}
    </>
  );
}

function Tags() {
  const q = useQuery('tags.all');
  const rows = /** @type {any[]} */ (q.result.value ?? []);
  const sorted = [...rows].sort(byPosition);
  function move(/** @type {any} */ g, /** @type {number} */ dir) {
    const i = sorted.findIndex((r) => r.key === g.key);
    if ((dir < 0 && i === 0) || (dir > 0 && i === sorted.length - 1)) return;
    moveTag(g.key, dir < 0 ? sorted[i - 1].key : sorted[i + 2]?.key ?? null, rows);
  }
  if (q.loading.value) return null;
  return (
    <>
      <div class="org__actions">
        <button class="sy-btn sy-btn--primary label" type="button" onClick={async () => { const name = await askText({ title: t('filing.add.Tag'), label: t('organize.nameLabel'), yes: t('organize.add') }); if (name) await addTag(name, rows); }}><Icon name="plus" />{t('filing.add.Tag')}</button>
      </div>
      {sorted.length === 0 ? <EmptyState icon="organize" title={t('organize.tags.empty.title')} text={t('organize.tags.empty.text')} /> : (
        <ul class="org__list" aria-label={t('items.tags')}>
          {sorted.map((g) => (
            <Row key={g.key} name={g.name} color={g.color} shown={g.color} count={g.items} href={`/items/tag/${encodeURIComponent(g.key)}`}
              onRename={(n) => renameTag(g.key, n)} onColor={(c) => recolorTag(g.key, c)} onUp={() => move(g, -1)} onDown={() => move(g, 1)}
              onDelete={async () => { if (await ask({ title: t('organize.delete'), text: t('organize.deleteTagConfirm', { name: g.name, n: g.items }), yes: t('organize.delete'), danger: true })) trashTag(g.key, g.name); }} />
          ))}
        </ul>
      )}
    </>
  );
}

export function OrganizeScreen() {
  const kind = KINDS.includes(route.value.params.kind ?? '') ? /** @type {string} */ (route.value.params.kind) : 'categories';
  return (
    <>
      <Sidebar label={t('rail.organize')} title={t('rail.organize')}>
        <nav class="sy-side side__list" aria-label={t('rail.organize')}>
          {KINDS.map((k) => <a key={k} href={`/organize/${k}`} class="body" aria-current={kind === k ? 'page' : undefined}><span class="sy-side__name">{t(`organize.kind.${k}`)}</span></a>)}
        </nav>
      </Sidebar>
      <main class="frame__main" aria-labelledby="screen-title">
        <div class="toolbar">
          <MenuButton />
          <h1 class="screen-title toolbar__title" id="screen-title">{t(`organize.kind.${kind}`)}</h1>
        </div>
        <div class="list org">
          {kind === 'tags' ? <Tags /> : kind === 'rules' ? <RulesPanel /> : <Categories />}
        </div>
      </main>
    </>
  );
}
