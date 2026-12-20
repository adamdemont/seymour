// Demo Mode's hand-picked rows (docs/demo.md), part 1: apps to games. Each row is a small joke or
// in-joke that fits its tab, and names where it's from in `_ref` (scripts/demo.test.js keeps any
// one franchise to a few tabs). Columns not given here are filled plainly by app/demo/build.js.

/** @type {Record<string, Record<string, any>[]>} */
export default {
  'apps.apps': [
    { _ref: 'Tron', Name: 'Master Control Program', SoftwareType: 'Operating System', DeveloperOrganizationID: 'ENCOM', LicenseModel: 'Proprietary', Description: 'Keeps asking for more access. Do not give it more access.' },
    { _ref: 'Portal', Name: 'GLaDOS Test Scheduler', SoftwareType: 'Application', DeveloperOrganizationID: 'Aperture Science', LicenseModel: 'Freemium', Description: 'Free trial ends with cake. Read the fine print.' },
    { _ref: 'Ghost in the Shell', Name: 'Puppet Master', SoftwareType: 'Library/Framework', DeveloperOrganizationID: 'Section 9 Labs', LicenseModel: 'Open Source', OpenSourceLicense: 'MIT', Description: 'Wrote itself. Maintainer unknown.' },
  ],
  'apps.licenses': [
    { _ref: 'Tron', SoftwareProductID: 'Master Control Program', LicenseType: 'Subscription', LicenseKeyLastFour: '1982', Seats: 1, Cost: 19.82, BillingFrequency: 'Monthly', Notes: 'End of line on the renewal date.' },
    { _ref: 'Portal', SoftwareProductID: 'GLaDOS Test Scheduler', LicenseType: 'Trial', Seats: 2, Cost: 0, BillingFrequency: 'One-time', Notes: 'Two seats: one for me, one for the companion cube.' },
    { _ref: 'Ghost in the Shell', SoftwareProductID: 'Puppet Master', LicenseType: 'Free', Seats: 9, Cost: 0, BillingFrequency: 'One-time' },
  ],
  'attractions.places': [
    { _ref: 'Night at the Museum', Name: 'American Museum of Natural History', AttractionType: 'Natural History Museum', PlaceName: 'New York, NY', Cost: 'Pay what you wish', Status: 'Want to go', Notes: 'Go late. Say hi to Rexy and Teddy Roosevelt on horseback.' },
    { _ref: 'Ghostbusters', Name: 'New York Public Library, Main Branch', AttractionType: 'Historic Site', PlaceName: 'New York, NY', Cost: 'Free', Status: 'Been', Notes: 'The basement reading room was quiet. Suspiciously quiet. No stacked books.' },
    { _ref: 'Jurassic Park', Name: 'Dinosaur National Monument', AttractionType: 'Natural History Museum', PlaceName: 'Jensen, UT', Cost: 'Paid', Status: 'Favorite', Notes: 'Real bones in the rock wall. Nothing mosquito-related in the gift shop, sadly.' },
  ],
  'attractions.events': [
    { _ref: 'Back to the Future', Name: 'Enchantment Under the Sea Dance', EventType: 'Concert', PlaceName: 'Hill Valley High School gym', Cost: 'Paid', Price: 12, Status: 'Going', Notes: 'Bring a guitar pick, just in case the band needs a fill-in.' },
    { _ref: 'Gilmore Girls', Name: 'Stars Hollow Festival of Living Art', EventType: 'Festival', PlaceName: 'Stars Hollow town square', Cost: 'Free', Status: 'Interested' },
    { _ref: 'Parks and Recreation', Name: 'Harvest Festival', EventType: 'Fair', PlaceName: 'Pawnee, IN', Cost: 'Paid', Price: 8, Status: 'Went', Notes: 'Saw Li\'l Sebastian. Cried a little.' },
  ],
  'beverages.recipes': [
    { _ref: 'The Princess Bride', Name: 'Iocane-free iced tea', MealType: 'Beverage', Ingredients: '4 black tea bags\n4 cups water\n1/4 cup honey\n1 lemon, sliced', Instructions: 'Steep 5 minutes, stir in honey, chill, pour over ice. Both glasses are safe.', PrepMinutes: 10, Servings: 4, Description: 'Never go in against a Sicilian when death is on the line.' },
    { _ref: 'Harry Potter', Name: 'Butterbeer (alcohol-free)', MealType: 'Beverage', Ingredients: '1 cup cream soda\n2 tbsp butterscotch syrup\nWhipped cream', Instructions: 'Stir syrup into chilled cream soda, top with whipped cream.', PrepMinutes: 5, Servings: 1 },
    { _ref: 'Fallout', Name: 'Nuka-Cola copycat', MealType: 'Beverage', Ingredients: '1 cup cola\n1 tbsp cherry syrup\nSqueeze of lime', Instructions: 'Stir together over ice. Skip the radiation.', PrepMinutes: 2, Servings: 1 },
  ],
  'books.reading': [
    { _ref: 'Dune', Title: 'Dune', Author: 'Frank Herbert', Year: 1965, Status: 'In Progress', Pages: 412, ProgressValue: 188, Review: 'Fear is the mind-killer. So is the appendix on ecology.' },
    { _ref: 'The Hitchhiker\'s Guide', Title: 'The Hitchhiker\'s Guide to the Galaxy', Author: 'Douglas Adams', Year: 1979, Status: 'In Progress', Pages: 224, ProgressValue: 42 },
    { _ref: 'Discworld', Title: 'Guards! Guards!', Author: 'Terry Pratchett', Year: 1989, Status: 'In Progress', Pages: 416, ProgressValue: 120 },
  ],
  'books.toread': [
    { _ref: 'The Haunting of Hill House', Title: 'The Haunting of Hill House', Author: 'Shirley Jackson', Year: 1959, Status: 'Want To', Pages: 246 },
    { _ref: 'Ender\'s Game', Title: 'Ender\'s Game', Author: 'Orson Scott Card', Year: 1985, Status: 'Want To', Pages: 324 },
    { _ref: 'The Left Hand of Darkness', Title: 'The Left Hand of Darkness', Author: 'Ursula K. Le Guin', Year: 1969, Status: 'Want To', Pages: 304 },
  ],
  'books.finished': [
    { _ref: 'Frankenstein', Title: 'Frankenstein', Author: 'Mary Shelley', Year: 1818, Status: 'Completed', Pages: 280, Stars: '5', Review: 'The monster had a point.' },
    { _ref: 'Neuromancer', Title: 'Neuromancer', Author: 'William Gibson', Year: 1984, Status: 'Completed', Pages: 271, Stars: '4', Review: 'The sky really was the color of television, tuned to a dead channel.' },
    { _ref: 'The Martian', Title: 'The Martian', Author: 'Andy Weir', Year: 2011, Status: 'Completed', Pages: 369, Stars: '5', Review: 'Science the heck out of it.' },
  ],
  'budget.spending': [
    { _ref: 'Breaking Bad', TransactionDate: null, Direction: 'Out', Amount: 6.49, PayeeName: 'Los Pollos Hermanos', Notes: 'Just the chicken. Nothing else.' },
    { _ref: 'Twin Peaks', TransactionDate: null, Direction: 'Out', Amount: 9.75, PayeeName: 'Double R Diner', Notes: 'Damn fine coffee, and cherry pie.' },
    { _ref: 'Pulp Fiction', TransactionDate: null, Direction: 'Out', Amount: 5.0, PayeeName: 'Jack Rabbit Slim\'s', Notes: 'A five-dollar shake. Worth it, apparently.' },
  ],
  'budget.income': [
    { _ref: 'The Office', Direction: 'In', Amount: 1850, PayeeName: 'Dunder Mifflin Paper Company', Notes: 'Paycheck. Paper sales were up in Scranton.' },
    { _ref: 'Cowboy Bebop', Direction: 'In', Amount: 2500, PayeeName: 'ISSP bounty office', Notes: 'Bounty paid at last. Rent and beef with bell peppers covered.' },
  ],
  'budget.categories': [
    { _ref: 'Sesame Street', Name: 'Cookies', PlannedAmount: 25, Kind: 'Wants', Notes: 'C is for cookie. That\'s good enough for me.' },
    { _ref: 'Star Trek', Name: 'Replicator repairs', PlannedAmount: 75, Kind: 'Needs', Notes: 'Tea. Earl Grey. Hot.' },
    { _ref: 'Monsters, Inc.', Name: 'Scream canisters', PlannedAmount: 40, Kind: 'Needs', RollsOver: 1 },
  ],
  'budget.accounts': [
    { _ref: 'DuckTales', Name: 'Money bin savings', AccountType: 'Savings', OrganizationID: 'Duckburg Savings and Loan', LastFour: '1947', OpeningBalance: 1200 },
    { _ref: 'Mr. Robot', Name: 'E Corp checking', AccountType: 'Checking', OrganizationID: 'E Corp Bank', LastFour: '0909', OpeningBalance: 850 },
    { _ref: 'Blade Runner', Name: 'Tyrell Visa', AccountType: 'Credit Card', OrganizationID: 'Tyrell Credit Union', LastFour: '2019', CreditLimit: 5000, InterestRate: 21.9 },
  ],
  'collections.items': [
    { _ref: 'Indiana Jones', Name: 'Golden idol replica', Category: 'Movie props', Year: 1981, Condition: 'Very Good', Quantity: 1, Status: 'Keeping', StorageLocation: 'Office shelf, away from bags of sand', EstimatedValue: 150 },
    { _ref: 'Ghostbusters', Name: 'Stay Puft Marshmallow Man plush', Category: 'Toys', Year: 1984, Condition: 'Like New', Quantity: 1, Status: 'Keeping' },
    { _ref: 'Magic: The Gathering', Name: 'Black Lotus (proxy)', Category: 'Trading cards', Year: 1993, Condition: 'Good', Quantity: 1, Status: 'Keeping', Notes: 'Just a proxy. The real one would pay off the house.' },
  ],
  'collections.wanted': [
    { _ref: 'Willy Wonka', Name: 'Golden ticket', Category: 'Movie props', Year: 1971, Condition: 'New', Notes: 'Unwrapping every bar until it turns up.' },
    { _ref: 'Batman', Name: 'Batman #1 (1940)', Category: 'Comics', Year: 1940, Condition: 'Good', Notes: 'One day. One very lucky day.' },
  ],
  'collections.collections': [
    { _ref: 'Toy Story', Name: 'Pizza Planet claw-machine aliens', CollectionType: 'Toys', StartedYear: 1995, StorageLocation: 'Bookcase, second shelf', Goal: 'Collect all three. The claw is our master.' },
    { _ref: 'Pokémon', Name: 'First-edition Pokémon cards', CollectionType: 'Trading Cards', StartedYear: 1999, StorageLocation: 'Binder in the closet', Goal: 'Gotta catch \'em all.' },
    { _ref: 'Archie Comics', Name: 'Riverdale comics run', CollectionType: 'Comics', StartedYear: 1988, Goal: 'Every issue with Pop Tate\'s Chock\'lit Shoppe on the cover.' },
  ],
  'collections.gone': [
    { _ref: 'Gremlins', Name: 'Mogwai plush', Category: 'Toys', Year: 1984, Condition: 'Good', Quantity: 1, Status: 'Sold', Notes: 'Sold before midnight. Buyer was told the three rules.' },
    { _ref: 'Jumanji', Name: 'Jumanji board game', Category: 'Board games', Year: 1995, Condition: 'Fair', Quantity: 1, Status: 'Gifted', Notes: 'Gifted it to a stranger. Kept hearing drums.' },
  ],
  'courses.courses': [
    { _ref: 'X-Men', CourseName: 'Controlling your powers (intro)', Provider: 'Xavier\'s School for Gifted Youngsters', Status: 'In Progress', ProgressPercent: 40, NextStep: 'Practice in the Danger Room, level 1 only' },
    { _ref: 'Community', CourseName: 'Spanish 101', Provider: 'Greendale Community College', Status: 'Completed', ProgressPercent: 100 },
    { _ref: 'Kung Fu Panda', CourseName: 'Kung fu fundamentals', Provider: 'Jade Palace Academy', Status: 'Planned', ProgressPercent: 0, NextStep: 'Learn the dumpling technique first' },
  ],
  'courses.exams': [
    { _ref: 'The Matrix', ExamName: 'Jiu-jitsu (downloaded)', ExamCode: 'NEO-1', Provider: 'Zion Training Program', Status: 'Passed', Score: 100, MaxScore: 100, PassingScore: 70 },
    { _ref: 'Top Gun', ExamName: 'Advanced fighter tactics', ExamCode: 'TOPGUN', Provider: 'Navy Fighter Weapons School', Status: 'Scheduled' },
  ],
  'courses.textbooks': [
    { _ref: 'X-Men', Title: 'Cerebro: A User\'s Guide', Author: 'Charles Xavier', Requirement: 'Required', HaveStatus: 'Have', Price: 24.99, Notes: 'Helmet sold separately.' },
    { _ref: 'Evil Dead', Title: 'Necronomicon (annotated)', Author: 'Abdul Alhazred', Requirement: 'Optional', HaveStatus: 'Returned', Notes: 'Returned unread. Do not read it aloud. Do not.' },
  ],
  'credit.scores': [
    { _ref: 'Ferris Bueller', Score: 812, Model: 'FICO 8', Bureau: 'Experian', Source: 'Bank app', Notes: 'Life moves pretty fast. Checked it anyway.' },
    { _ref: 'Ferris Bueller', Score: 798, Model: 'VantageScore 4', Bureau: 'TransUnion', Source: 'Credit card site' },
  ],
  'credit.reports': [
    { _ref: 'plain', Bureau: 'Equifax', Source: 'AnnualCreditReport.com', IssuesFound: 'One store card I never opened. Disputing it.', Accounts: 6, HardInquiries: 1 },
    { _ref: 'plain', Bureau: 'TransUnion', Source: 'AnnualCreditReport.com', IssuesFound: 'None', Accounts: 6, HardInquiries: 0 },
  ],
  'credit.freezes': [
    { _ref: 'Sneakers', Bureau: 'Equifax', Status: 'Frozen', Method: 'Online', Notes: 'Too many secrets out there. Frozen.' },
    { _ref: 'Sneakers', Bureau: 'Experian', Status: 'Frozen', Method: 'Online' },
    { _ref: 'Sneakers', Bureau: 'TransUnion', Status: 'Thawed', Method: 'Phone', Notes: 'Thawed for the car loan. Refreeze after.' },
  ],
  'credit.disputes': [
    { _ref: 'Brazil', Item: 'Account opened under "Buttle", not "Tuttle"', Bureau: 'Experian', Outcome: 'Waiting', Creditor: 'Department of Information Retrieval', Method: 'Mail (certified)', Notes: 'A typo. One letter. Big trouble.' },
    { _ref: 'Catch Me If You Can', Item: 'Pan Am charge card I never had', Bureau: 'Equifax', Outcome: 'Removed', Creditor: 'Pan Am', Method: 'Online' },
  ],
  'dental.doctors': [
    { _ref: 'Little Shop of Horrors', PersonID: 'Dr. Orin Scrivello', Specialty: 'Dentist', Phone: '(614) 555-0143', AcceptingNewPatients: 0, Note: 'Find a new dentist. This one sings while he works.' },
    { _ref: 'Finding Nemo', PersonID: 'Dr. Philip Sherman', Specialty: 'Dentist', Phone: '(614) 555-0172', AcceptingNewPatients: 1, Note: 'Waiting room has a great fish tank.' },
    { _ref: 'Rudolph the Red-Nosed Reindeer', PersonID: 'Hermey the Elf, DDS', Specialty: 'Orthodontist', Phone: '(614) 555-0188', AcceptingNewPatients: 1 },
  ],
  'dental.appointments': [
    { _ref: 'Finding Nemo', AppointmentType: 'Dental Cleaning', Status: 'Scheduled', DoctorID: 'Dr. Philip Sherman', Reason: 'Six-month cleaning', DurationMinutes: 45 },
    { _ref: 'Rudolph the Red-Nosed Reindeer', AppointmentType: 'Specialist', Status: 'Completed', DoctorID: 'Hermey the Elf, DDS', Reason: 'Retainer check', DurationMinutes: 20 },
  ],
  'dental.treatments': [
    { _ref: 'Austin Powers', Procedure: 'Cleaning', Status: 'Done', Cost: 120, InsurancePays: 120, Notes: 'Hygienist said "yeah, baby" about the progress. Weird.' },
    { _ref: 'Jaws', Procedure: 'Crown', Tooth: '14', Status: 'Planned', Cost: 1200, InsurancePays: 600, Notes: 'Gonna need a bigger crown.' },
  ],
  'devices.devices': [
    { _ref: 'WarGames', Maker: 'IMSAI', Model: '8080', Name: 'David\'s IMSAI', Status: 'In Storage', Notes: 'Shall we play a game? No. No we shall not.' },
    { _ref: 'Knight Rider', Maker: 'Knight Industries', Model: 'Two Thousand', Name: 'KITT dash unit', Status: 'In Use', Notes: 'Talks back. Mostly helpful.' },
    { _ref: 'Star Wars', Maker: 'Industrial Automaton', Model: 'R2 series', Name: 'R2-D2', Status: 'In Repair', Notes: 'Projecting a message for someone named Obi-Wan.' },
  ],
  'devices.accounts': [
    { _ref: 'Jurassic Park', OrganizationID: 'InGen', Username: 'dnedry', MFAEnabled: 0, Status: 'Closed', Notes: 'Ah ah ah, you didn\'t say the magic word.' },
    { _ref: 'Hackers', OrganizationID: 'Ellingson Mineral', Username: 'zerocool', MFAEnabled: 1, MFAMethod: 'Security Key', Status: 'Active', Notes: 'Changed it from "God" years ago. Hack the planet.' },
  ],
  'devices.past': [
    { _ref: 'Ghost in the Machine', Maker: 'Commodore', Model: 'Amiga 500', Name: 'The old Amiga', Status: 'Retired', Notes: 'Retired after it started running programs nobody installed.' },
    { _ref: 'Short Circuit', Maker: 'Nova Robotics', Model: 'S.A.I.N.T. 5', Name: 'Number 5', Status: 'Sold', Notes: 'Kept saying "no disassemble." Found it a good home.' },
  ],
  'elections.upcoming': [
    { _ref: 'Parks and Recreation', Name: 'Pawnee City Council general election', ElectionType: 'General', JurisdictionLevel: 'Local', PlaceName: 'Pawnee, IN' },
    { _ref: 'Election (1999)', Name: 'Carver High student council election', ElectionType: 'Special', JurisdictionLevel: 'Local', PlaceName: 'Omaha, NE' },
  ],
  'elections.candidates': [
    { _ref: 'Parks and Recreation', Name: 'Leslie Knope', Office: 'City Council, District 2', Party: 'Independent', IsIncumbent: 0, Outcome: 'Won' },
    { _ref: 'Napoleon Dynamite', Name: 'Pedro Sánchez', Office: 'Class President', Party: 'Vote for Pedro', IsIncumbent: 0, Outcome: 'Won', Notes: 'All of your wildest dreams will come true.' },
    { _ref: 'Election (1999)', Name: 'Tracy Flick', Office: 'Student Council President', Party: 'Independent', IsIncumbent: 0, Outcome: 'Pending' },
  ],
  'elections.measures': [
    { _ref: 'Footloose', Name: 'Repeal the Bomont dancing ban', Status: 'Introduced', Body: 'Bomont Town Council', Summary: 'Lets the senior class hold a dance inside town limits.' },
    { _ref: 'The Simpsons', Name: 'Monorail bond measure', Status: 'Failed', Body: 'North Haverbrook City Council', Summary: 'A monorail for a town that needed its Main Street fixed.' },
  ],
  'fauna.species': [
    { _ref: 'Moby-Dick', CommonName: 'Sperm whale', ScientificName: 'Physeter macrocephalus', TaxonGroup: 'Mammals', ConservationStatus: 'Vulnerable', ListStatus: 'Want to See', Notes: 'Looking for a white one. Not obsessively.' },
    { _ref: 'Watership Down', CommonName: 'European rabbit', ScientificName: 'Oryctolagus cuniculus', TaxonGroup: 'Mammals', NativeStatus: 'Introduced', ConservationStatus: 'Endangered', ListStatus: 'Seen' },
    { _ref: 'The Birds', CommonName: 'American crow', ScientificName: 'Corvus brachyrhynchos', TaxonGroup: 'Birds', NativeStatus: 'Native', ConservationStatus: 'Least Concern', ListStatus: 'Seen', Notes: 'Gathered on the jungle gym again. Keeping an eye on them.' },
  ],
  'fauna.sightings': [
    { _ref: 'The Birds', SpeciesID: 'American crow', PlaceName: 'Bodega Bay schoolyard', Count: 47, Behavior: 'Gathering quietly on the jungle gym', IsConfident: 1 },
    { _ref: 'Watership Down', SpeciesID: 'European rabbit', PlaceName: 'Watership Down, near the beech hanger', Count: 11, Behavior: 'Digging a new warren', IsConfident: 1 },
  ],
  'fitness.workouts': [
    { _ref: 'Rocky', WorkoutType: 'Running', Name: 'Art museum steps', DurationMinutes: 35, DistanceMiles: 3.2, Notes: 'Raw eggs first. Never again.' },
    { _ref: 'Forrest Gump', WorkoutType: 'Running', Name: 'Just felt like running', DurationMinutes: 95, DistanceMiles: 10.4 },
    { _ref: 'Zombieland', WorkoutType: 'HIIT', Name: 'Rule #1: Cardio', DurationMinutes: 25, Notes: 'Rule #2 is the double tap.' },
  ],
  'fitness.sleep': [
    { _ref: 'A Nightmare on Elm Street', Quality: 2, Awakenings: 4, FeltRested: 'No', Caffeine: 1, Notes: 'Do not fall asleep. Fell asleep. Bad dreams about a man in a striped sweater.' },
    { _ref: 'Rip Van Winkle', Quality: 5, Awakenings: 0, FeltRested: 'Yes', Notes: 'Slept so well I expected my beard to be longer.' },
  ],
  'flights.upcoming': [
    { _ref: 'Airplane!', FlightNumber: 'TA209', DepartureAirportID: 'LAX', ArrivalAirportID: 'ORD', CabinClass: 'Economy', Seats: '23C', Status: 'Scheduled', Code: 'SHRLY' },
    { _ref: 'Snakes on a Plane', FlightNumber: 'PA121', DepartureAirportID: 'HNL', ArrivalAirportID: 'LAX', CabinClass: 'Business', Seats: '2A', Status: 'Delayed', Code: 'SNAKE' },
  ],
  'flights.past': [
    { _ref: 'Final Destination', FlightNumber: 'VA180', DepartureAirportID: 'JFK', ArrivalAirportID: 'CDG', CabinClass: 'Economy', Seats: '27F', Status: 'Cancelled', Code: 'BADFLT' },
    { _ref: 'Lost', FlightNumber: 'OA815', DepartureAirportID: 'SYD', ArrivalAirportID: 'LAX', CabinClass: 'Economy', Seats: '42F', Status: 'Arrived', Code: 'NUMBRS' },
  ],
  'flora.species': [
    { _ref: 'Pocahontas', CommonName: 'Weeping willow', ScientificName: 'Salix babylonica', TaxonGroup: 'Flowering plants', NativeStatus: 'Introduced', ConservationStatus: 'Least Concern', ListStatus: 'Seen', Notes: 'Listened for Grandmother Willow. Just wind. Probably.' },
    { _ref: 'Day of the Triffids', CommonName: 'Pitcher plant', ScientificName: 'Sarracenia purpurea', TaxonGroup: 'Flowering plants', NativeStatus: 'Native', ConservationStatus: 'Least Concern', ListStatus: 'Seen', Notes: 'Stayed put. Unlike some plants in books.' },
    { _ref: 'Alice in Wonderland', CommonName: 'Tiger lily', ScientificName: 'Lilium lancifolium', TaxonGroup: 'Flowering plants', NativeStatus: 'Introduced', ListStatus: 'Want to See', Notes: 'Hoping for polite conversation.' },
  ],
  'flora.sightings': [
    { _ref: 'Day of the Triffids', SpeciesID: 'Pitcher plant', PlaceName: 'Bog boardwalk, Cranberry Glades', Count: 30, Habitat: 'Sphagnum bog', IsConfident: 1 },
    { _ref: 'Pocahontas', SpeciesID: 'Weeping willow', PlaceName: 'Scioto Audubon Metro Park', Count: 2, Habitat: 'Riverbank', Behavior: 'Swaying. Did not talk.', IsConfident: 1 },
  ],
  'freestuff.opportunities': [
    { _ref: 'The Price Is Right', Name: 'Showcase Showdown sweepstakes', OpportunityType: 'Sweepstakes', EstimatedValue: 25000, EntryFrequency: 'Daily', Status: 'Entering', Eligibility: 'Adults 18 and over. Come on down.' },
    { _ref: 'Wayne\'s World', Name: 'Stan Mikita\'s Donuts free-dozen card', OpportunityType: 'Giveaway', EstimatedValue: 15, EntryFrequency: 'Once', Status: 'Claimed', Notes: 'Party time. Excellent.' },
    { _ref: 'Cast Away', Name: 'Unclaimed FedEx package refund', OpportunityType: 'Money Owed', EstimatedValue: 48, Status: 'Found', Notes: 'Five years late. Still has the angel-wing box.' },
  ],
  'freestuff.wins': [
    { _ref: 'Wayne\'s World', Prize: 'A dozen crullers', FreeOpportunityID: 'Stan Mikita\'s Donuts free-dozen card', Value: 15, TaxFormExpected: 'None', Notes: 'Shared them. Not worthy, but shared them.' },
    { _ref: 'The Price Is Right', Prize: 'A new car!', FreeOpportunityID: 'Showcase Showdown sweepstakes', Value: 24000, TaxFormExpected: '1099-MISC', Notes: 'Taxes on it are real. Plan for them.' },
  ],
  'fungi.species': [
    { _ref: 'The Last of Us', CommonName: 'Zombie-ant fungus', ScientificName: 'Ophiocordyceps unilateralis', TaxonGroup: 'Sac fungi', ListStatus: 'Want to See', Notes: 'Only infects ants. Checked twice.' },
    { _ref: 'Super Mario Bros.', CommonName: 'Fly agaric', ScientificName: 'Amanita muscaria', TaxonGroup: 'Mushrooms', Hazard: 'Poisonous to Eat', ListStatus: 'Seen', Notes: 'Red cap, white spots. Will not make you bigger.' },
    { _ref: 'Annihilation', CommonName: 'Bioluminescent honey mushroom', ScientificName: 'Armillaria mellea', TaxonGroup: 'Mushrooms', ListStatus: 'Seen', Notes: 'Glowed on the old log. Pretty, slightly unsettling.' },
  ],
  'fungi.sightings': [
    { _ref: 'Super Mario Bros.', SpeciesID: 'Fly agaric', PlaceName: 'Birch woods behind the trailhead', Count: 6, Habitat: 'Under birches', IsConfident: 1 },
    { _ref: 'Annihilation', SpeciesID: 'Bioluminescent honey mushroom', PlaceName: 'Fallen oak, south ridge', Count: 40, Weather: 'Damp, after rain', IsConfident: 0 },
  ],
  'games.playing': [
    { _ref: 'The Legend of Zelda', Title: 'The Legend of Zelda: Tears of the Kingdom', Platform: 'Nintendo Switch', Status: 'In Progress', Hours: 86, Review: 'It\'s dangerous to go alone. Took a Korok anyway.' },
    { _ref: 'Hades', Title: 'Hades', Platform: 'PC', Status: 'In Progress', Hours: 41 },
    { _ref: 'Stardew Valley', Title: 'Stardew Valley', Platform: 'PC', Status: 'In Progress', Hours: 132, Review: 'One more day. Then bed. One more day.' },
  ],
  'games.wishlist': [
    { _ref: 'Hollow Knight', Title: 'Hollow Knight: Silksong', Platform: 'PC', Status: 'Want To' },
    { _ref: 'Disco Elysium', Title: 'Disco Elysium', Platform: 'PlayStation 5', Status: 'Want To' },
  ],
  'games.played': [
    { _ref: 'Myst', Title: 'Myst', Platform: 'Mac', Status: 'Completed', Hours: 22, Stars: '5', Review: 'Never found out what the red page did. Burned the book.' },
    { _ref: 'Doom', Title: 'Doom (1993)', Platform: 'PC', Status: 'Completed', Hours: 14, Stars: '5' },
    { _ref: 'Resident Evil', Title: 'Resident Evil', Platform: 'PlayStation', Status: 'Dropped', Hours: 6, Review: 'Got stuck being a Jill sandwich.' },
  ],
};
