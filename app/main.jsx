// Seymour starts here: the catalog, the styles, then the app.

import { render } from 'preact';
import { setCatalog } from '@core/catalog.js';
import en from './catalog/en.js';
import './styles/tokens.css';
import '../design/components.css';
import './styles/app.css';
import { App } from './App.jsx';
import { library } from '@core/library.js';

setCatalog('en-US', en);
// For the console and the tests: the library this tab talks to.
/** @type {any} */ (window).seymour = { library };
render(<App />, /** @type {HTMLElement} */ (document.getElementById('app')));
