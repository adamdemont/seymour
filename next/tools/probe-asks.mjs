// One or two real questions for each lookup, so probe.mjs can show that the site still answers and Seymour still reads it. One file a subject, in asks/.
import * as games from './asks/games.mjs'; import * as shows from './asks/shows.mjs'; import * as civic from './asks/civic.mjs'; import * as local from './asks/local.mjs'; import * as nature from './asks/nature.mjs'; import * as health from './asks/health.mjs'; import * as learn from './asks/learn.mjs'; import * as home from './asks/home.mjs';
const ALL = [games, shows, civic, local, nature, health, learn, home];
export const TRY = Object.assign({ 'place-find': [{ q: '43215' }, { q: 'Point Pleasant, West Virginia' }] }, ...ALL.map((a) => a.TRY));
export const before = (s) => { for (const a of ALL) a.before(s); };
