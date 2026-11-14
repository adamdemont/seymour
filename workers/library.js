// The library worker for schema version 1, the first build's (docs/architecture.md). The
// work is workers/library-host.js; slice R2 deletes this entry with version 1.

import SCHEMA from '../db/schema.sql?raw';
import '../modules/queries.js'; // the modules' named queries, beside the core's
import { hostLibrary } from './library-host.js';

hostLibrary({ schema: SCHEMA, pool: 'seymour' });
