// What syncs, as switches (Features 0.2.1, 12.9; docs/sync.md, "What syncs, as switches"):
// the kinds a device can keep to itself, and which kind a change belongs to. A change
// to a kind that's off waits on this device, either way, until it's back on. Pure.
// Reproductive health (Health > Reproductive: the cycle log, and its contraception and
// screenings rows on shared tables) starts off: kept on the device until you turn it on.

export const KINDS = /** @type {const} */ (['reading', 'tasks', 'journal', 'settings', 'reproductive']);

/** @type {Record<string, string>} */
const TABLES = {
  Projects: 'tasks', Tasks: 'tasks', TaskTags: 'tasks', TaskDependencies: 'tasks', TaskAmounts: 'tasks', TaskHabits: 'tasks', HabitDays: 'tasks', TaskEvents: 'tasks',
  ProjectOptions: 'tasks', TaskTemplates: 'tasks', TaskTemplateItems: 'tasks', Goals: 'tasks', ProjectGoals: 'tasks', ProjectTrips: 'tasks',
  JournalEntries: 'journal', JournalTags: 'journal', JournalLinks: 'journal', DayCheckIns: 'journal', PersonDocuments: 'journal', Lists: 'tasks', ListItems: 'tasks',
  Organizations: 'journal', PersonOrganizations: 'journal', Skills: 'journal', PersonSkills: 'journal', PersonEducation: 'journal', Achievements: 'journal', Certifications: 'journal', PersonCertifications: 'journal', Courses: 'journal', PersonCourses: 'journal', CourseBooks: 'tasks', Subjects: 'journal', PersonEducationSubjects: 'journal', Exams: 'journal', PersonExams: 'tasks', Contacts: 'journal', Interactions: 'journal', RecurringTransactions: 'tasks', VehicleMakes: 'tasks', VehicleModels: 'tasks', Vehicles: 'tasks', OdometerReadings: 'tasks', ServiceRecords: 'tasks', ServiceReminders: 'tasks', FuelLogs: 'tasks', VehicleRegistrations: 'tasks', Homes: 'tasks', Appliances: 'tasks', Brands: 'tasks', Belongings: 'tasks', Recalls: 'tasks', MaintenanceSchedules: 'tasks', MaintenanceLogs: 'tasks',
  Pets: 'journal', Establishments: 'journal', EstablishmentCuisines: 'journal', Reviews: 'journal', Foods: 'tasks', Cuisines: 'tasks', Doctors: 'journal', MedicalFacilities: 'journal', Appointments: 'journal', Vaccinations: 'journal',
  Industries: 'journal', Interviews: 'tasks', InterviewParticipants: 'tasks', InterviewQuestions: 'journal', InterviewQuestionsAsked: 'tasks', WorkReferences: 'journal', ApplicationReferences: 'tasks',
  PersonEmails: 'journal', PersonPhones: 'journal', Resumes: 'journal', ResumeItems: 'journal', CoverLetters: 'journal',
  Collections: 'tasks', CollectibleItems: 'tasks', Gardens: 'tasks', PlantSpecies: 'tasks', Plantings: 'tasks', PlantCareSchedules: 'tasks', PlantCareLogs: 'tasks',
  Recipes: 'tasks', RecipeIngredients: 'tasks', MealPlans: 'tasks', PlannedMeals: 'tasks', PantryItems: 'tasks', ShoppingLists: 'tasks', ShoppingListItems: 'tasks', FoodLog: 'journal',
  Accounts: 'tasks', Budgets: 'tasks', BudgetLines: 'tasks', Transactions: 'tasks', TaxReturns: 'tasks', TaxDocuments: 'tasks', InsurancePolicies: 'tasks', InsuredPeople: 'tasks', InsuredAssets: 'tasks', InsuredPets: 'tasks', Assets: 'tasks', AssetValuations: 'tasks', Investments: 'tasks', AccountBalances: 'tasks', SavingsGoals: 'tasks',
  HardwareModels: 'tasks', HardwareItems: 'tasks', OnlineAccounts: 'tasks', Domains: 'tasks', Websites: 'tasks',
  Occasions: 'tasks', GiftIdeas: 'tasks', Gifts: 'tasks', Notes: 'journal',
  Trips: 'tasks', Reservations: 'tasks', ItineraryItems: 'tasks', PackingItems: 'tasks', Airports: 'tasks', FlightSegments: 'tasks',
  Medications: 'journal', PersonMedications: 'journal', MedicationDoses: 'journal', MedicalConditions: 'journal', HealthMeasurements: 'journal', Workouts: 'journal', SleepLog: 'journal',
  Works: 'reading', WorkParts: 'reading', PersonWorks: 'reading', MovieDetails: 'reading', TVSeriesDetails: 'reading', TVEpisodeDetails: 'reading', WorkReleases: 'reading', WorkAvailability: 'reading', WorkCredits: 'reading', BookEditions: 'reading',
  Settings: 'settings', SavedPlaces: 'settings', Watches: 'settings', WatchHits: 'settings', JobBoards: 'settings', JobSearches: 'settings', JobApplications: 'tasks', Products: 'settings', Interests: 'settings',
  CreditScores: 'tasks',
  CreditReports: 'tasks',
  CreditFreezes: 'tasks',
  CreditDisputes: 'tasks',
  FreeOpportunities: 'tasks',
  FreeWins: 'tasks',
  IncomeSources: 'tasks',
  PayStubs: 'tasks',
  LoanDetails: 'tasks',
  NutritionTargets: 'tasks',
  DentalTreatments: 'tasks',
  CareRoutines: 'tasks',
  CareProducts: 'tasks',
  GroomingVisits: 'tasks',
  CopingTools: 'tasks',
  GovernmentBodies: 'tasks',
  Laws: 'tasks',
  Rights: 'tasks',
  CourtCases: 'tasks',
  Elections: 'tasks',
  Candidates: 'tasks',
  Attractions: 'tasks',
  LibraryCards: 'tasks',
  LibraryLoans: 'tasks',
  Datasets: 'tasks',
  Venues: 'tasks',
  Creators: 'tasks',
  RadioStations: 'tasks',
  Shows: 'tasks',
  Specials: 'tasks',
  LocalRules: 'tasks',
  Permits: 'tasks',
  LocalServices: 'tasks',
  CommunityGroups: 'tasks',
  HistoricPlaces: 'tasks',
  HistoryNotes: 'tasks',
  LocalEvents: 'tasks',
  Species: 'tasks',
  Sightings: 'tasks',
  Bookmarks: 'reading',
  SoftwareProducts: 'tasks',
  SoftwareLicenses: 'tasks',
  SoftwareVersions: 'tasks',
  SoftwareInstallations: 'tasks',
  UpNext: 'reading',
  CycleLog: 'reproductive',
};
/** Your reading: what's read, played or watched, favorites and Done, and where you are. */
const READING = new Set(['ReadAt', 'Progress', 'ProgressAt', 'FavoritedAt', 'DoneAt']);

/**
 * The kind a change belongs to, or null for the ones that always sync (sources, items,
 * categories, tags, people, moments: the rest hangs off them). A row of a shared table
 * kept by a reproductive health tab is that kind: its tab is on the row (RowTab), in a put
 * and, for a later change, as the device has it.
 * @param {{ o: string, t: string, v?: Record<string, unknown> }} change
 * @param {unknown} [rowTab] the row's tab, where its table has one
 */
export function kindOf(change, rowTab) {
  if (String(change.v?.RowTab ?? rowTab ?? '').startsWith('health.reproductive.')) return 'reproductive';
  const kind = TABLES[change.t];
  if (kind) return kind;
  if (change.t === 'Posts' && change.o === 'set' && change.v) {
    const cols = Object.keys(change.v);
    if (cols.length && cols.every((c) => READING.has(c))) return 'reading';
  }
  return null;
}

/** Only the kinds this version knows, once each. @param {unknown} kinds @returns {string[]} */
export const knownKinds = (kinds) => (Array.isArray(kinds) ? KINDS.filter((k) => kinds.includes(k)) : []);
