// Demo Mode's hand-picked rows (docs/demo.md), part 2: gifts to medical. See part1.js.

/** @type {Record<string, Record<string, any>[]>} */
export default {
  'gifts.occasions': [
    { _ref: 'Bob\'s Burgers', Name: 'Tina Belcher\'s birthday', OccasionType: 'Birthday', PersonID: 'Tina Belcher', Day: 14, Yearly: 1, RemindDaysBefore: 10 },
    { _ref: 'The Addams Family', Name: 'Gomez and Morticia\'s anniversary', OccasionType: 'Anniversary', PersonID: 'Morticia Addams', Day: 13, Yearly: 1, RemindDaysBefore: 14 },
    { _ref: 'Ernest P. Worrell', Name: 'Ernest P. Worrell\'s graduation', OccasionType: 'Graduation', PersonID: 'Ernest P. Worrell', Day: 3, Yearly: 0, RemindDaysBefore: 7 },
  ],
  'gifts.ideas': [
    { _ref: 'Bob\'s Burgers', Name: 'Friendly Friends horse figurine', ForPersonID: 'Tina Belcher', EstimatedPrice: 18, Priority: 'High', Status: 'Idea', Notes: 'Erotic friend fiction notebook as a backup.' },
    { _ref: 'The Addams Family', Name: 'Antique bed of nails, gently used', ForPersonID: 'Morticia Addams', EstimatedPrice: 140, Priority: 'Medium', Status: 'Purchased' },
    { _ref: 'Ernest P. Worrell', Name: 'Thermos of chili', ForPersonID: 'Ernest P. Worrell', EstimatedPrice: 22, Priority: 'Low', Status: 'Idea', Notes: 'Knowwhutimean, Vern?' },
  ],
  'gifts.given': [
    { _ref: 'Bob\'s Burgers', Direction: 'Given', Description: 'Butts-themed birthday card', PersonID: 'Tina Belcher', Cost: 4.99, StoreName: 'Wonder Wharf gift shop', ThankYouSent: 1 },
    { _ref: 'The Addams Family', Direction: 'Received', Description: 'A potted carnivorous plant named Cleopatra', PersonID: 'Morticia Addams', Cost: 0, ThankYouSent: 0, Notes: 'Feed it hamburger. Raw.' },
  ],
  'goals.goals': [
    { _ref: 'Around the World in 80 Days', Name: 'Read 80 books this year', MeasureType: 'Books', TargetValue: 80, Status: 'Active', Why: 'Phileas Fogg did the world in 80 days. Books should be easier.' },
    { _ref: 'The Running Man', Name: 'Run 300 miles', MeasureType: 'Miles', TargetValue: 300, Status: 'Active', Why: 'Training for a game show I will never go on.' },
    { _ref: 'Julie & Julia', Name: 'Cook every recipe in one cookbook', MeasureType: 'Tasks', TargetValue: 524, Status: 'Paused', Why: 'Inspired by a year of Julia Child. Paused after the aspic.' },
  ],
  'groceries.list': [
    { _ref: 'Popeye', Name: 'Spinach', Quantity: 2, Unit: 'bags', StoreName: 'Kroger', Notes: 'For strength. Canned if they\'re out.' },
    { _ref: 'Teenage Mutant Ninja Turtles', Name: 'Pizza dough', Quantity: 3, Unit: 'balls', StoreName: 'Kroger', Notes: 'Cowabunga Friday.' },
    { _ref: 'Garfield', Name: 'Lasagna noodles', Quantity: 1, Unit: 'box', StoreName: 'Kroger', Notes: 'Hide from the cat. Mondays especially.' },
  ],
  'groceries.pantry': [
    { _ref: 'Soylent Green', Name: 'Green crackers', Quantity: 2, Unit: 'boxes', Location: 'Pantry' },
    { _ref: 'Coraline', Name: 'Button cookies', Quantity: 1, Unit: 'tin', Location: 'Pantry' },
    { _ref: 'Gremlins', Name: 'Leftover chicken', Quantity: 1, Unit: 'container', Location: 'Fridge', LowStockThreshold: 1 },
  ],
  'heritage.places': [
    { _ref: 'The Legend of Sleepy Hollow', Name: 'Old Dutch Burying Ground', SiteType: 'Cemetery', PlaceName: 'Sleepy Hollow, NY', Period: '1685', Status: 'Want to Visit', Story: 'The burying ground from Washington Irving\'s tale. Headless horseman not confirmed.' },
    { _ref: 'Psycho', Name: 'Plainfield, home of the real-life inspiration for Norman Bates', SiteType: 'Historic District', PlaceName: 'Plainfield, WI', Period: '1950s', Status: 'Visited' },
    { _ref: 'Dracula', Name: 'Whitby Abbey ruins', SiteType: 'Archaeological Site', PlaceName: 'Whitby, England', Period: '7th century', Status: 'Want to Visit', Story: 'Bram Stoker set Dracula\'s landing here after a summer in Whitby.' },
  ],
  'heritage.stories': [
    { _ref: 'Mothman', Title: 'The Silver Bridge and the Mothman', PlaceName: 'Point Pleasant, WV', Period: '1966-1967', Year: 1967, Story: 'Sightings of a winged figure in the TNT area, a year before the bridge fell.', SourceName: 'Mothman Museum' },
    { _ref: 'The War of the Worlds', Title: 'The night Martians landed in Grover\'s Mill', PlaceName: 'West Windsor, NJ', Period: '1938', Year: 1938, Story: 'Orson Welles\'s radio play had a few listeners grabbing shotguns.', PeopleNamed: 'Orson Welles' },
  ],
  'hygiene.routines': [
    { _ref: 'American Psycho', Name: 'Morning skin routine', Schedule: 'Morning', Steps: 'Ice pack, deep-pore cleanser, herb-mint facial mask, exfoliating gel scrub, aftershave without alcohol.', Minutes: 25, Notes: 'Way too many steps. Cutting three.' },
    { _ref: 'Mrs. Doubtfire', Name: 'Weekly face mask', Schedule: 'Weekly', Steps: 'Avocado mask, ten minutes, rinse. Don\'t answer the door with it on.', Minutes: 15 },
  ],
  'hygiene.products': [
    { _ref: 'Pirates of the Caribbean', Name: 'Sea-salt mouthwash', ProductType: 'Mouthwash', BrandName: 'Captain\'s Choice', Price: 5.49, StoreName: 'CVS', Notes: 'Better than rum.' },
    { _ref: 'Zoolander', Name: 'Blue Steel styling shampoo', ProductType: 'Shampoo', BrandName: 'Derelicte', Price: 12.99, StoreName: 'Target', Notes: 'Makes you really, really, ridiculously good looking.' },
    { _ref: 'The Princess Bride', Name: 'As-you-wish floss', ProductType: 'Floss', BrandName: 'Florin Dental', Price: 3.99, StoreName: 'CVS' },
  ],
  'hygiene.visits': [
    { _ref: 'Edward Scissorhands', VisitType: 'Haircut', PlaceName: 'Suburban salon on the cul-de-sac', Cost: 25, Tip: 5, RepeatEveryWeeks: 6, Notes: 'The new stylist is very fast with scissors.' },
    { _ref: 'Sweeney Todd', VisitType: 'Barber', PlaceName: 'Fleet Street Barbershop', Cost: 18, Tip: 3, RepeatEveryWeeks: 4, Notes: 'Skip the meat pies downstairs.' },
  ],
  'income.sources': [
    { _ref: 'Cowboy Bebop', Name: 'Bebop bounty work', IncomeType: 'Self-employment', ExpectedAmount: 3200, Frequency: 'Irregular', TaxForm: '1099-NEC', Notes: 'Paid per bounty. Mostly spent on ship repairs and beef with no beef.' },
    { _ref: 'Clerks', Name: 'Quick Stop Groceries', IncomeType: 'Job', ExpectedAmount: 640, Frequency: 'Biweekly', TaxForm: 'W-2', Notes: 'I\'m not even supposed to be here today.' },
  ],
  'income.stubs': [
    { _ref: 'Clerks', IncomeSourceID: 'Quick Stop Groceries', Gross: 760, FederalIncomeTax: 58, StateIncomeTax: 22, SocialSecurityTax: 47.12, MedicareTax: 11.02, Net: 621.86, Hours: 80 },
    { _ref: 'Cowboy Bebop', IncomeSourceID: 'Bebop bounty work', Gross: 3500, FederalIncomeTax: 380, StateIncomeTax: 120, SocialSecurityTax: 217, MedicareTax: 50.75, Net: 2732.25 },
  ],
  'institutions.bodies': [
    { _ref: 'Men in Black', OrganizationID: 'Bureau of Alien Affairs', BodyType: 'Agency', Branch: 'Executive', JurisdictionLevel: 'National', PlaceName: 'New York, NY', Services: 'Visitor registration, memory adjustments (by appointment).' },
    { _ref: 'The X-Files', OrganizationID: 'FBI Records Office', BodyType: 'Agency', Branch: 'Executive', JurisdictionLevel: 'National', PlaceName: 'Washington, DC', Services: 'Records requests. Basement files by request only.' },
  ],
  'insurance.policies': [
    { _ref: 'Twister', PolicyType: 'Homeowners', ProviderOrganizationID: 'Wakita Mutual', Name: 'Home policy', Status: 'Active', Premium: 112, PremiumFrequency: 'Monthly', Deductible: 2500, Notes: 'Wind and hail rider added. Cows not covered.' },
    { _ref: 'Mad Max', PolicyType: 'Auto', ProviderOrganizationID: 'Wasteland Auto Insurance', Name: 'Car policy', Status: 'Active', Premium: 98, PremiumFrequency: 'Monthly', Deductible: 1000, Notes: 'Doesn\'t cover supercharger damage.' },
    { _ref: 'Groundhog Day', PolicyType: 'Life', ProviderOrganizationID: 'Punxsutawney Life', Name: 'Term life', Status: 'Active', Premium: 31, PremiumFrequency: 'Monthly', CoverageAmount: 250000 },
  ],
  'investments.holdings': [
    { _ref: 'Trading Places', AccountID: 'Brokerage', InvestmentType: 'Stock', Symbol: 'OJ', Name: 'Frozen concentrated orange juice futures (practice)', Quantity: 10, CurrentPrice: 4.12, Notes: 'Looking good, Billy Ray. Feeling good, Louis.' },
    { _ref: 'Brewster\'s Millions', AccountID: 'Brokerage', InvestmentType: 'ETF', Symbol: 'VTI', Name: 'Total stock market fund', Quantity: 40, CurrentPrice: 312.4, Notes: 'Not spending $30 million in 30 days. Investing it.' },
  ],
  'investments.assets': [
    { _ref: 'The Great Gatsby', Name: 'West Egg cottage', AssetType: 'Real Estate', Value: 285000, PurchasePrice: 210000, Notes: 'Green light across the bay sold separately.' },
    { _ref: 'The Maltese Falcon', Name: 'Black bird statuette', AssetType: 'Collectible', Value: 120, PurchasePrice: 40, Notes: 'The stuff that dreams are made of. Appraiser says lead.' },
  ],
  'investments.balances': [
    { _ref: 'DuckTales', AccountID: 'Brokerage', Balance: 18250, Source: 'Statement', Notes: 'Not quite a money bin. Not yet.' },
    { _ref: 'DuckTales', AccountID: 'Brokerage', Balance: 17680, Source: 'Statement' },
  ],
  'investments.goals': [
    { _ref: 'Around the World in 80 Days', Name: 'Trip around the world', TargetAmount: 6000, StartingAmount: 840, Status: 'Active', Notes: 'Phileas Fogg did it in 80 days. Budgeting for 14.' },
    { _ref: 'The Three Little Pigs', Name: 'New roof (brick house)', TargetAmount: 14000, StartingAmount: 3500, Status: 'Active', Notes: 'Huff-and-puff proof this time.' },
  ],
  'jobs.applications': [
    { _ref: 'Severance', JobTitle: 'Macrodata Refinement Specialist', OrganizationID: 'Lumon Industries', Status: 'Interviewing', Priority: 'High', Location: 'Kier, PE', WorkArrangement: 'On-site', EmploymentType: 'Full-time', SalaryMin: 62000, SalaryMax: 70000, SalaryPeriod: 'Annual', Notes: 'Great work-life balance. Literally.' },
    { _ref: 'Willy Wonka', JobTitle: 'Candy taster', OrganizationID: 'Wonka Industries', Status: 'Applied', Priority: 'Medium', WorkArrangement: 'On-site', EmploymentType: 'Part-time', SalaryMin: 18, SalaryMax: 22, SalaryPeriod: 'Hourly' },
    { _ref: 'The Lego Movie', JobTitle: 'Master Builder', OrganizationID: 'Octan', Status: 'Saved', Priority: 'Low', WorkArrangement: 'Hybrid', EmploymentType: 'Contract', Notes: 'Everything is awesome, says the listing.' },
  ],
  'jobs.interviews': [
    { _ref: 'Severance', JobApplicationID: 'Macrodata Refinement Specialist', InterviewType: 'Panel', Status: 'Scheduled', DurationMinutes: 60, Notes: 'Bring nothing. Remember nothing.' },
    { _ref: 'Willy Wonka', JobApplicationID: 'Candy taster', InterviewType: 'On-site', Status: 'Completed', DurationMinutes: 45, SelfRating: 4, Notes: 'Did not touch the chocolate river.' },
  ],
  'jobs.questions': [
    { _ref: 'Blade Runner', Question: 'You\'re in a desert, you see a tortoise lying on its back. Why aren\'t you helping?', AskedBy: 'Interviewer', QuestionType: 'Behavioral', PreparedAnswer: 'I\'d help. Then ask why there\'s a tortoise in the desert.' },
    { _ref: 'Office Space', Question: 'What would you say you do here?', AskedBy: 'Interviewer', QuestionType: 'General', PreparedAnswer: 'I take the needs from the customers to the engineers, and I have people skills.' },
    { _ref: 'Severance', Question: 'What does the team do all day?', AskedBy: 'Me', QuestionType: 'Company-specific', PreparedAnswer: 'Ask what the numbers mean. Watch their face.' },
  ],
  'jobs.organizations': [
    { _ref: 'Severance', Name: 'Lumon Industries', OrganizationType: 'Company', EmployeeCountRange: '5001-10000', YearFounded: 1865 },
    { _ref: 'Alien', Name: 'Weyland-Yutani', OrganizationType: 'Company', EmployeeCountRange: '5001-10000', YearFounded: 2099 },
    { _ref: 'The Lego Movie', Name: 'Octan', OrganizationType: 'Company', EmployeeCountRange: '1001-5000' },
  ],
  'knowledge.museums': [
    { _ref: 'Ghost Adventures', Name: 'Zak Bagans\' The Haunted Museum', AttractionType: 'Museum', PlaceName: 'Las Vegas, NV', Cost: 'Paid', Status: 'Want to go' },
    { _ref: 'Ray Bradbury', Name: 'International Spy Museum', AttractionType: 'History Museum', PlaceName: 'Washington, DC', Cost: 'Paid', Status: 'Been', Notes: 'Tried to blend in. Failed.' },
    { _ref: 'Ripley\'s Believe It or Not!', Name: 'Ripley\'s Believe It or Not! Odditorium', AttractionType: 'Museum', PlaceName: 'St. Augustine, FL', Cost: 'Paid', Status: 'Favorite' },
  ],
  'knowledge.cards': [
    { _ref: 'Matilda', Name: 'Main library card', PlaceName: 'Columbus Metropolitan Library', Lends: 'Books, museum passes, telescopes', Notes: 'Matilda read every book in the children\'s room by age four. Working on it.' },
    { _ref: 'The Music Man', Name: 'River City Library card', PlaceName: 'River City, IA', Lends: 'Books, sheet music' },
  ],
  'knowledge.loans': [
    { _ref: 'Seinfeld', Title: 'Tropic of Cancer', Format: 'Book', Status: 'Returned', Renewals: 0, Notes: 'Returned 20 years late. Bookman was not pleased.' },
    { _ref: 'The NeverEnding Story', Title: 'The Neverending Story', Format: 'Book', Status: 'Checked Out', Renewals: 2, Notes: 'Borrowed from a bookshop. Technically.' },
    { _ref: 'Coraline', Title: 'Coraline (audiobook)', Format: 'Audiobook', Status: 'On Hold' },
  ],
  'knowledge.datasets': [
    { _ref: 'The X-Files', Name: 'UFO sighting reports', PublisherName: 'National UFO Reporting Center', Topic: 'Environment', Format: 'CSV', UpdateFrequency: 'Monthly', Notes: 'The truth is out there. In a CSV.' },
    { _ref: 'Moneyball', Name: 'Baseball statistics, every season', PublisherName: 'Lahman Baseball Database', Topic: 'Money', Format: 'CSV', UpdateFrequency: 'Annually' },
  ],
  'laws.bills': [
    { _ref: 'Mr. Smith Goes to Washington', Name: 'National Boys\' Camp Act', LawType: 'Bill', Body: 'U.S. Senate', Status: 'In Committee', Summary: 'A camp for boys on Willet Creek. Filibustered, at length.' },
    { _ref: 'Schoolhouse Rock!', Name: 'I\'m Just a Bill', LawType: 'Bill', Body: 'U.S. House', Status: 'Introduced', Summary: 'Sitting here on Capitol Hill. Waiting.' },
  ],
  'laws.policies': [
    { _ref: 'Robocop', Name: 'Prime directives for patrol units', LawType: 'Resolution', Body: 'Detroit City Council', Status: 'In Force', Summary: 'Serve the public trust. Protect the innocent. Uphold the law.' },
    { _ref: 'Isaac Asimov\'s Robot series', Name: 'Three Laws of Robotics', LawType: 'Statute', Body: 'U.S. Robots and Mechanical Men', Status: 'Enacted', Summary: 'A robot may not injure a human being, or through inaction, allow one to come to harm.' },
  ],
  'laws.rights': [
    { _ref: 'Miracle on 34th Street', Name: 'Small claims for a broken store promise', Topic: 'Consumer', PlaceName: 'Ohio', Summary: 'Claims up to $6,000 in Ohio small claims court, no lawyer needed.' },
    { _ref: 'Norma Rae', Name: 'Right to organize at work', Topic: 'Worker', PlaceName: 'United States', Summary: 'Federal law protects talking with coworkers about pay and organizing.' },
  ],
  'laws.cases': [
    { _ref: 'My Cousin Vinny', Name: 'Alabama v. Gambini and Rothenstein', Court: 'Beechum County Circuit Court', Status: 'Dismissed', Outcome: 'Dismissed after testimony on positraction and tire marks.' },
    { _ref: 'Liar Liar', Name: 'Cole v. Cole', Court: 'Los Angeles Superior Court', Status: 'Settled', Outcome: 'Settled after the attorney could not tell a lie for 24 hours.' },
  ],
  'liabilities.debts': [
    { _ref: 'Monopoly', Name: 'Boardwalk mortgage', AccountType: 'Mortgage', LastFour: '4000', InterestRate: 6.25, OrganizationID: 'Community Chest Bank', Notes: 'Do not pass Go. Pay this first.' },
    { _ref: 'The Sopranos', Name: 'Bada Bing card', AccountType: 'Credit Card', LastFour: '1999', InterestRate: 24.99, CreditLimit: 3000, OrganizationID: 'Satriale\'s Credit' },
  ],
  'liabilities.terms': [
    { _ref: 'Monopoly', AccountID: 'Boardwalk mortgage', LoanType: 'Mortgage', StatementBalance: 184200, MinimumPayment: 1340, PaymentDueDay: 1, OriginalAmount: 200000, TermMonths: 360, Servicer: 'Community Chest Bank' },
    { _ref: 'The Sopranos', AccountID: 'Bada Bing card', LoanType: 'Credit Card', StatementBalance: 612.4, MinimumPayment: 35, PaymentDueDay: 22, Servicer: 'Satriale\'s Credit' },
  ],
  'locals.services': [
    { _ref: 'Super Mario Bros.', Name: 'Mario Brothers Plumbing', ServiceType: 'Plumber', ContactName: 'Mario', Rating: 5, LicenseChecked: 1, Notes: 'Fast. Goes down every pipe.' },
    { _ref: 'Bob the Builder', Name: 'Can We Fix It Handyman', ServiceType: 'Handyman', ContactName: 'Bob', Rating: 4, LicenseChecked: 1, Notes: 'Yes, we can.' },
    { _ref: 'The Big Lebowski', Name: 'Abide Carpet Cleaning', ServiceType: 'Cleaner', ContactName: 'Walter', Rating: 3, Notes: 'The rug really tied the room together.' },
  ],
  'locals.groups': [
    { _ref: 'Stranger Things', Name: 'Hawkins A/V Club', GroupType: 'Club', MeetingSchedule: 'Thursdays, 3:30 PM', IsMember: 1, Notes: 'Bring your own walkie-talkie.' },
    { _ref: 'The Goonies', Name: 'Goon Docks Neighborhood Association', GroupType: 'Neighborhood Association', MeetingSchedule: 'First Monday, 7 PM', IsMember: 0, Notes: 'Fighting the country club expansion.' },
  ],
  'meals.log': [
    { _ref: 'SpongeBob SquarePants', Name: 'Krabby Patty', MealType: 'Lunch', Servings: 1, Calories: 780, Notes: 'Secret formula. Still secret.' },
    { _ref: 'Spirited Away', Name: 'Bean-paste buns', MealType: 'Snack', Servings: 2, Calories: 360, Notes: 'Did not turn into a pig. Good.' },
    { _ref: 'Elf', Name: 'Spaghetti with maple syrup', MealType: 'Breakfast', Servings: 1, Calories: 640, Notes: 'Never again. The four main food groups are a lie.' },
  ],
  'medical.medicines': [
    { _ref: 'Alice in Wonderland', MedicationID: 'Loratadine', Dosage: '10 mg', Frequency: 'Daily', Status: 'Active', Instructions: 'One a day. Does not make you grow or shrink.' },
    { _ref: 'The Incredible Shrinking Man', MedicationID: 'Vitamin D3', Dosage: '1,000 IU', Frequency: 'Daily', Status: 'Active' },
  ],
  'medical.conditions': [
    { _ref: 'Monk', Name: 'Germ worry', ConditionType: 'Mental Health', Severity: 'Mild', Status: 'Managed', Notes: 'Wipes in every bag. It\'s a jungle out there.' },
    { _ref: 'Spider-Man', Name: 'Spider bite (lab)', ConditionType: 'Injury', Severity: 'Mild', Status: 'Resolved', Reaction: 'Sudden urge to climb walls', Notes: 'Doctor said it was nothing. Then I stuck to the ceiling.' },
    { _ref: 'Buffy the Vampire Slayer', Name: 'Garlic allergy', ConditionType: 'Allergy', Severity: 'Moderate', Status: 'Active', Reaction: 'Hives', Notes: 'Very suspicious, says my roommate.' },
  ],
  'medical.appointments': [
    { _ref: 'Grey\'s Anatomy', AppointmentType: 'Checkup', Status: 'Scheduled', DoctorID: 'Dr. Miranda Bailey', Reason: 'Annual physical', DurationMinutes: 30 },
    { _ref: 'Scrubs', AppointmentType: 'Specialist', Status: 'Completed', DoctorID: 'Dr. Perry Cox', Reason: 'Knee follow-up', DurationMinutes: 20, Notes: 'He called me "Newbie." Twice.' },
  ],
  'medical.doctors': [
    { _ref: 'Grey\'s Anatomy', PersonID: 'Dr. Miranda Bailey', Specialty: 'Primary Care', Phone: '(614) 555-0110', AcceptingNewPatients: 1 },
    { _ref: 'Scrubs', PersonID: 'Dr. Perry Cox', Specialty: 'Cardiologist', Phone: '(614) 555-0125', AcceptingNewPatients: 0, Note: 'Rants a lot. Excellent doctor.' },
    { _ref: 'Doc McStuffins', PersonID: 'Dr. Dottie McStuffins', Specialty: 'Pediatrics', Phone: '(614) 555-0136', AcceptingNewPatients: 1, Note: 'Kids love her. Stuffed animals too.' },
  ],
  'medical.places': [
    { _ref: 'Grey\'s Anatomy', EstablishmentID: 'Seattle Grace Hospital', FacilityType: 'Hospital', Phone: '(614) 555-0150', HasEmergencyServices: 1 },
    { _ref: 'ER', EstablishmentID: 'County General Urgent Care', FacilityType: 'Urgent Care', Phone: '(614) 555-0161', AcceptsWalkIns: 1 },
  ],
  'medical.measurements': [
    { _ref: 'The Incredible Hulk', MeasurementType: 'Heart Rate', Name: 'Resting heart rate', Value: 62, Unit: 'bpm', Notes: 'Stayed calm. You wouldn\'t like me when I\'m angry.' },
    { _ref: 'The Incredible Hulk', MeasurementType: 'Weight', Value: 172.4, Unit: 'lb' },
    { _ref: 'The Incredible Hulk', MeasurementType: 'Blood Pressure Systolic', Value: 118, Diastolic: 76, Unit: 'mmHg' },
  ],
};
