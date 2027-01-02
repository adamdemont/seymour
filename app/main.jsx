// Seymour starts here (docs/r2-plan.md): the catalog, the styles, the theme the device asks
// for, the frame's settings, then the frame, on schema version 2.

import './new-app-return.js';
import './install-offer.js';
import { render } from 'preact';
import { setCatalog } from '@core/catalog.js';
import en from './catalog/en.js';
import './styles/tokens.css';
import './frame.css';
import './layout.css';
import { Frame } from './Frame.jsx';
import { library } from './library.js';
import { effect } from '@preact/signals';
import { startPrefs, pref, setPref, loaded } from './prefs.js';
import { openedBare, navigate, route } from './router.js';
import { startTrashEmptying } from './trash.js';
import { startRequestsLog } from './requests-log.js';
import { startTagClearing } from './favorites.jsx';
import { startKeeping } from './offline.js';
import { preloadScreens } from './lazy.js';
import { startChecking, checkDue } from './checker.js';
import { startReminders } from './event-reminders.js';
import { startNotify, checkNotify } from './notify.js';
import { startBadge, updateBadge } from './badge.js';
import { startOccasions } from './occasions.js';
import { startKeys } from './keys.js';
import { startRows } from './rows.js';
import { startPanelMenu } from './panel-menu.js';
import { applyReading } from './reading-look.js';
import { applyFormats } from './formats.js';
import { applyLooks, startLooks, moveOldLooks } from './looks.js';
import { startSince } from './since.js';
import { startAppShell } from './app-shell.js';
import { startSyncing, startDeviceCopy, startClearListening } from './sync.js';
import { mediaElement } from './player.js';
import { startLock } from './lock.js';
import { DEMO } from './demo-mode.js';

setCatalog('en-US', en);
// The theme, text size, contrast and motion: as the device is set, or as Settings says (app/looks.js).
effect(applyLooks);
startLooks();
// The December 20 theme rebuild: old untouched font and corner defaults become the theme's own, once.
let lookMoved = false;
effect(() => { if (!loaded.value || lookMoved) return; lookMoved = true; moveOldLooks().catch(() => {}); });
effect(applyReading);
// How dates and times are written (Settings, General; app/formats.js).
effect(applyFormats);
startPrefs();
// Opened at the bare address: the screen General's Opening screen names, once it's read.
let opened = false;
effect(() => {
  if (opened || !loaded.value) return;
  opened = true;
  const to = `/${pref('general.opening')}`;
  if (openedBare && route.value.path === '/home' && to !== '/home') navigate(to, { replace: true });
});
startTrashEmptying();
startRequestsLog();
startTagClearing();
// Demo mode (app/demo-mode.js): the sample library never fetches, syncs, notifies or counts.
if (!DEMO) startKeeping();
// Once the library is open: what can wait for it (the other screens, the offline copy).
const libraryOpen = new Promise((done) => {
  const stop = effect(() => { if (library.state.value?.open) { done(undefined); queueMicrotask(() => stop()); } });
  setTimeout(done, 30000); // a library that never opens still gets its screens
});
preloadScreens(libraryOpen);
if (!DEMO) { startChecking(); startReminders(); startNotify(); }
startBadge();
startOccasions();
startKeys();
startRows();
startPanelMenu();
startSince();
startAppShell(libraryOpen);
if (!DEMO) { startSyncing(); startDeviceCopy(); startClearListening(); }
// The first build kept its library in a storage pool of its own ('seymour'); Seymour now
// starts fresh on version 2, as decided, so that pool's files are let go once this tab is
// in charge of the new library (no tab of the first build can be open any more).
effect(() => {
  if (library?.state.value.role !== 'leader') return;
  navigator.storage?.getDirectory?.().then((d) => d.removeEntry('.seymour', { recursive: true })).catch(() => {});
});
// For the console and the tests: the library this tab talks to.
// On a touch screen, pulling a list down and swiping a row (round 11): loaded once the app
// has opened, and never on a computer without one.
const gestures = () => import('./gestures.js').then((m) => { m.startGestures(); return m; });
/** @type {any} */ (window).seymour = { library, checkDue, pref, setPref, checkNotify, updateBadge, gestures, media: mediaElement,
  checkWatches: () => import('./watches.js').then((m) => m.checkWatches()),
  checkJobSearches: () => import('./job-watch.js').then((m) => m.checkJobSearches(Date.now(), { all: true })) };
// A picture that doesn't arrive (offline, or gone from its site) leaves its space empty,
// not a broken-picture mark (polish pass, November 21).
document.addEventListener('error', (e) => { if (e.target instanceof HTMLImageElement) e.target.classList.add('is-broken'); }, true);
// Lock Seymour (0.19): with a passcode set, the lock is up before Seymour is drawn.
startLock();
// Demo mode: the sample rows, written the first time the demo library opens (and again after an
// update that adds modules), loaded only in demo mode.
if (DEMO) libraryOpen.then(() => import('./demo/fill.js')).then((m) => { /** @type {any} */ (window).seymour.demo = m; return m.fillDemo(); }).catch((e) => console.warn('Demo mode:', e?.message ?? String(e)));
render(<Frame />, /** @type {HTMLElement} */ (document.getElementById('app')));
if (globalThis.matchMedia?.('(pointer: coarse)').matches) setTimeout(() => { gestures().catch(() => {}); }, 1500);
// Usage counts (app/usage.js): loaded after the app opens; it sends nothing unless they're turned on.
if (!DEMO) setTimeout(() => { import('./usage.js').then((m) => m.startUsage()).catch(() => {}); }, 4000);
// Watches (app/watches.js): loaded after the app opens; checks only when there are watches.
if (!DEMO) setTimeout(() => { import('./watches.js').then((m) => m.startWatches()).catch(() => {}); }, 6000);
// Getting started and the tips (app/guide-watch.js): loaded after the app opens.
setTimeout(() => { import('./guide-watch.js').then((m) => m.startGuideWatch()).catch(() => {}); }, 1200);
