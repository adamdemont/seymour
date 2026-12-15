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
// - paid: a stub for the income decision; every module is free until that lands.

/** The seven module groups, in the panel's order; words are frame.group.<id>. */
export const GROUPS = /** @type {const} */ (['read', 'plan', 'work', 'places', 'money', 'home', 'people']);

/** @typedef {typeof GROUPS[number]} Group */
/**
 * @typedef {{ id: string, group: Group, section?: string, commons?: string[], needs?: string[], paid?: boolean }} Module
 */

/** @type {Module[]} */
export const MODULES = [
  // Read and watch
  { id: 'articles', group: 'read', section: 'articles', commons: ['Feeds', 'Posts'], needs: ['feeds'] },
  { id: 'forums', group: 'read', section: 'forums', commons: ['Feeds', 'Posts'], needs: ['forums'] },
  { id: 'social', group: 'read', section: 'social', commons: ['Feeds', 'Posts'], needs: ['social'] },
  { id: 'podcasts', group: 'read', section: 'podcasts', commons: ['Feeds', 'Posts', 'PodcastEpisodeDetails'], needs: ['podcastIndex'] },
  { id: 'videos', group: 'read', section: 'videos', commons: ['Feeds', 'Posts', 'Works'], needs: ['youtube', 'tmdb'] },
  { id: 'watchlist', group: 'read', commons: ['Works'], needs: ['tmdb'] },
  { id: 'sports', group: 'read', commons: ['SportsTeams', 'SportsSeasons'] },
  { id: 'releases', group: 'read', commons: ['Watches'] },
  { id: 'books', group: 'read', commons: ['Works'] },
  { id: 'music', group: 'read', commons: ['Works'] },
  { id: 'games', group: 'read', commons: ['Works', 'VideoGameDetails'] },
  // Plan
  { id: 'tasks', group: 'plan', section: 'tasks', commons: ['Tasks', 'TaskTemplates', 'Habits'] },
  { id: 'projects', group: 'plan', section: 'projects', commons: ['Projects', 'Goals'] },
  { id: 'events', group: 'plan', section: 'events', commons: ['Events', 'CalendarEvents'], needs: ['calendars'] },
  { id: 'saved', group: 'plan', section: 'saved', commons: ['Highlights', 'SavedViews'] },
  { id: 'notes', group: 'plan', commons: ['Notes'] },
  // Work and learning
  { id: 'jobs', group: 'work', section: 'jobs', commons: ['JobSearches', 'JobApplications', 'ApplicationStatusHistory'], needs: ['jobBoards'] },
  { id: 'career', group: 'work', commons: ['Resumes', 'ResumeItems', 'PersonSkills', 'JobTitles'] },
  { id: 'learning', group: 'work', commons: ['Courses', 'Subjects'] },
  // Places and travel
  { id: 'weather', group: 'places', section: 'weather', commons: ['SavedPlaces', 'WeatherForecasts', 'WeatherAlerts'], needs: ['metNorway', 'nws'] },
  { id: 'placePages', group: 'places', commons: ['SavedPlaces'], needs: ['places'] },
  { id: 'trips', group: 'places', commons: ['Trips', 'ItineraryItems', 'PackingItems', 'Airports'], needs: ['places'] },
  { id: 'civic', group: 'places', needs: ['places'] },
  { id: 'flights', group: 'places', commons: ['FlightSegments', 'Airports'] },
  // Money and paperwork
  { id: 'products', group: 'money', section: 'products', commons: ['Products', 'ProductPrices'], needs: ['storePages'] },
  { id: 'bills', group: 'money', commons: ['ServiceSubscriptions', 'RecurringTransactions'] },
  { id: 'expirations', group: 'money', commons: ['TravelDocuments', 'VehicleRegistrations'] },
  { id: 'money', group: 'money', commons: ['Budgets'] },
  { id: 'taxes', group: 'money', commons: ['TaxDocuments'] },
  // Home and things
  { id: 'recalls', group: 'home', commons: ['Recalls', 'Belongings', 'Vehicles'], needs: ['recalls'] },
  { id: 'homeCare', group: 'home', commons: ['Belongings', 'MaintenanceSchedules', 'MaintenanceLogs'] },
  { id: 'carCare', group: 'home', commons: ['Vehicles', 'MaintenanceSchedules', 'MaintenanceLogs'], needs: ['recalls'] },
  { id: 'myTech', group: 'home', commons: ['SmartDevices', 'Belongings'] },
  { id: 'websites', group: 'home', commons: ['Websites'] },
  { id: 'garden', group: 'home', commons: ['Plantings', 'PlantSpecies', 'PlantCareSchedules'], needs: ['places'] },
  { id: 'recipes', group: 'home', commons: ['Recipes', 'MealPlans'] },
  { id: 'pantry', group: 'home', commons: ['PantryItems', 'ShoppingLists'] },
  { id: 'collections', group: 'home', commons: ['Collections'] },
  // People and me
  { id: 'journal', group: 'people', section: 'journal', commons: ['JournalEntries', 'MoodLog'] },
  { id: 'gifts', group: 'people', commons: ['Occasions', 'GiftIdeas', 'Gifts'] },
  { id: 'keepInTouch', group: 'people', commons: ['Contacts'] },
  { id: 'pets', group: 'people', commons: ['Pets'] },
  { id: 'health', group: 'people', commons: ['HealthMeasurements', 'Medications'] },
  { id: 'fitness', group: 'people', commons: ['Workouts', 'SleepLog'] },
  { id: 'food', group: 'people', commons: ['FoodLog'] },
];

export const MODULE = Object.fromEntries(MODULES.map((m) => [m.id, m]));

/** Whether a module is built (it has a section today). @param {Module} m */
export const isBuilt = (m) => Boolean(m.section);

/** The module a section is, for its group. @param {string} section */
export const moduleOfSection = (section) => MODULES.find((m) => m.section === section) ?? null;

/** The modules in a group, built ones first, each in the registry's order. @param {Group} group */
export const inGroup = (group) => MODULES.filter((m) => m.group === group).sort((a, b) => Number(isBuilt(b)) - Number(isBuilt(a)));
