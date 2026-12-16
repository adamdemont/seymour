// Lists (Planning; modules redesign, December 15; prototype "Lists"): any list you keep, a
// wishlist, packing, picks, a checklist you use again. Commons' Lists and ListItems. On a
// computer the lists sit beside the open one; on a phone each list is its own page. A list
// you reuse is copied, unchecked, so the original stays as it was.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import * as store from '@db/v2/store-more.js';
import { library, useQuery } from '../library.js';
import { ScreenHead, Empty, ConfirmButton } from '../ui.jsx';
import { FormSheet, Field } from '../FormSheet.jsx';
import { say } from '../toast.jsx';
import { restoreRow } from '../trash.js';
import { Icon } from '../Icon.jsx';
import { useWords } from '../words.js';
import { route, navigate, href } from '../router.js';
import { ModuleTabs } from '../ModuleTabs.jsx';

/** @typedef {{ key: string, name: string, about: string | null, type: string | null, ordered: number, n: number, done: number }} List */
/** @typedef {{ key: string, text: string | null, checked: number, sort: number | null, notes: string | null }} Item */

const val = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (e.currentTarget).value;
const ICON = /** @type {Record<string, string>} */ ({ Checklist: 'check', Wishlist: 'star', 'Reading List': 'book', Watchlist: 'tv', Favorites: 'heart', Ranking: 'list', Other: 'list' });

export function ListsScreen() {
  const ready = useWords('lists');
  const lists = /** @type {List[] | null} */ (useQuery('lists.all').result.value ?? null);
  const [making, setMaking] = useState(false);
  const want = route.value.params.key ?? null;
  if (!ready || lists === null) return <div class="fr-screen fr-lists fr-g-planning" />;
  const open = lists.find((l) => l.key === want) ?? null;
  return (
    <div class={`fr-screen fr-lists fr-g-planning ${open ? 'is-open' : ''}`}>
      <ScreenHead title={t('frame.section.lists')} sub={t('frame.lists.sub', { n: lists.length })}
        actions={<button type="button" class="fr-btn fr-btn--primary" onClick={() => setMaking(true)}><Icon name="plus" />{t('frame.lists.new')}</button>} />
      <ModuleTabs base="/lists" module="lists" label={t('frame.section.lists')} current="all" tabs={[{ id: 'all', label: t('frame.lists.tab'), n: lists.length }]} />
      <NewList open={making} onClose={() => setMaking(false)} />
      {lists.length === 0 ? (
        <Empty title={t('frame.lists.empty.title')} text={t('frame.lists.empty.text')}>
          <button type="button" class="fr-btn fr-btn--primary" onClick={() => setMaking(true)}><Icon name="plus" />{t('frame.lists.new')}</button>
        </Empty>
      ) : (
        <div class="fr-lists__split">
          <nav class="fr-lists__all" aria-label={t('frame.lists.all')}>
            {lists.map((l) => (
              <a key={l.key} class={`fr-lists__pick ${open?.key === l.key ? 'is-on' : ''}`} href={href(`/lists/${l.key}`)} aria-current={open?.key === l.key ? 'page' : undefined}>
                <span class="fr-lists__icon"><Icon name={ICON[l.type ?? 'Other'] ?? 'list'} /></span>
                <span><span class="fr-lists__name">{l.name}</span>
                  <span class="fr-lists__meta">{[t(`frame.lists.types.${l.type ?? 'Other'}`), l.type === 'Checklist' && l.n ? t('frame.lists.progress', { done: l.done, n: l.n }) : t('frame.lists.count', { n: l.n })].join(' · ')}</span></span>
              </a>
            ))}
          </nav>
          {open ? <ListPage key={open.key} list={open} /> : <p class="fr-lists__hint">{t('frame.lists.pick')}</p>}
        </div>
      )}
    </div>
  );
}

/** One list, open: its items, checked or not, in their order, with a box to add more. @param {{ list: List }} props */
function ListPage({ list }) {
  const items = /** @type {Item[] | null} */ (useQuery('lists.items', { key: list.key }).result.value ?? null);
  const [text, setText] = useState('');
  const [editing, setEditing] = useState(false);
  if (items === null) return <section class="fr-lists__open" />;
  const checks = list.type === 'Checklist' || items.some((i) => i.checked);
  const add = (/** @type {Event} */ e) => {
    e.preventDefault();
    const lines = text.split('\n').map((s) => s.trim()).filter(Boolean);
    if (!lines.length) return;
    const now = Date.now();
    library.change(lines.flatMap((line, i) => store.addListItem(list.key, line, items.length + i, now).changes));
    setText('');
  };
  const move = (/** @type {number} */ from, /** @type {number} */ to) => {
    const keys = items.map((i) => i.key);
    const [k] = keys.splice(from, 1);
    keys.splice(to, 0, k);
    library.change(store.orderListItems(keys));
  };
  const remove = (/** @type {Item} */ it, /** @type {number} */ at) => {
    library.change(store.removeListItem(it.key));
    say(t('frame.lists.itemRemoved', { text: it.text ?? '' }), () => library.change([...store.addListItem(list.key, it.text ?? '', at, Date.now()).changes]), t('frame.undo'));
  };
  const copy = () => {
    const c = store.copyList(list, items.map((i) => i.text ?? '').filter(Boolean), t('frame.lists.copyName', { name: list.name }), Date.now());
    library.change(c.changes);
    say(t('frame.lists.copied', { name: list.name }));
    navigate(`/lists/${c.key}`);
  };
  const trash = () => {
    library.change(store.removeList(list.key, Date.now()));
    say(t('frame.lists.removed', { name: list.name }), () => restoreRow('Lists', list.key), t('frame.undo'));
    navigate('/lists');
  };
  const done = items.filter((i) => i.checked).length;
  return (
    <section class="fr-lists__open" aria-labelledby="fr-list-name">
      <a class="fr-lists__back" href={href('/lists')}><Icon name="back" />{t('frame.lists.back')}</a>
      <div class="fr-lists__top">
        <div>
          <h2 id="fr-list-name" class="fr-lists__title">{list.name}</h2>
          <div class="fr-lists__meta">{[t(`frame.lists.types.${list.type ?? 'Other'}`), checks && items.length ? t('frame.lists.progress', { done, n: items.length }) : t('frame.lists.count', { n: items.length })].join(' · ')}</div>
          {list.about && <p class="fr-lists__about">{list.about}</p>}
        </div>
        <div class="fr-lists__acts">
          <button type="button" class="fr-btn" onClick={() => setEditing(true)}><Icon name="edit" />{t('frame.lists.edit')}</button>
          <button type="button" class="fr-btn" onClick={copy} disabled={!items.length}><Icon name="copy" />{t('frame.lists.copy')}</button>
          {done > 0 && <button type="button" class="fr-btn" onClick={() => library.change(store.uncheckAll(items.filter((i) => i.checked).map((i) => i.key)))}>{t('frame.lists.uncheck')}</button>}
          <ConfirmButton icon="trash" label={t('frame.lists.remove')} confirm={t('frame.lists.removeConfirm')} onConfirm={trash} />
        </div>
      </div>
      {checks && items.length > 0 && <div class="fr-lists__bar" role="progressbar" aria-label={t('frame.lists.progress', { done, n: items.length })} aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={done}><span style={{ width: `${Math.round((done / items.length) * 100)}%` }} /></div>}
      {items.length ? (
        <ol class={`fr-lists__items ${list.ordered ? 'is-ranked' : ''}`}>
          {items.map((it, i) => (
            <li key={it.key} class={`fr-lists__item ${it.checked ? 'is-done' : ''}`}>
              <label class="fr-lists__check">
                <input type="checkbox" checked={!!it.checked} onChange={() => library.change(store.checkListItem(it.key, !it.checked))} />
                <span>{it.text}</span>
              </label>
              <span class="fr-lists__move">
                <button type="button" class="fr-iconbtn" aria-label={t('frame.lists.up', { text: it.text ?? '' })} disabled={i === 0} onClick={() => move(i, i - 1)}><Icon name="up" /></button>
                <button type="button" class="fr-iconbtn" aria-label={t('frame.lists.down', { text: it.text ?? '' })} disabled={i === items.length - 1} onClick={() => move(i, i + 1)}><Icon name="down" /></button>
                <button type="button" class="fr-iconbtn" aria-label={t('frame.lists.removeItem', { text: it.text ?? '' })} onClick={() => remove(it, i)}><Icon name="close" /></button>
              </span>
            </li>
          ))}
        </ol>
      ) : <p class="fr-lists__hint">{t('frame.lists.noItems')}</p>}
      <form class="fr-lists__add" onSubmit={add}>
        <input class="fr-input" type="text" value={text} maxLength={500} autoComplete="off" aria-label={t('frame.lists.addItem')} placeholder={t('frame.lists.addItem')}
          onInput={(e) => setText(val(e))}
          onPaste={(e) => { const s = e.clipboardData?.getData('text') ?? ''; if (s.includes('\n')) { e.preventDefault(); setText(s); } }} />
        <button type="submit" class="fr-btn fr-btn--primary" disabled={!text.trim()}>{t('frame.lists.add')}</button>
      </form>
      <EditList open={editing} list={list} onClose={() => setEditing(false)} />
    </section>
  );
}

/** @param {{ open: boolean, onClose: () => void }} props */
function NewList({ open, onClose }) {
  const [name, setName] = useState('');
  const [type, setType] = useState('Checklist');
  const [items, setItems] = useState('');
  const reset = () => { setName(''); setType('Checklist'); setItems(''); };
  const make = () => {
    const l = store.addList({ name, type, items: items.split('\n').map((s) => s.trim()).filter(Boolean), now: Date.now() });
    library.change(l.changes);
    say(t('frame.lists.made', { name: name.trim() || t('frame.lists.untitled') }));
    reset();
    onClose();
    navigate(`/lists/${l.key}`);
  };
  return (
    <FormSheet open={open} onClose={onClose} id="fr-listform" title={t('frame.lists.new')} onSubmit={make} onClear={reset} submit={t('frame.lists.make')} canSubmit={!!name.trim()}>
      <Field label={t('frame.lists.name')} wide>
        <input class="fr-input" type="text" value={name} maxLength={200} required autoComplete="off" placeholder={t('frame.lists.namePlaceholder')} onInput={(e) => setName(val(e))} />
      </Field>
      <Field label={t('frame.lists.type')}>
        <select class="fr-select" value={type} onChange={(e) => setType(val(e))}>
          {store.LIST_TYPES.map((x) => <option key={x} value={x}>{t(`frame.lists.types.${x}`)}</option>)}
        </select>
      </Field>
      <Field label={t('frame.lists.items')} wide hint={t('frame.lists.itemsHelp')}>
        <textarea class="fr-input fr-lists__lines" rows={5} value={items} onInput={(e) => setItems(val(e))} />
      </Field>
    </FormSheet>
  );
}

/** @param {{ open: boolean, list: List, onClose: () => void }} props */
function EditList({ open, list, onClose }) {
  const [name, setName] = useState(list.name);
  const [type, setType] = useState(list.type ?? 'Checklist');
  const [about, setAbout] = useState(list.about ?? '');
  const save = () => { library.change(store.editList(list.key, { name, type, about })); onClose(); };
  return (
    <FormSheet open={open} onClose={onClose} id="fr-listedit" title={t('frame.lists.edit')} onSubmit={save} onClear={() => { setName(list.name); setType(list.type ?? 'Checklist'); setAbout(list.about ?? ''); }} submit={t('frame.lists.save')} canSubmit={!!name.trim()}>
      <Field label={t('frame.lists.name')} wide>
        <input class="fr-input" type="text" value={name} maxLength={200} required autoComplete="off" onInput={(e) => setName(val(e))} />
      </Field>
      <Field label={t('frame.lists.type')}>
        <select class="fr-select" value={type} onChange={(e) => setType(val(e))}>
          {store.LIST_TYPES.map((x) => <option key={x} value={x}>{t(`frame.lists.types.${x}`)}</option>)}
        </select>
      </Field>
      <Field label={t('frame.lists.about')} wide>
        <input class="fr-input" type="text" value={about} maxLength={2000} autoComplete="off" onInput={(e) => setAbout(val(e))} />
      </Field>
    </FormSheet>
  );
}
