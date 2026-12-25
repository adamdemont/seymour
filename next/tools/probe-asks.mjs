// One or two real questions for each lookup, so probe.mjs can show that the site still answers and Seymour still reads it. One file a subject, in asks/.
import * as games from './asks/games.mjs'; import * as shows from './asks/shows.mjs'; import * as civic from './asks/civic.mjs'; import * as local from './asks/local.mjs'; import * as nature from './asks/nature.mjs'; import * as health from './asks/health.mjs'; import * as learn from './asks/learn.mjs'; import * as home from './asks/home.mjs'; import * as common from './asks/common.mjs';
const ALL = [games, shows, civic, local, nature, health, learn, home, common];
export const TRY = Object.assign({ 'place-find': [{ q: '43215' }, { q: 'Point Pleasant, West Virginia' }] }, ...ALL.map((a) => a.TRY));
/** One team's rows that no longer fit must not stop everyone else's check. */
export const before = (s) => { for (const a of ALL) try { a.before(s); } catch (e) { console.log(`FAIL before(): ${e.stack?.split('\n').slice(0, 3).join(' ')}`); } };
