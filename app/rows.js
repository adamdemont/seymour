// Lists you can drive (round 15; docs/r22-plan.md; 0.6.4, 0.6.6, 0.15.1): in Articles,
// Podcasts, Videos, Forums and Social, every row (in each view) says which item it is with
// data-item and data-item-section, and from that:
// - keys: j and k move a mark down the rows, Enter or o opens the marked one, s makes it
//   a favorite (or not), m marks it read (or unread), x picks it, Esc lets go;
// - a right-click, or a long press on a phone, opens the row's menu (app/RowMenu.jsx);
// - picked rows (x, the menu's Select, or a tap on another row while some are picked) get
//   one bar to act on them all at once, with one Undo.
// The menu, the bar and their words load the first time they're needed. Single-key shortcuts can be
// turned off (Settings, Keyboard), as WCAG 2.1.4 asks.

import { keyOf } from './keymap.js';
import { signal, effect } from '@preact/signals';
import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { route, navigate } from './router.js';
import { pref } from './prefs.js';
import { say } from './toast.jsx';
import { moveLess } from './looks.js';

/** The keys of the rows picked, in the order picked. */
export const picked = signal(/** @type {string[]} */ ([]));
/** The row the keys are on, by its item's key. */
export const cursor = signal(/** @type {string | null} */ (null));
/** A row's menu: which item, where on the screen; null when closed. */
export const rowMenu = signal(/** @type {null | { key: string, section: string, x: number, y: number }} */ (null));

/** The screens whose lists have rows to drive. */
const LISTS = new Set(['section', 'source', 'category', 'tag', 'unfiled']);
export const SECTIONS = new Set(['articles', 'podcasts', 'videos', 'forums', 'social']);

/**
 * The data attributes a row carries; one from a private category (0.19) is marked so, and
 * blurred until you point at it or move to it (app/frame.css).
 * @param {string} key @param {string} section @param {unknown} [priv]
 */
export const rowOf = (key, section, priv) => ({ 'data-item': key, 'data-item-section': section, ...(priv ? { 'data-private': '' } : {}) });

/** Whether single-key shortcuts are on (Settings, Keyboard). */
export const singleKeys = () => pref('keyboard.single') !== false;

const typing = (/** @type {EventTarget | null} */ el) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
const main = () => document.getElementById('fr-main');
/** Every row on the screen, in order. */
const rows = () => /** @type {HTMLElement[]} */ ([...(main()?.querySelectorAll('[data-item]') ?? [])]);
const rowFor = (/** @type {string | null} */ key) => (key ? rows().find((r) => r.dataset.item === key) ?? null : null);

/** The item's state now, from the library (the row may be older). @param {string} key */
const stateOf = async (key) => /** @type {{ readAt: number | null, favoritedAt: number | null } | null} */ (await library.query('swipe.item', { key }));

/**
 * One row's read (or unread) or favorite (or not), said and undoable. Returns the words it
 * said. Swipes (app/gestures.js), the keys and the menu all come here.
 * @param {string} key @param {string} section @param {'read' | 'fav'} what
 */
export async function rowDo(key, section, what) {
  const was = await stateOf(key);
  if (!was) return '';
  const now = Date.now();
  if (what === 'read') {
    await library.change(store.markRead(key, was.readAt ? null : now));
    const said = was.readAt ? t('frame.swipe.didUnread') : t(`frame.swipe.didRead.${section === 'social' ? 'articles' : section}`);
    say(said, () => library.change(store.markRead(key, was.readAt)), t('frame.undo'));
    return said;
  }
  await library.change(store.favorite(key, was.favoritedAt ? null : now));
  const said = was.favoritedAt ? t('frame.swipe.didUnfav') : t('frame.swipe.didFav');
  say(said, () => library.change(store.favorite(key, was.favoritedAt)), t('frame.undo'));
  return said;
}

/** Picks a row, or lets it go. @param {string} key */
export function pick(key) {
  picked.value = picked.value.includes(key) ? picked.value.filter((k) => k !== key) : [...picked.value, key];
}

/** Opens a row's item, as a click on its own link would. @param {HTMLElement} row */
function openRow(row) {
  const link = /** @type {HTMLAnchorElement | null} */ (row.querySelector('a[href*="/item/"]') ?? row.querySelector('a[href^="/"]'));
  if (link) link.click();
  else navigate(`/${row.dataset.itemSection}/item/${encodeURIComponent(row.dataset.item ?? '')}`);
}

/** The mark moved by one (j: +1, k: -1), onto the first row if none is marked. @param {number} by */
function move(by) {
  const all = rows();
  if (!all.length) return;
  const at = all.findIndex((r) => r.dataset.item === cursor.value);
  const to = all[at < 0 ? (by > 0 ? 0 : all.length - 1) : Math.max(0, Math.min(all.length - 1, at + by))];
  cursor.value = to.dataset.item ?? null;
  to.scrollIntoView({ block: 'nearest', behavior: moveLess() ? 'auto' : 'smooth' });
}

/** Marks the rows on screen: the one the keys are on, and those picked. Preact leaves these attributes alone. */
function paint() {
  const on = new Set(picked.value);
  for (const r of rows()) {
    const k = r.dataset.item ?? '';
    if (on.has(k)) r.setAttribute('data-picked', ''); else r.removeAttribute('data-picked');
    if (k === cursor.value) r.setAttribute('data-cursor', ''); else r.removeAttribute('data-cursor');
  }
}

/** Whether the keys drive rows here: a list screen of a content section, with no reader open beside it. */
function driving() {
  const r = route.value;
  if (!LISTS.has(r.screen)) return false;
  if (r.screen === 'section' && !SECTIONS.has(r.params.section)) return false;
  return !main()?.querySelector('.fr-reader');
}

export function startRows() {
  // A new screen starts with nothing marked or picked.
  let was = route.value.path;
  effect(() => {
    if (route.value.path !== was) { was = route.value.path; picked.value = []; cursor.value = null; rowMenu.value = null; }
  });
  effect(() => { picked.value; cursor.value; queueMicrotask(paint); });
  // Rows drawn later (more loaded, a filter changed) are painted too.
  let soon = 0;
  new MutationObserver(() => { if (!soon) soon = requestAnimationFrame(() => { soon = 0; paint(); }); })
    .observe(document.getElementById('app') ?? document.body, { childList: true, subtree: true });

  addEventListener('keydown', (/** @type {KeyboardEvent} */ e) => {
    if (e.key === 'Escape' && (picked.value.length || cursor.value) && !document.querySelector('dialog[open]') && !rowMenu.value) {
      picked.value = []; cursor.value = null; return;
    }
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || document.querySelector('dialog[open]') || !singleKeys() || !driving()) return;
    const row = rowFor(cursor.value);
    // Each key as Settings, Keyboard has it (0.15.3; app/keymap.js).
    const act = /** @type {Record<string, () => void>} */ ({
      [keyOf('list.next')]: () => move(1),
      [keyOf('list.prev')]: () => move(-1),
      ...(row ? {
        Enter: () => openRow(row),
        [keyOf('list.open')]: () => openRow(row),
        [keyOf('list.favorite')]: () => { rowDo(row.dataset.item ?? '', row.dataset.itemSection ?? '', 'fav'); },
        [keyOf('list.read')]: () => { rowDo(row.dataset.item ?? '', row.dataset.itemSection ?? '', 'read'); },
        [keyOf('list.pick')]: () => pick(row.dataset.item ?? ''),
      } : {}),
    })[e.key];
    // Enter on a focused link or button is that control's own.
    if (!act || (e.key === 'Enter' && e.target instanceof HTMLElement && e.target.closest('a, button'))) return;
    e.preventDefault();
    act();
  });

  // A right-click on a row opens its menu (on Android a long press sends the same).
  addEventListener('contextmenu', (/** @type {MouseEvent} */ e) => {
    const row = /** @type {HTMLElement | null} */ (e.target instanceof Element ? e.target.closest('[data-item]') : null);
    if (!row || e.shiftKey || !main()?.contains(row)) return; // Shift+right-click keeps the browser's own menu
    e.preventDefault();
    openMenu(row, e.clientX, e.clientY);
  });

  // While rows are picked, a tap on a row picks it or lets it go, rather than opening it.
  addEventListener('click', (/** @type {MouseEvent} */ e) => {
    if (!picked.value.length) return;
    const row = /** @type {HTMLElement | null} */ (e.target instanceof Element ? e.target.closest('[data-item]') : null);
    if (!row || !main()?.contains(row)) return;
    e.preventDefault();
    e.stopPropagation();
    pick(row.dataset.item ?? '');
  }, true);
}

/** A row's menu, at a point on the screen. @param {HTMLElement} row @param {number} x @param {number} y */
export function openMenu(row, x, y) {
  cursor.value = row.dataset.item ?? null;
  rowMenu.value = { key: row.dataset.item ?? '', section: row.dataset.itemSection ?? '', x, y };
}
