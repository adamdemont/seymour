// On the phone (round 11; docs/r18-plan.md): pull a list down from the top to read every
// source now, and swipe a row (right: read or unread; left: a favorite or not). Loaded only
// on a touch screen, after the app has opened, so a computer downloads none of it. Rows
// that can be swiped say so with data-swipe (the item's key) and data-swipe-section; a row
// moves its contents while the row itself, behind them, says what letting go will do.
// Both listen passively and leave vertical scrolling to the browser (touch-action: pan-y
// on the rows), so a list scrolls as it always does.

import { t } from '@core/catalog.js';
import { pref } from './prefs.js';
import { route } from './router.js';
import { say } from './toast.jsx';
import { checkDue } from './checker.js';
import { rowDo, openMenu, rowMenu } from './rows.js';
import { panelMenu, openPanelMenu } from './panel-menu.js';

/** Where pulling down checks: Home, each content section, a source's and a view's lists. */
const PULLS = new Set(['home', 'section', 'source', 'category', 'tag', 'unfiled']);
/** How far, after the pull's give, a pull or a swipe must go to count. */
export const PULL_AT = 64;
export const SWIPE_AT = 88;

/** What a swipe does, said and undoable: right marks read (or unread), left favorites (or not); the keys and a row's menu do the same (app/rows.js). */
export const swipeDo = rowDo;

/** @param {HTMLElement} main */
function startPull(main) {
  // Over the top of the list, outside what Preact draws, so it never disturbs a screen.
  const note = document.createElement('div');
  note.className = 'fr-pull';
  note.setAttribute('aria-hidden', 'true');
  document.body.append(note);
  let y0 = -1;
  let got = 0;
  const reset = () => { y0 = -1; got = 0; note.style.height = '0px'; note.classList.remove('is-armed', 'is-on'); };
  main.addEventListener('touchstart', (e) => {
    const can = e.touches.length === 1 && main.scrollTop <= 0 && PULLS.has(route.value.screen) && !document.querySelector('dialog[open]')
      && !/** @type {Element} */ (e.target).closest?.('[data-swipe], input, textarea, select');
    y0 = can ? e.touches[0].clientY : -1;
    if (can) { const box = main.getBoundingClientRect(); note.style.top = `${box.top}px`; note.style.left = `${box.left}px`; note.style.width = `${box.width}px`; }
  }, { passive: true });
  main.addEventListener('touchmove', (e) => {
    if (y0 < 0) return;
    const dy = e.touches[0].clientY - y0;
    if (dy <= 0 || main.scrollTop > 0) { reset(); return; }
    got = Math.min(dy * 0.5, PULL_AT * 1.5); // the pull gives a little, then more slowly
    note.style.height = `${got}px`;
    note.classList.add('is-on');
    const armed = got >= PULL_AT;
    note.classList.toggle('is-armed', armed);
    note.textContent = armed ? t('frame.pull.release') : t('frame.pull.pull');
  }, { passive: true });
  const end = () => {
    if (y0 >= 0 && got >= PULL_AT) {
      checkDue({ all: true }).catch(() => {});
      say(t('frame.home.refreshing'));
    }
    reset();
  };
  main.addEventListener('touchend', end, { passive: true });
  main.addEventListener('touchcancel', reset, { passive: true });
}

/** @param {HTMLElement} main */
function startSwipe(main) {
  /** @type {HTMLElement | null} */ let row = null;
  let x0 = 0;
  let y0 = 0;
  let dx = 0;
  let across = /** @type {boolean | null} */ (null);
  const move = (/** @type {number} */ x) => { for (const c of /** @type {HTMLElement[]} */ ([...(row?.children ?? [])])) c.style.transform = x ? `translateX(${x}px)` : ''; };
  const done = () => {
    if (row) {
      row.classList.remove('is-swiping', 'is-armed');
      delete row.dataset.swipeSide;
      row.style.removeProperty('--swipe-w');
      for (const c of /** @type {HTMLElement[]} */ ([...row.children])) { c.style.transition = 'transform 160ms ease-out'; c.style.transform = ''; }
      const r = row;
      setTimeout(() => { for (const c of /** @type {HTMLElement[]} */ ([...r.children])) c.style.transition = ''; }, 200);
    }
    row = null; dx = 0; across = null;
  };
  main.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1 || pref('reading.swipe') === false) return;
    row = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest?.('[data-swipe]'));
    if (!row) return;
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; across = null;
  }, { passive: true });
  main.addEventListener('touchmove', (e) => {
    if (!row) return;
    const x = e.touches[0].clientX - x0;
    const y = e.touches[0].clientY - y0;
    if (across === null) {
      if (Math.abs(x) < 10 && Math.abs(y) < 10) return;
      across = Math.abs(x) > Math.abs(y) * 1.5;
      if (!across) { row = null; return; }
      row.classList.add('is-swiping');
    }
    dx = Math.max(-SWIPE_AT * 1.6, Math.min(SWIPE_AT * 1.6, x));
    const side = dx > 0 ? 'read' : 'fav';
    if (row.dataset.swipeSide !== side) {
      row.dataset.swipeSide = side;
      const read = row.classList.contains('is-read');
      row.dataset.swipeLabel = side === 'read' ? (read ? t('frame.swipe.unread') : t(`frame.swipe.read.${row.dataset.swipeSection}`)) : t('frame.swipe.fav');
    }
    row.classList.toggle('is-armed', Math.abs(dx) >= SWIPE_AT);
    row.style.setProperty('--swipe-w', `${Math.abs(dx)}px`);
    move(dx);
  }, { passive: true });
  main.addEventListener('touchend', () => {
    if (row && across && Math.abs(dx) >= SWIPE_AT) swipeDo(String(row.dataset.swipe), String(row.dataset.swipeSection), dx > 0 ? 'read' : 'fav').catch(() => {});
    done();
  }, { passive: true });
  main.addEventListener('touchcancel', done, { passive: true });
}

/** How long a finger rests on a row before its menu opens (Settings, Accessibility, Long press). */
const holdMs = () => Number(pref('access.longPress')) || 500;

/**
 * A long press on a row opens its menu (round 15; app/rows.js). Android also says so with a
 * contextmenu event, which app/rows.js takes; Safari on an iPhone doesn't, so the time is
 * kept here. A finger that moves is a scroll or a swipe instead. The tap that ends a hold
 * opens nothing.
 * @param {HTMLElement} main
 */
function startHold(main) {
  let timer = 0;
  let x0 = 0;
  let y0 = 0;
  let heldAt = 0;
  const stop = () => { clearTimeout(timer); timer = 0; };
  main.addEventListener('touchstart', (e) => {
    stop();
    if (e.touches.length !== 1) return;
    const row = /** @type {HTMLElement | null} */ (e.target instanceof Element ? e.target.closest('[data-item], [data-menu]') : null);
    if (!row) return;
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
    timer = setTimeout(() => {
      timer = 0;
      if (rowMenu.value || panelMenu.value) return;
      heldAt = Date.now();
      // A row's menu, or (on the More screen) a section's, category's, tag's or source's (round 18).
      if (row.dataset.menu) openPanelMenu(row, x0, y0); else openMenu(row, x0, y0);
      navigator.vibrate?.(10);
    }, holdMs());
  }, { passive: true });
  main.addEventListener('touchmove', (e) => {
    if (timer && (Math.abs(e.touches[0].clientX - x0) > 8 || Math.abs(e.touches[0].clientY - y0) > 8)) stop();
  }, { passive: true });
  main.addEventListener('touchend', stop, { passive: true });
  main.addEventListener('touchcancel', stop, { passive: true });
  main.addEventListener('click', (e) => { if (Date.now() - heldAt < 700) { e.preventDefault(); e.stopPropagation(); heldAt = 0; } }, true);
}

/** Starts all three, once. */
export function startGestures() {
  const main = document.getElementById('fr-main');
  if (!main || main.dataset.gestures) return;
  main.dataset.gestures = '1';
  startPull(main);
  startSwipe(main);
  startHold(main);
}
