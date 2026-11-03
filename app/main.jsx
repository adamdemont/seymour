// Seymour starts here: the catalog, the styles, then the app.

import { render } from 'preact';
import { setCatalog } from '@core/catalog.js';
import en from './catalog/en.js';
import './styles/tokens.css';
import '../design/components.css';
import './styles/app.css';
import { App } from './App.jsx';
import { library } from '@core/library.js';
import { moduleWords } from '@core/modules.js';
import '@modules/index.js';
import { startChecking, checkFeeds, subscribe } from '@core/checker.js';
import { applyAppearance, rememberedTheme } from '@core/settings.js';
import { startUpdates } from '@core/updates.js';
import { startShortcuts, handlers } from '@core/shortcuts.js';
import { startHousekeeping, runHousekeeping } from '@core/housekeeping.js';

setCatalog('en-US', { ...en, ...moduleWords() });
// The theme from last time until the library says otherwise, so the first paint is right.
const remembered = rememberedTheme();
if (remembered) document.documentElement.dataset.theme = remembered;
applyAppearance();
// For the console and the tests: the library this tab talks to.
/** @type {any} */ (window).seymour = { library, checkFeeds, subscribe, handlers, runHousekeeping };
startChecking();
startUpdates();
startShortcuts();
startHousekeeping();
render(<App />, /** @type {HTMLElement} */ (document.getElementById('app')));
