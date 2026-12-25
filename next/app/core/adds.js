// The record to add first, for tools whose own words don't name the list. Checked by tests/new-words.test.mjs.
const CHILD = ['FamilyMembers', { FamilyRole: 'Child', IsChild: 1 }];
const LISTS = {
  E03: { promise: 'PublicStatements' }, E05: { school: CHILD }, E06: { earnings: 'SocialSecurityEarnings' }, F06: { 'loved-one': 'LovedOneSupport' }, H01: { 'ask-ai': 'Contracts', compare: 'Contracts', 'change-mind': 'Contracts' }, J01: { label: 'SpecimenDetails' }, K07: { connected: 'People' },
  A01: { 'stub-check': 'PayStubs', 'time-off': 'TimeOffTypes', enroll: 'InsurancePolicies', credits: 'PersonCertifications', who: 'OfficeContacts' },
  A02: { cite: 'CreativeWorks', renew: 'PersonCertifications' }, A03: { 'clients-due': 'Contacts', reference: 'WorkReferences', mentor: 'Mentorships', profiles: 'SocialAccounts', members: 'PersonOrganizations' },
  B01: { 'service-gap': 'SupportPlanServices', 'ask-recommendation': 'RecommendationRequests', 'compare-colleges': 'CollegeOutcomes', 'aid-letter': 'AidOffers', 'four-years': 'AidOffers', 'loan-view': 'Accounts' },
  B02: { listen: 'FlashcardDecks', practice: 'PracticeSessions', 'ce-credits': 'PersonCertifications', 'reading-sheet': 'PersonWorks', 'reading-comfort': 'LearnerProfiles' },
  C01: { quick: ['Works', { WorkType: 'Tabletop game' }], 'log-game': ['Works', { WorkType: 'Tabletop game' }], prices: 'PersonWorks' }, C02: { 'practice-look': 'PracticeSessions', 'send-check': 'CreativeWorks', counter: 'CraftProjects' },
  C03: { sit: 'PersonWorks', series: ['Works', { WorkType: 'Book series' }], club: ['PeopleGroups', { GroupType: 'Book club' }], sheet: 'PersonWorks', finish: 'PersonWorks', listen: 'PersonWorks' }, C04: { tickets: 'Establishments', member: 'Establishments', festival: 'Events', log: 'PersonWorks' },
  C05: { playlist: 'Playlists', play: 'Playlists', cost: 'Events', album: ['Works', { WorkType: 'Album' }], playlist: 'Playlists', care: 'InstrumentDetails' }, C06: { resume: 'PodcastSeriesDetails', 'how-it-plays': 'PodcastSeriesDetails' },
  C08: { venue: 'Establishments', 'my-teams': 'SportsTeams', season: 'SportsTeams', 'kid-team': 'ActivitySignups', lineup: 'SportsTeams', 'pitch-rest': 'SportsTeams' }, C09: { dates: 'FollowedCreators', 'night-out': 'Events' },
  C10: { episodes: 'PersonWorks', before: 'PersonWorks', finish: 'PersonWorks', recap: 'PersonWorks', antenna: 'TVLineups', shield: 'PersonWorks' }, C11: { ran: 'ProductionCalls', 'before-go': 'Events', rehearse: 'ProductionCalls', cues: 'TheaterProductions', props: 'TheaterProductions' },
  D01: { import: 'Accounts' }, D02: { style: 'Budgets', meeting: 'Budgets', 'what-if': 'Budgets' }, D03: { 'card-use': 'PaymentCards', 'right-card': 'PaymentCards' }, D05: { values: 'Donations' }, D06: { card: 'InsurancePolicies' },
  D07: { 'work-stock': 'StockGrants' }, F04: { 'spot-check': 'BodySpots', 'show-the-barber': 'StyleReferences', 'replace-soon': 'CareProducts', 'fresh-linens': 'Chores', 'open-or-finish': 'CareProducts' }, F05: { 'before-the-reset': 'PlanYearLimits' }, F07: { 'night-feeds': CHILD, 'child-sleep': CHILD, trend: 'SleepLog' },
  F03: { challenge: 'Challenges', 'next-weights': 'FitnessPrograms', 'best-window': 'Workouts', 'missed-a-day': 'Workouts', guided: 'Workouts' },
  G01: { wear: 'Appliances', internet: 'ServiceSubscriptions', manual: 'Belongings' }, G02: { 'far-apart': 'FamilyMembers', breaks: 'FamilyMembers', planner: 'BreakPlans' }, G03: { inventory: 'Belongings', name: 'Belongings', value: 'Belongings', recall: 'Belongings', heirs: 'Belongings' },
  G05: { food: 'PetFoods' }, G06: { first: 'Vehicles', recalls: 'Vehicles', compare: 'Vehicles' },
  I03: { welcome: 'People', sales: 'LocalNotices' }, I04: { 'then-now': 'PhotoPairs', listen: 'OralHistories', interview: 'OralHistories', 'type-it': 'Transcriptions', graves: 'GraveRecords' },
  J04: { tree: 'TreeDetails', bed: 'GardenBeds' }, J05: { bread: 'BreadBakes', starter: ['FermentationBatches', { FermentType: 'Sourdough starter' }], grow: 'MushroomGrows' }, K05: { again: 'Lists', rank: 'Lists', tally: 'Habits' }, K06: { ids: 'PersonDocuments' },
  L01: { 'call-me': 'People', first: 'HardwareItems', backups: 'HardwareItems', protection: 'HardwareItems', dark: 'NetworkDevices' }, L02: { 'tech-bill': 'ServiceSubscriptions', 'get-data': 'OnlineAccounts', permissions: 'SoftwareInstallations' }, L03: { credit: 'ServiceSubscriptions', moving: 'ServiceSubscriptions', mobile: 'PhoneLines', 'router-care': 'NetworkDevices' },
  L04: { urgent: 'HardwareItems', brokers: 'OptOuts', hacked: 'OnlineAccounts', border: 'HardwareItems' },
};
/** [table, first values] or undefined. */
export const addsFor = (code, key) => { const x = LISTS[code]?.[key]; return x && (Array.isArray(x) ? x : [x, {}]); };
export const ADDS = LISTS;
/** Answers that would sound like good news, or offer to save nothing, while these lists are empty: [lists, what to say, the list to add to (else the first)]. */
const NEED = {
  A01: { 'left-behind': ['WorkBenefits', 'Add a work benefit to check it'], owed: ['WorkExpenses', 'No work expenses yet'] }, A03: { thanks: ['Favors', 'No favors to thank anyone for yet'], reach: ['Contacts', 'Add a contact to keep in touch with'] }, B02: { 'what-helped': ['StudySessions', 'Log a few study sessions first'] },
  C03: { papers: ['ServiceSubscriptions', 'No subscriptions yet'], back: ['BelongingLoans', 'No books lent or borrowed yet'] }, C05: { friday: ['FollowedCreators', 'Follow an artist to see what is new'] }, C06: { trim: ['PodcastSeriesDetails', 'No podcasts yet'] }, C10: { together: ['PersonWorks', 'No shows yet'] },
  D01: { transfers: ['Transactions', 'No transactions yet'], 'adds-up': ['Transactions', 'No transactions yet'] }, D02: { increases: ['RecurringTransactions ServiceSubscriptions', 'No bills yet'], 'pay-dates': ['RecurringTransactions ExpectedPayments', 'No bills yet'], 'year-end': ['Transactions', 'No transactions yet'] }, D03: { moves: ['Accounts', 'Add a card or loan to see what counts'] },
  D05: { receipts: ['Donations', 'No donations yet'], deduction: ['Donations', 'No donations yet'], honor: ['Donations', 'No donations yet'] },
  D06: { change: ['InsurancePolicies', 'No insurance policies yet'], covered: ['InsurancePolicies', 'No insurance policies yet'], gaps: ['InsurancePolicies', 'No insurance policies yet'], grid: ['InsurancePolicies', 'No insurance policies yet'] }, D07: { 'watch-list': ['Securities', 'Nothing on your watch list yet'] },
  D08: { claims: ['GiftIdeas PlannedPurchases', 'No gift ideas yet'], share: ['PlannedPurchases', 'Your wish list is empty'] }, D09: { packet: ['TaxDocuments IncomeSources Donations', 'Add a tax form or your income first'], credits: ['TaxDocuments IncomeSources TaxDependents', 'Add your income to see your credits', 'IncomeSources'] },
  E06: { folder: ['BenefitCases', 'No benefits yet'] }, F02: { goals: ['NutritionTargets', 'No food goals yet'] }, F05: { 'doctor-report': ['SymptomLog HealthMeasurements PersonMedications MedicalConditions Allergies', 'Nothing to report yet', 'PersonMedications'] }, G01: { book: ['Appliances Rooms MaintenanceLogs HomeProjects', 'Add a room or an appliance to start the book'] },
  G02: { list: ['ListItems', 'The list is empty'] }, I01: { passes: ['TransitPasses', 'No passes or tags yet'] }, J01: { dive: ['Dives', 'No dives yet'] }, J04: { away: ['Plantings PlantCareSchedules', 'No plants yet'], money: ['Harvests Plantings', 'No harvests yet'] },
  K01: { fix: ['Feeds', 'No feeds yet'] }, K03: { load: ['Tasks', 'No tasks yet'], nudge: ['Tasks', 'No tasks yet'] }, K05: { smart: ['GiftIdeas PlannedPurchases PersonWorks Tasks', 'Add something to a list first', 'Tasks'], left: ['ListItems', 'The list is empty'] },
  K06: { things: ['Belongings', 'No belongings yet'], drawers: ['PaperDrawers', 'No paper drawers yet'], pile: ['Attachments', 'No files yet'], proof: ['PersonDocuments PersonCertifications', 'No documents yet'] }, K07: { check: ['Contacts', 'No contacts yet'], week: ['Contacts', 'No contacts yet'] },
  L01: { parts: ['HardwareItems', 'No devices yet'], cables: ['CablesAndSpares', 'No cables yet'] }, L04: { urgent: ['HardwareItems SoftwareInstallations', 'Add your devices first'], access: ['AccessGrants RemoteAccess', 'Nobody has access on file yet'] },
};
/** { headline, add } while everything this answer would rest on is missing, else null. */
export function needs(store, code, key) {
  const x = NEED[code]?.[key]; if (!x) return null; const l = x[0].split(' '); if (l.some((n) => store.all(n).some((r) => !r.IsBuiltIn))) return null; const n = x[2] ?? l[0]; const t = store.tables.get(n); return { headline: x[1], add: t.meta.partOf || n === 'Attachments' ? null : [n, {}] };
}
export const NEEDED = NEED;
