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
import { startPrefs } from './prefs.js';
import { startTrashEmptying } from './trash.js';

setCatalog('en-US', en);
// Daylight or Midnight, as the device is set; Settings' Appearance comes with its screen.
const dark = matchMedia('(prefers-color-scheme: dark)');
const theme = () => { document.documentElement.dataset.theme = dark.matches ? 'midnight' : 'daylight'; };
theme();
dark.addEventListener('change', theme);
startPrefs();
startTrashEmptying();
// For the console and the tests: the library this tab talks to.
/** @type {any} */ (window).seymour = { library };
render(<Frame />, /** @type {HTMLElement} */ (document.getElementById('app')));
