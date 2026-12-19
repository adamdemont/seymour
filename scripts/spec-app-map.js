// Where each module of the in-depth design (design/everything/specs, Adam's expert-team run,
// December 18-19) lives in the app. A module listed here is one the app had already, built by
// hand on its own section: scripts/spec-app.mjs leaves it alone and the module's own expert pass
// moves it to the design's tabs. Every other module of the design is built by the generator onto
// the shared records screen (app/spec/SpecScreen.jsx), each on its own section.

/** design module ("group.module") -> the app's section that is that module today */
export const MAPPED = {
  'core.inbox': 'feeds', 'core.calendar': 'events', 'core.tasks': 'tasks', 'core.people': 'contacts', 'core.places': 'places',
  'core.notes': 'notebook', 'core.lists': 'lists',
  'career.resume': 'resume', 'career.network': 'network', 'career.jobs': 'jobs',
  'education.schools': 'schools', 'education.learning': 'courses', 'education.knowledge': 'knowledge',
  'entertainment.games': 'games', 'entertainment.literature': 'books', 'entertainment.movies': 'movies', 'entertainment.music': 'music',
  'entertainment.podcasts': 'podcasts', 'entertainment.radio': 'radio', 'entertainment.sports': 'sports', 'entertainment.standup': 'standup',
  'entertainment.television': 'television', 'entertainment.theater': 'theater',
  'family.pets': 'pets',
  'finances.banking': 'budget', 'finances.expenses': 'bills', 'finances.shopping': 'products', 'finances.income': 'income', 'finances.debt': 'liabilities',
  'finances.insurance': 'insurance', 'finances.investments': 'investments', 'finances.taxes': 'taxes', 'finances.freestuff': 'freestuff',
  'food.dining': 'restaurants', 'food.groceries': 'groceries', 'food.nutrition': 'nutrition', 'food.meals': 'meals', 'food.beverages': 'beverages',
  'government.officials': 'civic', 'government.institutions': 'institutions', 'government.elections': 'elections', 'government.laws': 'laws',
  'health.care': 'medical', 'health.dental': 'dental', 'health.fitness': 'fitness', 'health.mental': 'mental', 'health.personalcare': 'hygiene',
  'hobbies.collections': 'collections',
  'home.vehicles': 'vehicles',
  'legal.documents': 'documents',
  'local.travel': 'trips', 'local.weather': 'weather', 'local.locals': 'locals', 'local.regulations': 'regulations', 'local.history': 'heritage', 'local.attractions': 'attractions',
  'nature.fauna': 'fauna', 'nature.flora': 'flora', 'nature.fungi': 'fungi',
  'personal.goals': 'goals', 'personal.journal': 'journal',
  'social.gifts': 'gifts',
  'technology.devices': 'devices', 'technology.systems': 'systems', 'technology.apps': 'apps',
};

/**
 * Standard lists a design column can pick from instead of pointing at a table: the column keeps
 * the list's code as text (OH, US, en, USD) and its form shows a dropdown of the whole list
 * (core/lists, app/spec/lists.js). Adam, December 19: "a user should be able to select a 2-digit
 * state code from a dropdown".
 */
export const LIST_REFS = {
  States: 'states', Countries: 'countries', Languages: 'languages', Currencies: 'currencies', JobTitles: 'jobTitles', Occupations: 'occupations',
  Topics: 'topics', Industries: 'industries', Subjects: 'subjects', Genres: 'genres', Airports: 'airports', Units: 'units', Localities: 'places', Addresses: 'places',
  Diets: 'diets', Nutrients: 'nutrients', GamingPlatforms: 'gamingPlatforms', Sports: 'sports',
};

/**
 * What one row of each new tab is called, and what its rows are called together: the Add button
 * says "Add a benefit", the empty tab "No benefits yet". [one, many]; tabs not listed use their
 * first column's words.
 */
export const ITEM = {
  'access.needs': ['need', 'needs'], 'access.equipment': ['piece of equipment', 'equipment'], 'access.requests': ['request', 'requests'],
  'alerts.now': ['alert', 'alerts'], 'alerts.settings': ['alert setting', 'alert settings'],
  'belongings.items': ['item', 'items'], 'belongings.warranties': ['warranty', 'warranties'], 'belongings.returns': ['return', 'returns'],
  'benefits.cases': ['benefit', 'benefits'], 'benefits.papers': ['paper', 'papers'], 'benefits.screener': ['program to check', 'programs to check'],
  'caregiving.recipients': ['person you care for', 'people you care for'], 'caregiving.log': ['care note', 'care notes'], 'caregiving.schedule': ['care shift', 'care shifts'],
  'clients.clients': ['client', 'clients'], 'clients.time': ['time entry', 'time entries'], 'clients.rates': ['rate', 'rates'],
  'contracts.contracts': ['contract', 'contracts'], 'contracts.obligations': ['promise', 'promises'],
  'crafts.projects': ['project', 'projects'], 'crafts.stash': ['supply', 'supplies'],
  'creative.works': ['work', 'works'], 'creative.practice': ['practice session', 'practice sessions'], 'creative.submissions': ['submission or gig', 'submissions or gigs'],
  'dating.dates': ['date', 'dates'], 'dating.ideas': ['date idea', 'date ideas'],
  'digitallife.exports': ['data download', 'data downloads'], 'digitallife.social': ['social account', 'social accounts'], 'digitallife.screen': ['screen time week', 'screen time weeks'],
  'estate.documents': ['document', 'documents'], 'estate.beneficiaries': ['beneficiary', 'beneficiaries'], 'estate.digital': ['account', 'accounts'],
  'familytree.family': ['relative', 'relatives'], 'familytree.sources': ['record', 'records'], 'familytree.trees': ['tree', 'trees'], 'familytree.dna': ['DNA match', 'DNA matches'],
  'files.vault': ['file', 'files'],
  'friends.circles': ['friend', 'friends'], 'friends.plans': ['plan', 'plans'],
  'gatherings.events': ['gathering', 'gatherings'], 'gatherings.guests': ['guest', 'guests'], 'gatherings.timeline': ['task', 'tasks'],
  'giving.donations': ['donation', 'donations'], 'giving.charities': ['charity', 'charities'], 'giving.volunteering': ['volunteer shift', 'volunteer shifts'],
  'habits.habits': ['habit', 'habits'], 'habits.checkins': ['check-in', 'check-ins'], 'habits.challenges': ['challenge', 'challenges'],
  'homes.lease': ['lease or HOA', 'leases or HOAs'], 'homes.homes': ['home', 'homes'], 'homes.rooms': ['room', 'rooms'], 'homes.smart': ['smart device', 'smart devices'], 'homes.facts': ['property fact', 'property facts'],
  'household.members': ['member', 'members'], 'household.chores': ['chore', 'chores'], 'household.allowance': ['allowance', 'allowances'],
  'househunting.searches': ['search', 'searches'], 'househunting.listings': ['listing', 'listings'], 'househunting.compare': ['place to compare', 'places to compare'],
  'immigration.cases': ['case', 'cases'], 'immigration.status': ['status or document', 'statuses or documents'],
  'inventory.items': ['product', 'products'], 'inventory.sales': ['sale', 'sales'],
  'invoices.invoices': ['invoice', 'invoices'], 'invoices.estimates': ['estimate', 'estimates'], 'invoices.payments': ['payment', 'payments'], 'invoices.expenses': ['expense', 'expenses'],
  'mail.packages': ['package', 'packages'], 'mail.letters': ['letter', 'letters'], 'mail.optouts': ['opt-out', 'opt-outs'],
  'matters.matters': ['matter', 'matters'], 'matters.deadlines': ['deadline or hearing', 'deadlines or hearings'], 'matters.filings': ['paper', 'papers'],
  'medicines.medicines': ['medicine', 'medicines'], 'medicines.doses': ['dose', 'doses'], 'medicines.conditions': ['condition or allergy', 'conditions or allergies'], 'medicines.vaccines': ['vaccine', 'vaccines'], 'medicines.pharmacies': ['pharmacy', 'pharmacies'],
  'memories.photos': ['photo', 'photos'], 'memories.albums': ['album', 'albums'], 'memories.stories': ['story', 'stories'],
  'moving.notify': ['place to tell', 'places to tell'], 'moving.boxes': ['box', 'boxes'], 'moving.movers': ['mover', 'movers'],
  'neighborhood.trends': ['place', 'places'], 'neighborhood.checklist': ['step', 'steps'],
  'operations.registrations': ['registration', 'registrations'], 'operations.insurance': ['policy', 'policies'], 'operations.dates': ['date', 'dates'],
  'organizations.all': ['organization', 'organizations'], 'organizations.contacts': ['way to reach', 'ways to reach'],
  'outdoors.outings': ['outing', 'outings'], 'outdoors.plans': ['trip plan', 'trip plans'], 'outdoors.gear': ['piece of gear', 'gear'],
  'parenting.pregnancy': ['pregnancy', 'pregnancies'], 'parenting.kids': ['child', 'children'], 'parenting.checkups': ['checkup or vaccine', 'checkups or vaccines'], 'parenting.milestones': ['milestone', 'milestones'],
  'parenting.childcare': ['child care arrangement', 'child care arrangements'], 'parenting.activities': ['school or activity', 'schools or activities'],
  'photography.gear': ['piece of gear', 'gear'], 'photography.shoots': ['shoot', 'shoots'], 'photography.spots': ['spot', 'spots'],
  'politics.debates': ['debate', 'debates'], 'politics.ideologies': ['ideology', 'ideologies'], 'politics.parties': ['party', 'parties'], 'politics.policies': ['issue', 'issues'], 'politics.rights': ['right', 'rights'],
  'preparedness.plan': ['plan', 'plans'], 'preparedness.kits': ['kit item', 'kit items'], 'preparedness.alarms': ['alarm or safety item', 'alarms or safety gear'], 'preparedness.prepare': ['step', 'steps'],
  'profile.contact': ['contact detail', 'contact details'], 'profile.titles': ['title', 'titles'], 'profile.experience': ['job', 'jobs'], 'profile.skills': ['skill', 'skills'],
  'profile.languages': ['language', 'languages'], 'profile.licenses': ['license', 'licenses'], 'profile.certifications': ['certification', 'certifications'],
  'recovery.days': ['day', 'days'], 'recovery.cravings': ['craving', 'cravings'], 'recovery.meetings': ['meeting or group', 'meetings or groups'],
  'reproductive.cycle': ['cycle day', 'cycle days'], 'reproductive.contraception': ['method', 'methods'], 'reproductive.screenings': ['screening', 'screenings'],
  'retirement.retirement': ['retirement account', 'retirement accounts'], 'retirement.ssa': ['Social Security estimate', 'Social Security estimates'], 'retirement.pensions': ['pension', 'pensions'], 'retirement.readiness': ['measure', 'measures'],
  'scams.check': ['message to check', 'messages checked'], 'scams.recovery': ['step', 'steps'], 'scams.news': ['scam alert', 'scam alerts'],
  'security.accounts': ['account', 'accounts'], 'security.security': ['security issue', 'security issues'], 'security.brokers': ['data broker', 'data brokers'],
  'service.record': ['service record', 'service records'], 'service.claims': ['VA claim', 'VA claims'], 'service.facilities': ['VA facility', 'VA facilities'],
  'things.all': ['thing', 'things'],
  'transit.passes': ['pass', 'passes'], 'transit.routes': ['route', 'routes'], 'transit.commute': ['commute', 'commutes'],
  'upkeep.upkeep': ['upkeep task', 'upkeep tasks'], 'upkeep.log': ['job done', 'jobs done'], 'upkeep.appliances': ['appliance', 'appliances'], 'upkeep.projects': ['project', 'projects'],
  'utilities.water': ['water system', 'water systems'], 'utilities.internet': ['internet plan', 'internet plans'], 'utilities.utilities': ['utility', 'utilities'], 'utilities.readings': ['meter reading', 'meter readings'], 'utilities.energy': ['energy saving', 'energy savings'],
  'vision.exams': ['exam', 'exams'], 'vision.rx': ['prescription', 'prescriptions'], 'vision.aids': ['pair of glasses or hearing aid', 'glasses or hearing aids'],
  'wardrobe.closet': ['piece of clothing', 'clothes'], 'wardrobe.outfits': ['outfit', 'outfits'], 'wardrobe.sizes': ['size', 'sizes'],
  'work.job': ['job', 'jobs'], 'work.benefits': ['benefit', 'benefits'], 'work.timeoff': ['time off', 'time off'], 'work.reviews': ['review or raise', 'reviews or raises'], 'work.wins': ['win', 'wins'], 'work.oneonones': ['one-on-one', 'one-on-ones'],
};

/**
 * Design modules held out of the app until their own pass: what the app already keeps for them
 * lives in another module today (Medicines' medicines, doses and conditions are in Care), so the
 * few tabs the generator could make alone would be a worse copy.
 */
export const HELD = new Set(/** @type {string[]} */ ([]));

/**
 * Commons first (CLAUDE.md): the design's new tables take commons' names. Two tables are named
 * otherwise in commons 1.27.0, and these columns are spelled otherwise there (design name, after
 * RENAMED in spec-app.mjs, to commons' name). Everything else already matches. A place column's
 * words column is listed by its design name too (FromPlaceName is commons' FromName).
 * design/everything/commons/shapes.json is commons' definition of each (scripts/commons-shapes.mjs).
 */
export const COMMONS_TABLE = { EstateItems: 'EstateDocuments', Submissions: 'CreativeSubmissions' };
export const COMMONS_NAMES = {
  Attachments: { DocType: 'DocumentType', DocDate: 'DocumentDate', OriginalWhere: 'OriginalLocation', KeepUntil: 'KeepUntilDate' },
  Clients: { TaxIdLast4: 'TaxIDLastFour' },
  BusinessRegistrations: { Kind: 'RegistrationType', NumberLastFour: 'RegistrationNumberLastFour', URL: 'InfoURL' },
  PersonOccupations: { Role: 'OccupationRole' },
  PersonLanguages: { Tested: 'TestedWith' },
  WorkBenefits: { Kind: 'BenefitType', EmployeeCost: 'EmployeeCostPerYear', EmployerValue: 'EmployerValuePerYear' },
  WorkTimeOff: { Kind: 'TimeOffType', BalanceAfter: 'BalanceAfterHours' },
  WorkReviews: { RaisePct: 'RaisePercent' },
  Pregnancies: { BirthPlace: 'BirthPlaceName' },
  ChildCareProviders: { Hours: 'Schedule', PickupPeople: 'ApprovedPickup' },
  CareLogs: { Kind: 'EntryType' },
  CalendarEvents: { CoveredBy: 'CoveredByPersonID' },
  Events: { Participants: 'ParticipantNames', Host: 'HostName' },
  BenefitCases: { CaseLastFour: 'CaseNumberLastFour' },
  MilitaryService: { DD214Where: 'DD214Location' },
  VAClaims: { Kind: 'ClaimType', Rating: 'RatingPercent' },
  VisionPrescriptions: { Kind: 'PrescriptionType', PupillaryDistance: 'PupillaryDistanceMm' },
  MoodLog: { TriggerText: 'Trigger' },
  AccessNeeds: { WherePlace: 'AppliesTo' },
  SupplyStash: { Kind: 'SupplyType' },
  Leases: { MoveInPhotos: 'MoveInPhotosURL' },
  ServiceSubscriptions: { SpeedPaid: 'SpeedPaidMbps', SpeedMeasured: 'SpeedMeasuredMbps' },
  OptOuts: { Kind: 'OptOutType' },
  MatterDeadlines: { Kind: 'DeadlineType', Place: 'Location' },
  EstateDocuments: { Name: 'DocumentType' },
  Beneficiaries: { Kind: 'BeneficiaryType', Percent: 'SharePercent' },
  TransitPasses: { Kind: 'PassType' },
  SavedRoutes: { FromPlace: 'FromPlaceKey', FromPlaceName: 'FromName', ToPlace: 'ToPlaceKey', ToPlaceName: 'ToName', Mode: 'Modes' },
  Outings: { Kind: 'OutingType', WithPeople: 'Companions' },
  EmergencyPlans: { MeetOutside: 'MeetOutsideArea', OutOfAreaContactID: 'OutOfAreaContactPersonID', LastPracticed: 'LastPracticedDate' },
  ScamChecks: { Received: 'ReceivedAt', Signs: 'WarningSigns' },
  Dates: { Place: 'PlaceName' },
  GatheringGuests: { Accommodations: 'AccessNeeds' },
  DataExports: { HowURL: 'HowToURL' },
  ScreenTime: { WeekOf: 'WeekStartDate', Target: 'TargetHours' },
  DNATests: { Name: 'Company' },
  // The app's own tables (commons 1.27.0's names for the design's columns; Tasks is Seymour's own shape).
  People: { FirstName: 'Name', WillingToRelocate: 'IsWillingToRelocate', EarliestStart: 'EarliestStartDate' },
  PersonOrganizations: { Series: 'FederalSeries', Grade: 'FederalGrade' },
  PersonSkills: { LastUsed: 'LastUsedYear' },
  PersonCertifications: { Jurisdiction: 'JurisdictionPlaceKey' },
  Accounts: { PlanType: 'RetirementPlanType', MyContributionPct: 'ContributionPercent', VestedOn: 'VestedDate', MonthlyEstimate: 'MonthlyBenefitEstimate', BeneficiariesChecked: 'BeneficiariesCheckedDate' },
  Appointments: { RxCopyReceived: 'IsRxCopyReceived' },
  Belongings: { Season: 'Seasons', MadeOn: 'ManufacturedDate', SerialLastFour: 'SerialNumber' },
  Contacts: { Circle: 'Circles' },
  OnlineAccounts: { Wish: 'LegacyWish', PrivacyChecked: 'PrivacyCheckedDate' },
  Interests: { Explainer: 'ExplainerURL', CostEstimates: 'CostEstimateURL' },
  Rights: { WhereToComplain: 'WhereToComplainURL' },
  MedicalConditions: { ServiceConnected: 'IsServiceConnected' },
  PantryItems: { ForHazard: 'ForHazards' },
  Homes: { Landlord: 'LandlordPersonID' },
  LocalServices: { UsdotNumber: 'USDOTNumber' },
  ListItems: { Cost: 'PriceLevel' },
  Tasks: { Name: 'Title', DueDate: 'DueAt' },
};

/** Commons columns kept in the table (for imports and other apps) but not shown in a form: bookkeeping a person doesn't type. */
export const COMMONS_HIDDEN = /^(EntityType|EntityID|EntityKey|Checksum|SizeBytes|MimeType|ExternalID|WikidataID|SortOrder|Width|Height|VideoCodec|AudioCodec|Resolution|CameraMake|CameraModel|Latitude|Longitude|AddedAt|RecurrenceRule)$/;

/**
 * The design's tabs that keep their rows in a table the app has already, and which of its rows each
 * shows (scripts/spec-app.mjs). where: 'tab' keeps the tab's own rows (a RowTab column, added where
 * the table has none: the tasks of a scam recovery are Tasks, shown in Tasks too); an object keeps the
 * rows with those values and starts new rows with them (retirement accounts are Accounts of type
 * Retirement); none shows every row (Organizations). options: the choices a column without a check
 * offers (Tasks' statuses). A tab left out here waits for its module's pass (design/everything/app-gaps.json).
 */
export const APP_TABS = {
  'core.organizations.all': {},
  'business.invoices.expenses': { where: 'tab' },
  'business.operations.insurance': { where: 'tab' },
  'career.profile.experience': {},
  'career.profile.skills': {},
  'career.profile.licenses': { where: 'tab' },
  'career.profile.certifications': { where: 'tab' },
  'career.work.wins': { where: 'tab' },
  'career.work.oneonones': { where: 'tab' },
  'family.parenting.checkups': { where: 'tab', sets: { AppointmentType: 'Checkup' } },
  'family.parenting.activities': { where: 'tab' },
  'finances.retirement.retirement': { where: { AccountType: 'Retirement' } },
  'finances.retirement.ssa': { where: { IncomeType: 'Benefits' } },
  'finances.retirement.pensions': { where: { IncomeType: 'Pension' } },
  'finances.giving.charities': { where: { OrganizationType: 'Nonprofit' } },
  'government.politics.policies': { where: 'tab' },
  'government.politics.rights': {},
  'government.benefits.papers': { where: 'tab', options: { Status: ['Open', 'Doing', 'Waiting', 'Done'] } },
  'health.vision.exams': { where: 'tab' },
  'health.vision.aids': { where: 'tab' },
  'health.recovery.meetings': { where: { GroupType: 'Support Group' } },
  'health.reproductive.contraception': { where: 'tab' },
  'health.reproductive.screenings': { where: 'tab' },
  'health.access.equipment': { where: 'tab' },
  'health.access.requests': { where: 'tab', options: { Status: ['Open', 'Doing', 'Waiting', 'Done'] } },
  'hobbies.photography.gear': { where: 'tab' },
  'hobbies.creative.works': { where: 'tab' },
  'home.homes.homes': {},
  'home.upkeep.upkeep': {},
  'home.upkeep.log': {},
  'home.upkeep.appliances': {},
  'home.belongings.items': {},
  'home.wardrobe.closet': { where: { Category: 'Clothing' } },
  'home.moving.movers': { where: 'tab', sets: { ServiceType: 'Mover' } },
  'legal.estate.digital': {},
  'nature.outdoors.plans': { where: 'tab' },
  'nature.outdoors.gear': { where: 'tab' },
  'safety.preparedness.kits': { where: 'tab' },
  'safety.preparedness.alarms': { where: 'tab' },
  'safety.preparedness.prepare': { where: 'tab' },
  'safety.scams.recovery': { where: 'tab', options: { Status: ['Open', 'Doing', 'Waiting', 'Done'] } },
  'safety.neighborhood.checklist': { where: 'tab', options: { Status: ['Open', 'Done'] } },
  'social.friends.circles': { sets: { Relationship: 'Friend' } },
  'social.gatherings.timeline': { where: 'tab', options: { Status: ['Open', 'Doing', 'Waiting', 'Done'] } },
  'technology.security.accounts': {},
  'technology.digitallife.social': { where: 'tab' },
  // Your own card (People row of this tab), your current jobs (no end date yet), the children and the people you care for.
  'career.profile.contact': { where: 'tab' },
  'career.work.job': { where: 'x.EndDate IS NULL' },
  'family.parenting.kids': { where: 'tab' },
  'family.caregiving.recipients': { where: 'tab' },
  // Medicines are one list, shown in Medical too.
  'health.medicines.medicines': {},
  'health.medicines.doses': {},
  'health.medicines.conditions': {},
  'health.medicines.vaccines': {},
  'hobbies.photography.spots': { where: 'tab' },
  'safety.alerts.settings': {},
  'social.dating.ideas': { where: 'tab' },
};
