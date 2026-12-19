// Lock Seymour (0.19; Settings, Privacy): with a passcode set, Seymour asks for it when it
// opens, after it's been away (hidden) for the time you chose, and after it's been on screen
// unused for the time you chose (idle). It keeps someone who
// picks up this device out of Seymour; it doesn't encrypt what's stored. The passcode's
// hash is kept on this device alone (core/passcode.js), in localStorage, so the lock is up
// before anything else is drawn. Part of the first download, with the lock screen itself
// (app/LockScreen.jsx), so nothing need load before it shows.

import { signal } from '@preact/signals';
import { asRecord } from '@core/passcode.js';
import { showLock, hideLock } from './LockScreen.jsx';

const KEY = 'seymour.lock';
/** Another tab locked: this one does too. */
const NOW = 'seymour.lock.now';
/** Wrong tries in a row and the wait they've earned, kept so a reload doesn't start them over. */
const TRIES = 'seymour.lock.tries';
/** When Seymour was last used on this device, in any tab (the idle lock). */
const USED = 'seymour.lock.used';

/** Whether Seymour is locked in this tab now. */
export const locked = signal(false);
/** Whether a passcode is set on this device (the Settings card follows it). */
export const lockSet = signal(false);

/** The kept record, or null. @returns {import('@core/passcode.js').LockRecord | null} */
export function lockRecord() {
  try { return asRecord(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return null; }
}

/** Keeps a new record (a passcode set or changed, or how long away), or none (the lock off). @param {import('@core/passcode.js').LockRecord | null} r */
export function keepRecord(r) {
  const was = lockRecord();
  try { if (r) localStorage.setItem(KEY, JSON.stringify(r)); else localStorage.removeItem(KEY); } catch { /* storage off: no lock can be kept */ }
  if (!r || r.hash !== was?.hash) keepTries({ wrong: 0, until: 0 });
  lockSet.value = Boolean(lockRecord());
}

/** Wrong tries in a row, and the time to wait until. @returns {{ wrong: number, until: number }} */
export function triesNow() {
  try {
    const v = JSON.parse(localStorage.getItem(TRIES) ?? 'null');
    return { wrong: Number(v?.wrong) || 0, until: Number(v?.until) || 0 };
  } catch { return { wrong: 0, until: 0 }; }
}

/** @param {{ wrong: number, until: number }} tries */
export function keepTries(tries) {
  try { if (tries.wrong) localStorage.setItem(TRIES, JSON.stringify(tries)); else localStorage.removeItem(TRIES); } catch { /* this visit only */ }
}

/** @type {HTMLDialogElement | null} */ let cover = null;
/** Where focus was when it locked, to go back to. @type {HTMLElement | null} */ let focusWas = null;

/** Locks this tab: the app is covered and can't be reached until the passcode is given. */
export function lock() {
  if (!lockRecord()) return;
  if (!locked.value) {
    const at = document.activeElement;
    focusWas = at instanceof HTMLElement && at !== document.body && !at.closest('#fr-lock') ? at : null;
  }
  locked.value = true;
  const app = document.getElementById('app');
  app?.setAttribute('inert', '');
  app?.setAttribute('aria-hidden', 'true');
  if (!cover) {
    // A modal dialog of its own, so it's above any sheet or dialog already open (they're in the top layer too).
    const d = document.createElement('dialog');
    d.className = 'fr-lock';
    d.id = 'fr-lock';
    d.setAttribute('aria-labelledby', 'fr-lock-title');
    // A key pressed on the lock screen goes no further than it; Esc doesn't close it, and if the browser closes it anyway, it's back at once.
    d.addEventListener('keydown', (e) => e.stopPropagation());
    d.addEventListener('cancel', (e) => e.preventDefault());
    d.addEventListener('close', () => { if (locked.value && d.isConnected) d.showModal(); });
    document.body.append(d);
    cover = d;
  }
  if (!cover.open) cover.showModal();
  showLock(cover);
  // The pop-out player's window (0.20) shows what's playing: it closes too.
  try { /** @type {any} */ (globalThis).documentPictureInPicture?.window?.close(); } catch { /* none open */ }
}

/** Opens it again, the passcode given. */
export function unlock() {
  locked.value = false;
  const app = document.getElementById('app');
  app?.removeAttribute('inert');
  app?.removeAttribute('aria-hidden');
  if (cover) {
    const was = cover;
    cover = null;
    was.close();
    hideLock(was);
  }
  const back = focusWas?.isConnected ? focusWas : document.getElementById('fr-main');
  focusWas = null;
  back?.focus({ preventScroll: true });
}

/** Locks every tab of Seymour on this device, this one too. */
export function lockEverywhere() {
  try { localStorage.setItem(NOW, String(Date.now())); } catch { /* this tab only */ }
  lock();
}

/** Locks at once when a passcode is set, then whenever Seymour's been away long enough. */
export function startLock() {
  lockSet.value = Boolean(lockRecord());
  if (lockSet.value) lock();
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    const r = lockRecord();
    if (!r || locked.value) return;
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now();
      if (!r.after) lock();
    } else if (hiddenAt && Date.now() - hiddenAt >= r.after * 60_000) lock();
  });
  // On screen but unused (a computer left open): anything pressed, typed, scrolled or touched
  // counts as use, in any of Seymour's tabs on this device, which share the last time used.
  let usedAt = Date.now();
  const used = () => {
    const now = Date.now();
    if (now - usedAt < 5_000) return;
    usedAt = now;
    try { localStorage.setItem(USED, String(now)); } catch { /* this tab only */ }
  };
  for (const kind of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll']) addEventListener(kind, used, { capture: true, passive: true });
  setInterval(() => {
    const r = lockRecord();
    if (!r?.idle || locked.value || document.visibilityState !== 'visible') return;
    let last = usedAt;
    try { last = Math.max(last, Number(localStorage.getItem(USED)) || 0); } catch { /* this tab's own */ }
    if (Date.now() - last >= r.idle * 60_000) lock();
  }, 20_000);
  addEventListener('storage', (/** @type {StorageEvent} */ e) => {
    if (e.key === NOW && e.newValue) lock();
    if (e.key === KEY) lockSet.value = Boolean(lockRecord());
  });
  // Keys pressed elsewhere while it's locked do nothing behind the lock screen.
  addEventListener('keydown', (e) => {
    if (!locked.value || (cover && e.target instanceof Node && cover.contains(e.target))) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    /** @type {HTMLInputElement | null | undefined} */ (cover?.querySelector('input'))?.focus();
  }, true);
}
