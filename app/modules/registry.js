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

/**
 * The module groups, one plain word each, in alphabetical order (Adam, December 15: no "X and Y"
 * names); words are frame.group.<id>. Business waits until it has modules.
 */
export const GROUPS = /** @type {const} */ (['career', 'education', 'entertainment', 'finances', 'food', 'government', 'health', 'home', 'local', 'news', 'personal', 'planning', 'technology', 'travel']);

/** @typedef {typeof GROUPS[number]} Group */
/**
 * @typedef {{ id: string, group: Group, section?: string, partOf?: string, commons?: string[], needs?: string[], plus?: boolean, private?: boolean }} Module
 */

/**
 * Every module, by group. Ids stay as they were when a module was renamed (expirations is
 * Documents, products is Shopping), because ids are stored; names are words.
 * plus: whether a module needs Seymour Plus (income plan M15, decided December 15). Every
 * module is free, so it's false everywhere and nothing reads it yet.
 * @type {Module[]}
 */
export const MODULES = [
  { id: 'jobs', group: 'career', section: 'jobs', commons: ['JobSearches', 'JobApplications', 'ApplicationStatusHistory', 'Organizations'], needs: ['jobBoards', 'remoteBoards'] },
  { id: 'career', group: 'career', section: 'resume', commons: ['ResumeItems', 'PersonSkills', 'Achievements', 'PersonCertifications', 'JobTitles'] },
  { id: 'network', group: 'career', section: 'network', commons: ['Contacts', 'Interactions', 'WorkReferences', 'PersonEmails', 'PersonPhones'] },
  { id: 'insurance', group: 'finances', section: 'insurance', private: true, commons: ['InsurancePolicies', 'InsuredPeople', 'InsuredPets', 'InsuredAssets'] },
  { id: 'investments', group: 'finances', section: 'investments', private: true, commons: ['Investments', 'Assets', 'AssetValuations', 'AccountBalances', 'SavingsGoals'] },
  { id: 'restaurants', group: 'food', section: 'restaurants', commons: ['Establishments', 'Cuisines', 'EstablishmentCuisines', 'Reviews'] },
  { id: 'goals', group: 'planning', section: 'goals', commons: [] },
  { id: 'learning', group: 'education', section: 'courses', commons: ['Courses', 'PersonCourses', 'Subjects'] },
  { id: 'schools', group: 'education', section: 'schools', commons: ['PersonEducation', 'Organizations'], needs: ['feeds'] },
  { id: 'books', group: 'entertainment', section: 'books', commons: ['Works', 'WorkCredits', 'BookEditions', 'PersonWorks'], needs: ['openLibrary'] },
  { id: 'games', group: 'entertainment', section: 'games', commons: ['Works', 'PersonWorks'] },
  { id: 'music', group: 'entertainment', section: 'music', commons: ['Interests', 'Works', 'WorkCredits', 'PersonWorks'], needs: ['musicBrainz'] },
  { id: 'podcasts', group: 'entertainment', section: 'podcasts', commons: ['Feeds', 'Posts', 'PodcastEpisodeDetails'], needs: ['podcastIndex'] },
  { id: 'videos', group: 'entertainment', section: 'videos', partOf: 'podcasts', commons: ['Feeds', 'Posts'], needs: ['youtube'] },
  { id: 'sports', group: 'entertainment', section: 'sports', commons: ['SportsTeams', 'SportsSeasons'], needs: ['calendars'] },
  { id: 'watchlist', group: 'entertainment', section: 'watchlist', commons: ['Works', 'PersonWorks', 'MovieDetails', 'TVSeriesDetails', 'TVEpisodeDetails', 'WorkReleases', 'WorkAvailability'], needs: ['tvmaze', 'wikidata'] },
  { id: 'bills', group: 'finances', section: 'bills', commons: ['ServiceSubscriptions', 'RecurringTransactions'] },
  { id: 'money', group: 'finances', section: 'budget', private: true, commons: ['Accounts', 'Transactions', 'Budgets', 'BudgetLines'] },
  { id: 'products', group: 'finances', section: 'products', commons: ['Products', 'ProductPrices', 'Orders', 'OrderItems'], needs: ['storePages'] },
  { id: 'taxes', group: 'finances', section: 'taxes', private: true, commons: ['TaxDocuments', 'TaxReturns'] },
  { id: 'pantry', group: 'food', section: 'groceries', commons: ['ShoppingLists', 'ShoppingListItems', 'PantryItems'] },
  { id: 'food', group: 'food', section: 'meals', private: true, commons: ['FoodLog'] },
  { id: 'recipes', group: 'food', section: 'recipes', commons: ['Recipes', 'RecipeIngredients', 'MealPlans', 'PlannedMeals'] },
  { id: 'civic', group: 'government', section: 'civic', needs: ['places'] },
  { id: 'expirations', group: 'government', section: 'documents', private: true, commons: ['PersonDocuments'] },
  { id: 'recalls', group: 'government', section: 'recalls', commons: ['Recalls', 'Belongings', 'Brands', 'Vehicles'], needs: ['recalls'] },
  { id: 'fitness', group: 'health', section: 'fitness', private: true, commons: ['Workouts', 'SleepLog'] },
  { id: 'health', group: 'health', section: 'medical', private: true, commons: ['Medications', 'PersonMedications', 'MedicationDoses', 'MedicalConditions', 'Appointments', 'HealthMeasurements'] },
  { id: 'collections', group: 'home', section: 'collections', commons: ['Collections', 'CollectibleItems'] },
  { id: 'garden', group: 'home', section: 'garden', commons: ['Gardens', 'PlantSpecies', 'Plantings', 'PlantCareSchedules', 'PlantCareLogs'] },
  { id: 'homeCare', group: 'home', section: 'maintenance', commons: ['Homes', 'Appliances', 'MaintenanceSchedules', 'MaintenanceLogs'] },
  { id: 'pets', group: 'home', section: 'pets', commons: ['Pets', 'Vaccinations', 'Appointments'] },
  { id: 'placePages', group: 'local', section: 'places', commons: ['SavedPlaces'], needs: ['places'] },
  { id: 'weather', group: 'local', section: 'weather', commons: ['SavedPlaces', 'WeatherForecasts', 'WeatherAlerts'], needs: ['metNorway', 'nws'] },
  { id: 'feeds', group: 'news', section: 'feeds', commons: ['Feeds', 'Posts', 'PostTags', 'Highlights'], needs: ['feeds'] },
  { id: 'articles', group: 'news', section: 'articles', partOf: 'feeds', commons: ['Feeds', 'Posts'], needs: ['feeds'] },
  { id: 'forums', group: 'news', section: 'forums', partOf: 'feeds', commons: ['Feeds', 'Posts'], needs: ['forums'] },
  { id: 'social', group: 'news', section: 'social', partOf: 'feeds', commons: ['Feeds', 'Posts'], needs: ['social'] },
  { id: 'keepInTouch', group: 'personal', section: 'contacts', commons: ['Contacts', 'PersonRelationships', 'Interactions'] },
  { id: 'gifts', group: 'personal', section: 'gifts', commons: ['Occasions', 'GiftIdeas', 'Gifts'] },
  { id: 'journal', group: 'personal', section: 'journal', commons: ['JournalEntries', 'MoodLog'] },
  { id: 'events', group: 'planning', section: 'events', commons: ['Events', 'CalendarEvents'], needs: ['calendars'] },
  { id: 'lists', group: 'planning', section: 'lists', commons: ['Lists', 'ListItems'] },
  { id: 'notes', group: 'planning', section: 'notebook', commons: ['Notes', 'RecordLinks'] },
  { id: 'projects', group: 'planning', section: 'projects', partOf: 'tasks', commons: ['Projects', 'Goals'] },
  { id: 'saved', group: 'news', section: 'saved', partOf: 'feeds', commons: ['Highlights', 'SavedViews'] },
  { id: 'tasks', group: 'planning', section: 'tasks', commons: ['Tasks', 'TaskTemplates', 'Habits'] },
  { id: 'myTech', group: 'technology', section: 'devices', commons: ['HardwareItems', 'HardwareModels', 'OnlineAccounts'] },
  { id: 'releases', group: 'technology', section: 'updates', commons: ['Feeds', 'Posts'], needs: ['feeds'] },
  { id: 'websites', group: 'technology', section: 'websites', commons: ['Websites', 'Domains'] },
  { id: 'carCare', group: 'travel', section: 'vehicles', commons: ['Vehicles', 'OdometerReadings', 'ServiceRecords', 'ServiceReminders', 'FuelLogs', 'VehicleRegistrations'] },
  { id: 'flights', group: 'travel', section: 'flights', commons: ['Reservations', 'FlightSegments', 'Airports'] },
  { id: 'trips', group: 'travel', section: 'trips', commons: ['Trips', 'ItineraryItems', 'Reservations', 'PackingItems'] },
];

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
