// Every module Seymour ships, registered in order (a module's reliesOn must come first).
// The app imports this once; nothing else imports a module directly.

import { registerModule } from '../core/modules.js';
import blogs from './1.1-blogs/module.js';

export const MODULES = [blogs];
for (const m of MODULES) registerModule(m);
