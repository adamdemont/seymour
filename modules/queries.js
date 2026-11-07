// Every module's named queries, for the library worker that runs them (workers/library.js).
// The page gets the same ones from each manifest as it registers (core/modules.js); the
// worker loads only these, not the modules' screens or words.

import { addQueries } from '../core/queries.js';
import social from './2.1-social/queries.js';
import entertainment from './3.0-entertainment/queries.js';
import podcasts from './3.5-podcasts/queries.js';
import calendars from './4.1-calendars/queries.js';
import alerts from './4.6-alerts/queries.js';

addQueries(social);
addQueries(entertainment);
addQueries(podcasts);
addQueries(calendars);
addQueries(alerts);
