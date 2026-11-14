// The library worker for schema version 2 (docs/data-model.md), which the new frame opens
// (docs/r2-plan.md). Its files live in their own storage pool, so a tab of the first build
// and a tab of the new frame never hold the same files; nothing moves between them.

import SCHEMA from '../db/v2/schema.sql?raw';
import { V2 } from '../db/v2/profile.js';
import { hostLibrary } from './library-host.js';

hostLibrary({ schema: SCHEMA, pool: 'seymour-v2', profile: V2 });
