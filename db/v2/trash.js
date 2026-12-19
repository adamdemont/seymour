// The Trash in schema version 2 (docs/data-model.md, "Posts"): restoring, and emptying.
//
// Deleting sets TrashedAt; restoring clears it, with whatever was deleted alongside
// (TrashedWith names the row it went with). Emptying deletes for good what has been in the
// Trash long enough, and a trashed source's items with it, except favorites: unfollowing
// never removes a favorite (0.9.2). Each function returns the keys it removed or restored
// per table, which the library worker sends to the other devices as deletes or sets.

/** Tables with a Trash, children before what they belong to, so links are cleared first. */
const EMPTY_ORDER = ['JournalEntries', 'Highlights', 'Tasks', 'Posts', 'SavedViews', 'MutedWords', 'Projects', 'Goals', 'PersonDocuments', 'Lists', 'Achievements', 'PersonSkills', 'PersonCertifications', 'PersonCourses', 'PersonOrganizations', 'PersonEducation', 'Interactions', 'Contacts', 'RecurringTransactions', 'ServiceRecords', 'FuelLogs', 'OdometerReadings', 'VehicleRegistrations', 'ServiceReminders', 'Vehicles', 'MaintenanceLogs', 'MaintenanceSchedules', 'Appliances', 'Belongings', 'Homes', 'PersonWorks', 'WorkReleases', 'WorkAvailability', 'WorkCredits', 'BookEditions', 'Interests', 'Vaccinations', 'Appointments', 'Pets', 'CollectibleItems', 'Collections', 'PlantCareLogs', 'PlantCareSchedules', 'Plantings', 'PlantSpecies', 'Gardens', 'MedicationDoses', 'PersonMedications', 'MedicalConditions', 'HealthMeasurements', 'Workouts', 'SleepLog', 'RecipeIngredients', 'PlannedMeals', 'FoodLog', 'Recipes', 'PantryItems', 'ShoppingListItems', 'Transactions', 'TaxDocuments', 'TaxReturns', 'BudgetLines', 'Accounts', 'HardwareItems', 'OnlineAccounts', 'Websites', 'Domains', 'Gifts', 'GiftIdeas', 'Occasions', 'Notes', 'ItineraryItems', 'PackingItems', 'FlightSegments', 'Reservations', 'Trips', 'People', 'Feeds', 'Tags', 'Categories', 'CreditScores', 'CreditReports', 'CreditFreezes', 'CreditDisputes', 'FreeOpportunities', 'FreeWins', 'IncomeSources', 'PayStubs', 'LoanDetails', 'NutritionTargets', 'DentalTreatments', 'CareRoutines', 'CareProducts', 'GroomingVisits', 'CopingTools', 'GovernmentBodies', 'Laws', 'Rights', 'CourtCases', 'Elections', 'Candidates', 'Attractions', 'LibraryCards', 'LibraryLoans', 'Datasets', 'Venues', 'Creators', 'RadioStations', 'Shows', 'Specials', 'LocalRules', 'Permits', 'LocalServices', 'CommunityGroups', 'HistoricPlaces', 'HistoryNotes', 'LocalEvents', 'Species', 'Sightings', 'Bookmarks', 'SoftwareInstallations', 'SoftwareVersions', 'SoftwareLicenses', 'SoftwareProducts'];

/**
 * Deletes for good what was put in the Trash before `before` (now, to empty it at once;
 * 30 days ago for the automatic emptying).
 * @param {any} db an open sqlite3 oo1 database, inside the caller's transaction
 * @param {number} before
 * @returns {Record<string, string[]>} the keys deleted, per table
 */
export function emptyTrash(db, before) {
  /** @type {Record<string, string[]>} */
  const gone = {};
  const take = (/** @type {string} */ table, /** @type {string} */ where, /** @type {any[]} */ bind) => {
    const keys = db.selectValues(`SELECT Key FROM ${table} WHERE ${where}`, bind);
    if (!keys.length) return;
    db.exec({ sql: `DELETE FROM ${table} WHERE ${where}`, bind });
    (gone[table] ??= []).push(...keys);
  };
  for (const table of EMPTY_ORDER) {
    if (table === 'Posts') {
      // Posts you deleted, and the items of sources being deleted, except favorites.
      take('Posts', `(TrashedAt IS NOT NULL AND TrashedAt < ?1)
        OR (FavoritedAt IS NULL AND FeedID IN (SELECT ID FROM Feeds WHERE TrashedAt IS NOT NULL AND TrashedAt < ?1))`, [before]);
    } else {
      take(table, 'TrashedAt IS NOT NULL AND TrashedAt < ?', [before]);
    }
  }
  return gone;
}

/**
 * Takes a row out of the Trash with everything that was deleted with it.
 * @param {any} db
 * @param {string} table
 * @param {string} key
 * @returns {Record<string, string[]>} the keys restored, per table
 */
export function restore(db, table, key) {
  /** @type {Record<string, string[]>} */
  const back = { [table]: [key] };
  db.exec({ sql: `UPDATE ${table} SET TrashedAt = NULL${hasTrashedWith(db, table) ? ', TrashedWith = NULL' : ''} WHERE Key = ?`, bind: [key] });
  for (const t of EMPTY_ORDER) {
    if (!hasTrashedWith(db, t)) continue;
    const keys = db.selectValues(`SELECT Key FROM ${t} WHERE TrashedWith = ?`, [key]);
    if (!keys.length) continue;
    db.exec({ sql: `UPDATE ${t} SET TrashedAt = NULL, TrashedWith = NULL WHERE TrashedWith = ?`, bind: [key] });
    (back[t] ??= []).push(...keys);
  }
  return back;
}

const withColumn = new Map();
function hasTrashedWith(/** @type {any} */ db, /** @type {string} */ table) {
  if (!withColumn.has(table)) withColumn.set(table, !!db.selectValue("SELECT count(*) FROM pragma_table_info(?) WHERE name = 'TrashedWith'", [table]));
  return withColumn.get(table);
}
