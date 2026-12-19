// The records tables' fields (db/v2/records.js): each commons table a records module writes,
// with its columns' kinds, options and limits as commons gives them. A column a screen never
// writes (a device's own, a link sync keeps) isn't listed, so it can't be written by mistake.

import { F } from './record-fields.js';
import { SPEC_TABLES, SPEC_APP_TABLES } from './spec-tables.js';

const { T, L, C, D, DT, P, W, N, M, B, U, R } = F;

/** @type {Record<string, import('./records.js').TableSpec>} */
export const TABLES = {
  // Jobs and Résumé (Career; December 16, commons 1.23.0 and Adam's career workbook). A job reads
  // "Job title, Organization (Location)". Pay is a range with its period; a credential ID keeps
  // its last four characters only. ExperienceLevel, Schedule, AskedBy, SupervisorPersonID and
  // ReasonForLeaving are Seymour's own columns (asked of commons).
  JobApplications: { name: 'JobTitle', fields: {
    JobTitle: T(200, { required: true }), OrganizationID: R('Organizations', { required: true }), Location: T(120), PlaceKey: T(200), WorkArrangement: C(['On-site', 'Hybrid', 'Remote']),
    EmploymentType: C(['Full-time', 'Part-time', 'Contract', 'Internship', 'Freelance']), ExperienceLevel: C(['Internship', 'Entry level', 'Associate', 'Mid-Senior level', 'Director', 'Executive']),
    Schedule: T(120), SalaryMin: M, SalaryMax: M, SalaryPeriod: C(['Hourly', 'Annual']), JobURL: U, JobDescription: L(20000),
    Source: C(['Job Board', 'Company Website', 'Referral', 'Recruiter', 'Networking', 'Other']), ResumeID: R('Resumes'), CoverLetterID: R('CoverLetters'),
    Priority: C(['Low', 'Medium', 'High'], { required: true }), Status: C(['Saved', 'Applied', 'Interviewing', 'Offer', 'Accepted', 'Declined', 'Rejected', 'Withdrawn'], { required: true }),
    ApplicationDeadline: D, AppliedDate: D, ClosedDate: D, ClosedReason: C(['Accepted', 'Declined', 'Rejected', 'Position Filled', 'No Response', 'Withdrew']),
    NextStep: T(300), NextAt: DT, Notes: L(10000),
  } },
  Interviews: { name: 'InterviewType', fields: {
    JobApplicationID: R('JobApplications', { required: true }), InterviewType: C(['Phone Screen', 'Video', 'On-site', 'Technical', 'Panel', 'Final']),
    // commons' Cancelled (its API's spelling), shown as Canceled
    Status: C(['Scheduled', 'Completed', 'Cancelled', 'Rescheduled'], { required: true }), ScheduledAt: { ...DT, required: true }, DurationMinutes: W(1, 1440), // (its API's spelling)
    MeetingURL: U, ThankYouSentAt: DT, SelfRating: W(1, 5), Notes: L(10000),
  } },
  InterviewQuestions: { name: 'Question', fields: {
    QuestionType: C(['General', 'Behavioral', 'Situational', 'Technical', 'Company-specific']), AskedBy: C(['Interviewer', 'Me'], { required: true }),
    Question: T(500, { required: true }), PreparedAnswer: L(10000), SkillID: R('Skills'), OrganizationID: R('Organizations'),
  } },
  Organizations: { name: 'Name', fields: {
    Name: T(200, { required: true }), OrganizationType: C(['Company', 'Nonprofit', 'Government Agency', 'School', 'University', 'Other']), IndustryID: R('Industries'),
    EmployeeCount: W(1, 10_000_000), EmployeeCountRange: C(['1', '2-10', '11-50', '51-200', '201-500', '501-1000', '1001-5000', '5001-10000', '10001+']), YearFounded: W(1000, 2200), WebsiteURL: U, CareersURL: U, LinkedInSlug: T(100),
  } },
  WorkReferences: { name: 'Relationship', fields: {
    ReferencePersonID: R('People', { required: true }), Relationship: C(['Manager', 'Coworker', 'Direct Report', 'Client', 'Professor', 'Other']),
    PersonOrganizationID: R('PersonOrganizations'), PermissionDate: P, IsActive: B,
  } },
  // Network (Career, Round 2): the people you know through work, and each time you were in
  // touch. A contact is one per person (key contact:<person key>), shared with Personal's Contacts.
  Contacts: { name: 'Relationship', fields: {
    PersonID: R('People', { required: true }), Relationship: C(['Friend', 'Family', 'Coworker', 'Client', 'Mentor', 'Recruiter', 'Other'], { required: true }), ReachOutEveryDays: W(1, 3650),
  } },
  Interactions: { name: 'InteractionType', fields: {
    ContactPersonID: R('People', { required: true }), InteractionType: C(['Call', 'Email', 'Message', 'Meeting', 'Coffee', 'Event', 'Other']),
    InteractionDate: { ...P, required: true }, OrganizationID: R('Organizations'), JobApplicationID: R('JobApplications'), Notes: L(2000),
  } },
  PersonOrganizations: { name: 'JobTitle', fields: {
    JobTitle: T(200, { required: true }), OrganizationID: R('Organizations', { required: true }), EmploymentType: C(['Full-time', 'Part-time', 'Contract', 'Internship', 'Freelance', 'Volunteer']),
    WorkArrangement: C(['On-site', 'Hybrid', 'Remote']), Location: T(120), PlaceKey: T(200), StartDate: P, EndDate: P, Description: L(10000), SupervisorPersonID: R('People'), ReasonForLeaving: T(300),
  } },
  PersonSkills: { name: 'SkillID', fields: {
    SkillID: R('Skills', { required: true }), Proficiency: C(['Beginner', 'Intermediate', 'Advanced', 'Expert']), YearsOfExperience: N(0, 80),
  } },
  Achievements: { name: 'Name', fields: {
    AchievementType: C(['Accomplishment', 'Award', 'Project', 'Publication', 'Patent'], { required: true }), Name: T(500, { required: true }), Description: L(4000),
    PersonOrganizationID: R('PersonOrganizations'), AchievedDate: P, URL: U,
  } },
  PersonCertifications: { name: 'CertificationID', fields: {
    CertificationID: R('Certifications', { required: true }), Status: C(['In Progress', 'Earned', 'Expired'], { required: true }),
    CredentialID: T(4, { last4: true }), IssueDate: P, ExpirationDate: D, CredentialURL: U,
  } },
  // Schools and Courses (Education; December 16, commons 1.24.0 and Adam's education workbook):
  // a school entry with its majors and minors (PersonEducationSubjects, kept by the screen), a
  // course you take (the course itself is made from its name and provider), and exam sittings.
  PersonEducation: { name: 'Credential', fields: {
    OrganizationID: R('Organizations', { required: true }), Credential: C(['High School Diploma', 'Associate', "Bachelor's", "Master's", 'Doctorate', 'Certificate', 'Other'], { required: true }),
    StartDate: P, EndDate: P, ExpectedEndDate: P, GPA: N(0, 100), GPAScale: N(1, 100), Honors: T(300), Description: L(4000),
    Location: T(120), PlaceKey: T(200), WorkArrangement: C(['On-site', 'Hybrid', 'Remote']),
  } },
  PersonCourses: { name: 'CourseID', fields: {
    CourseID: R('Courses', { required: true }), Status: C(['Planned', 'In Progress', 'Completed', 'Dropped'], { required: true }),
    StartDate: P, CompletedDate: P, CertificateURL: U, ProgressPercent: W(0, 100), NextStep: T(200),
  } },
  PersonExams: { name: 'ExamID', fields: {
    // commons' Cancelled (its API's spelling), shown as Canceled
    ExamID: R('Exams', { required: true }), Status: C(['Scheduled', 'Passed', 'Failed', 'Cancelled'], { required: true }), ScheduledAt: DT, Score: N(0, 100000), // (its API's spelling)
  } },
  Resumes: { name: 'Name', fields: {
    Name: T(120, { required: true }), Summary: L(2000), IsDefault: B,
  } },
  CoverLetters: { name: 'Name', fields: {
    Name: T(120, { required: true }), Content: L(20000),
  } },
  // Pets (Home)
  Pets: { name: 'Name', fields: {
    Name: T(100, { required: true }), Species: C(['Dog', 'Cat', 'Bird', 'Fish', 'Rabbit', 'Reptile', 'Horse', 'Other'], { required: true }), Breed: T(100),
    Sex: C(['Male', 'Female', 'Unknown']), IsSpayedNeutered: B, Birthdate: P, DeathDate: P, MicrochipID: T(40), Notes: L(),
  } },
  Appointments: { name: 'AppointmentType', fields: {
    PetID: R('Pets'), AppointmentType: C(['Checkup', 'Dental Cleaning', 'Eye Exam', 'Specialist', 'Urgent Care', 'Emergency', 'Telehealth', 'Therapy', 'Lab Work', 'Vaccination', 'Vet Visit', 'Grooming', 'Other'], { required: true }),
    // commons' Cancelled (its API's spelling), shown as Canceled
    Status: C(['Scheduled', 'Completed', 'Cancelled', 'Rescheduled', 'No-show'], { required: true }), ScheduledAt: { ...DT, required: true }, DurationMinutes: W(1, 1440), // (its API's spelling)
    Reason: T(200), Notes: L(), DoctorID: R('Doctors'), EstablishmentID: R('Establishments'), InsurancePolicyID: R('InsurancePolicies'),
  } },
  Vaccinations: { name: 'VaccineName', fields: {
    PetID: R('Pets'), VaccineName: T(120, { required: true }), DoseNumber: W(1, 20), DateGiven: { ...P, required: true }, NextDueDate: D, LotNumber: T(40),
  } },
  // Collections (Home)
  Collections: { name: 'Name', fields: {
    Name: T(120, { required: true }), CollectionType: C(['Trading Cards', 'Coins', 'Stamps', 'Comics', 'Records', 'Books', 'Toys', 'Antiques', 'Art', 'Memorabilia', 'Other']), Description: L(2000),
  } },
  CollectibleItems: { name: 'Name', fields: {
    CollectionID: R('Collections'), Name: T(200, { required: true }), Category: T(100), Year: W(1000, 2100), Edition: T(100), Identifier: T(100), Condition: C(['New', 'Like New', 'Very Good', 'Good', 'Fair', 'Poor', 'For Parts']),
    Grade: T(40), GradingCompany: T(60), Quantity: { ...W(1, 100000), required: true }, StorageLocation: T(120), Status: C(['Keeping', 'For Sale', 'Listed', 'Sold', 'Gifted', 'Lost', 'Wanted'], { required: true }), PhotoURL: U, Notes: L(),
  } },
  // Garden (Home)
  Gardens: { name: 'Name', fields: {
    Name: T(120, { required: true }), GardenType: C(['In-Ground', 'Raised Beds', 'Container', 'Greenhouse', 'Indoor', 'Community Plot']), HardinessZone: T(10), Notes: L(),
  } },
  PlantSpecies: { name: 'CommonName', fields: {
    CommonName: T(120, { required: true }), ScientificName: T(160), PlantType: C(['Vegetable', 'Fruit', 'Herb', 'Flower', 'Tree', 'Shrub', 'Succulent', 'Houseplant', 'Grass', 'Other']),
    Sunlight: C(['Full Sun', 'Part Sun', 'Part Shade', 'Full Shade']), WaterNeeds: C(['Low', 'Medium', 'High']), HardinessZones: T(20), DaysToMaturity: W(1, 3650), IsPerennial: B, IsToxicToPets: B, Notes: L(),
  } },
  Plantings: { name: 'Nickname', fields: {
    GardenID: R('Gardens', { required: true }), PlantSpeciesID: R('PlantSpecies', { required: true }), Variety: T(120), Quantity: { ...W(1, 100000), required: true },
    StartMethod: C(['Seed', 'Seedling', 'Cutting', 'Transplant', 'Bulb']), PlantedDate: P, ExpectedHarvestDate: P, Status: C(['Planned', 'Germinating', 'Growing', 'Harvesting', 'Done', 'Died'], { required: true }), Nickname: T(80),
  } },
  PlantCareSchedules: { name: 'CareType', fields: {
    PlantingID: R('Plantings', { required: true }), CareType: C(['Water', 'Fertilize', 'Prune', 'Repot', 'Mist', 'Rotate', 'Spray'], { required: true }), IntervalDays: { ...W(1, 730), required: true }, NextDueDate: D,
  } },
  PlantCareLogs: { name: 'CareType', fields: {
    PlantingID: R('Plantings', { required: true }), CareType: C(['Water', 'Fertilize', 'Prune', 'Repot', 'Mist', 'Rotate', 'Spray', 'Observation'], { required: true }), DoneAt: { ...DT, required: true }, Notes: L(), PhotoURL: U,
  } },
  // Medical (Health)
  Medications: { name: 'Name', fields: {
    Name: T(200, { required: true }), GenericName: T(200), MedicationType: C(['Prescription', 'Over-the-counter', 'Supplement'], { required: true }),
    Form: C(['Tablet', 'Capsule', 'Liquid', 'Injection', 'Topical', 'Inhaler', 'Drops', 'Other']), Strength: T(80), Description: L(),
  } },
  PersonMedications: { name: 'Dosage', fields: {
    MedicationID: R('Medications', { required: true }), Dosage: T(120), Frequency: C(['As Needed', 'Daily', 'Twice Daily', 'Three Times Daily', 'Weekly', 'Monthly', 'Other']),
    Instructions: L(1000), StartDate: P, EndDate: P, RefillsRemaining: W(0, 99), Status: C(['Active', 'Paused', 'Stopped'], { required: true }), LastFilledDate: D, DaysSupply: W(1, 1000), NextRefillDate: D,
    PrescribedByDoctorID: R('Doctors'), PharmacyEstablishmentID: R('Establishments'),
  } },
  MedicationDoses: { name: 'Status', fields: {
    PersonMedicationID: R('PersonMedications', { required: true }), ScheduledAt: DT, TakenAt: DT, Status: C(['Taken', 'Missed', 'Skipped'], { required: true }), Amount: T(120), Notes: L(1000),
  } },
  MedicalConditions: { name: 'Name', fields: {
    Name: T(200, { required: true }), ConditionType: C(['Chronic', 'Acute', 'Allergy', 'Injury', 'Mental Health', 'Other'], { required: true }),
    Status: C(['Active', 'Managed', 'Resolved'], { required: true }), Severity: C(['Mild', 'Moderate', 'Severe']), Reaction: T(200), DiagnosedDate: P, ResolvedDate: P, Notes: L(),
    DiagnosedByDoctorID: R('Doctors'),
  } },
  // Doctors and places of care (Medical, Round 2): a doctor is a person with a specialty and an
  // office; a place of care is an establishment (run by an organization) with its kind of care.
  Doctors: { name: 'Specialty', fields: {
    PersonID: R('People', { required: true }), Specialty: C(['Primary Care', 'Pediatrics', 'Dentist', 'Orthodontist', 'Optometrist', 'Ophthalmologist', 'Dermatologist', 'Cardiologist', 'Orthopedist', 'Psychiatrist', 'Therapist', 'Physical Therapist', 'Veterinarian', 'Other'], { required: true }),
    NPI: T(10, { digits: 10 }), EstablishmentID: R('Establishments'), AcceptingNewPatients: B,
  } },
  Establishments: { name: 'Name', fields: {
    OrganizationID: R('Organizations', { required: true }), Name: T(200, { required: true }),
    EstablishmentType: C(["Office", "Store", "Restaurant", "Warehouse", "Factory", "Medical Facility", "Gym", "Government Office", "Venue", "Lodging", "Airport", "School", "Other", "Cinema", "Drive-in", "Comedy Club", "Theater", "Concert Hall", "Amphitheater", "Arena", "Stadium", "Bar or Club", "Museum", "Art Museum", "History Museum", "Science Center", "Natural History Museum", "Children's Museum", "Historic Site", "Zoo or Aquarium", "Botanical Garden", "Planetarium", "Park", "State Park", "National Park", "Beach", "Trail", "Theme Park", "Landmark", "Library", "Community Center", "Digital store", "Free e-books", "Free audiobooks", "Online", "Café", "Fast food", "Food truck", "Bakery", "Bar", "Brewery", "Farmers market", "Food hall", "Supermarket", "Discount grocer", "Ethnic market", "Co-op", "Convenience", "Food pantry", "Winery", "Distillery", "Cidery", "Coffee roaster", "Tea shop", "Metro park", "Garden", "Dark-sky place"], { required: true }),
    Phone: T(40), WebsiteURL: U, PlaceKey: T(200), AddressText: T(300),
  } },
  MedicalFacilities: { name: 'FacilityType', fields: {
    EstablishmentID: R('Establishments', { required: true }), FacilityType: C(['Clinic', 'Hospital', 'Urgent Care', 'Pharmacy', 'Laboratory', 'Imaging Center', 'Dental Office', 'Eye Care', 'Veterinary Clinic', 'Other'], { required: true }),
    AcceptsWalkIns: B, HasEmergencyServices: B,
  } },
  HealthMeasurements: { name: 'MeasurementType', fields: {
    MeasurementType: C(['Weight', 'Height', 'Body Fat', 'Blood Pressure Systolic', 'Blood Pressure Diastolic', 'Heart Rate', 'Temperature', 'Blood Glucose', 'Cholesterol', 'Oxygen Saturation', 'Other'], { required: true }),
    Name: T(120), Value: { ...N(0, 100000), required: true }, Unit: T(20, { required: true }), ReferenceLow: N(0, 100000), ReferenceHigh: N(0, 100000),
    MeasuredAt: { ...DT, required: true }, Notes: L(1000),
  } },
  // Fitness (Health)
  Workouts: { name: 'Name', fields: {
    Name: T(120), WorkoutType: C(['Running', 'Walking', 'Cycling', 'Swimming', 'Strength', 'Yoga', 'HIIT', 'Sports', 'Other'], { required: true }), StartedAt: { ...DT, required: true },
    DurationMinutes: W(1, 1440), DistanceMiles: N(0, 1000), CaloriesBurned: W(0, 20000), AvgHeartRate: W(20, 250), Notes: L(1000),
  } },
  SleepLog: { name: 'SleepEnd', fields: {
    SleepStart: DT, SleepEnd: { ...DT, required: true }, Quality: W(1, 5), Notes: L(1000),
  } },
  // Recipes, Groceries and Meals (Food)
  Recipes: { name: 'Name', fields: {
    Name: T(200, { required: true }), Description: L(2000), MealType: C(['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Side', 'Dessert', 'Beverage']), Servings: N(0, 1000),
    PrepMinutes: W(0, 10000), CookMinutes: W(0, 10000), Instructions: L(20000), SourceURL: U, CuisineID: R('Cuisines'),
  } },
  RecipeIngredients: { name: 'Name', fields: {
    RecipeID: R('Recipes', { required: true }), Name: T(200, { required: true }), SortOrder: { ...W(0, 10000), required: true },
  } },
  MealPlans: { name: 'Name', fields: {
    Name: T(200, { required: true }), StartDate: { ...P, required: true }, EndDate: { ...P, required: true },
  } },
  PlannedMeals: { name: 'Name', fields: {
    MealPlanID: R('MealPlans', { required: true }), MealDate: { ...D, required: true }, MealType: C(['Breakfast', 'Lunch', 'Dinner', 'Snack'], { required: true }),
    RecipeID: R('Recipes'), Name: T(200), Servings: N(0, 1000), Notes: L(1000),
  } },
  PantryItems: { name: 'Name', fields: {
    Name: T(200, { required: true }), Quantity: N(0, 100000), Unit: T(40), Location: C(['Pantry', 'Fridge', 'Freezer', 'Spice Rack', 'Other']),
    PurchasedDate: P, ExpirationDate: D, LowStockThreshold: N(0, 100000), FoodID: R('Foods'),
  } },
  ShoppingLists: { name: 'Name', fields: {
    Name: T(200, { required: true }), Status: C(['Active', 'Completed', 'Archived'], { required: true }),
  } },
  ShoppingListItems: { name: 'Name', fields: {
    ShoppingListID: R('ShoppingLists', { required: true }), Name: T(200, { required: true }), Quantity: N(0, 100000), Unit: T(40), Aisle: T(60), IsChecked: B, SortOrder: W(0, 1000000), FoodID: R('Foods'),
  } },
  FoodLog: { name: 'Name', fields: {
    RecipeID: R('Recipes'), Name: T(200, { required: true }), MealType: C(['Breakfast', 'Lunch', 'Dinner', 'Snack']), EatenAt: { ...DT, required: true },
    Servings: { ...N(0, 100), required: true }, Calories: W(0, 20000), Notes: L(1000),
    ProteinGrams: N(0, 2000), CarbGrams: N(0, 2000), FatGrams: N(0, 2000), FiberGrams: N(0, 500), SugarGrams: N(0, 2000), SodiumMg: N(0, 100000),
  } },
  // Budget and Taxes (Finances): spending is negative, like a bank shows it.
  Accounts: { name: 'Name', fields: {
    OrganizationID: R('Organizations'), Name: T(120, { required: true }), AccountType: C(['Checking', 'Savings', 'Credit Card', 'Loan', 'Mortgage', 'Investment', 'Retirement', 'Cash', 'Crypto Wallet', 'Other'], { required: true }),
    LastFour: T(4), OpeningBalance: { ...M, min: -1e8 }, OpeningDate: P, CreditLimit: M, InterestRate: N(0, 100), IsClosed: B, ClosedDate: P, Notes: L(1000),
  } },
  Budgets: { name: 'Name', fields: {
    Name: T(120, { required: true }), PeriodType: C(['Weekly', 'Monthly', 'Quarterly', 'Annually', 'Custom'], { required: true }), StartDate: { ...P, required: true }, EndDate: P, IsActive: B, Notes: L(1000),
  } },
  BudgetLines: { name: 'Name', fields: {
    BudgetID: R('Budgets', { required: true }), AccountID: R('Accounts'), Name: T(120, { required: true }), PlannedAmount: { ...M, min: -1e8, required: true }, RollsOver: B, AlertPercent: N(1, 100), SortOrder: W(0, 1000000),
  } },
  Transactions: { name: 'PayeeName', fields: {
    AccountID: R('Accounts', { required: true }), TransactionDate: { ...D, required: true }, PostedDate: D, Amount: { ...M, min: -1e8, required: true }, PayeeName: T(200),
    BudgetLineID: R('BudgetLines'), Status: C(['Pending', 'Cleared', 'Reconciled'], { required: true }), ExternalID: T(120), IsTaxDeductible: B, ReceiptURL: U, Notes: L(1000),
  } },
  // Textbooks (Education, Round 2): Seymour's own CourseBooks.
  CourseBooks: { name: 'ISBN13', fields: {
    CourseID: R('Courses', { required: true }), WorkID: R('Works', { required: true }),
    Requirement: C(['Required', 'Recommended', 'Optional'], { required: true }), HaveStatus: C(['Need', 'Ordered', 'Have', 'Rented', 'Returned', 'Sold'], { required: true }),
    ISBN13: T(13), Price: M, ReturnBy: D, Notes: L(1000),
  } },
  // Goals (Planning, Round 2): Seymour's own Goals, counting their projects' tasks or what other modules keep.
  Goals: { name: 'Name', fields: {
    Name: T(200, { required: true }), Why: L(2000), Area: T(60), DueAt: DT, Status: C(["Active", "Paused", "Done"], { required: true }),
    MeasureType: C(["Tasks", "Books", "Workouts", "Miles", "Journal", "Courses", "Restaurants", "Hours", "Amount", "Other"], { required: true }), TargetValue: N(0, 10000000),
    StartDate: D, StartsAt: DT, CompletedAt: DT,
  } },
  // Cuisines (Food, Round 2): shared by Restaurants and Recipes.
  Cuisines: { name: 'Name', fields: { Name: T(80, { required: true }) } },
  // Restaurant visits (Food, Round 2): a review of a row, here a restaurant (Establishments).
  Reviews: { name: 'Title', fields: {
    EntityType: T(60, { required: true }), EntityKey: T(200), Rating: { ...W(1, 5), required: true }, Title: T(200), Body: L(2000), ReviewedAt: { ...DT, required: true }, IsVerified: B,
  } },
  // Insurance and Investments (Finances, Round 2)
  InsurancePolicies: { name: 'Name', fields: {
    ProviderOrganizationID: R('Organizations', { required: true }),
    PolicyType: C(['Health', 'Dental', 'Vision', 'Auto', 'Renters', 'Homeowners', 'Life', 'Disability', 'Pet', 'Travel', 'Other'], { required: true }),
    Name: T(120), LastFour: T(4), Status: C(['Pending', 'Active', 'Lapsed', 'Cancelled'], { required: true }), // (its API's spelling)
    Premium: M, PremiumFrequency: C(['Monthly', 'Quarterly', 'Semiannually', 'Annually']), Deductible: M, OutOfPocketMax: M, CoverageAmount: M,
    StartDate: P, RenewalDate: D, EndDate: P, DocumentURL: U, Notes: L(1000),
  } },
  Assets: { name: 'Name', fields: {
    Name: T(120, { required: true }), AssetType: C(['Real Estate', 'Vehicle', 'Electronics', 'Jewelry', 'Collectible', 'Furniture', 'Other'], { required: true }),
    Identifier: T(60), LoanAccountID: R('Accounts'), PurchaseDate: P, PurchasePrice: M, IsSold: B, SoldDate: P, SalePrice: M, Notes: L(1000),
  } },
  Investments: { name: 'Name', fields: {
    AccountID: R('Accounts', { required: true }), InvestmentType: C(['Stock', 'ETF', 'Mutual Fund', 'Bond', 'Crypto', 'CD', 'Other'], { required: true }),
    Symbol: T(20), Name: T(200, { required: true }), Quantity: { ...N(0, 1e12), required: true }, CostBasis: { ...M, min: -1e8 }, CurrentPrice: N(0, 1e9), PriceAsOf: DT,
  } },
  AccountBalances: { name: 'BalanceDate', fields: {
    AccountID: R('Accounts', { required: true }), BalanceDate: { ...D, required: true }, Balance: { ...M, min: -1e9, required: true }, Source: C(['Statement', 'Manual', 'Import']),
  } },
  SavingsGoals: { name: 'Name', fields: {
    Name: T(120, { required: true }), AccountID: R('Accounts'), TargetAmount: { ...M, required: true }, TargetDate: P, StartingAmount: M,
    Status: C(['Active', 'Reached', 'Paused', 'Cancelled'], { required: true }), Notes: L(1000), // (its API's spelling)
  } },
  TaxReturns: { name: 'TaxYear', fields: {
    TaxYear: { ...W(1900, 2200), required: true }, Jurisdiction: C(['Federal', 'State', 'Local'], { required: true }),
    FilingStatus: C(['Single', 'Married Filing Jointly', 'Married Filing Separately', 'Head of Household', 'Qualifying Surviving Spouse']),
    Status: C(['Not Started', 'In Progress', 'Filed', 'Accepted', 'Rejected'], { required: true }), FiledDate: P, RefundOrAmountOwed: { ...M, min: -1e8 }, FileURL: U,
  } },
  TaxDocuments: { name: 'DocumentType', fields: {
    TaxReturnID: R('TaxReturns'), TaxYear: { ...W(1900, 2200), required: true }, DocumentType: C(['W-2', '1099-NEC', '1099-MISC', '1099-INT', '1099-DIV', '1099-B', '1098', '1095', 'Other'], { required: true }),
    IssuerOrganizationID: R('Organizations'), Amount: { ...M, min: -1e8 }, ReceivedDate: P, FileURL: U,
  } },
  // Devices and Websites (Technology). A device's maker, model and kind are its model's (the
  // tab writes HardwareModels itself); an account never holds a password.
  HardwareItems: { name: 'Name', fields: {
    HardwareModelID: R('HardwareModels', { required: true }), Name: T(120), SerialNumber: T(100), Status: C(['In Use', 'In Storage', 'In Repair', 'Retired', 'Lost', 'Sold'], { required: true }),
    PurchaseDate: P, PurchasePrice: M, VendorOrganizationID: R('Organizations'), WarrantyEndDate: D, Notes: L(1000),
  } },
  OnlineAccounts: { name: 'Username', fields: {
    OrganizationID: R('Organizations', { required: true }), Username: T(200), LoginEmail: T(254), MFAEnabled: B, MFAMethod: C(['App', 'SMS', 'Email', 'Security Key', 'Passkey']),
    PasswordManagerEntry: T(200), RecoveryEmail: T(254), LastPasswordChangeDate: P, Status: C(['Active', 'Closed'], { required: true }), Notes: L(1000),
  } },
  Domains: { name: 'Name', fields: {
    Name: T(253, { required: true }), RegistrarOrganizationID: R('Organizations'), DNSProviderOrganizationID: R('Organizations'), RegisteredDate: P, ExpirationDate: D, IsAutoRenew: B, Notes: L(1000),
  } },
  Websites: { name: 'Name', fields: {
    Name: T(120, { required: true }), URL: { ...U, required: true }, DomainID: R('Domains'), Status: C(['Planned', 'In Development', 'Live', 'Paused', 'Retired'], { required: true }), LaunchedDate: P, Notes: L(1000),
  } },
  // Gifts (Personal) and Notebook (Planning).
  Occasions: { name: 'Name', fields: {
    PersonID: R('People'), Name: T(200, { required: true }), OccasionType: C(['Birthday', 'Anniversary', 'Holiday', 'Graduation', 'Wedding', 'Baby', 'Memorial', 'Other'], { required: true }),
    OccasionDate: P, MonthDay: T(5), RemindDaysBefore: W(0, 365),
  } },
  GiftIdeas: { name: 'Name', fields: {
    ForPersonID: R('People'), Name: T(200, { required: true }), URL: U, EstimatedPrice: M, Priority: C(['Low', 'Medium', 'High']), Status: C(['Idea', 'Purchased', 'Given', 'Dropped'], { required: true }), Notes: L(1000),
  } },
  Gifts: { name: 'Description', fields: {
    Direction: C(['Given', 'Received'], { required: true }), PersonID: R('People'), OccasionID: R('Occasions'), GiftIdeaID: R('GiftIdeas'), Description: T(300, { required: true }), GiftDate: P, Cost: M, ThankYouSentAt: DT,
  } },
  Notes: { name: 'Name', fields: {
    EntityType: T(60), EntityKey: T(200), Name: T(200), Content: { ...L(20000), required: true }, Format: C(['Plain Text', 'Markdown', 'HTML'], { required: true }), IsPinned: B, IsArchived: B,
  } },
  // Books and Games (Entertainment): you and a work (its title, authors and copy are written by
  // the screen beside the row). Rating is commons' 1-10, shown as five stars; ProgressValue is
  // the page you're on, or minutes played. Platform is Seymour's own column.
  // Music (Entertainment): an artist you follow is an interest (commons Interests), its key
  // artist:mb-<MusicBrainz id> when found there; Keywords hold its name, for words to match.
  Interests: { name: 'Name', fields: {
    Name: T(120, { required: true }), Keywords: T(500), IsFollowing: B,
  } },
  PersonWorks: { name: 'Status', fields: {
    WorkID: R('Works', { required: true }), Status: C(['Want To', 'In Progress', 'On Hold', 'Completed', 'Dropped'], { required: true }), Rating: W(1, 10),
    ProgressValue: N(0, 1000000), StartedDate: P, FinishedDate: P, TimesCompleted: W(0, 1000), IsFavorite: B, OwnedFormat: C(['Physical', 'Digital']), Platform: T(60), Review: L(5000),
  } },
  // Trips and Flights (Travel). Commons spells Cancelled (its API's spelling); screens say
  // Canceled. A confirmation code keeps its last four characters only. A flight's times are
  // worked out by the screen from the airports' own time zones (app/records/travel.jsx).
  Trips: { name: 'Name', fields: {
    Name: T(120, { required: true }), Description: L(2000), Purpose: C(['Leisure', 'Business', 'Family', 'Event', 'Other']),
    Status: C(['Planning', 'Booked', 'In Progress', 'Completed', 'Cancelled'], { required: true }), StartDate: D, EndDate: D, EstimatedCost: M, Notes: L(), // (its API's spelling)
  } },
  Reservations: { name: 'Name', fields: {
    TripID: R('Trips'), ReservationType: C(['Flight', 'Lodging', 'Car Rental', 'Train', 'Bus', 'Ferry', 'Cruise', 'Tour', 'Restaurant', 'Event', 'Other'], { required: true }),
    Name: T(160, { required: true }), ConfirmationCode: T(4, { last4: true }), Status: C(['Pending', 'Confirmed', 'Cancelled', 'Completed'], { required: true }), // (its API's spelling)
    StartAt: DT, StartTimeZone: T(60), EndAt: DT, EndTimeZone: T(60), PartySize: W(1, 500), Details: T(200), Cost: M, IsPaid: B, CancellationDeadline: DT, BookingURL: U, Notes: L(),
  } },
  ItineraryItems: { name: 'Name', fields: {
    TripID: R('Trips', { required: true }), Name: T(160, { required: true }), ItemType: C(['Activity', 'Sightseeing', 'Meal', 'Transport', 'Meeting', 'Free Time', 'Other']),
    StartAt: DT, EndAt: DT, Cost: M, URL: U, Notes: L(),
  } },
  PackingItems: { name: 'Name', fields: {
    TripID: R('Trips', { required: true }), Name: T(120, { required: true }), Category: C(['Clothing', 'Toiletries', 'Electronics', 'Documents', 'Medication', 'Other']),
    Quantity: { ...W(1, 1000), required: true }, IsPacked: B,
  } },
  FlightSegments: { name: 'FlightNumber', fields: {
    ReservationID: R('Reservations', { required: true }), FlightNumber: T(12), DepartureAirportID: R('Airports', { required: true }), ArrivalAirportID: R('Airports', { required: true }),
    DepartureAt: { ...DT, required: true }, ArrivalAt: { ...DT, required: true }, DepartureTerminal: T(20), CabinClass: C(['Economy', 'Premium Economy', 'Business', 'First']), Seats: T(40),
    Status: C(['Scheduled', 'Delayed', 'Departed', 'Arrived', 'Cancelled']), // (its API's spelling)
  } },
  CreditScores: { name: 'Score', fields: {
    Score: { ...W(250, 900), required: true }, Model: C(["FICO 8", "FICO 9", "FICO 10", "FICO Bankcard", "FICO Auto", "VantageScore 3", "VantageScore 4", "Other", "FICO 10T"]), Bureau: C(["Equifax", "Experian", "TransUnion"]), Source: T(120), ScoredDate: { ...D, required: true },
  } },
  CreditReports: { name: 'Bureau', fields: {
    Bureau: C(["Equifax", "Experian", "TransUnion", "ChexSystems", "NCTUE", "Innovis", "Tenant screening", "Employment screening"], { required: true }), PulledDate: { ...D, required: true }, Source: T(120), IssuesFound: L(2000), NextFreeDate: D,
  } },
  CreditFreezes: { name: 'Bureau', fields: {
    Bureau: C(["Equifax", "Experian", "TransUnion", "ChexSystems", "NCTUE", "Innovis"], { required: true }), Status: C(["Frozen", "Thawed", "Not Frozen", "Fraud alert"], { required: true }), ChangedDate: D, ThawUntil: D, Notes: L(1000),
  } },
  CreditDisputes: { name: 'Item', fields: {
    Item: T(200, { required: true }), Bureau: C(["Equifax", "Experian", "TransUnion", "ChexSystems", "NCTUE", "Innovis"]), SentDate: { ...D, required: true }, ResponseDueDate: D, Outcome: C(["Waiting", "Fixed", "Verified", "Removed", "Escalated"], { required: true }), Notes: L(2000),
  } },
  FreeOpportunities: { name: 'Name', fields: {
    Name: T(200, { required: true }), OpportunityType: C(["Money Owed", "Settlement", "Program", "Giveaway", "Sweepstakes", "Contest", "Sample", "Rebate", "Birthday", "Other", "Refund", "Savings bond", "Old retirement account", "Free day"], { required: true }), URL: U, EstimatedValue: M, EntryFrequency: C(['Once', 'Daily', 'Weekly', 'Monthly']), EndDate: D, Eligibility: T(300), Status: C(['Found', 'Entering', 'Claimed', 'Won', 'Ended'], { required: true }), Notes: L(2000),
  } },
  FreeWins: { name: 'Prize', fields: {
    Prize: T(200, { required: true }), FreeOpportunityID: R('FreeOpportunities'), WonDate: { ...D, required: true }, Value: M, TaxFormExpected: C(['None', '1099-MISC', 'W-2G']), ReceivedDate: D,
  } },
  IncomeSources: { name: 'Name', fields: {
    Name: T(200, { required: true }), IncomeType: C(["Job", "Self-employment", "Gig", "Benefits", "Pension", "Rental", "Interest", "Dividends", "Child Support", "Other", "Alimony"], { required: true }), ExpectedAmount: M, Frequency: C(["Weekly", "Biweekly", "Semimonthly", "Monthly", "Quarterly", "Annually", "Irregular"]), StartDate: P, EndDate: P, TaxForm: C(["W-2", "1099-NEC", "1099-K", "1099-INT", "1099-DIV", "SSA-1099", "1099-R", "None", "1099-MISC"]), Notes: L(2000),
  } },
  PayStubs: { name: 'PayDate', fields: {
    IncomeSourceID: R('IncomeSources', { required: true }), PayDate: { ...D, required: true }, PeriodStart: D, PeriodEnd: D, Gross: { ...M, required: true }, FederalIncomeTax: M, StateIncomeTax: M, LocalIncomeTax: M, SocialSecurityTax: M, MedicareTax: M, RetirementContribution: M, HealthInsurance: M, OtherDeductions: M, Net: { ...M, required: true }, Hours: N(0, 400),
  } },
  LoanDetails: { name: 'LoanType', fields: {
    AccountID: R('Accounts', { required: true }), LoanType: C(["Mortgage", "Auto", "Student", "Personal", "Medical", "Credit Card", "Buy Now Pay Later", "Home Equity", "Other"], { required: true }), StatementBalance: { ...M, required: true }, StatementDate: D, MinimumPayment: M, PaymentDueDay: W(1, 31), OriginalAmount: M, TermMonths: W(1, 480), StartDate: P, PayoffDate: D, Servicer: T(120), Notes: L(2000),
  } },
  NutritionTargets: { name: 'Nutrient', fields: {
    Nutrient: C(['Calories', 'Protein', 'Carbohydrates', 'Fat', 'Fiber', 'Sugar', 'Sodium'], { required: true }), Direction: C(['At least', 'At most', 'About'], { required: true }), Amount: { ...N(0, 100000), required: true }, Notes: L(1000),
  } },
  DentalTreatments: { name: 'Procedure', fields: {
    Procedure: C(["Cleaning", "Filling", "Crown", "Root Canal", "Extraction", "Implant", "Bridge", "Dentures", "Braces", "Aligners", "Night Guard", "Whitening", "X-rays", "Deep Cleaning", "Other"], { required: true }), Tooth: T(60), Status: C(['Planned', 'Scheduled', 'Done', 'Declined'], { required: true }), PlannedDate: D, DoneDate: D, Cost: M, InsurancePays: M, Notes: L(2000),
  } },
  CareRoutines: { name: 'Name', fields: {
    Name: T(200, { required: true }), Schedule: C(["Morning", "Evening", "Daily", "Weekly", "Monthly", "As Needed"], { required: true }), Steps: L(2000), LastDoneDate: D, Notes: L(1000),
  } },
  CareProducts: { name: 'Name', fields: {
    Name: T(200, { required: true }), ProductType: C(["Toothpaste", "Toothbrush", "Floss", "Mouthwash", "Shampoo", "Conditioner", "Soap", "Body Wash", "Deodorant", "Lotion", "Sunscreen", "Skin Care", "Razor", "Hair Care", "Nail Care", "Makeup", "Other"], { required: true }), BrandName: T(120), OpenedDate: D, ReplaceDate: D, Price: M, StoreName: T(120), Notes: L(1000),
  } },
  GroomingVisits: { name: 'VisitType', fields: {
    VisitType: C(['Haircut', 'Barber', 'Color', 'Nails', 'Brows', 'Waxing', 'Massage', 'Facial', 'Other'], { required: true }), PlaceName: T(200), VisitAt: { ...DT, required: true }, Cost: M, Tip: M, RepeatEveryWeeks: W(1, 52), Notes: L(1000),
  } },
  CopingTools: { name: 'Name', fields: {
    Name: T(200, { required: true }), ToolType: C(["Warning Sign", "Calming", "Movement", "Distraction", "Grounding", "Reach Out", "Professional", "Safe Place", "Other", "Reason to Live"], { required: true }), Steps: L(2000), HelpfulRating: W(1, 5),
  } },
  GovernmentBodies: { name: 'BodyType', fields: {
    OrganizationID: R('Organizations', { required: true }), BodyType: C(['Legislature', 'Legislative Chamber', 'Executive Office', 'Executive Department', 'Agency', 'Court', 'Commission', 'Military Branch', 'Other'], { required: true }), Branch: C(['Executive', 'Legislative', 'Judicial', 'Independent'], { required: true }), JurisdictionLevel: C(['International', 'National', 'State', 'County', 'Local'], { required: true }), PlaceName: T(200), WebsiteURL: U, Phone: T(40), Services: L(2000),
  } },
  Laws: { name: 'Name', fields: {
    Name: T(300, { required: true }), LawType: C(['Constitution', 'Article', 'Section', 'Amendment', 'Bill', 'Statute', 'Resolution', 'Executive Order', 'Regulation', 'Treaty', 'Ordinance', 'Ballot Measure'], { required: true }), Citation: T(120), Body: T(200), Status: C(['Introduced', 'In Committee', 'Passed Chamber', 'Enacted', 'In Force', 'Vetoed', 'Failed', 'Repealed', 'Struck Down'], { required: true }), IntroducedDate: P, EnactedDate: P, Summary: L(4000), FullTextURL: U,
  } },
  Rights: { name: 'Name', fields: {
    Name: T(200, { required: true }), Topic: C(["Tenant", "Worker", "Consumer", "Voting", "Disability", "Privacy", "Police", "Health Care", "Education", "Immigration", "Other", "Work", "Housing", "Veterans", "Health", "Speech"], { required: true }), PlaceName: T(120), Summary: L(4000), SourceURL: U,
  } },
  CourtCases: { name: 'Name', fields: {
    Name: T(300, { required: true }), Court: T(200), DocketNumber: T(80), Citation: T(120), Status: C(['Pending', 'Decided', 'Dismissed', 'Settled', 'Appealed'], { required: true }), FiledDate: P, DecidedDate: P, Outcome: L(2000), OpinionURL: U,
  } },
  Elections: { name: 'Name', fields: {
    Name: T(200, { required: true }), ElectionType: C(['General', 'Primary', 'Special', 'Runoff', 'Referendum'], { required: true }), ElectionDate: { ...D, required: true }, JurisdictionLevel: C(['National', 'State', 'County', 'Local'], { required: true }), PlaceName: T(200), RegistrationDeadline: D, MailBallotRequestDeadline: D, EarlyVotingStart: D, EarlyVotingEnd: D, InfoURL: U, ResultsURL: U,
  } },
  Candidates: { name: 'Name', fields: {
    Name: T(200, { required: true }), ElectionID: R('Elections'), Office: T(200), Party: T(120), IsIncumbent: B, Outcome: C(['Pending', 'Won', 'Lost', 'Runoff', 'Withdrew'], { required: true }), WebsiteURL: U, Notes: L(2000),
  } },
  Attractions: { name: 'Name', fields: {
    Name: T(200, { required: true }), AttractionType: C(['Museum', 'Art Museum', 'History Museum', 'Science Center', 'Natural History Museum', 'Children’s Museum', 'Historic Site', 'Zoo or Aquarium', 'Botanical Garden', 'Planetarium', 'Park', 'State Park', 'National Park', 'Beach', 'Trail', 'Theme Park', 'Venue', 'Landmark', 'Other'], { required: true }), PlaceName: T(200), Address: T(300), Cost: C(['Free', 'Pay what you wish', 'Discounts', 'Paid']), FreeDays: T(300), Status: C(['Want to go', 'Been', 'Favorite'], { required: true }), VisitedDate: P, WebsiteURL: U, Phone: T(40), Notes: L(2000),
  } },
  LibraryCards: { name: 'Name', fields: {
    Name: T(200, { required: true }), CardLastFour: T(4, { last4: true }), PlaceName: T(200), ExpiresDate: D, Lends: L(2000), WebsiteURL: U, CatalogURL: U, Notes: L(1000),
  } },
  LibraryLoans: { name: 'Title', fields: {
    Title: T(300, { required: true }), LibraryCardID: R('LibraryCards'), Format: C(["Book", "E-book", "Audiobook", "Movie", "Music", "Magazine", "Museum Pass", "Wi-Fi Hotspot", "Tool", "Other", "Laptop"], { required: true }), Status: C(["On Hold", "Ready for Pickup", "Checked Out", "Returned"], { required: true }), BorrowedDate: D, DueDate: D, ReturnedDate: D, Renewals: W(0, 20), Notes: L(1000),
  } },
  Datasets: { name: 'Name', fields: {
    Name: T(300, { required: true }), PublisherName: T(200), Topic: C(["Money", "Jobs", "Health", "Education", "Housing", "Transportation", "Environment", "Weather and Climate", "Government", "Public Safety", "Population", "Science", "Other"], { required: true }), Format: C(['Spreadsheet', 'CSV', 'JSON', 'API', 'Map', 'Dashboard', 'PDF', 'Other']), UpdateFrequency: C(["Daily", "Weekly", "Monthly", "Quarterly", "Annually", "Every Few Years", "Once"]), License: T(120), DataURL: U, LastCheckedDate: D, Notes: L(2000),
  } },
  Venues: { name: 'Name', fields: {
    Name: T(200, { required: true }), VenueType: C(['Cinema', 'Drive-in', 'Comedy club', 'Theater', 'Concert hall', 'Amphitheater', 'Arena', 'Stadium', 'Club or bar', 'Other'], { required: true }), PlaceName: T(200), Address: T(300), Phone: T(40), WebsiteURL: U, CalendarURL: U, IsFavorite: B, Notes: L(1000),
  } },
  Creators: { name: 'Name', fields: {
    Name: T(200, { required: true }), Role: C(['Actor', 'Director', 'Writer', 'Composer', 'Studio', 'Network', 'Comedian', 'Host', 'Playwright', 'Theater company', 'Musician', 'Other'], { required: true }), KnownFor: T(300), WebsiteURL: U, Notes: L(1000),
  } },
  RadioStations: { name: 'Name', fields: {
    Name: T(200, { required: true }), CallSign: T(12), Band: C(['FM', 'AM', 'HD Radio', 'Online', 'Satellite', 'NOAA Weather Radio', 'Shortwave'], { required: true }), Frequency: T(20), PlaceName: T(200), Genre: T(80), StreamURL: U, WebsiteURL: U, IsFavorite: B, Notes: L(1000),
  } },
  Shows: { name: 'Name', fields: {
    Name: T(300, { required: true }), ShowType: C(['Comedy show', 'Open mic', 'Play', 'Musical', 'Opera', 'Dance', 'Concert', 'Festival', 'Film screening', 'Other'], { required: true }), Performer: T(200), VenueID: R('Venues'), StartsAt: DT, EndsOn: D, Status: C(['Want to go', 'Have tickets', 'Went', 'Skipped'], { required: true }), TicketPrice: M, Seats: T(80), TicketURL: U, Notes: L(1000),
  } },
  Specials: { name: 'Name', fields: {
    Name: T(300, { required: true }), ComedianName: T(200), ReleaseYear: W(1900, 2100), WhereToWatch: T(120), WatchURL: U, Status: C(['Want to watch', 'Watched'], { required: true }), Rating: W(1, 5), Notes: L(1000),
  } },
  LocalRules: { name: 'Name', fields: {
    Name: T(300, { required: true }), Topic: C(["Trash and Recycling", "Water Use", "Burning", "Parking", "Noise", "Pets", "Yard and Trees", "Zoning", "Building", "Storms", "Renting", "Business", "Other", "Yard and fences", "Short-term rentals", "Fishing and hunting", "Drones", "Fireworks", "Snow removal"], { required: true }), Level: C(["HOA", "City", "County", "State", "Landlord", "Other", "Lease"], { required: true }), PlaceName: T(200), Summary: L(2000), Penalty: T(200), SourceURL: U, CheckedDate: D,
  } },
  Permits: { name: 'Name', fields: {
    Name: T(200, { required: true }), PermitType: C(["Building", "Electrical", "Plumbing", "Fence", "Tree Removal", "Pool", "Roof", "Business License", "Home Business", "Parking", "Burn", "Event", "Pet License", "Fishing or hunting", "Other", "Mechanical", "Fishing", "Hunting", "Business", "Professional", "Park pass", "Firearm"], { required: true }), Issuer: T(200), PermitNumber: T(60), Status: C(["Need to Apply", "Applied", "Approved", "Expired", "Denied", "Closed"], { required: true }), AppliedDate: D, IssuedDate: D, ExpiresDate: D, Fee: M, InfoURL: U, Notes: L(1000),
  } },
  LocalServices: { name: 'Name', fields: {
    Name: T(200, { required: true }), ServiceType: C(["Plumber", "Electrician", "Heating and Air", "Handyman", "Mechanic", "Lawn and Garden", "Pest Control", "Cleaner", "Roofer", "Locksmith", "Appliance Repair", "Barber or Salon", "Pet Sitter", "Babysitter", "Tutor", "Mover", "Other", "HVAC", "Lawn and snow", "Tailor", "Computer help"], { required: true }), ContactName: T(120), Phone: T(40), WebsiteURL: U, PlaceName: T(200), LastUsedDate: D, Rating: W(1, 5), LicenseChecked: B, LicenseNumber: T(60), Notes: L(1000),
  } },
  CommunityGroups: { name: 'Name', fields: {
    Name: T(200, { required: true }), GroupType: C(["Neighborhood Association", "Food bank or pantry", "Mutual Aid", "Club", "Volunteer Group", "Support Group", "Community Center", "Library", "Other", "Food Bank", "League", "Neighborhood", "Veterans", "Hobby"], { required: true }), PlaceName: T(200), MeetingSchedule: T(200), Phone: T(40), WebsiteURL: U, IsMember: B, Notes: L(1000),
  } },
  HistoricPlaces: { name: 'Name', fields: {
    Name: T(300, { required: true }), SiteType: C(["Historic Site", "Historic Home", "Historic District", "Landmark", "Monument", "Battlefield", "Cemetery", "Archaeological Site", "Historical Marker", "Other", "Building", "Structure", "Object"], { required: true }), PlaceName: T(200), Period: T(80), NRHPReferenceNumber: T(20), Status: C(["Want to Visit", "Visited"], { required: true }), VisitedDate: P, WebsiteURL: U, Story: L(4000),
  } },
  HistoryNotes: { name: 'Title', fields: {
    Title: T(300, { required: true }), PlaceName: T(200), Period: T(80), Story: L(8000), SourceName: T(200), SourceURL: U,
  } },
  LocalEvents: { name: 'Name', fields: {
    Name: T(300, { required: true }), EventType: C(['Festival', 'Fair', 'Market', 'Parade', 'Concert', 'Sports', 'Community meeting', 'Class', 'Volunteering', 'Holiday', 'Other'], { required: true }), PlaceName: T(200), StartsAt: { ...DT, required: true }, EndsOn: D, Cost: C(['Free', 'Paid']), Price: M, Status: C(['Interested', 'Going', 'Went', 'Skipped'], { required: true }), InfoURL: U, Notes: L(1000),
  } },
  Species: { name: 'CommonName', fields: {
    CommonName: T(200, { required: true }), ScientificName: T(200), Kingdom: C(['Animalia', 'Plantae', 'Fungi', 'Protozoa', 'Chromista', 'Bacteria'], { required: true }), TaxonGroup: T(80), NativeStatus: C(['Native', 'Introduced', 'Invasive']), ConservationStatus: C(["Least Concern", "Near Threatened", "Vulnerable", "Endangered", "Critically Endangered", "Extinct in the Wild"]), Hazard: C(["Venomous", "Stings or Bites", "Poisonous to Eat", "Poisonous to Touch", "Toxic to Pets", "Allergen", "Harmful Bloom"]), ListStatus: C(["Want to See", "Seen"], { required: true }), INaturalistTaxonID: T(20), InfoURL: U, Notes: L(2000),
  } },
  Sightings: { name: 'PlaceName', fields: {
    SpeciesID: R('Species', { required: true }), SeenAt: { ...DT, required: true }, PlaceName: T(200), Count: W(1, 100000), ObservationURL: U, Notes: L(2000),
  } },
  Bookmarks: { name: 'Name', fields: {
    Name: T(200, { required: true }), URL: U, Description: L(1000), IsFavorite: B, IsRead: B, Notes: L(2000),
  } },
  SoftwareProducts: { name: 'Name', fields: {
    Name: T(200, { required: true }), SoftwareType: C(['Operating System', 'Application', 'Browser Extension', 'Driver', 'Firmware', 'Library/Framework', 'Programming Language', 'Database', 'Other'], { required: true }), DeveloperOrganizationID: R('Organizations'), LicenseModel: C(['Open Source', 'Freeware', 'Freemium', 'Subscription', 'Proprietary']), OpenSourceLicense: T(40), WebsiteURL: U, RepositoryURL: U, Description: L(1000),
  } },
  SoftwareLicenses: { name: 'LicenseType', fields: {
    SoftwareProductID: R('SoftwareProducts', { required: true }), LicenseType: C(['Subscription', 'Perpetual', 'Free', 'Trial', 'Volume'], { required: true }), LicenseKeyLastFour: T(4, { last4: true }), Seats: W(1, 100000), PurchaseDate: P, ExpirationDate: P, Cost: M, BillingFrequency: C(['One-time', 'Monthly', 'Annually']), Notes: L(2000),
  } },
  SoftwareVersions: { name: 'VersionNumber', fields: {
    SoftwareProductID: R('SoftwareProducts', { required: true }), VersionNumber: T(60, { required: true }), ReleaseChannel: C(['Stable', 'Beta', 'Preview'], { required: true }), ReleaseDate: P, EndOfSupportDate: P, IsLTS: B, ReleaseNotesURL: U,
  } },
  SoftwareInstallations: { name: 'InstalledDate', fields: {
    HardwareItemID: R('HardwareItems', { required: true }), SoftwareVersionID: R('SoftwareVersions', { required: true }), InstalledDate: P, IsAutoUpdate: B,
  } },
};

// The in-depth design's new tables (db/v2/spec-tables.js, written by scripts/spec-app.mjs). A hand-written entry wins.
for (const [name, spec] of Object.entries(SPEC_TABLES)) TABLES[name] ??= spec;
// The design's tabs on the app's own tables (Belongings for camera gear, Accounts for retirement): the
// fields they write that a hand-written entry lacks, or the whole entry for a table it doesn't list.
for (const [name, spec] of Object.entries(SPEC_APP_TABLES)) {
  const mine = TABLES[name];
  if (!mine) TABLES[name] = spec;
  // A column the design's tab needs is required in that tab's form only: the app's own screens for the
  // table don't write it (Schools has no PersonID; the design's kids' schools do).
  else for (const [col, f] of Object.entries(spec.fields)) mine.fields[col] ??= f.required ? { ...f, required: false } : f;
}
