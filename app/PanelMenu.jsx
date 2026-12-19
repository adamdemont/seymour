// The panel's menus and the sheet that asks for a name (round 18; app/panel-menu.js). Each
// thing in the panel has its own: a section (open, add, mark everything read, clear the
// pile, check every source), a category (open, mark read, rename, new subcategory, move to
// the Trash with its subcategories), a tag (open, mark read, rename, move to the Trash) and
// a source (its page, its site, check now, mark read, unfollow). What changes says so, with
// Undo. Loaded the first time either is needed.

import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { navigate } from './router.js';
import { say } from './toast.jsx';
import { useWords, wordsFor } from './words.js';
import { addOpen } from './add-open.js';
import { pileOpen } from './pile-open.js';
import { checkDue, checkFromPage } from './checker.js';
import { restoreRow } from './trash.js';
import { CONTENT, SWITCHABLE } from './sections.js';
import { switchModule } from './sections-on.js';
import { TOP, sectionsOf } from './modules/registry.js';
import { panelMenu, naming, askName } from './panel-menu.js';
import { pref, setPref } from './prefs.js';
import { quietCount } from './Panel.jsx';
import { ALWAYS, asksFor, setAsks } from './ModuleLock.jsx';

const PILES = new Set(['articles', 'forums', 'social', 'podcasts', 'videos']);
const upper = (/** @type {string} */ s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Everything unread in it (in each, for a module's views), marked read, with Undo. @param {'section' | 'category' | 'tag' | 'source'} kind @param {string | string[]} key */
async function markAll(kind, key) {
  const keys = (await Promise.all((Array.isArray(key) ? key : [key]).map((k) => library.query('panel.unreadKeys', { kind, key: kind === 'section' ? upper(k) : k }))))
    .flat().map((/** @type {{ key: string }} */ r) => r.key);
  if (!keys.length) { say(t('frame.menu.nothingUnread')); return; }
  await library.change(store.markRead(keys, Date.now()));
  say(t('frame.menu.markedAll', { n: keys.length }), () => library.change(store.markRead(keys, null)), t('frame.undo'));
}

/** A new category (or a subcategory of one), named in the sheet. @param {string | null} [parentKey] @param {string} [parentName] */
export async function newCategory(parentKey = null, parentName = '') {
  await wordsFor('menus');
  const name = await askName({ title: parentKey ? t('frame.menu.newSubTitle', { name: parentName }) : t('frame.menu.newCategoryTitle'), label: t('frame.menu.make') });
  if (!name) return null;
  const made = store.addCategory({ name, parentKey, now: Date.now() });
  await library.change(made.changes);
  say(t('frame.menu.madeCategory', { name }));
  return made.key;
}

/** A new tag, named in the sheet. */
export async function newTag() {
  await wordsFor('menus');
  const name = await askName({ title: t('frame.menu.newTagTitle'), label: t('frame.menu.make') });
  if (!name) return null;
  const made = store.addTag({ name, now: Date.now() });
  await library.change(made.changes);
  say(t('frame.menu.madeTag', { name }));
  return made.key;
}

/** The menu's buttons, moved between with the arrow keys. @param {KeyboardEvent} e */
function arrows(e) {
  const items = /** @type {HTMLElement[]} */ ([...(/** @type {HTMLElement} */ (e.currentTarget)).querySelectorAll('[role="menuitem"]')]);
  const at = items.indexOf(/** @type {HTMLElement} */ (document.activeElement));
  const to = e.key === 'ArrowDown' ? at + 1 : e.key === 'ArrowUp' ? at - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : null;
  if (to == null) return;
  e.preventDefault();
  items[(to + items.length) % items.length]?.focus();
}

export function PanelMenu() {
  const words = useWords('menus');
  const m = panelMenu.value;
  const ref = useRef(/** @type {HTMLDivElement | null} */ (null));
  const [thing, setThing] = useState(/** @type {any} */ (null));
  const [at, setAt] = useState({ left: 0, top: 0 });
  useEffect(() => {
    setThing(null);
    if (!m) return;
    if (m.kind === 'section') setThing({ kind: 'section', key: m.key });
    else library.query('panel.thing', { kind: m.kind, key: m.key }).then(setThing, () => setThing(null));
  }, [m?.kind, m?.key, m?.x, m?.y]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !m) return;
    const r = el.getBoundingClientRect();
    setAt({ left: Math.max(8, Math.min(m.x, innerWidth - r.width - 8)), top: Math.max(8, Math.min(m.y, innerHeight - r.height - 8)) });
    /** @type {HTMLElement | null} */ (el.querySelector('[role="menuitem"]'))?.focus();
  }, [thing, m, words]);
  if (!m || !words) return null;
  const close = () => { panelMenu.value = null; };
  const run = (/** @type {() => unknown} */ f) => () => { close(); Promise.resolve(f()).catch((e) => console.warn('Menu:', e?.message ?? String(e))); };
  const item = (/** @type {string} */ words, /** @type {() => unknown} */ f, danger = false) => (
    <button key={words} type="button" role="menuitem" class={`fr-rowmenu__item ${danger ? 'is-danger' : ''}`} onClick={run(f)}>{words}</button>
  );
  /** @type {import('preact').JSX.Element[]} */ let items = [];
  if (thing?.kind === 'section') {
    const id = m.key;
    // A module's entry stands for all its views: Feeds marks, quiets and switches off Articles, Forums and Social with it.
    const mod = TOP.find((x) => x.section === id);
    const parts = mod ? sectionsOf(mod) : [id];
    const views = parts.filter((x) => CONTENT.includes(x));
    const name = t(`frame.section.${id}`);
    const quiet = parts.every((x) => quietCount(x));
    items = [
      item(t('frame.menu.open'), () => navigate(`/${id}`)),
      ...(views.length ? [
        item(t('frame.menu.addTo', { section: name }), () => { addOpen.value = { section: views[0] }; }),
        item(t('frame.menu.markAll'), () => markAll('section', views)),
        ...(PILES.has(views[0]) ? [item(t('frame.menu.pile'), () => { navigate(`/${views[0]}`); pileOpen.value = views[0]; })] : []),
        item(t('frame.menu.checkAll'), () => { checkDue({ all: true }); say(t('frame.home.refreshing')); }),
      ] : []),
      // Counts off for one module, so it never reads as a debt; they follow you to your other devices.
      ...(pref('panel.showCounts') ? [item(quiet ? t('frame.menu.showCount') : t('frame.menu.hideCount'), () => {
        const was = /** @type {string[]} */ (pref('panel.quietCounts')) ?? [];
        setPref('panel.quietCounts', quiet ? was.filter((x) => !parts.includes(x)) : [...new Set([...was, ...parts])]);
        say(t(quiet ? 'frame.menu.countShown' : 'frame.menu.countHidden', { section: name }), () => setPref('panel.quietCounts', was), t('frame.undo'));
      })] : []),
      // Ask for the passcode before it opens (app/ModuleLock.jsx): the sensitive modules always do, so they offer nothing here.
      ...(ALWAYS.has(id) ? [] : [item(asksFor(id) ? t('frame.menu.lockOff') : t('frame.menu.lockOn'), () => {
        const on = !asksFor(id);
        const was = setAsks([id], on);
        say(t(on ? 'frame.menu.lockedOn' : 'frame.menu.lockedOff', { section: name }), () => setPref('lock.modules', was), t('frame.undo'));
      })]),
      // Switch off (Modules): hidden and quiet everywhere, what's in it kept; Undo brings it back.
      ...(parts.some((x) => SWITCHABLE.includes(x)) ? [item(t('frame.menu.switchOff'), () => switchModule(parts, name))] : []),
    ];
  } else if (thing?.kind === 'category' && thing.name != null) {
    const subs = /** @type {string[]} */ (thing.subKeys ? JSON.parse(thing.subKeys) : []);
    items = [
      item(t('frame.menu.open'), () => navigate(`/cat/${encodeURIComponent(m.key)}`)),
      item(t('frame.menu.markAll'), () => markAll('category', m.key)),
      item(t('frame.menu.rename'), async () => {
        const name = await askName({ title: t('frame.menu.renameCategory'), label: t('frame.menu.rename.save'), value: thing.name });
        if (name && name !== thing.name) await library.change(store.editTaxonomy('Categories', m.key, { name }));
      }),
      ...(thing.parentKey ? [] : [item(t('frame.menu.newSub'), () => newCategory(m.key, thing.name))]),
      item(t('frame.menu.trash'), async () => {
        await library.change(store.trash('Categories', m.key, Date.now(), { Categories: subs }));
        say(t('frame.menu.trashed', { name: thing.name }), () => library.change(store.restored({ Categories: [m.key, ...subs] })), t('frame.undo'));
        if (location.pathname.includes(encodeURIComponent(m.key))) navigate('/home');
      }, true),
    ];
  } else if (thing?.kind === 'tag' && thing.name != null) {
    items = [
      item(t('frame.menu.open'), () => navigate(`/tag/${encodeURIComponent(m.key)}`)),
      item(t('frame.menu.markAll'), () => markAll('tag', m.key)),
      item(t('frame.menu.rename'), async () => {
        const name = await askName({ title: t('frame.menu.renameTag'), label: t('frame.menu.rename.save'), value: thing.name });
        if (name && name !== thing.name) await library.change(store.editTaxonomy('Tags', m.key, { name }));
      }),
      item(t('frame.menu.trash'), async () => {
        await library.change(store.trash('Tags', m.key, Date.now()));
        say(t('frame.menu.trashed', { name: thing.name }), () => library.change(store.restored({ Tags: [m.key] })), t('frame.undo'));
        if (location.pathname.includes(encodeURIComponent(m.key))) navigate('/home');
      }, true),
    ];
  } else if (thing?.kind === 'source' && thing.name != null) {
    const section = thing.sourceSection ?? m.section ?? 'articles';
    items = [
      item(t('frame.menu.sourcePage'), () => navigate(`/${section}/source/${encodeURIComponent(m.key)}`)),
      ...(thing.website ? [item(t('frame.menu.site'), () => window.open(thing.website, '_blank', 'noopener,noreferrer'))] : []),
      item(t('frame.menu.checkNow'), async () => {
        say(t('frame.menu.checking', { name: thing.name }));
        const s = await library.query('source.page', { key: m.key, now: Date.now() });
        if (s) await checkFromPage(s);
      }),
      item(t('frame.menu.markAll'), () => markAll('source', m.key)),
      item(t('frame.menu.unfollow'), async () => {
        await library.change(store.unfollow(m.key, Date.now()));
        say(t('frame.menu.unfollowed', { name: thing.name }), () => restoreRow('Feeds', m.key), t('frame.undo'));
        if (location.pathname.includes(encodeURIComponent(m.key))) navigate(`/${section}`);
      }, true),
    ];
  }
  const title = thing?.kind === 'section' ? t(`frame.section.${m.key}`) : thing?.name ?? '';
  return (
    <>
      <div class="fr-rowmenu__away" onClick={close} onContextMenu={(e) => { e.preventDefault(); close(); }} />
      <div ref={ref} class="fr-rowmenu" role="menu" aria-label={title || t('frame.menu.title')} style={{ left: `${at.left}px`, top: `${at.top}px` }}
        onKeyDown={(e) => { if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); close(); } else arrows(e); }}>
        {items}
      </div>
    </>
  );
}

/** Asks for a name: a new category or tag, or a new name for one. */
export function NameSheet() {
  const words = useWords('menus');
  const ask = naming.value;
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const [text, setText] = useState('');
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (ask && !d.open) { setText(ask.value); d.showModal(); requestAnimationFrame(() => d.querySelector('input')?.select()); }
    if (!ask && d.open) d.close();
  }, [ask, words]);
  if (!words) return null;
  const cancel = () => ask?.done(null);
  return (
    <dialog ref={ref} class="fr-sheet fr-namesheet" aria-labelledby="fr-name-title" onCancel={(e) => { e.preventDefault(); cancel(); }}>
      <form method="dialog" onSubmit={(e) => { e.preventDefault(); if (text.trim()) ask?.done(text); }}>
        <div class="fr-sheet__head"><h2 class="fr-sheet__title" id="fr-name-title">{ask?.title ?? ''}</h2></div>
        <div class="fr-sheet__body">
          <label class="fr-namesheet__field">
            <span class="sy-visually-hidden">{t('frame.menu.name')}</span>
            <input type="text" value={text} maxLength={80} autocomplete="off" aria-label={t('frame.menu.name')} onInput={(e) => setText(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
          </label>
          <div class="fr-toolbar">
            <button type="submit" class="fr-btn fr-btn--primary" disabled={!text.trim()}>{ask?.label ?? ''}</button>
            <button type="button" class="fr-btn" onClick={cancel}>{t('frame.menu.cancel')}</button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
