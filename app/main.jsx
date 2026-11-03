// Seymour starts here: the catalog, the styles, then the app.

import { render } from 'preact';
import { setCatalog } from '@core/catalog.js';
import en from './catalog/en.js';
import './styles/tokens.css';
import '../design/components.css';
import './styles/app.css';
import { App } from './App.jsx';

setCatalog('en-US', en);
render(<App />, /** @type {HTMLElement} */ (document.getElementById('app')));
