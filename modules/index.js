// Every module Seymour ships, registered in order (a module's reliesOn must come first).
// The app imports this once; nothing else imports a module directly, except the library
// worker, which takes the modules' named queries from modules/queries.js.

import { registerModule } from '../core/modules.js';
import blogs from './1.1-blogs/module.js';
import podcasts from './3.5-podcasts/module.js';
import video from './3.10-video/module.js';
import software from './5.1-software/module.js';
import papers from './6.1-papers/module.js';
import recipes from './7.1-recipes/module.js';

export const MODULES = [blogs, podcasts, video, software, papers, recipes];
for (const m of MODULES) registerModule(m);
