// THE FRAMEWORK (Dec 18, second pass). Loads LAST. The group files describe modules where their
// experts designed them; this file applies the framework decisions on top: a Core layer that is
// always on, modules moved to the life area where people look for them, merges and splits so each
// module is one job with 3 to 8 tabs, and every reference rewritten so links keep working.
// Each change carries the decision id from the framework plan (F-xx) so Adam can approve or reject
// it item by item; a rejected item is removed from DECISIONS and the specs fall back to the old shape.
(function (SEY) {
  const G = (id) => SEY.groups.find((g) => g.id === id);
  const M = (gid, mid) => { const g = G(gid); return g && g.modules.find((m) => m.id === mid); };
  const map = []; // [old ref, new ref], longest first when applied
  const note = (from, to) => map.push([from, to]);
  const takeModule = (gid, mid) => { const g = G(gid); const i = g.modules.findIndex((m) => m.id === mid); if (i < 0) throw new Error('framework: no ' + gid + '.' + mid); return g.modules.splice(i, 1)[0]; };
  const takeTabs = (gid, mid, ids) => { const m = M(gid, mid); const out = []; for (const id of ids) { const i = m.tabs.findIndex((t) => t.id === id); if (i < 0) throw new Error('framework: no tab ' + gid + '.' + mid + '.' + id); out.push(m.tabs.splice(i, 1)[0]); } return out; };
  const takeTools = (gid, mid, ids) => { const m = M(gid, mid); const out = []; for (const id of ids) { const i = (m.tools || []).findIndex((t) => t.id === id); if (i >= 0) out.push(m.tools.splice(i, 1)[0]); } return out; };
  const group = (g) => { let x = G(g.id); if (!x) { x = Object.assign({ team: [], modules: [], rules: [] }, g); SEY.groups.push(x); } return x; };
  // Move a whole module (optionally renamed) into another group, at the front unless `at` is given.
  const moveModule = (gid, mid, to, opts = {}) => {
    const m = takeModule(gid, mid); if (opts.id) m.id = opts.id; if (opts.name) m.name = opts.name; if (opts.pitch) m.pitch = opts.pitch; if (opts.icon) m.icon = opts.icon;
    const dest = G(to); if (opts.at == null) dest.modules.push(m); else dest.modules.splice(opts.at, 0, m);
    note(gid + '.' + mid, to + '.' + m.id); return m;
  };
  // Move tabs (and tools) from one module into another existing module, in front of its own tabs.
  const moveTabs = (gid, mid, ids, to, tools = []) => {
    const [tg, tm] = to.split('.'); const dest = M(tg, tm); if (!dest) throw new Error('framework: no ' + to);
    const tabs = takeTabs(gid, mid, ids); dest.tabs.unshift(...tabs); for (const t of tabs) note(`${gid}.${mid}.${t.id}`, `${to}.${t.id}`);
    const tl = takeTools(gid, mid, tools); dest.tools = tl.concat(dest.tools || []); for (const t of tl) note(`${gid}.${mid}.${t.id}`, `${to}.${t.id}`);
    return dest;
  };
  // New modules written in more.js for groups defined in other files.
  for (const x of SEY.pending || []) { const g = G(x.gid); if (!g) throw new Error('framework: no group ' + x.gid); g.modules.push(...(x.modules || [])); g.team.push(...(x.team || [])); g.rules.push(...(x.rules || [])); }
  // Make every reference absolute (group.module or group.module.tab) before anything moves, so a
  // short reference ("contacts", "experience", "resume.skills") still points at the same thing after
  // its module or tab moves. Dataset ids, program ids and the shared autofill words stay as they are.
  const GIDS = new Set(SEY.groups.map((g) => g.id).concat(['core']));
  const abs = (ref, g, m) => {
    if (typeof ref !== 'string' || SEY.D[ref] || SEY.P[ref]) return ref;
    const p = ref.split('.');
    if (GIDS.has(p[0]) && p.length >= 2) return ref;
    if (p.length === 1) {
      if (g.modules.some((x) => x.id === ref)) return g.id + '.' + ref;
      if (m && (m.tabs.some((t) => t.id === ref) || (m.tools || []).some((t) => t.id === ref))) return g.id + '.' + m.id + '.' + ref;
      const other = SEY.groups.find((x) => x.modules.some((y) => y.id === ref));
      return other ? other.id + '.' + ref : ref;
    }
    if (p.length === 2) {
      const mm = g.modules.find((x) => x.id === p[0]); if (mm) return g.id + '.' + ref;
      const other = SEY.groups.find((x) => x.modules.some((y) => y.id === p[0])); return other ? other.id + '.' + ref : ref;
    }
    return ref;
  };
  for (const g of SEY.groups) {
    for (const m of g.modules) {
      for (const l of m.links || []) l.to = abs(l.to, g, m);
      for (const t of m.tools || []) t.uses = (t.uses || []).map((u) => abs(u, g, m));
      for (const t of m.tabs) for (const c of t.cols || []) if (c[4]) c[4] = c[4].split(' ').map((fl) => fl.startsWith('auto=') ? 'auto=' + fl.slice(5).split(',').map((a) => ['places', 'contacts', 'organizations', 'languages'].includes(a) ? a : abs(a, g, m)).join(',') : fl).join(' ');
    }
    for (const r of g.rules || []) r.to = (r.to || []).map((x) => abs(x, g, null));
  }
  const DECISIONS = [];
  const decide = (id, what, fn) => { DECISIONS.push({ id, what }); fn(); };

  // ------------------------------------------------------------------ F-01 to F-03: Core
  group({ id: 'core', name: 'Core', icon: 'layers', core: true, pitch: 'The shared things every part of life has: your inbox, calendar, people, places, organizations, things, files, tasks, notes and lists. Always on; every module reads and writes them; no module owns them.' });
  decide('F-01', 'Core holds the hub: Inbox (feeds and posts), Calendar, People, Tasks, Notes and Lists move out of Personal.', () => {
    const inbox = moveModule('personal', 'posts', 'core', { id: 'inbox', name: 'Inbox', icon: 'inbox', pitch: 'Everything you follow in one place: news, blogs, podcasts, videos, alerts and every module\'s feeds (job listings, recalls, releases, bills due), sorted and summarized. Feed me, see more.' });
    const src = takeModule('personal', 'sources'); note('personal.sources', 'core.inbox');
    for (const t of src.tabs) { inbox.tabs.push(t); note('personal.sources.' + t.id, 'core.inbox.' + t.id); }
    inbox.tools = (inbox.tools || []).concat(src.tools || []); for (const t of src.tools || []) note('personal.sources.' + t.id, 'core.inbox.' + t.id);
    for (const k of ['see', 'data', 'links', 'premium', 'income', 'later']) inbox[k] = [...new Set([...(inbox[k] || []), ...(src[k] || [])])];
    moveModule('personal', 'calendar', 'core');
    moveModule('personal', 'contacts', 'core', { id: 'people', name: 'People', icon: 'users', pitch: 'Everyone in your life once: family, friends, coworkers, doctors, teachers, sitters, neighbors, officials. Each module adds its own details (a doctor\'s specialty, a recruiter\'s company) to the same person.' });
    moveModule('personal', 'tasks', 'core'); moveModule('personal', 'notes', 'core'); moveModule('personal', 'lists', 'core');
  });
  decide('F-02', 'Core adds Places, Organizations, Things and Files (the documents vault).', () => {
    moveTabs('local', 'localities', ['places', 'profile'], 'core.places');
  });
  // Decisions with no move: groups and modules the expert teams added in their own files.
  decide('F-04', 'Module contract: every module declares its tables, tabs, tools, datasets, links and rules; it reads and writes only its own tables plus Core, and talks to other modules only through links.', () => {});
  decide('F-05', 'Turning a module off hides it, never deletes it; links to it show "Turn on X"; a group with every module off disappears from the menu.', () => {});
  decide('F-06', 'Starter sets on first run (Everything, Money and paperwork, Family and home, Work and career, Just the basics); anything can be turned on or off later.', () => {});
  decide('F-07', 'Sensitive modules (Recovery, Reproductive health, Immigration, Dating) are off by default and can each be locked separately.', () => {});
  decide('F-08', 'Groups are single words, sorted A to Z after Core; 3 to 12 modules each; modules have 1 to 10 tabs.', () => {});
  decide('F-29', 'Safety group: Emergency plans, Alerts, Scams and Neighborhood.', () => {});
  decide('F-30', 'Business group for side gigs and small businesses: Clients, Invoices, Products and Operations.', () => {});
  decide('F-31', 'Hobbies group: Crafts, Collections, Photography and Creative work.', () => {});
  decide('F-32', 'New modules in existing groups: Work; Benefits; Military and veterans; Eyes and ears; Recovery; Reproductive health; Access needs; Getting around; Outdoors; Memories.', () => {});
  // Core order: how the menu lists it.
  const coreOrder = ['inbox', 'calendar', 'tasks', 'people', 'places', 'organizations', 'things', 'files', 'notes', 'lists'];

  // ------------------------------------------------------------------ F-03 / F-19: Personal
  decide('F-03', 'Productivity (Personal until December 19) keeps Goals, Habits, Journal and Memories (Adam, December 19).', () => {
    moveTabs('personal', 'goals', ['habits', 'checkins'], 'personal.habits');
    // Adam, December 19: the group is Productivity. Its id stays personal (ids are stored; names are words).
    const g = G('personal'); g.name = 'Productivity'; g.icon = 'target'; g.pitch = 'Get things done and keep growing: goals with steps, habits and check-ins, a journal, and the memories you keep.';
  });

  // ------------------------------------------------------------------ F-09: splits
  decide('F-09a', 'Career > Résumé splits: Profile holds the facts, Résumés builds documents from them.', () => {
    moveTabs('career', 'resume', ['contact', 'titles', 'experience', 'skills', 'languages', 'licenses', 'certifications'], 'career.profile', ['import']);
    const r = M('career', 'resume'); r.name = 'Résumés'; r.pitch = 'Every version of your résumé, cover summary and federal or state application, built from your Profile, your accomplishments and the posting in front of you.';
  });
  decide('F-09b', 'Health > Medical splits into Care (doctors, visits, results, records, bills) and Medicines.', () => {
    moveTabs('health', 'medical', ['medicines', 'doses', 'conditions', 'vaccines'], 'health.medicines', ['refills', 'label']);
    const c = M('health', 'medical'); c.id = 'care'; c.name = 'Medical'; c.icon = 'stethoscope'; c.pitch = 'Doctors, appointments, test results, records, preventive care and medical bills for you and your family, plus free and low-cost care near you.';
    note('health.medical', 'health.care');
  });

  // ------------------------------------------------------------------ F-10 / F-11: Home
  decide('F-10', 'Home group returns: Homes, Upkeep, Utilities, Belongings, Vehicles, Wardrobe, Mail, Moving and House hunting.', () => {
    moveTabs('local', 'localities', ['homes'], 'home.homes', ['address-history']);
    moveTabs('local', 'localities', ['upkeep'], 'home.upkeep');
    moveTabs('local', 'localities', ['utilities'], 'home.utilities');
    moveTabs('local', 'regulations', ['lease'], 'home.homes', ['deposit']);
    takeTools('local', 'localities', ['compare']).forEach((t) => { M('home', 'househunting').tools.unshift(t); note('local.localities.compare', 'home.househunting.compare'); });
    takeTools('local', 'localities', ['move']).forEach((t) => { M('home', 'moving').tools.unshift(t); note('local.localities.move', 'home.moving.move'); });
    takeModule('local', 'localities'); note('local.localities', 'home.homes');
    moveTabs('local', 'travel', ['vehicles', 'fuel', 'upkeep'], 'home.vehicles', ['vin', 'recalls', 'ev']);
    M('home', 'vehicles').tabs.find((t) => t.id === 'upkeep').id = 'service'; note('home.vehicles.upkeep', 'home.vehicles.service');
    moveTabs('government', 'documents', ['vehicles'], 'home.vehicles'); M('home', 'vehicles').tabs.find((t) => t.id === 'vehicles' && t.table === 'VehicleRegistrations').id = 'registrations';
    note('home.vehicles.vehicles', 'home.vehicles.vehicles');
    moveTabs('technology', 'systems', ['internet'], 'home.utilities', ['isp', 'speed']);
    moveTabs('nature', 'microbes', ['water'], 'home.utilities', ['water-check']);
  });

  // ------------------------------------------------------------------ F-12: Work is written in more.js
  // ------------------------------------------------------------------ F-13: Family
  decide('F-13', 'Family group: Household, Parenting, Caregiving, Pets (from Health) and Family tree (from Local > History).', () => {
    moveModule('health', 'pets', 'family');
    moveTabs('local', 'history', ['family', 'sources'], 'family.familytree', ['gedcom']);
  });
  // ------------------------------------------------------------------ F-14: Legal (Estate lives in Legal)
  decide('F-14', 'Legal group: Documents (from Government), Legal matters, Contracts, Estate and Immigration.', () => {
    moveModule('government', 'documents', 'legal', { at: 0, name: 'Documents', pitch: 'IDs, licenses, permits, vital records and every renewal date for everyone in the household (last four only), with what to bring and how to renew.' });
  });
  // ------------------------------------------------------------------ F-16 to F-26: overlaps
  decide('F-16', 'One Subscriptions list owned by Finances > Expenses; Technology > Apps shows a lens of it.', () => {
    const t = M('technology', 'apps').tabs.find((x) => x.id === 'subscriptions'); t.lensOf = 'finances.expenses.subscriptions';
  });
  decide('F-18', 'Government documents moved to Legal > Documents; school, medical and tax records are lenses of Core > Files.', () => {
    M('education', 'schools').tabs.find((t) => t.id === 'records').lensOf = 'core.files.vault';
    M('health', 'care').tabs.find((t) => t.id === 'records').lensOf = 'core.files.vault';
    M('finances', 'taxes').tabs.find((t) => t.id === 'documents').lensOf = 'core.files.vault';
  });
  decide('F-19', 'Savings goals, Payoff plan, Nutrition targets and Fitness programs each link to a Goal (Personal > Goals measures them).', () => {
    for (const [g, m, t] of [['finances', 'banking', 'goals'], ['finances', 'liabilities', 'payoff'], ['food', 'nutrition', 'targets'], ['health', 'fitness', 'programs']]) {
      const tt = M(g, m).tabs.find((x) => x.id === t); tt.goalLink = 'personal.goals.goals';
    }
  });
  decide('F-21', 'Entertainment keeps its 10 media modules on one shared library; catalog-only tabs (studios, labels, publishers, producers, troupes) become a Creators filter.', () => {
    const drop = { movies: ['studios'], music: ['labels', 'producers'], literature: ['publishers'], television: ['studios'], theater: ['troupes'] };
    for (const [mid, ids] of Object.entries(drop)) { const m = M('entertainment', mid); if (!m) continue; for (const id of ids) { const i = m.tabs.findIndex((t) => t.id === id); if (i >= 0) { m.tabs.splice(i, 1); note(`entertainment.${mid}.${id}`, `entertainment.${mid}`); } } }
  });
  decide('F-22', 'Food: Sides and Snacks become course filters and tabs of Meals; Beverages stays a module.', () => {
    const meals = M('food', 'meals');
    const sides = takeModule('food', 'sides'); const snacks = takeModule('food', 'snacks'); note('food.sides', 'food.meals'); note('food.snacks', 'food.meals');
    for (const t of sides.tabs.concat(snacks.tabs)) {
      if (['pairings', 'vegetables', 'swaps'].includes(t.id)) { meals.tabs.push(t); note(`food.${sides.tabs.includes(t) ? 'sides' : 'snacks'}.${t.id}`, 'food.meals.' + t.id); }
      else note(`food.${sides.tabs.includes(t) ? 'sides' : 'snacks'}.${t.id}`, t.table === 'PantryItems' ? 'food.groceries.pantry' : 'food.meals.recipes');
    }
    for (const t of (sides.tools || []).concat(snacks.tools || [])) { meals.tools.push(t); note(`food.${(sides.tools || []).includes(t) ? 'sides' : 'snacks'}.${t.id}`, 'food.meals.' + t.id); }
    for (const k of ['see', 'data']) meals[k] = [...new Set([...(meals[k] || []), ...(sides[k] || []), ...(snacks[k] || [])])];
    const r = meals.tabs.find((t) => t.id === 'recipes'); r.about = (r.about || '') + ' Course chips filter it: Main, Side, Sauce, Snack, Baking, Breakfast, Dessert, Drink.';
  });
  decide('F-23', 'Local is about where you are and where you go: Travel, Getting around, Weather, Community, Rules, History and Things to do.', () => {
    const rn = { regulations: ['Local rules', 'Local rules and ordinances that affect you, and checks on the licensed pros you hire.'], locals: ['Community', null], attractions: ['Things to do', null] };
    for (const [id, [name, pitch]] of Object.entries(rn)) { const m = M('local', id); m.name = name; if (pitch) m.pitch = pitch; }
    // Layout pass (December 20): names that stand alone in Go anywhere and on Today, not only under their group.
    M('local', 'history').name = 'Local history';
    const w = M('local', 'weather'); const be = w.tabs.findIndex((t) => t.id === 'prepare'); if (be >= 0) { const [t] = w.tabs.splice(be, 1); M('safety', 'preparedness').tabs.push(t); note('local.weather.prepare', 'safety.preparedness.prepare'); }
    for (const id of ['disaster-help', 'kit']) takeTools('local', 'weather', [id]).forEach((t) => { M('safety', 'preparedness').tools.push(t); note('local.weather.' + id, 'safety.preparedness.' + id); });
    takeTools('local', 'weather', ['quakes']).forEach((t) => { M('safety', 'alerts').tools.push(t); note('local.weather.quakes', 'safety.alerts.quakes'); });
    takeTools('local', 'travel', ['transit']).forEach((t) => { M('local', 'transit').tools.unshift(t); note('local.travel.transit', 'local.transit.transit'); });
  });
  decide('F-24', 'Technology adds Security and privacy (accounts, sign-in safety, breaches, opt-outs) and Digital life.', () => {
    moveTabs('technology', 'apps', ['accounts', 'security'], 'technology.security', ['checkup', 'cve']);
  });
  decide('F-25', 'Nature: Fungi and Microbes become one module.', () => {
    const f = M('nature', 'fungi'); const mic = takeModule('nature', 'microbes'); note('nature.microbes', 'nature.fungi');
    for (const t of mic.tabs) { f.tabs.push(t); note('nature.microbes.' + t.id, 'nature.fungi.' + t.id); }
    for (const t of mic.tools || []) { f.tools.push(t); note('nature.microbes.' + t.id, 'nature.fungi.' + t.id); }
    for (const k of ['see', 'data', 'links']) f[k] = [...(f[k] || []), ...(mic[k] || [])];
    f.name = 'Fungi and microbes'; f.pitch = 'Mushrooms you find (with strong poison warnings), and the microbes you live with: sourdough, ferments, food germs and the microscope.';
  });
  decide('F-26', 'Finances: Credit and Liabilities merge into Debt and credit.', () => {
    const l = M('finances', 'liabilities'); const c = takeModule('finances', 'credit'); note('finances.credit', 'finances.debt'); note('finances.liabilities', 'finances.debt');
    for (const id of ['student', 'mortgage']) { const i = l.tabs.findIndex((t) => t.id === id); if (i >= 0) { l.tabs.splice(i, 1); note('finances.liabilities.' + id, 'finances.debt.loans'); } }
    l.tabs.find((t) => t.id === 'loans').about += ' Chips filter by kind: Mortgage, Auto, Student, Personal, Medical, Buy now pay later.';
    for (const t of c.tabs) { l.tabs.push(t); note('finances.credit.' + t.id, 'finances.debt.' + t.id); }
    for (const t of c.tools || []) { l.tools.push(t); note('finances.credit.' + t.id, 'finances.debt.' + t.id); }
    for (const k of ['see', 'data', 'links', 'premium', 'income']) l[k] = [...new Set([...(l[k] || []), ...(c[k] || [])])];
    l.id = 'debt'; l.name = 'Debt and credit'; l.icon = 'landmark'; l.pitch = 'What you owe and what lenders see: loans, cards, a payoff plan, collections, and your credit reports, scores, freezes and disputes, free.';
  });
  decide('F-27', 'Social group: Friends, Dating, Gatherings and Gifts (gift ideas move from Shopping).', () => {
    moveTabs('finances', 'shopping', ['gifts'], 'social.gifts');
  });
  decide('F-28', 'Finances adds Retirement (retirement accounts move from Investments) and Giving.', () => {
    moveTabs('finances', 'investments', ['retirement'], 'finances.retirement', ['match']);
  });

  // ------------------------------------------------------------------ order and references
  const core = G('core'); core.modules.sort((a, b) => coreOrder.indexOf(a.id) - coreOrder.indexOf(b.id));
  const order = { finances: ['banking', 'expenses', 'shopping', 'income', 'debt', 'insurance', 'investments', 'retirement', 'taxes', 'freestuff', 'giving'],
    personal: ['goals', 'habits', 'journal', 'memories'], health: ['care', 'medicines', 'dental', 'vision', 'fitness', 'mental', 'recovery', 'reproductive', 'access', 'personalcare'],
    career: ['profile', 'resume', 'network', 'jobs', 'work'], government: ['officials', 'institutions', 'politics', 'elections', 'laws', 'benefits', 'service'],
    local: ['travel', 'transit', 'weather', 'locals', 'regulations', 'history', 'attractions'], technology: ['devices', 'systems', 'apps', 'security', 'digitallife'],
    nature: ['fauna', 'flora', 'fungi', 'outdoors'] };
  for (const [gid, ids] of Object.entries(order)) { const g = G(gid); g.modules.sort((a, b) => (ids.indexOf(a.id) + 1 || 99) - (ids.indexOf(b.id) + 1 || 99)); }
  SEY.groups.sort((a, b) => (a.core ? -1 : b.core ? 1 : a.name.localeCompare(b.name)));
  // Rewrite every reference (links, uses, rules, auto= flags, Today cards) through the map.
  map.sort((a, b) => b[0].length - a[0].length);
  const rewrite = (s) => { for (const [from, to] of map) { if (from === to) continue; s = s.replace(new RegExp('(^|[^\\w.])' + from.replace(/[.]/g, '\\.') + '(?![\\w-])', 'g'), (_, p) => p + to); } return s; };
  const walk = (o) => { if (typeof o === 'string') return rewrite(o); if (Array.isArray(o)) return o.map(walk); if (o && typeof o === 'object') { for (const k of Object.keys(o)) if (k !== 'rows' && k !== 'about' && k !== 'pitch' && k !== 'says' && k !== 'changed') o[k] = walk(o[k]); return o; } return o; };
  for (const g of SEY.groups) { walk(g.modules); walk(g.rules); }
  if (SEY.app) walk(SEY.app);
  for (const x of SEY.pendingDeep || []) {
    const [gid, mid] = x.to.split('.'); const g = G(gid); const mod = M(gid, mid); if (!mod) throw new Error('framework: deepen ' + x.to);
    for (const k of ['data', 'see', 'tools', 'later']) if (x[k]) (mod[k] || (mod[k] = [])).push(...x[k].filter((v) => !(mod[k] || []).includes(v)));
    for (const f of x.team || []) g.team.push(Object.assign({ on: mid }, f));
    for (const r of x.rules || []) g.rules.push(r);
    for (const [tid, cols] of Object.entries(x.cols || {})) { const t = mod.tabs.find((y) => y.id === tid); if (!t) throw new Error('framework: deepen tab ' + x.to + '.' + tid); for (const c of cols) { const had = t.cols.findIndex((y) => y[0] === c[0]); if (had >= 0) { if (c[3]) t.cols[had][3] = c[3]; } else t.cols.push(c); } }
    for (const l of x.links || []) (mod.links || (mod.links = [])).push(l);
    // Forms pass (forms.js): columns a tab's form no longer shows (a better-shaped column replaced it), and
    // the columns its form starts with, in that order (who the landlord is before the due day).
    for (const [tid, names] of Object.entries(x.drop || {})) { const t = mod.tabs.find((y) => y.id === tid); if (!t) throw new Error('framework: drop tab ' + x.to + '.' + tid); t.cols = t.cols.filter((c) => !names.includes(c[0])); }
    for (const [tid, names] of Object.entries(x.first || {})) {
      const t = mod.tabs.find((y) => y.id === tid); if (!t) throw new Error('framework: first tab ' + x.to + '.' + tid);
      const lead = names.map((n) => t.cols.find((c) => c[0] === n)); if (lead.some((c) => !c)) throw new Error('framework: first ' + x.to + '.' + tid + ': ' + names.join(','));
      t.cols = lead.concat(t.cols.filter((c) => !names.includes(c[0])));
    }
  }
  for (const [from, to, how] of SEY.pendingLinks || []) { const [g, m] = from.split('.'); const mod = M(g, m); if (!mod) throw new Error('framework: link from ' + from); (mod.links || (mod.links = [])).push({ to, how }); }
  // F-07: sensitive modules (off by default, own lock); device = never leaves the device by default.
  SEY.sensitive = { 'health.recovery': 'locked', 'health.reproductive': 'device', 'legal.immigration': 'locked', 'social.dating': 'locked' };
  // F-06: starter sets. A set is only a list of groups (and extra modules) to switch on; Core is always on.
  SEY.starters = [
    { id: 'basics', name: 'Just the basics', about: 'Core plus money, health and home essentials. Add more anytime.', modules: ['finances.banking', 'finances.expenses', 'health.care', 'health.medicines', 'home.homes', 'local.weather', 'safety.alerts'] },
    { id: 'money', name: 'Money and paperwork', about: 'Finances, Legal and Government, with the home records that go with them.', groups: ['finances', 'legal', 'government'], modules: ['home.homes', 'home.belongings', 'home.mail'] },
    { id: 'family', name: 'Family and home', about: 'Family, Home, Food, Health and Social.', groups: ['family', 'home', 'food', 'health', 'social'] },
    { id: 'work', name: 'Work and career', about: 'Career, Education, Business and the money side of work.', groups: ['career', 'education', 'business'], modules: ['finances.income', 'finances.taxes', 'finances.retirement'] },
    { id: 'everything', name: 'Everything', about: 'Every module except the sensitive ones, which you turn on yourself.', all: true },
  ];
  if (SEY.classifyLicenses) SEY.classifyLicenses();
  SEY.frameworkMap = map; SEY.decisions = DECISIONS;
})(typeof window !== 'undefined' ? window.SEY : globalThis.SEY);
