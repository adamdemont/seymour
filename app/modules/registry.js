// The module registry (modules redesign, December 15; plan "Seymour as connected modules").
// Seymour is a spine (Today, What changed, Search, Watches, Places, Links, Dates, Settings)
// and modules that each work alone and meet only through the spine. Every module is one
// entry here: adding a module is adding an entry, its words (app/catalog/en-modules.js:
// frame.mod.<id>.name and .what) and, once it's built, its screens.
//
// - group: the module group it sits in (GROUPS); the panel, Today, What changed and the
//   Modules screen sort by it.
// - section: the section that is this module today (app/sections.js), which gives it its
//   route, icon, counts and on/off switch. A module without one is planned: listed on the
//   Modules screen as coming, never in the panel.
// - commons: the commons tables it keeps its data in, shown in About this module.
// - needs: outside services it reads, and what they cost Seymour (all free so far).
// - partOf: a view inside another module (Articles, Forums and Social are Feeds' views; Videos
//   is Podcasts', Projects is Tasks', Saved is Feeds'): it has its own screens and switch,
//   but the panel, Modules and Today show the module it's part of (prototype, December 16).
// - plus: the income plan's flag (M15); every module is free.
// - private: it keeps health, money or identity details; while one is on and no passcode is
//   set, Modules suggests one (Settings, Privacy) so Seymour locks when you step away.

import { SPEC_MODULES, SPEC_ORDER, SPEC_MAPPED } from '../spec/index.js';

/**
 * The module groups, one plain word each, in alphabetical order (Adam, December 15: no "X and Y"
 * names); words are frame.group.<id>. Round 3 (December 17): Home is gone (Pets to Health,
 * Collections to Investments, Garden to Nature, Maintenance removed), Travel is a Local module,
 * and News, Personal and Planning are one group, Personal. Business waits until it has modules.
 */
export const GROUPS = /** @type {const} */ (['core', 'business', 'career', 'education', 'entertainment', 'family', 'finances', 'food', 'government', 'health', 'hobbies', 'home', 'legal', 'local', 'nature', 'personal', 'safety', 'social', 'technology']);
// The in-depth design's framework (December 18-19, approved by the expert teams with Adam's go-ahead): Core
// (always on) and eighteen life areas, A to Z by name. Personal is named Productivity (Adam, December 19); its
// id stays, as ids are stored and names are words. Keep in step with app/spec/index.js SPEC_GROUPS.

/** @typedef {typeof GROUPS[number]} Group */
/**
 * @typedef {{ id: string, group: Group, section?: string, partOf?: string, commons?: string[], needs?: string[], plus?: boolean, private?: boolean }} Module
 */

/**
 * Every module, by group, in the order Adam gave for each group (Round 3, December 17: the panel
 * and Modules show them in this order, not A to Z). Ids stay as they were when a module was
 * renamed (expirations is Documents, products is Shopping, money is Banking), because ids are
 * stored; names are words.
 * plus: whether a module needs Seymour Plus (income plan M15, decided December 15). Every
 * module is free, so it's false everywhere and nothing reads it yet.
 * @type {Module[]}
 */
const HAND = [
  { id: 'career', group: 'career', section: 'resume', commons: ['ResumeItems', 'PersonSkills', 'Achievements', 'PersonCertifications', 'JobTitles'] },
  { id: 'network', group: 'career', section: 'network', commons: ['Contacts', 'Interactions', 'WorkReferences', 'PersonEmails', 'PersonPhones'] },
  { id: 'jobs', group: 'career', section: 'jobs', commons: ['JobSearches', 'JobApplications', 'ApplicationStatusHistory', 'Organizations'], needs: ['jobBoards', 'remoteBoards'] },
  { id: 'schools', group: 'education', section: 'schools', commons: ['PersonEducation', 'Organizations'], needs: ['feeds'] },
  { id: 'learning', group: 'education', section: 'courses', commons: ['Courses', 'PersonCourses', 'Subjects'] },
  { id: 'knowledge', group: 'education', section: 'knowledge', commons: ['Attractions', 'LibraryCards', 'LibraryLoans', 'Datasets'] },
  { id: 'games', group: 'entertainment', section: 'games', commons: ['Works', 'PersonWorks'] },
  { id: 'books', group: 'entertainment', section: 'books', commons: ['Works', 'WorkCredits', 'BookEditions', 'PersonWorks'], needs: ['openLibrary'] },
  { id: 'movies', group: 'entertainment', section: 'movies', commons: ['Works', 'PersonWorks', 'MovieDetails', 'WorkReleases', 'WorkAvailability', 'Venues', 'Creators'], needs: ['tvmaze', 'wikidata'] },
  { id: 'music', group: 'entertainment', section: 'music', commons: ['Interests', 'Works', 'WorkCredits', 'PersonWorks'], needs: ['musicBrainz'] },
  { id: 'podcasts', group: 'entertainment', section: 'podcasts', commons: ['Feeds', 'Posts', 'PodcastEpisodeDetails'], needs: ['podcastIndex'] },
  { id: 'radio', group: 'entertainment', section: 'radio', commons: ['RadioStations', 'Creators'] },
  { id: 'sports', group: 'entertainment', section: 'sports', commons: ['SportsTeams', 'SportsSeasons'], needs: ['calendars'] },
  { id: 'standup', group: 'entertainment', section: 'standup', commons: ['Creators', 'Shows', 'Specials', 'Venues'] },
  { id: 'television', group: 'entertainment', section: 'television', commons: ['Works', 'PersonWorks', 'TVSeriesDetails', 'TVEpisodeDetails', 'WorkAvailability', 'Creators'], needs: ['tvmaze', 'wikidata'] },
  { id: 'theater', group: 'entertainment', section: 'theater', commons: ['Shows', 'Creators', 'Venues'] },
  { id: 'money', group: 'finances', section: 'budget', private: true, commons: ['Accounts', 'Transactions', 'Budgets', 'BudgetLines'] },
  { id: 'credit', group: 'finances', section: 'credit', partOf: 'liabilities', private: true, commons: ['CreditScores', 'CreditReports', 'CreditFreezes', 'CreditDisputes'] },
  { id: 'bills', group: 'finances', section: 'bills', commons: ['ServiceSubscriptions', 'RecurringTransactions'] },
  { id: 'freestuff', group: 'finances', section: 'freestuff', commons: ['FreeOpportunities', 'FreeWins'] },
  { id: 'income', group: 'finances', section: 'income', private: true, commons: ['IncomeSources', 'PayStubs'] },
  { id: 'insurance', group: 'finances', section: 'insurance', private: true, commons: ['InsurancePolicies', 'InsuredPeople', 'InsuredPets', 'InsuredAssets'] },
  { id: 'investments', group: 'finances', section: 'investments', private: true, commons: ['Investments', 'Assets', 'AssetValuations', 'AccountBalances', 'SavingsGoals'] },
  { id: 'liabilities', group: 'finances', section: 'liabilities', private: true, commons: ['Accounts', 'LoanDetails'] },
  { id: 'collections', group: 'hobbies', section: 'collections', commons: ['Collections', 'CollectibleItems'] },
  { id: 'products', group: 'finances', section: 'products', commons: ['Products', 'ProductPrices', 'Orders', 'OrderItems'], needs: ['storePages'] },
  { id: 'gifts', group: 'social', section: 'gifts', commons: ['Occasions', 'GiftIdeas', 'Gifts'] },
  { id: 'recalls', group: 'finances', section: 'recalls', partOf: 'products', commons: ['Recalls', 'Belongings', 'Brands', 'Vehicles'], needs: ['recalls'] },
  { id: 'taxes', group: 'finances', section: 'taxes', private: true, commons: ['TaxDocuments', 'TaxReturns'] },
  { id: 'restaurants', group: 'food', section: 'restaurants', commons: ['Establishments', 'Cuisines', 'EstablishmentCuisines', 'Reviews'] },
  { id: 'pantry', group: 'food', section: 'groceries', commons: ['ShoppingLists', 'ShoppingListItems', 'PantryItems'] },
  { id: 'nutrition', group: 'food', section: 'nutrition', commons: ['NutritionTargets', 'FoodLog'] },
  { id: 'food', group: 'food', section: 'meals', private: true, commons: ['FoodLog'] },
  { id: 'recipes', group: 'food', section: 'recipes', partOf: 'food', commons: ['Recipes', 'RecipeIngredients', 'MealPlans', 'PlannedMeals'] },
  { id: 'sides', group: 'food', section: 'sides', partOf: 'food', commons: ['Recipes'] },
  { id: 'snacks', group: 'food', section: 'snacks', partOf: 'food', commons: ['Recipes'] },
  { id: 'beverages', group: 'food', section: 'beverages', commons: ['Recipes'] },
  { id: 'civic', group: 'government', section: 'civic', needs: ['places'] },
  { id: 'institutions', group: 'government', section: 'institutions', commons: ['GovernmentBodies'] },
  { id: 'elections', group: 'government', section: 'elections', commons: ['Elections', 'Candidates', 'Laws'] },
  { id: 'laws', group: 'government', section: 'laws', commons: ['Laws', 'Rights', 'CourtCases'] },
  { id: 'expirations', group: 'government', section: 'documents', private: true, commons: ['PersonDocuments'] },
  { id: 'dental', group: 'health', section: 'dental', private: true, commons: ['Doctors', 'Appointments', 'DentalTreatments'] },
  { id: 'fitness', group: 'health', section: 'fitness', private: true, commons: ['Workouts', 'SleepLog'] },
  { id: 'hygiene', group: 'health', section: 'hygiene', commons: ['CareRoutines', 'CareProducts', 'GroomingVisits'] },
  { id: 'health', group: 'health', section: 'medical', private: true, commons: ['Medications', 'PersonMedications', 'MedicationDoses', 'MedicalConditions', 'Appointments', 'HealthMeasurements'] },
  { id: 'mental', group: 'health', section: 'mental', private: true, commons: ['CopingTools', 'Doctors', 'Appointments', 'MedicalConditions'] },
  { id: 'pets', group: 'health', section: 'pets', commons: ['Pets', 'Vaccinations', 'Appointments'] },
  { id: 'trips', group: 'local', section: 'trips', commons: ['Trips', 'ItineraryItems', 'Reservations', 'PackingItems'] },
  { id: 'flights', group: 'local', section: 'flights', partOf: 'trips', commons: ['Reservations', 'FlightSegments', 'Airports'] },
  { id: 'carCare', group: 'home', section: 'vehicles', commons: ['Vehicles', 'OdometerReadings', 'ServiceRecords', 'ServiceReminders', 'FuelLogs', 'VehicleRegistrations'] },
  { id: 'placePages', group: 'local', section: 'places', commons: ['SavedPlaces'], needs: ['places'] },
  { id: 'weather', group: 'local', section: 'weather', commons: ['SavedPlaces', 'WeatherForecasts', 'WeatherAlerts'], needs: ['metNorway', 'nws'] },
  { id: 'regulations', group: 'local', section: 'regulations', commons: ['LocalRules', 'Permits'] },
  { id: 'locals', group: 'local', section: 'locals', commons: ['LocalServices', 'CommunityGroups'] },
  { id: 'heritage', group: 'local', section: 'heritage', commons: ['HistoricPlaces', 'HistoryNotes'] },
  { id: 'attractions', group: 'local', section: 'attractions', commons: ['Attractions', 'LocalEvents'] },
  { id: 'fauna', group: 'nature', section: 'fauna', commons: ['Species', 'Sightings'] },
  { id: 'flora', group: 'nature', section: 'flora', commons: ['Species', 'Sightings'] },
  { id: 'garden', group: 'nature', section: 'garden', partOf: 'flora', commons: ['Gardens', 'PlantSpecies', 'Plantings', 'PlantCareSchedules', 'PlantCareLogs'] },
  { id: 'fungi', group: 'nature', section: 'fungi', commons: ['Species', 'Sightings'] },
  { id: 'microbes', group: 'nature', section: 'microbes', partOf: 'fungi', commons: ['Species', 'Sightings'] },
  { id: 'sources', group: 'core', section: 'sources', partOf: 'feeds', commons: ['Bookmarks'] },
  { id: 'feeds', group: 'personal', section: 'feeds', commons: ['Feeds', 'Posts', 'PostTags', 'Highlights'], needs: ['feeds'] },
  { id: 'articles', group: 'personal', section: 'articles', partOf: 'feeds', commons: ['Feeds', 'Posts'], needs: ['feeds'] },
  { id: 'forums', group: 'personal', section: 'forums', partOf: 'feeds', commons: ['Feeds', 'Posts'], needs: ['forums'] },
  { id: 'social', group: 'personal', section: 'social', partOf: 'feeds', commons: ['Feeds', 'Posts'], needs: ['social'] },
  { id: 'saved', group: 'personal', section: 'saved', partOf: 'feeds', commons: ['Highlights', 'SavedViews'] },
  { id: 'videos', group: 'personal', section: 'videos', partOf: 'feeds', commons: ['Feeds', 'Posts'], needs: ['youtube'] },
  { id: 'events', group: 'personal', section: 'events', commons: ['Events', 'CalendarEvents'], needs: ['calendars'] },
  { id: 'keepInTouch', group: 'personal', section: 'contacts', commons: ['Contacts', 'PersonRelationships', 'Interactions'] },
  { id: 'goals', group: 'personal', section: 'goals', commons: [] },
  { id: 'journal', group: 'personal', section: 'journal', commons: ['JournalEntries', 'MoodLog'] },
  { id: 'lists', group: 'personal', section: 'lists', commons: ['Lists', 'ListItems'] },
  { id: 'notes', group: 'personal', section: 'notebook', commons: ['Notes', 'RecordLinks'] },
  { id: 'tasks', group: 'personal', section: 'tasks', commons: ['Tasks', 'TaskTemplates', 'Habits'] },
  { id: 'projects', group: 'personal', section: 'projects', partOf: 'tasks', commons: ['Projects', 'Goals'] },
  { id: 'myTech', group: 'technology', section: 'devices', commons: ['HardwareItems', 'HardwareModels', 'OnlineAccounts'] },
  { id: 'systems', group: 'technology', section: 'systems', commons: ['SoftwareVersions', 'SoftwareInstallations'] },
  { id: 'apps', group: 'technology', section: 'apps', commons: ['SoftwareProducts', 'SoftwareLicenses'] },
  { id: 'releases', group: 'technology', section: 'updates', partOf: 'apps', commons: ['Feeds', 'Posts'], needs: ['feeds'] },
  { id: 'websites', group: 'technology', section: 'websites', partOf: 'apps', commons: ['Websites', 'Domains'] },
];

/**
 * Design modules folded into a module the app had (layout pass, December 20; app/modules/one-home.js):
 * Medicines repeated Care's medicines and conditions, so it's part of Care, for doses, vaccines and pharmacies.
 * @type {Record<string, string>}
 */
const FOLDED = { medicines: 'health' };

/**
 * Every module in the design's order (app/spec/index.js SPEC_ORDER): a module the app had already
 * (SPEC_MAPPED: the design's module -> its section) in its group, followed by its views; each of the
 * design's new modules on its own section (app/spec/SpecScreen.jsx). A view takes its module's group.
 * @type {Module[]}
 */
export const MODULES = (() => {
  const bySection = new Map(HAND.map((m) => [m.section, m]));
  const newOnes = new Map(SPEC_MODULES.map((m) => [m.key, m]));
  /** @type {Module[]} */ const out = [];
  const place = (/** @type {Module} */ m, /** @type {Group} */ group) => { if (!out.includes(m)) out.push({ ...m, group }); };
  for (const key of SPEC_ORDER) {
    const group = /** @type {Group} */ (key.split('.')[0]);
    const section = /** @type {Record<string, string>} */ (SPEC_MAPPED)[key];
    const hand = section ? bySection.get(section) : null;
    if (hand) {
      const top = hand.partOf ? HAND.find((x) => x.id === hand.partOf) ?? hand : hand;
      place(top, group);
      for (const v of HAND.filter((x) => x.partOf === top.id)) place(v, group);
      continue;
    }
    const n = newOnes.get(key);
    if (n) out.push({ id: n.sid, group, section: n.sid, commons: n.tables, private: Boolean(n.sensitive) || undefined, ...(FOLDED[n.sid] ? { partOf: FOLDED[n.sid] } : {}) });
  }
  for (const m of HAND) if (!out.some((x) => x.id === m.id)) out.push({ ...m, group: /** @type {Group} */ (HAND.find((x) => x.id === m.partOf)?.group ?? m.group) });
  return out.map((m) => (m.partOf ? { ...m, group: out.find((x) => x.id === m.partOf)?.group ?? m.group } : m));
})();

export const MODULE = Object.fromEntries(MODULES.map((m) => [m.id, m]));

/** Whether a module is built (it has a section today). @param {Module} m */
export const isBuilt = (m) => Boolean(m.section);

/** The module a section is, for its group. @param {string} section */
export const moduleOfSection = (section) => MODULES.find((m) => m.section === section) ?? null;

/** The modules in a group, built ones first, each in the registry's order; views inside another module aren't modules of their own. @param {Group} group */
export const inGroup = (group) => MODULES.filter((m) => m.group === group && !m.partOf).sort((a, b) => Number(isBuilt(b)) - Number(isBuilt(a)));

/** The modules you see (the panel, Modules, Today): every one that isn't a view inside another. */
export const TOP = MODULES.filter((m) => !m.partOf);

/** A module's sections: its own and its views' (Feeds is Articles, Forums, Social and Saved too). @param {Module} m */
export const sectionsOf = (m) => [m.section, ...MODULES.filter((x) => x.partOf === m.id).map((x) => x.section)].filter((x) => typeof x === 'string');

/** The module the panel lights for a section: the one it's part of, or its own. @param {string} section */
export const topOfSection = (section) => {
  const m = moduleOfSection(section);
  return m?.partOf ? MODULE[m.partOf] ?? m : m;
};
