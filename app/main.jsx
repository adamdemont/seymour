// Seymour starts here: the catalog, the styles, then the app.

import { render } from 'preact';
import { setCatalog } from '@core/catalog.js';
import en from './catalog/en.js';
import './styles/tokens.css';
import '../design/components.css';
import './styles/app.css';
import { App } from './App.jsx';
import { library } from '@core/library.js';
import { moduleWords, moduleSections } from '@core/modules.js';
import '@modules/index.js';
import { startChecking, checkFeeds, subscribe } from '@core/checker.js';
import { applyAppearance, rememberedTheme, rememberedColors, setting, loaded, allSettings, CORE_SECTIONS } from '@core/settings.js';
import { startAppearance } from '@core/appearance.js';
import { startTooltips, tipFor } from '@core/tooltips.js';
import { startAnnouncing } from '@core/announce.js';
import { notify } from '@core/notices.js';
import { effect } from '@preact/signals';
import { navigate, route } from '@core/router.js';
import { startUpdates } from '@core/updates.js';
import { startShortcuts, handlers } from '@core/shortcuts.js';
import { startHousekeeping, runHousekeeping, startLogRecording, HOUSEKEEPING } from '@core/housekeeping.js';
import { startLanguage } from '@core/language.js';
import { startModuleSwitch, switchModule } from '@core/module-switch.js';
import { watchRelayConfig, refreshRelayConfig } from '@core/relay-config.js';
import { startPauseWatch, loadOwnKeys } from '@core/services.js';
import { startBadge } from '@core/badge.js';
import { startSyncing, syncNow, takeSignInReturn } from '@core/sync.js';
import * as player from '@core/player.js';
import * as offline from '@core/offline.js';
import * as older from '@core/older-items.js';

// Back from a cloud provider's sign-in page (/connect/done): its one-time code leaves the
// address bar before anything else runs.
takeSignInReturn();
setCatalog('en-US', { ...en, ...moduleWords() });
// v0.5: dates and numbers as General settings say (0.12.2), the modules switched off
// (0.13.1), services paused by the relay (0.11.3) and your own keys (0.11.2).
startLanguage();
startModuleSwitch();
watchRelayConfig();
loadOwnKeys();
startPauseWatch();
// The theme from last time until the library says otherwise, so the first paint is right.
const remembered = rememberedTheme();
if (remembered) document.documentElement.dataset.theme = remembered;
for (const [k, v] of Object.entries(rememberedColors())) document.documentElement.style.setProperty(`--${k}`, v);
applyAppearance();
// Layout, fonts and the accessibility options (0.8.7, 0.8.9, 0.8.13 to 0.8.17), tooltips (0.8.11).
startAppearance();
startTooltips();
// The opening view (0.8.10): "/" goes where the Appearance setting says, once it's known.
const stopOpening = effect(() => {
  if (!loaded.value) return;
  // The first time (0.10.5): an empty library that hasn't been set up opens Setup.
  if (route.value.path === '/' && setting('setup_done') !== true && library.info && library.info.feeds === 0 && library.info.items === 0) { navigate('/setup', { replace: true }); stopOpening(); return; }
  if (route.value.path === '/') { const v = String(setting('opening_view') ?? 'unread'); navigate(v === 'dashboard' ? '/dashboard' : `/items/${v}`, { replace: true }); }
  stopOpening();
});
// For the console and the tests: the library this tab talks to.
/** @type {any} */ (window).seymour = { library, checkFeeds, subscribe, handlers, runHousekeeping, syncNow, player, offline, older, tipFor, notify, housekeeping: HOUSEKEEPING, switchModule, refreshRelayConfig, fixes: () => import('@core/fix-actions.js'),
  settingsList: () => allSettings().map(({ key, section, hidden }) => ({ key, section, hidden: !!hidden })), sections: () => [...CORE_SECTIONS, ...moduleSections()] };
startChecking();
startSyncing();
startUpdates();
startShortcuts();
startHousekeeping();
startLogRecording();
offline.startOffline();
startBadge();
player.startPlayer();
startAnnouncing();
render(<App />, /** @type {HTMLElement} */ (document.getElementById('app')));
