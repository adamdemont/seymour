// Every module Seymour ships, registered in order (a module's reliesOn must come first).
// The app imports this once; nothing else imports a module directly, except the library
// worker, which takes the modules' named queries from modules/queries.js.

import { registerModule } from '../core/modules.js';
import blogs from './1.1-blogs/module.js';
import podcasts from './3.5-podcasts/module.js';

export const MODULES = [blogs, podcasts];
for (const m of MODULES) registerModule(m);
