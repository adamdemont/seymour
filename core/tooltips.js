// Tooltips (0.8.11): every icon, control and setting says what it is on hover, on keyboard
// focus and on a long press, from words it already has (its name, a setting's help, its
// shortcut), so there's nothing to keep in step. One tooltip at a time, in a role=tooltip
// element that the control points to with aria-describedby while it's showing (unless it
// only repeats the control's name, which a screen reader already reads). Escape hides it;
// the pointer can move onto it (WCAG 1.4.13). General settings: On, Delayed or Off.

import { setting } from './settings.js';

const CONTROLS = 'button, a[href], input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="switch"], [role="tab"], [role="radio"], [role="menuitem"], [role="option"], [role="slider"], [role="separator"][aria-label]';
const TARGETS = `${CONTROLS}, [title], [data-tip]`;
// Feed content isn't Seymour's (its links say where they go in the reader), and frames name themselves.
const SKIP = '.sy-item-text, iframe, .sy-tooltip';
const DELAY = { on: 450, delayed: 1400 };
const LONG_PRESS = 550;

/** @type {HTMLElement | null} */ let tip = null;
/** @type {Element | null} */ let showingFor = null;
/** @type {ReturnType<typeof setTimeout> | undefined} */ let timer;
/** @type {ReturnType<typeof setTimeout> | undefined} */ let hideTimer;
let swallowClick = false;

const mode = () => /** @type {'on' | 'delayed' | 'off'} */ (String(setting('tooltips') ?? 'on'));

/** A title becomes the tooltip's words, so the browser's own doesn't show beside it. */
function adoptTitle(/** @type {Element} */ el) {
  const title = el.getAttribute('title');
  if (!title || el.tagName === 'IFRAME') return;
  el.setAttribute('data-tip', title);
  el.removeAttribute('title');
  if (!el.getAttribute('aria-label') && !el.textContent?.trim() && !el.getAttribute('aria-labelledby')) el.setAttribute('aria-label', title);
}

const words = (/** @type {Element | null | undefined} */ el) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

/** The element's name, as a screen reader would say it (near enough for comparing). */
export function nameOf(/** @type {Element} */ el) {
  const label = el.getAttribute('aria-label');
  if (label) return label.trim();
  const by = el.getAttribute('aria-labelledby');
  if (by) return by.split(/\s+/).map((id) => words(document.getElementById(id))).join(' ').trim();
  const id = el.getAttribute('id');
  const forIt = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`) : null;
  if (forIt) return words(forIt);
  const wrap = el.closest('label');
  if (wrap) return words(wrap);
  return words(el);
}

/**
 * What the tooltip says for an element, or '' for none: its own words (data-tip, a title),
 * a setting's help line, then its name; with its keyboard shortcut after.
 */
export function tipFor(/** @type {Element} */ el) {
  if (el.closest(SKIP)) return '';
  adoptTitle(el);
  let text = el.getAttribute('data-tip') ?? '';
  // A setting's control: the help line under its name (Settings), else the name.
  const row = el.closest('.sy-setting');
  if (!text && row) text = words(row.querySelector('.sy-setting__help')) || words(row.querySelector('label, .sy-setting__name'));
  if (!text) text = nameOf(el);
  if (text.length > 160) text = `${text.slice(0, 157)}…`;
  const keys = el.getAttribute('aria-keyshortcuts');
  return text && keys ? `${text} (${keys})` : text;
}

function element() {
  if (tip?.isConnected) return tip;
  tip = document.createElement('div');
  tip.id = 'sy-tooltip';
  tip.className = 'sy-tooltip caption';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  return tip;
}

/** Whether a point is over the tooltip showing. */
function overTip(/** @type {number} */ x, /** @type {number} */ y) {
  if (!tip || tip.hidden || !tip.isConnected) return false;
  const r = tip.getBoundingClientRect();
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

// The tooltip goes inside its control's landmark or dialog: so a modal dialog doesn't hide
// it, and everything on the page stays inside a landmark.
const HOSTS = 'dialog, [role="dialog"], [role="alertdialog"], main, nav, aside, header, footer, [role="region"], [role="navigation"], [role="main"], [role="complementary"]';
function host(/** @type {Element} */ el, /** @type {HTMLElement} */ box) {
  const at = el.closest(HOSTS) ?? document.querySelector('main') ?? document.body;
  if (box.parentElement !== at) at.append(box);
}

function describe(/** @type {Element} */ el, /** @type {boolean} */ on) {
  const ids = (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter((x) => x && x !== 'sy-tooltip');
  if (on) ids.push('sy-tooltip');
  if (ids.length) el.setAttribute('aria-describedby', ids.join(' ')); else el.removeAttribute('aria-describedby');
}

function place(/** @type {Element} */ el, /** @type {HTMLElement} */ box) {
  // A switch's or checkbox's input is hidden inside the label that draws it: place by the label.
  const own = el.getBoundingClientRect();
  const r = own.width <= 2 && el.closest('label') ? /** @type {Element} */ (el.closest('label')).getBoundingClientRect() : own;
  const w = box.offsetWidth, h = box.offsetHeight, gap = 6;
  let top = r.bottom + gap;
  if (top + h > innerHeight - 4) top = Math.max(4, r.top - h - gap);
  const left = Math.min(Math.max(4, r.left + r.width / 2 - w / 2), innerWidth - w - 4);
  box.style.setProperty('left', `${Math.round(left)}px`);
  box.style.setProperty('top', `${Math.round(top)}px`);
}

/** Shows the tooltip for an element now. */
export function show(/** @type {Element} */ el) {
  clearTimeout(timer); clearTimeout(hideTimer);
  if (mode() === 'off' || !el.isConnected) return;
  const text = tipFor(el);
  if (!text) { hide(); return; }
  if (showingFor && showingFor !== el) describe(showingFor, false);
  const box = element();
  host(el, box);
  box.textContent = text;
  box.hidden = false;
  showingFor = el;
  // A screen reader already says the control's name and its description; the tooltip is added only when it says more.
  const description = (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter((id) => id && id !== 'sy-tooltip').map((id) => words(document.getElementById(id))).join(' ');
  if (text !== nameOf(el) && !description.includes(text)) describe(el, true);
  place(el, box);
}

/** Hides the tooltip showing, and with `all`, one about to show too. */
export function hide(all = true) {
  if (all) clearTimeout(timer);
  clearTimeout(hideTimer);
  if (showingFor) describe(showingFor, false);
  showingFor = null;
  if (tip) tip.hidden = true;
}
/** Hides the one showing in a moment, unless the pointer reaches it or another takes over. */
const hideSoon = (ms = 120) => { clearTimeout(hideTimer); hideTimer = setTimeout(() => hide(false), ms); };

function later(/** @type {Element} */ el, /** @type {number} */ ms) {
  clearTimeout(timer);
  const m = mode();
  if (m === 'off') return;
  // Moving from one control to the next while a tooltip shows: no wait.
  timer = setTimeout(() => show(el), showingFor ? 0 : ms ?? DELAY[m]);
}

/** The control under the pointer or focus: the element itself, or the control a label is for (switches and checkboxes draw their own box). */
function target(/** @type {EventTarget | null} */ t) {
  if (!(t instanceof Element)) return null;
  const hit = t.closest(TARGETS);
  if (hit) return hit;
  const label = t.closest('label');
  return label instanceof HTMLLabelElement && label.control ? label.control : null;
}

let started = false;
export function startTooltips() {
  if (started || typeof document === 'undefined') return;
  started = true;
  // Hover, with a mouse or a pen. The tooltip lets clicks through to what's under it, and
  // stays while the pointer is over it, so it can be read there (WCAG 1.4.13).
  addEventListener('pointerover', (/** @type {PointerEvent} */ e) => {
    if (e.pointerType === 'touch') return;
    if (overTip(e.clientX, e.clientY)) { clearTimeout(hideTimer); return; }
    const el = target(e.target);
    if (!el) return;
    adoptTitle(el);
    if (el === showingFor) { clearTimeout(hideTimer); return; }
    later(el, DELAY[mode() === 'delayed' ? 'delayed' : 'on']);
  }, true);
  addEventListener('pointermove', (/** @type {PointerEvent} */ e) => {
    if (e.pointerType === 'touch' || !showingFor || tip?.hidden) return;
    if (overTip(e.clientX, e.clientY) || target(e.target) === showingFor) clearTimeout(hideTimer);
    else hideSoon();
  }, { capture: true, passive: true });
  addEventListener('pointerout', (/** @type {PointerEvent} */ e) => {
    if (e.pointerType === 'touch' || e.relatedTarget) return;
    // Out of the window.
    clearTimeout(timer);
    if (showingFor) hideSoon();
  }, true);
  // Keyboard focus: not a click's, and not a box a screen focuses as it opens after a click.
  let byKeyboard = false;
  addEventListener('pointerdown', () => { byKeyboard = false; }, true);
  addEventListener('focusin', (e) => {
    const el = target(e.target);
    if (!el || !byKeyboard || !(e.target instanceof Element) || !e.target.matches(':focus-visible')) return;
    later(el, mode() === 'delayed' ? DELAY.delayed : 250);
  }, true);
  addEventListener('focusout', () => hideSoon(60), true);
  // Escape hides a tooltip that's showing; it still does what it always does (closes the sheet, the reader).
  addEventListener('keydown', (/** @type {KeyboardEvent} */ e) => {
    byKeyboard = true;
    if (e.key === 'Escape' && showingFor) hide();
  }, true);
  // A long press on a touch screen; the tap it ends with does nothing. Rows keep theirs for their menu (0.7.14).
  /** @type {Element | null} */ let pressed = null;
  addEventListener('pointerdown', (/** @type {PointerEvent} */ e) => {
    if (e.pointerType !== 'touch') { if (showingFor && !tip?.contains(/** @type {Node} */ (e.target))) hide(); return; }
    const el = target(e.target);
    if (!el || el.closest('.sy-row, .card')) return;
    pressed = el;
    clearTimeout(timer);
    if (mode() === 'off') return;
    timer = setTimeout(() => { if (pressed === el) { show(el); swallowClick = !!showingFor; } }, LONG_PRESS);
  }, true);
  const lift = () => { pressed = null; clearTimeout(timer); if (swallowClick) hideSoon(1500); };
  addEventListener('pointerup', lift, true);
  addEventListener('pointercancel', lift, true);
  addEventListener('contextmenu', (e) => { if (swallowClick) e.preventDefault(); }, true);
  addEventListener('click', (e) => {
    if (swallowClick) { swallowClick = false; e.preventDefault(); e.stopPropagation(); return; }
    if (showingFor && !tip?.contains(/** @type {Node} */ (e.target))) hide();
  }, true);
  addEventListener('scroll', () => { if (showingFor) hide(); }, true);
  addEventListener('resize', () => { if (showingFor) hide(); });
}
