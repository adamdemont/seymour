// Every module Seymour ships, registered in order (a module's reliesOn must come first).
// The app imports this once; nothing else imports a module directly, except the library
// worker, which takes the modules' named queries from modules/queries.js.

import { registerModule } from '../core/modules.js';
import blogs from './1.1-blogs/module.js';
import social from './2.1-social/module.js';
import forums from './2.2-forums/module.js';
import entertainment from './3.0-entertainment/module.js';
import books from './3.1-books/module.js';
import music from './3.4-music/module.js';
import podcasts from './3.5-podcasts/module.js';
import images from './2.3-images/module.js';
import video from './3.10-video/module.js';
import calendars from './4.1-calendars/module.js';
import alerts from './4.6-alerts/module.js';
import software from './5.1-software/module.js';
import status from './5.5-status/module.js';
import papers from './6.1-papers/module.js';
import recipes from './7.1-recipes/module.js';

export const MODULES = [blogs, social, images, podcasts, video, calendars, alerts, software, forums, entertainment, books, music, status, papers, recipes];
for (const m of MODULES) registerModule(m);
