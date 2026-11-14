// The new frame starts here (docs/r2-plan.md): the catalog, the styles, the theme the
// device asks for, the frame's settings, then the frame. Until step 4 it lives at /next,
// beside the first build, with a library of its own.

import { render } from 'preact';
import { setCatalog } from '@core/catalog.js';
import en from '../catalog/en.js';
import '../styles/tokens.css';
import './frame.css';
import { Frame } from './Frame.jsx';
import { library } from './library.js';
import { effect } from '@preact/signals';
import { startPrefs, pref, loaded } from './prefs.js';
import { openedBare, navigate, route } from './router.js';
import { startTrashEmptying } from './trash.js';
import { startChecking, checkDue } from './checker.js';
import { startKeys } from './keys.js';

setCatalog('en-US', en);
// Daylight or Midnight: as the device is set, or as Appearance says.
const dark = matchMedia('(prefers-color-scheme: dark)');
const theme = () => {
  const chosen = pref('appearance.theme');
  document.documentElement.dataset.theme = chosen === 'dark' || (chosen !== 'light' && dark.matches) ? 'midnight' : 'daylight';
};
effect(theme);
dark.addEventListener('change', theme);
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
startChecking();
startKeys();
// For the console and the tests: the library this tab talks to.
/** @type {any} */ (window).seymour = { library, checkDue };
render(<Frame />, /** @type {HTMLElement} */ (document.getElementById('app')));
