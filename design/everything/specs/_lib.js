// Seymour in depth: the design as data. Every group file calls SEY.group({...}); data sources
// call SEY.data({...}); free help programs call SEY.programs({...}). The prototype and the review
// workbook both read these, so the design and the prototype can't drift apart.
//
// Group:   { id, name, icon, pitch, team: [Finding], modules: [Module], rules: [Rule] }
// Finding: { who: 'expert role', on: 'module id' or 'all', says: ['what they insist on', ...],
//            changed: ['what changed because of them', ...] }
// Module:  { id, name, icon, pitch, tabs: [Tab], tools: [Tool], see: [Resource ids or objects],
//            data: [dataset ids], links: [{ to: 'group.module', how }], premium: [text],
//            income: [text], later: [text] }
// Tab:     { id, name, table, from: 'commons' | 'new' | 'view', about, view, cols: [Col], rows: [[...]],
//            filter: 'how a shared table is narrowed for this tab', empty: 'empty-state words' }
//          view: 'table' (default), 'cards', 'board:<Col>', 'timeline', 'calendar', 'form' (one record)
// Col:     [Name, type, Label, help, flags]
//          type: text, long, date, month, year, datetime, time, money, num, int, pct, bool, url,
//                email, phone, rating, tags, file, last4, place, dur, code, checks:<A|B>,
//                pick:<A|B|C>, ref:<Table>, calc
//          flags (space separated): req, new (not in commons yet), list (shown in the list),
//                auto=<dataset or tab id> (offered while typing), priv (sensitive: app lock and
//                encrypted backup), adv (under "More details"), fed (federal/state applications)
// Tool:    { id, name, about, uses: [tab ids or datasets], status: 'works' | 'key' | 'premium' | 'later' }
// Rule:    { when, then: [what Seymour does], to: ['group.module', ...] }  (feed me, see more)
// Dataset: { name, by, url, access: none|key|paid|bundle|export|link, cost, license, how: device|relay|action|bundle|link,
//            secret: 'ENV_NAME, ...' (stored as a Worker secret), userKey: true (the person's own token, kept on
//            their device), optional, premium, partOf, refresh, note }
// Resource:{ id, name, url, who, why, kind: program | hotline | guide | tool | data | community, cost }
(function (root) {
  const SEY = root.SEY || (root.SEY = { groups: [], D: {}, P: {}, team: [] });
  SEY.group = (g) => { SEY.groups.push(g); return g; };
  SEY.data = (o) => Object.assign(SEY.D, o);  // datasets live in SEY.D
  SEY.programs = (o) => Object.assign(SEY.P, o);  // programs live in SEY.P
  SEY.allTeam = (list) => { SEY.team.push(...list); };
  SEY.setApp = (a) => { SEY.app = a; return a; };  // app-wide design from the developer pass (app.js)
  // New modules for a group defined in another file (more.js); framework.js adds them before any move.
  SEY.addModules = (gid, x) => { (SEY.pending || (SEY.pending = [])).push(Object.assign({ gid }, x)); };
  // Extra connections between modules, written after the framework moves (absolute group.module ids).
  SEY.addLinks = (list) => { (SEY.pendingLinks || (SEY.pendingLinks = [])).push(...list); };
  // Second expert pass (depth.js): more datasets, tools, rules, findings and columns for modules that
  // came out thin. Uses final group.module ids; framework.js applies it after every move.
  SEY.deepen = (list) => { (SEY.pendingDeep || (SEY.pendingDeep = [])).push(...list); };
  SEY.coverage = (list) => { SEY.cover = list; };  // the whole-of-life checklist (coverage.js)
  // Forms pass (forms.js): fields the app's own hand-built forms add, by app module and tab ("garden.gardens"),
  // each with the app table it keeps them in. The script adds the columns the table lacks and the words.
  SEY.handForms = (list) => { (SEY.pendingHand || (SEY.pendingHand = [])).push(...list); };
})(typeof window !== 'undefined' ? window : globalThis);
