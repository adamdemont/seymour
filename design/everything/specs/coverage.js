// THE WHOLE-OF-LIFE CHECKLIST (framework pass, Dec 18). Instead of starting from the modules we had,
// the expert teams started from four outside maps of everything people do, spend on, go through and
// need, and checked that each item has a home in Seymour:
//   ATUS  American Time Use Survey activity lexicon (BLS): what people spend their time on
//   CE    Consumer Expenditure Survey (BLS): what households spend money on
//   LIFE  Life events (MyMoney.gov's nine plus USAGov's benefit-finder events and other common ones)
//   ICF   WHO International Classification of Functioning, activities and participation d1 to d9
// modules: where it lives (group.module). note: how, or what is deliberately left out and why.
// tools/check.mjs fails if a module here doesn't exist; the prototype shows this as "Does Seymour
// cover my life?" and the workbook lists it for Adam.
SEY.coverage([
  // ------------------------------------------------------------------ ATUS: time
  { list: 'ATUS', code: '01', area: 'Personal care: sleep, grooming, health self-care', modules: ['health.personalcare', 'health.mental', 'health.medicines'], note: 'Sleep in Mental health; routines as Habits.' },
  { list: 'ATUS', code: '02', area: 'Household activities: housework, cooking, lawn and garden, home upkeep, vehicles, household management', modules: ['family.household', 'food.meals', 'nature.flora', 'home.upkeep', 'home.vehicles', 'core.tasks', 'finances.banking'] },
  { list: 'ATUS', code: '03', area: 'Caring for and helping household members (children and adults)', modules: ['family.parenting', 'family.caregiving', 'family.household', 'family.pets'] },
  { list: 'ATUS', code: '04', area: 'Caring for and helping people outside the household', modules: ['family.caregiving', 'social.friends', 'core.people'] },
  { list: 'ATUS', code: '05', area: 'Work and work-related activities, job search', modules: ['career.work', 'career.jobs', 'career.network', 'career.resume', 'business.clients'] },
  { list: 'ATUS', code: '06', area: 'Education: classes, homework, research', modules: ['education.schools', 'education.learning', 'education.knowledge'] },
  { list: 'ATUS', code: '07', area: 'Consumer purchases: shopping, groceries, comparison shopping', modules: ['finances.shopping', 'food.groceries', 'home.belongings'] },
  { list: 'ATUS', code: '08', area: 'Professional and personal care services: child care, banking, legal, medical, personal care, real estate, vet', modules: ['family.parenting', 'finances.banking', 'legal.matters', 'health.care', 'health.personalcare', 'home.househunting', 'family.pets'] },
  { list: 'ATUS', code: '09', area: 'Household services: repairs, lawn care, vehicle maintenance by others', modules: ['home.upkeep', 'home.vehicles', 'local.locals'] },
  { list: 'ATUS', code: '10', area: 'Government services and civic obligations: benefits, licenses, jury duty, voting', modules: ['government.benefits', 'legal.documents', 'government.elections', 'core.calendar'] },
  { list: 'ATUS', code: '11', area: 'Eating and drinking', modules: ['food.dining', 'food.nutrition', 'food.beverages'] },
  { list: 'ATUS', code: '12', area: 'Socializing, relaxing and leisure: TV, reading, games, arts, hobbies', modules: ['social.friends', 'social.gatherings', 'entertainment.television', 'entertainment.literature', 'entertainment.games', 'hobbies.crafts', 'hobbies.creative', 'entertainment.movies', 'entertainment.podcasts', 'entertainment.radio', 'entertainment.standup', 'personal.journal'] },
  { list: 'ATUS', code: '13', area: 'Sports, exercise and recreation', modules: ['health.fitness', 'entertainment.sports', 'nature.outdoors', 'nature.fauna', 'nature.fungi'] },
  { list: 'ATUS', code: '14', area: 'Religious and spiritual activities', modules: ['personal.faith'], note: 'Off by default; for any tradition or none.' },
  { list: 'ATUS', code: '15', area: 'Volunteer activities', modules: ['finances.giving', 'local.locals'] },
  { list: 'ATUS', code: '16', area: 'Telephone calls, mail and email', modules: ['core.people', 'home.mail', 'core.inbox'] },
  { list: 'ATUS', code: '18', area: 'Traveling (commuting and trips)', modules: ['local.travel', 'local.transit', 'home.vehicles', 'local.weather', 'local.attractions', 'local.history'] },
  // ------------------------------------------------------------------ CE: money
  { list: 'CE', code: 'Food', area: 'Food at home and away from home', modules: ['food.groceries', 'food.dining', 'finances.expenses'] },
  { list: 'CE', code: 'Alcohol', area: 'Alcoholic beverages', modules: ['food.beverages', 'health.recovery'] },
  { list: 'CE', code: 'Housing', area: 'Shelter: rent, mortgage, property tax, repairs', modules: ['home.homes', 'home.upkeep', 'finances.debt', 'finances.taxes'] },
  { list: 'CE', code: 'Utilities', area: 'Utilities, fuels, phone and internet', modules: ['home.utilities', 'technology.apps'] },
  { list: 'CE', code: 'Household', area: 'Household operations, supplies, furnishings and equipment', modules: ['family.household', 'home.belongings', 'home.upkeep', 'technology.devices', 'technology.systems'] },
  { list: 'CE', code: 'Apparel', area: 'Apparel and services', modules: ['home.wardrobe'] },
  { list: 'CE', code: 'Transportation', area: 'Vehicles, gasoline, insurance, maintenance, public transit', modules: ['home.vehicles', 'local.transit', 'finances.insurance'] },
  { list: 'CE', code: 'Healthcare', area: 'Health insurance, medical services, drugs and supplies', modules: ['finances.insurance', 'health.care', 'health.medicines', 'health.dental', 'health.access'] },
  { list: 'CE', code: 'Entertainment', area: 'Fees and admissions, audio and video, pets, toys, hobbies', modules: ['entertainment.theater', 'entertainment.music', 'family.pets', 'hobbies.collections', 'technology.apps'] },
  { list: 'CE', code: 'Personal care', area: 'Personal care products and services', modules: ['health.personalcare'] },
  { list: 'CE', code: 'Reading', area: 'Books, newspapers, magazines', modules: ['entertainment.literature', 'core.inbox'] },
  { list: 'CE', code: 'Education', area: 'Tuition, books and supplies', modules: ['education.schools', 'finances.debt'] },
  { list: 'CE', code: 'Tobacco', area: 'Tobacco and vaping', modules: ['health.recovery'] },
  { list: 'CE', code: 'Contributions', area: 'Cash contributions: charity, religious, gifts to people outside the home', modules: ['finances.giving', 'social.gifts'] },
  { list: 'CE', code: 'Insurance and pensions', area: 'Life insurance, Social Security and retirement contributions', modules: ['finances.insurance', 'finances.retirement'] },
  { list: 'CE', code: 'Income and assets', area: 'Wages, benefits, savings, investments (the other side of the survey)', modules: ['finances.income', 'finances.investments', 'finances.banking'] },
  { list: 'CE', code: 'Miscellaneous', area: 'Legal fees, funeral costs, bank fees, subscriptions', modules: ['legal.matters', 'legal.estate', 'finances.banking', 'technology.apps'] },
  // ------------------------------------------------------------------ LIFE: events
  { list: 'LIFE', code: 'New child', area: 'Pregnancy, birth or adoption', modules: ['family.parenting', 'health.reproductive', 'finances.insurance', 'legal.estate'] },
  { list: 'LIFE', code: 'Higher education', area: 'Going to college or training', modules: ['education.schools', 'finances.debt', 'finances.freestuff'] },
  { list: 'LIFE', code: 'Life partners', area: 'Marriage, partnership, divorce', modules: ['social.dating', 'legal.documents', 'legal.matters', 'finances.banking', 'legal.estate'] },
  { list: 'LIFE', code: 'Home ownership', area: 'Buying, renting or selling a home', modules: ['home.househunting', 'home.homes', 'finances.debt'] },
  { list: 'LIFE', code: 'Unplanned events', area: 'Disaster, accident, illness, identity theft, scam', modules: ['safety.preparedness', 'safety.alerts', 'safety.scams', 'finances.insurance', 'health.care'] },
  { list: 'LIFE', code: 'Employment', area: 'New job, job loss, career change', modules: ['career.jobs', 'career.work', 'government.benefits', 'finances.retirement'] },
  { list: 'LIFE', code: 'Owning a business', area: 'Starting or running a business or side gig', modules: ['business.operations', 'business.clients', 'business.invoices', 'business.inventory'] },
  { list: 'LIFE', code: 'Retirement', area: 'Planning for and entering retirement', modules: ['finances.retirement', 'health.care', 'finances.insurance'] },
  { list: 'LIFE', code: 'Death of a family member', area: 'Loss, estates, survivor benefits', modules: ['legal.estate', 'government.benefits', 'personal.memories', 'family.familytree'] },
  { list: 'LIFE', code: 'Disability', area: 'Becoming disabled or caring for someone who is', modules: ['health.access', 'government.benefits', 'family.caregiving'] },
  { list: 'LIFE', code: 'Moving', area: 'Moving to a new home or state', modules: ['home.moving', 'home.mail', 'legal.documents', 'government.elections', 'local.regulations'] },
  { list: 'LIFE', code: 'Military service', area: 'Joining, serving, leaving the military', modules: ['government.service', 'career.profile'] },
  { list: 'LIFE', code: 'Immigration', area: 'Visas, green cards, citizenship', modules: ['legal.immigration', 'legal.documents'] },
  { list: 'LIFE', code: 'New pet', area: 'Adopting a pet', modules: ['family.pets'] },
  { list: 'LIFE', code: 'Becoming a caregiver', area: 'A parent or partner needs care', modules: ['family.caregiving', 'health.medicines', 'legal.estate'] },
  { list: 'LIFE', code: 'Recovery', area: 'Quitting or cutting back on a substance', modules: ['health.recovery', 'health.mental'] },
  // ------------------------------------------------------------------ ICF: abilities and participation
  { list: 'ICF', code: 'd1', area: 'Learning and applying knowledge', modules: ['education.learning', 'education.knowledge'] },
  { list: 'ICF', code: 'd2', area: 'General tasks and demands: routines, managing stress', modules: ['core.tasks', 'personal.goals', 'personal.habits', 'health.mental'] },
  { list: 'ICF', code: 'd3', area: 'Communication', modules: ['core.people', 'core.inbox', 'health.access'] },
  { list: 'ICF', code: 'd4', area: 'Mobility: moving around, transportation, driving', modules: ['local.transit', 'home.vehicles', 'health.access'] },
  { list: 'ICF', code: 'd5', area: 'Self-care: washing, dressing, eating, looking after health', modules: ['health.personalcare', 'health.medicines', 'food.nutrition'] },
  { list: 'ICF', code: 'd6', area: 'Domestic life: getting a home, goods, household tasks, helping others', modules: ['home.homes', 'family.household', 'finances.shopping', 'family.caregiving'] },
  { list: 'ICF', code: 'd7', area: 'Interpersonal relationships: family, friends, intimate', modules: ['social.friends', 'social.dating', 'family.household', 'core.people'] },
  { list: 'ICF', code: 'd8', area: 'Major life areas: education, work, economic life', modules: ['education.schools', 'career.work', 'finances.banking', 'business.operations'] },
  { list: 'ICF', code: 'd9', area: 'Community, social and civic life: recreation, religion, rights, citizenship', modules: ['local.locals', 'hobbies.creative', 'personal.faith', 'government.laws', 'government.elections', 'government.officials', 'government.institutions', 'government.politics'] },
  // ------------------------------------------------------------------ NEW: areas Adam hadn't raised
  { list: 'NEW', code: 'Home', area: 'Homes, upkeep, utilities, belongings, vehicles, clothes, mail, moving, house hunting', modules: ['home.homes', 'home.upkeep', 'home.utilities', 'home.belongings', 'home.vehicles', 'home.wardrobe', 'home.mail', 'home.moving', 'home.househunting'], note: 'Brings back Home (dropped in Round 3) as the place for the things a household owns and runs.' },
  { list: 'NEW', code: 'Family', area: 'Household, parenting, caregiving, family tree', modules: ['family.household', 'family.parenting', 'family.caregiving', 'family.familytree'] },
  { list: 'NEW', code: 'Legal', area: 'Documents, disputes, contracts, wills and estate, immigration', modules: ['legal.documents', 'legal.matters', 'legal.contracts', 'legal.estate', 'legal.immigration'] },
  { list: 'NEW', code: 'Safety', area: 'Emergency plans, alerts, scams, neighborhood', modules: ['safety.preparedness', 'safety.alerts', 'safety.scams', 'safety.neighborhood'] },
  { list: 'NEW', code: 'Social', area: 'Friends, dating, gatherings, gifts', modules: ['social.friends', 'social.dating', 'social.gatherings', 'social.gifts'] },
  { list: 'NEW', code: 'Business', area: 'Side gigs and small businesses', modules: ['business.clients', 'business.invoices', 'business.inventory', 'business.operations'] },
  { list: 'NEW', code: 'Hobbies', area: 'Crafts, collections, photography, creative work', modules: ['hobbies.crafts', 'hobbies.collections', 'hobbies.photography', 'hobbies.creative'] },
  { list: 'NEW', code: 'Other new modules', area: 'Work, Retirement, Giving, Benefits, Military and veterans, Eyes and ears, Recovery, Reproductive health, Access needs, Getting around, Outdoors, Habits, Memories, Faith, Security and privacy, Digital life', modules: ['career.work', 'finances.retirement', 'finances.giving', 'government.benefits', 'government.service', 'health.vision', 'health.recovery', 'health.reproductive', 'health.access', 'local.transit', 'nature.outdoors', 'personal.habits', 'personal.memories', 'personal.faith', 'technology.security', 'technology.digitallife'] },
]);
