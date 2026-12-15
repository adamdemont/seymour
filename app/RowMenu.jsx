// A row's menu and the bar for rows picked together (round 15; app/rows.js; 0.6.4, 0.6.6).
// The menu opens where you right-clicked or held: Open, Open on the site, read or unread,
// a favorite or not, Add Task, Copy link, Select, Move to Trash. On a row that's one of
// several picked, it acts on them all. The bar shows while rows are picked. Both load the
// first time they're needed, so the first download doesn't carry them.

import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library } from './library.js';
import { navigate } from './router.js';
import { say } from './toast.jsx';
import { Icon } from './Icon.jsx';
import { addTaskFrom } from './AddTask.jsx';
import * as store from '@db/v2/store.js';
import { useWords } from './words.js';
import { rowMenu, picked, rowDo, pick, SECTIONS } from './rows.js';

/**
 * Many rows at once: read, unread, favorite, or into the Trash, with one Undo that puts
 * each back as it was.
 * @param {string[]} keys @param {'read' | 'unread' | 'fav' | 'trash'} what
 */
async function rowsDo(keys, what) {
  if (!keys.length) return;
  const was = /** @type {{ key: string, readAt: number | null, favoritedAt: number | null, trashedAt: number | null }[]} */ (await library.query('rows.state', { keys }));
  const now = Date.now();
  const n = was.length;
  if (what === 'trash') {
    const going = was.filter((w) => w.trashedAt == null).map((w) => w.key);
    await library.change(going.flatMap((k) => store.trash('Posts', k, now)));
    say(t('frame.rows.didTrash', { n }), () => library.change(store.restored({ Posts: going })), t('frame.undo'));
  } else if (what === 'fav') {
    await library.change(store.favorite(keys, now));
    say(t('frame.rows.didFav', { n }), () => library.change(was.flatMap((w) => store.favorite(w.key, w.favoritedAt))), t('frame.undo'));
  } else {
    await library.change(store.markRead(keys, what === 'read' ? now : null));
    say(t(what === 'read' ? 'frame.rows.didRead' : 'frame.rows.didUnread', { n }), () => library.change(was.flatMap((w) => store.markRead(w.key, w.readAt))), t('frame.undo'));
  }
  picked.value = [];
}

/** The menu's buttons, moved between with the arrow keys as a menu's are. @param {KeyboardEvent} e */
function arrows(e) {
  const items = /** @type {HTMLElement[]} */ ([...(/** @type {HTMLElement} */ (e.currentTarget)).querySelectorAll('[role="menuitem"]')]);
  const at = items.indexOf(/** @type {HTMLElement} */ (document.activeElement));
  const to = e.key === 'ArrowDown' ? at + 1 : e.key === 'ArrowUp' ? at - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : null;
  if (to == null) return;
  e.preventDefault();
  items[(to + items.length) % items.length]?.focus();
}

export function RowMenu() {
  const words = useWords('rows');
  const m = rowMenu.value;
  const ref = useRef(/** @type {HTMLDivElement | null} */ (null));
  const [item, setItem] = useState(/** @type {any} */ (null));
  const [at, setAt] = useState({ left: 0, top: 0 });
  useEffect(() => {
    setItem(null);
    if (m) library.query('row.item', { key: m.key }).then(setItem, () => setItem(null));
  }, [m?.key, m?.x, m?.y]);
  // Inside the screen, beside the point where it was asked for.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !m) return;
    const r = el.getBoundingClientRect();
    setAt({ left: Math.max(8, Math.min(m.x, innerWidth - r.width - 8)), top: Math.max(8, Math.min(m.y, innerHeight - r.height - 8)) });
    /** @type {HTMLElement | null} */ (el.querySelector('[role="menuitem"]'))?.focus();
  }, [item, m, words]);
  if (!m || !words) return null;
  const close = () => { rowMenu.value = null; };
  const run = (/** @type {() => unknown} */ f) => () => { close(); Promise.resolve(f()).catch((e) => console.warn('Row:', e?.message ?? String(e))); };
  const many = picked.value.length > 1 && picked.value.includes(m.key) ? picked.value : null;
  const section = SECTIONS.has(m.section) ? m.section : 'articles';
  const manyItems = many && (
    <>
      <p class="fr-rowmenu__head">{t('frame.rows.picked', { n: many.length })}</p>
      <button type="button" role="menuitem" class="fr-rowmenu__item" onClick={run(() => rowsDo(many, 'read'))}>{t('frame.rows.markRead')}</button>
      <button type="button" role="menuitem" class="fr-rowmenu__item" onClick={run(() => rowsDo(many, 'unread'))}>{t('frame.rows.markUnread')}</button>
      <button type="button" role="menuitem" class="fr-rowmenu__item" onClick={run(() => rowsDo(many, 'fav'))}>{t('frame.rows.favAll')}</button>
      <button type="button" role="menuitem" class="fr-rowmenu__item is-danger" onClick={run(() => rowsDo(many, 'trash'))}>{t('frame.rows.trash')}</button>
      <button type="button" role="menuitem" class="fr-rowmenu__item" onClick={run(() => { picked.value = []; })}>{t('frame.rows.letGo')}</button>
    </>
  );
  const oneItems = item && (
    <>
      <button type="button" role="menuitem" class="fr-rowmenu__item" onClick={run(() => navigate(`/${section}/item/${encodeURIComponent(item.key)}`))}>{t('frame.rows.open')}</button>
      {item.url && <button type="button" role="menuitem" class="fr-rowmenu__item" onClick={run(() => window.open(item.url, '_blank', 'noopener,noreferrer'))}>{t('frame.rows.openSite')}</button>}
      <button type="button" role="menuitem" class="fr-rowmenu__item" onClick={run(() => rowDo(item.key, section, 'read'))}>{item.readAt ? t('frame.rows.unread') : t(`frame.rows.read.${section}`)}</button>
      <button type="button" role="menuitem" class="fr-rowmenu__item" onClick={run(() => rowDo(item.key, section, 'fav'))}>{item.favoritedAt ? t('frame.rows.unfav') : t('frame.rows.fav')}</button>
      <button type="button" role="menuitem" class="fr-rowmenu__item" onClick={run(() => addTaskFrom({ key: item.key, title: item.title ?? '', section, words: item.words, seconds: item.seconds }))}>{t('frame.rows.task')}</button>
      {item.url && <button type="button" role="menuitem" class="fr-rowmenu__item" onClick={run(async () => { await navigator.clipboard.writeText(item.url); say(t('frame.rows.copied')); })}>{t('frame.rows.copy')}</button>}
      <button type="button" role="menuitem" class="fr-rowmenu__item" onClick={run(() => pick(item.key))}>{t('frame.rows.pick')}</button>
      <button type="button" role="menuitem" class="fr-rowmenu__item is-danger" onClick={run(() => rowsDo([item.key], 'trash'))}>{t('frame.rows.trash')}</button>
    </>
  );
  return (
    <>
      <div class="fr-rowmenu__away" onClick={close} onContextMenu={(e) => { e.preventDefault(); close(); }} />
      <div ref={ref} class="fr-rowmenu" role="menu" aria-label={many ? t('frame.rows.picked', { n: many.length }) : (item?.title ?? t('frame.rows.menu'))}
        style={{ left: `${at.left}px`, top: `${at.top}px` }} onKeyDown={(e) => { if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); close(); } else arrows(e); }}>
        {many ? manyItems : item ? oneItems : null}
      </div>
    </>
  );
}

/** The bar while rows are picked: how many, and what to do with them all. */
export function PickedBar() {
  const words = useWords('rows');
  const n = picked.value.length;
  if (!n || !words) return null;
  const all = () => {
    const keys = [...(document.getElementById('fr-main')?.querySelectorAll('[data-item]') ?? [])].map((r) => /** @type {HTMLElement} */ (r).dataset.item ?? '').filter(Boolean);
    picked.value = [...new Set([...picked.value, ...keys])];
  };
  return (
    <div class="fr-picked" role="toolbar" aria-label={t('frame.rows.bar')}>
      <span class="fr-picked__n fr-num" aria-live="polite">{t('frame.rows.picked', { n })}</span>
      <button type="button" class="fr-btn fr-btn--quiet" onClick={() => rowsDo(picked.value, 'read')}>{t('frame.rows.markRead')}</button>
      <button type="button" class="fr-btn fr-btn--quiet" onClick={() => rowsDo(picked.value, 'unread')}>{t('frame.rows.markUnread')}</button>
      <button type="button" class="fr-btn fr-btn--quiet" onClick={() => rowsDo(picked.value, 'fav')}>{t('frame.rows.favAll')}</button>
      <button type="button" class="fr-btn fr-btn--quiet" onClick={() => rowsDo(picked.value, 'trash')}>{t('frame.rows.trash')}</button>
      <button type="button" class="fr-btn fr-btn--quiet" onClick={all}>{t('frame.rows.pickAll')}</button>
      <button type="button" class="fr-iconbtn" aria-label={t('frame.rows.letGo')} onClick={() => { picked.value = []; }}><Icon name="close" /></button>
    </div>
  );
}
