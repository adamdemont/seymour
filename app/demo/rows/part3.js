// Demo Mode's hand-picked rows (docs/demo.md), part 3: mental health to organizations. See part1.js.

/** @type {Record<string, Record<string, any>[]>} */
export default {
  'books.authors': [
    { _ref: 'Mary Shelley', Title: 'The Last Man', Author: 'Mary Shelley', Year: 1826, Status: 'Want To', Pages: 479 },
    { _ref: 'Octavia E. Butler', Title: 'Kindred', Author: 'Octavia E. Butler', Year: 1979, Status: 'Completed', Pages: 264, Stars: '5' },
    { _ref: 'Shirley Jackson', Title: 'We Have Always Lived in the Castle', Author: 'Shirley Jackson', Year: 1962, Status: 'In Progress', Pages: 146, ProgressValue: 60 },
  ],
  'budget.tx': [
    { _ref: 'Futurama', PayeeName: 'Slurm Factory', Amount: 3.99, Notes: 'Slurm. It\'s highly addictive!' },
    { _ref: 'Cheers', PayeeName: 'Cheers, Boston', Amount: 24, Notes: 'Where everybody knows your name. And your tab.' },
    { _ref: 'Good Burger', PayeeName: 'Good Burger', Amount: 11.75, Notes: 'Welcome to Good Burger, home of the Good Burger. Can I take your order?' },
  ],
  'games.upcoming': [
    { _ref: 'Half-Life', Title: 'Half-Life 3', Platform: 'PC', Status: 'Want To', Review: 'Any day now. Any day.' },
    { _ref: 'Silksong', Title: 'Hollow Knight: Silksong DLC', Platform: 'Nintendo Switch', Status: 'Want To' },
  ],
  'garden.plants': [
    { _ref: 'Little Shop of Horrors', PlantSpeciesID: 'Venus flytrap', Nickname: 'Audrey III', GardenID: 'Windowsill', Quantity: 1, StartMethod: 'Seedling', Status: 'Growing' },
    { _ref: 'Jack and the Beanstalk', PlantSpeciesID: 'Pole bean', Variety: 'Kentucky Wonder', Nickname: 'Not magic, probably', GardenID: 'Back yard beds', Quantity: 12, StartMethod: 'Seed', Status: 'Harvesting' },
    { _ref: 'It\'s the Great Pumpkin, Charlie Brown', PlantSpeciesID: 'Pumpkin', Variety: 'Howden', Nickname: 'The most sincere pumpkin patch', GardenID: 'Back yard beds', Quantity: 4, StartMethod: 'Seed', Status: 'Done' },
  ],
  'garden.care': [
    { _ref: 'Little Shop of Horrors', CareType: 'Water', IntervalDays: 3, Amount: '1 cup distilled water', Notes: 'Rainwater or distilled only. It keeps saying "Feed me."' },
    { _ref: 'Jack and the Beanstalk', CareType: 'Fertilize', IntervalDays: 14, Amount: '1 tbsp fish emulsion' },
  ],
  'garden.history': [
    { _ref: 'Little Shop of Horrors', CareType: 'Observation', Notes: 'Caught a fly on its own. Grew an inch overnight. Checking on the dentist down the street.' },
    { _ref: 'Jack and the Beanstalk', CareType: 'Prune', Notes: 'Trimmed the top runners before they reached the gutter.', Amount: 'Top 6 inches' },
  ],
  'garden.species': [
    { _ref: 'Little Shop of Horrors', CommonName: 'Venus flytrap', ScientificName: 'Dionaea muscipula', PlantType: 'Houseplant', Sunlight: 'Full Sun', WaterNeeds: 'High', HardinessZones: '7-10', IsPerennial: 1, Notes: 'Real, native to the Carolinas. Eats bugs, not florists.' },
    { _ref: 'Jack and the Beanstalk', CommonName: 'Pole bean', ScientificName: 'Phaseolus vulgaris', PlantType: 'Vegetable', Sunlight: 'Full Sun', WaterNeeds: 'Medium', DaysToMaturity: 65 },
    { _ref: 'It\'s the Great Pumpkin, Charlie Brown', CommonName: 'Pumpkin', ScientificName: 'Cucurbita pepo', PlantType: 'Vegetable', Sunlight: 'Full Sun', WaterNeeds: 'High', DaysToMaturity: 115 },
  ],
  'garden.gardens': [
    { _ref: 'Little Shop of Horrors', Name: 'Windowsill', GardenType: 'Indoor', Sunlight: 'Full sun', SoilType: 'Potting mix', Irrigation: 'By hand', SizeSqFt: 3 },
    { _ref: 'The Secret Garden', Name: 'Back yard beds', GardenType: 'Raised Beds', HardinessZone: '6a', SizeSqFt: 96, Sunlight: 'Full sun', SoilType: 'Raised bed mix', Irrigation: 'Drip', Notes: 'Found the key under the ivy. Kidding. It came with the house.' },
  ],
  'meals.trends': [
    { _ref: 'The Very Hungry Caterpillar', Name: 'One slice of watermelon', MealType: 'Snack', Servings: 1, Calories: 86, Notes: 'Saturday. Then a stomachache.' },
    { _ref: 'Ratatouille', Name: 'Ratatouille', MealType: 'Dinner', Servings: 1, Calories: 240, Notes: 'Tasted like childhood. A food critic cried.' },
  ],
  'mental.coping': [
    { _ref: 'Dune (litany)', Name: 'Litany against fear', ToolType: 'Calming', Steps: 'Say it slowly: I must not fear. Fear is the mind-killer. Let it pass through me.', HelpfulRating: 4, WhenToUse: 'Before a big meeting', Minutes: 2 },
    { _ref: 'Ted Lasso', Name: 'Be a goldfish', ToolType: 'Grounding', Steps: 'Goldfish have a ten-second memory. Let the last mistake go and play the next ball.', HelpfulRating: 5, WhenToUse: 'After a rough moment', Minutes: 1 },
    { _ref: 'Mister Rogers\' Neighborhood', Name: 'Look for the helpers', ToolType: 'Reach Out', Steps: 'When the news is scary, look for the people who are helping. Then call one friend.', HelpfulRating: 5, WhenToUse: 'Scary news days', Minutes: 10 },
  ],
  'mental.doctors': [
    { _ref: 'Frasier', PersonID: 'Dr. Frasier Crane', Specialty: 'Primary Care', Phone: '(206) 555-0198', AcceptingNewPatients: 1, Note: 'I\'m listening. Call-in hours on weekdays.' },
    { _ref: 'Good Will Hunting', PersonID: 'Dr. Sean Maguire', Specialty: 'Primary Care', Phone: '(617) 555-0142', AcceptingNewPatients: 0, Note: 'It\'s not your fault.' },
  ],
  'mental.appointments': [
    { _ref: 'Frasier', AppointmentType: 'Therapy', Status: 'Scheduled', DoctorID: 'Dr. Frasier Crane', Reason: 'Weekly session', DurationMinutes: 50 },
    { _ref: 'Good Will Hunting', AppointmentType: 'Telehealth', Status: 'Completed', DoctorID: 'Dr. Sean Maguire', Reason: 'Check-in', DurationMinutes: 45, Notes: 'Talked about the Red Sox for 30 minutes. It helped.' },
  ],
  'mental.conditions': [
    { _ref: 'Inside Out', Name: 'Seasonal low mood', ConditionType: 'Mental Health', Severity: 'Mild', Status: 'Managed', Notes: 'Sadness gets the console in February. Light box in the morning.' },
    { _ref: 'Inside Out', Name: 'Test-day anxiety', ConditionType: 'Mental Health', Severity: 'Moderate', Status: 'Active', Notes: 'Anxiety took over the controls again. Breathing helps.' },
  ],
  'microbes.species': [
    { _ref: 'The Andromeda Strain', CommonName: 'Baker\'s yeast', ScientificName: 'Saccharomyces cerevisiae', Kingdom: 'Fungi', TaxonGroup: 'Yeast', Notes: 'For sourdough, not Andromeda.' },
    { _ref: 'The Andromeda Strain', CommonName: 'Yogurt bacteria', ScientificName: 'Lactobacillus bulgaricus', Kingdom: 'Bacteria', TaxonGroup: 'Lactic acid bacteria' },
    { _ref: 'The Blob', CommonName: 'Dog vomit slime mold', ScientificName: 'Fuligo septica', Kingdom: 'Protozoa', TaxonGroup: 'Slime mold', Notes: 'Real, yellow, and crawls across the mulch. Very Blob.' },
  ],
  'microbes.sightings': [
    { _ref: 'The Blob', SpeciesID: 'Dog vomit slime mold', PlaceName: 'Front flower bed', Count: 1, Habitat: 'Wet mulch', Behavior: 'Moved about two inches overnight', Notes: 'Did not touch. Did not run screaming into a movie theater either.' },
    { _ref: 'The Andromeda Strain', SpeciesID: 'Baker\'s yeast', PlaceName: 'Kitchen counter', Count: 1, Habitat: 'Sourdough starter', Behavior: 'Doubled in 6 hours' },
  ],
  'movies.cinemas': [
    { _ref: 'Cinema Paradiso', Name: 'Paradiso Cinema', VenueType: 'Cinema', PlaceName: 'Columbus, OH', IsFavorite: 1, Notes: 'Old single screen. The projectionist knows everyone.' },
    { _ref: 'Grease', Name: 'Twin Pines Drive-In', VenueType: 'Drive-in', PlaceName: 'Dayton, OH', Notes: 'Double features Fridays. Bring a radio.' },
  ],
  'movies.filmmakers': [
    { _ref: 'Guillermo del Toro', Name: 'Guillermo del Toro', Role: 'Director', KnownFor: 'Pan\'s Labyrinth, The Shape of Water', IsFavorite: 1 },
    { _ref: 'John Carpenter', Name: 'John Carpenter', Role: 'Director', KnownFor: 'Halloween, The Thing, They Live', Notes: 'He also wrote most of the music.' },
    { _ref: 'Hayao Miyazaki', Name: 'Hayao Miyazaki', Role: 'Director', KnownFor: 'My Neighbor Totoro, Princess Mononoke' },
  ],
  'music.artists': [
    { _ref: 'Spinal Tap', Name: 'Spinal Tap', Genre: 'Heavy metal', Origin: 'London, England', ActiveSince: 1964, Notes: 'Their amps go to eleven.' },
    { _ref: 'The Blues Brothers', Name: 'The Blues Brothers', Genre: 'Rhythm and blues', Origin: 'Chicago, IL', ActiveSince: 1978, Notes: 'On a mission. Wearing sunglasses.' },
    { _ref: 'Josie and the Pussycats', Name: 'Josie and the Pussycats', Genre: 'Pop rock', Origin: 'Riverdale', ActiveSince: 1970 },
  ],
  'music.albums': [
    { _ref: 'Spinal Tap', Title: 'Smell the Glove', Artist: 'Spinal Tap', Status: 'Completed', Format: 'Vinyl', Stars: '3', Review: 'The cover is none more black.' },
    { _ref: 'Guardians of the Galaxy', Title: 'Awesome Mix Vol. 1', Artist: 'Various artists', Status: 'Completed', Format: 'Cassette', Stars: '5', Review: 'Hooked on a feeling. Played on a Walkman in space.' },
    { _ref: 'Daft Punk', Title: 'Tron: Legacy soundtrack', Artist: 'Daft Punk', Status: 'Want To', Format: 'Streaming' },
  ],
  'network.people': [
    { _ref: 'Mad Men', PersonID: 'Peggy Olson', Relationship: 'Coworker', WorksAt: 'Sterling Cooper', JobTitle: 'Copy chief', ReachOutEveryDays: 60, Note: 'Best pitch writer I know.' },
    { _ref: '30 Rock', PersonID: 'Liz Lemon', Relationship: 'Mentor', WorksAt: 'NBC', JobTitle: 'Head writer', ReachOutEveryDays: 90, Note: 'Will trade advice for a night-cheese snack.' },
    { _ref: 'Arrested Development', PersonID: 'Michael Bluth', Relationship: 'Client', WorksAt: 'The Bluth Company', JobTitle: 'President', ReachOutEveryDays: 30 },
  ],
  'network.recruiters': [
    { _ref: 'Succession', PersonID: 'Greg Hirsch', WorksAt: 'Waystar Royco', JobTitle: 'Talent partner', ReachOutEveryDays: 45, Note: 'Very eager. Brings a big bag.' },
    { _ref: 'Mad Men', PersonID: 'Joan Holloway', WorksAt: 'Sterling Cooper', JobTitle: 'Office manager', ReachOutEveryDays: 60 },
  ],
  'network.references': [
    { _ref: '30 Rock', ReferencePersonID: 'Liz Lemon', Relationship: 'Manager', IsActive: 1 },
    { _ref: 'Brooklyn Nine-Nine', ReferencePersonID: 'Captain Raymond Holt', Relationship: 'Manager', IsActive: 1 },
  ],
  'network.log': [
    { _ref: 'Mad Men', ContactPersonID: 'Peggy Olson', InteractionType: 'Coffee', Notes: 'Talked about the new campaign. She said "That\'s what the money is for."' },
    { _ref: '30 Rock', ContactPersonID: 'Liz Lemon', InteractionType: 'Call', Notes: 'Blerg. She has a lot going on. Follow up in March.' },
  ],
  'notebook.notes': [
    { _ref: 'Columbo', Name: 'Just one more thing', Content: 'Ask the landlord about the deposit before leaving. And the parking spot. And the mailbox key.', IsPinned: 1, Tags: 'home' },
    { _ref: 'Sherlock Holmes', Name: 'Mind palace: passwords hint', Content: 'Not the passwords. Just where the password manager is. The rest is elementary.', Tags: 'tech' },
    { _ref: 'Memento', Name: 'Remember Sammy Jankis', Content: 'Write things down. Take photos. Don\'t trust your tattoos.', Tags: 'reminders' },
  ],
  'notebook.archive': [
    { _ref: 'Lost (numbers)', Name: 'Lottery numbers', Content: '4, 8, 15, 16, 23, 42. Probably shouldn\'t play these.' },
    { _ref: 'Harriet the Spy', Name: 'Spy notebook, volume 1', Content: 'Observations from the sixth grade. Sealed for everyone\'s safety.' },
  ],
  'nutrition.targets': [
    { _ref: 'Cool Hand Luke', Nutrient: 'Protein', Direction: 'At least', Amount: 120, Unit: 'g', Reason: 'Training. Not fifty eggs, though.' },
    { _ref: 'Super Size Me', Nutrient: 'Sodium', Direction: 'At most', Amount: 2300, Unit: 'mg', Reason: 'Doctor\'s orders after fries month.' },
    { _ref: 'Popeye', Nutrient: 'Fiber', Direction: 'At least', Amount: 30, Unit: 'g' },
  ],
  'nutrition.log': [
    { _ref: 'Cool Hand Luke', Name: 'Five eggs, scrambled', MealType: 'Breakfast', Servings: 1, Calories: 390, ProteinGrams: 31, FatGrams: 27, CarbGrams: 2, Notes: 'Nobody can eat fifty eggs.' },
    { _ref: 'Harold & Kumar', Name: 'White Castle sliders', MealType: 'Lunch', Servings: 4, Calories: 560, ProteinGrams: 28, CarbGrams: 52, FatGrams: 28, SodiumMg: 1520, Notes: 'Worth the road trip.' },
  ],
  'pets.pets': [
    { _ref: 'Frasier (Eddie)', Name: 'Eddie', Species: 'Dog', Breed: 'Jack Russell Terrier', Sex: 'Male', IsSpayedNeutered: 1, Color: 'White and brown', WeightLb: 15, Notes: 'Stares at people. Professionally.' },
    { _ref: 'Sabrina the Teenage Witch', Name: 'Salem', Species: 'Cat', Breed: 'Domestic Shorthair', Sex: 'Male', IsSpayedNeutered: 1, Color: 'Black', WeightLb: 11, Notes: 'Very opinionated. Claims to be a former warlock.' },
    { _ref: 'Monty Python (Holy Grail)', Name: 'Caerbannog', Species: 'Rabbit', Breed: 'Holland Lop', Sex: 'Female', Color: 'White', WeightLb: 4, Notes: 'Looks harmless. Bites. Keep the Holy Hand Grenade handy.' },
  ],
  'pets.vaccines': [
    { _ref: 'Frasier (Eddie)', VaccineName: 'Rabies', DoseNumber: 2, ClinicName: 'Elliott Bay Animal Hospital' },
    { _ref: 'Sabrina the Teenage Witch', VaccineName: 'FVRCP', DoseNumber: 3, ClinicName: 'Westbridge Cat Clinic' },
  ],
  'pets.visits': [
    { _ref: 'Frasier (Eddie)', AppointmentType: 'Checkup', Status: 'Scheduled', Reason: 'Annual checkup', DurationMinutes: 30, Notes: 'Ask why he stares at Dr. Crane.' },
    { _ref: 'Monty Python (Holy Grail)', AppointmentType: 'Grooming', Status: 'Completed', Reason: 'Nail trim', DurationMinutes: 20, Notes: 'Groomer wore armor. Smart.' },
  ],
  'radio.stations': [
    { _ref: 'WKRP in Cincinnati', Name: 'WKRP', CallSign: 'WKRP', Band: 'FM', Frequency: '1590', PlaceName: 'Cincinnati, OH', Genre: 'Rock', IsFavorite: 1, Notes: 'As God is my witness, turkeys can\'t fly.' },
    { _ref: 'Night Vale', Name: 'Night Vale Community Radio', Band: 'Online', Genre: 'Talk', Notes: 'A friendly desert community. Don\'t look at the dog park.' },
    { _ref: 'plain', Name: 'NOAA Weather Radio, Columbus', CallSign: 'KIG86', Band: 'NOAA Weather Radio', Frequency: '162.550', PlaceName: 'Columbus, OH', Genre: 'Weather' },
  ],
  'radio.hosts': [
    { _ref: 'WKRP in Cincinnati', Name: 'Dr. Johnny Fever', KnownFor: 'Morning drive at WKRP', Hometown: 'Cincinnati, OH', IsFavorite: 1 },
    { _ref: 'The Warriors', Name: 'The DJ', KnownFor: 'Warriors, come out to play', Hometown: 'New York, NY' },
    { _ref: 'Coast to Coast AM', Name: 'Art Bell', KnownFor: 'Coast to Coast AM, overnight talk about UFOs and the unexplained', Hometown: 'Pahrump, NV' },
  ],
  'recipes.plan': [
    { _ref: 'Friends', MealType: 'Dinner', Name: 'Thanksgiving trifle', Servings: 8, Notes: 'Ladyfingers, jam, custard, beef sauteed with peas. Joey loved it.' },
    { _ref: 'The Lord of the Rings (second breakfast)', MealType: 'Breakfast', Name: 'Second breakfast', Servings: 2, Notes: 'What about elevenses? Luncheon? Afternoon tea?' },
  ],
  'recipes.recipes': [
    { _ref: 'The Lord of the Rings (lembas)', Name: 'Lembas-style honey shortbread', MealType: 'Snack', Ingredients: '2 cups flour, 1/2 cup butter, 1/4 cup honey, pinch of salt', Instructions: 'Mix, press flat, score into squares, bake at 350°F for 18 minutes. Wrap in a leaf.', PrepMinutes: 10, CookMinutes: 18, Servings: 12, Description: 'One small bite is enough to fill the stomach of a grown man. Or so they say.' },
    { _ref: 'Elf', Name: 'Buddy\'s hot cocoa', MealType: 'Beverage', Ingredients: '2 cups milk, 3 tbsp cocoa, 2 tbsp maple syrup, mini marshmallows, crushed candy cane', Instructions: 'Warm the milk, whisk in cocoa and syrup, top with everything.', PrepMinutes: 5, Servings: 2, Description: 'The four main elf food groups in one mug.' },
    { _ref: 'Twin Peaks (pie)', Name: 'Damn fine cherry pie', MealType: 'Dessert', Ingredients: '4 cups tart cherries, 1 cup sugar, 1/4 cup cornstarch, 2 pie crusts', Instructions: 'Fill, lattice, bake at 400°F for 50 minutes. Serve with black coffee.', PrepMinutes: 30, CookMinutes: 50, Servings: 8, Description: 'Double R Diner style.' },
  ],
  'regulations.rules': [
    { _ref: 'The Burbs', Name: 'No yard work before 8 AM', Topic: 'Noise', Level: 'HOA', PlaceName: 'Mayfield Place', Summary: 'Mowers and leaf blowers after 8 AM on weekends. Digging in the basement at night not covered.', Penalty: '$50 fine' },
    { _ref: 'Footloose', Name: 'Dancing allowed at the senior prom', Topic: 'Noise', Level: 'City', PlaceName: 'Bomont', Summary: 'The old ban was repealed. Music off by 11 PM.' },
    { _ref: 'Mr. Mom', Name: 'Trash goes out Tuesday night', Topic: 'Trash and Recycling', Level: 'City', PlaceName: 'Columbus, OH', Summary: 'Bins at the curb after 6 PM Tuesday. Recycling every other week.' },
  ],
  'regulations.permits': [
    { _ref: 'The Money Pit', Name: 'Replace the staircase', PermitType: 'Building', Issuer: 'City building department', Status: 'Applied', Fee: 250, Notes: 'Two weeks, says the contractor. Two weeks.' },
    { _ref: 'Field of Dreams', Name: 'Ballfield in the cornfield', PermitType: 'Fence', Issuer: 'County zoning office', Status: 'Approved', Fee: 75, Notes: 'If you build it, they will come. Parking plan required.' },
  ],
  'restaurants.places': [
    { _ref: 'Pulp Fiction (Jack Rabbit Slim\'s)', Name: 'Jack Rabbit Slim\'s', Cuisine: 'American', PriceLevel: '$$', Reservations: 'Recommended', Notes: 'The five-dollar shake is real. Twist contest on Fridays.' },
    { _ref: 'Fried Green Tomatoes', Name: 'Whistle Stop Cafe', Cuisine: 'Southern', PriceLevel: '$', Reservations: 'Not needed', Notes: 'The secret\'s in the sauce.' },
    { _ref: 'Ratatouille', Name: 'Gusteau\'s', Cuisine: 'French', PriceLevel: '$$$$', Reservations: 'Required', Notes: 'Anyone can cook. Ask about the chef. No, not the rat.' },
  ],
  'restaurants.visits': [
    { _ref: 'Pulp Fiction (Jack Rabbit Slim\'s)', Restaurant: 'Jack Rabbit Slim\'s', Stars: '4', Title: 'Worth the five dollars', Body: 'I don\'t know if it\'s worth five dollars, but it\'s pretty good.', PartySize: 2, Spent: 38, WouldReturn: 1 },
    { _ref: 'Fried Green Tomatoes', Restaurant: 'Whistle Stop Cafe', Stars: '5', Title: 'Best fried green tomatoes', Body: 'Ask Idgie for extra. Towanda!', PartySize: 4, Spent: 52, WouldReturn: 1 },
  ],
  'resume.experience': [
    { _ref: 'Shaun of the Dead', JobTitle: 'Sales associate', OrganizationID: 'Foree Electronics', EmploymentType: 'Full-time', WorkArrangement: 'On-site', Location: 'London, England', Description: 'Kept the team going. Through a lot.' },
    { _ref: 'Clerks', JobTitle: 'Video store clerk', OrganizationID: 'RST Video', EmploymentType: 'Part-time', WorkArrangement: 'On-site', Location: 'Leonardo, NJ', Description: 'Recommended movies. Watched most of them on the clock.' },
  ],
  'resume.skills': [
    { _ref: 'Taken', SkillID: 'Negotiation', Category: 'Business', Proficiency: 'Expert', YearsOfExperience: 20 },
    { _ref: 'The Joy of Painting', SkillID: 'Drawing', Category: 'Creative', Proficiency: 'Advanced', YearsOfExperience: 6 },
    { _ref: 'The Social Network', SkillID: 'Python', Category: 'Technology', Proficiency: 'Intermediate', YearsOfExperience: 3 },
  ],
  'resume.achievements': [
    { _ref: 'Kim Possible', Name: 'Saved the world (again)', AchievementType: 'Award', Description: 'A babysitting job turned into a mission. Call me, beep me.' },
    { _ref: 'Spaceballs', Name: 'Employee of the month', AchievementType: 'Award', Description: 'Awarded for combing the desert. Found nothing.' },
  ],
  'resume.certifications': [
    { _ref: 'Jaws (license)', CertName: 'Boating safety certificate', Issuer: 'State parks department', Status: 'Earned' },
    { _ref: 'plain', CertName: 'Project management certificate', Issuer: 'Project Management Institute', Status: 'In Progress' },
  ],
  'resume.resumes': [
    { _ref: 'The Devil Wears Prada', Name: 'Fashion magazine assistant', Summary: 'Calm under pressure. Can find an unpublished manuscript by morning.', TargetJobTitle: 'Editorial assistant', Format: 'Chronological', IsDefault: 1 },
    { _ref: 'Legally Blonde', Name: 'Law school resume (pink paper)', Summary: 'Harvard Law grad. Pink paper, scented. What, like it\'s hard?', TargetJobTitle: 'Associate attorney', Format: 'Hybrid' },
  ],
  'resume.letters': [
    { _ref: 'Jerry Maguire', Name: 'Mission statement letter', Content: 'Dear hiring team, I wrote a 25-page mission statement once. This letter is shorter. Show me the job.', JobTitle: 'Sports agent', Tone: 'Warm' },
    { _ref: 'The Devil Wears Prada', Name: 'Runway assistant letter', Content: 'I\'m a quick learner, fluent in cerulean, and I answer the phone on the first ring.', JobTitle: 'Editorial assistant', Tone: 'Formal' },
  ],
  'schools.schools': [
    { _ref: 'Monsters, Inc.', OrganizationID: 'Monsters University', Credential: 'Bachelor\'s', Major: 'Scaring', StartDate: '2004-09', EndDate: '2008-05', GPA: 3.4, GPAScale: 4, Honors: 'Oozma Kappa' },
    { _ref: 'Saved by the Bell', OrganizationID: 'Bayside High School', Credential: 'High School Diploma', StartDate: '1989-09', EndDate: '1993-06', Honors: 'Time-out champion' },
  ],
  'sides.recipes': [
    { _ref: 'Forrest Gump (shrimp)', Name: 'Bubba\'s pan-fried shrimp', MealType: 'Side', Ingredients: '1 lb shrimp, butter, garlic, Old Bay', Instructions: 'Sear 2 minutes a side. There\'s barbecue, boil, broil, bake, saute...', PrepMinutes: 10, CookMinutes: 5, Servings: 4 },
    { _ref: 'Shrek', Name: 'Onion rings', MealType: 'Side', Ingredients: '2 sweet onions, 1 cup flour, 1 cup buttermilk, oil for frying', Instructions: 'Slice, dip, dredge, fry at 375°F. Onions have layers. Ogres have layers.', PrepMinutes: 15, CookMinutes: 10, Servings: 4 },
  ],
  'snacks.recipes': [
    { _ref: 'Scooby-Doo', Name: 'Scooby Snacks', MealType: 'Snack', Ingredients: '1 cup oats, 1 cup flour, 1/2 cup peanut butter, 1 egg', Instructions: 'Mix, cut into bone shapes, bake at 350°F for 15 minutes. Would you do it for a Scooby Snack?', PrepMinutes: 15, CookMinutes: 15, Servings: 24 },
    { _ref: 'Hook (Bangarang)', Name: 'Neverland imagination feast', MealType: 'Snack', Ingredients: 'Grapes, cheese cubes, crackers, a lot of imagination', Instructions: 'Arrange. Pretend. Bangarang!', PrepMinutes: 5, Servings: 4 },
  ],
  'sources.bookmarks': [
    { _ref: 'The Oregon Trail', Name: 'How to ford a river', URL: 'https://www.example.com/oregon-trail', Description: 'You have died of dysentery. Read this first.', IsFavorite: 1, Tags: 'travel' },
    { _ref: 'plain', Name: 'List of fictional robots', URL: 'https://en.wikipedia.org/wiki/List_of_fictional_robots_and_androids', Description: 'From Robby the Robot to WALL-E.', IsRead: 1, Tags: 'reading' },
  ],
  'standup.comics': [
    { _ref: 'The Marvelous Mrs. Maisel', Name: 'Midge Maisel', KnownFor: 'Fast-talking sets at the Gaslight', Hometown: 'New York, NY', IsFavorite: 1 },
    { _ref: 'Mitch Hedberg', Name: 'Mitch Hedberg', KnownFor: 'One-liners: "I used to do drugs. I still do, but I used to, too."', Hometown: 'St. Paul, MN' },
  ],
  'standup.shows': [
    { _ref: 'The Marvelous Mrs. Maisel', Name: 'Midge Maisel at the Gaslight', ShowType: 'Comedy show', Performer: 'Midge Maisel', Status: 'Have tickets', TicketPrice: 15, Seats: 'Front table' },
    { _ref: 'Hacks', Name: 'Deborah Vance: residency finale', ShowType: 'Comedy show', Performer: 'Deborah Vance', Status: 'Want to go', TicketPrice: 89 },
  ],
  'standup.specials': [
    { _ref: 'Hacks', Name: 'Deborah Vance: Live Forever', ComedianName: 'Deborah Vance', WhereToWatch: 'Streaming', Status: 'Want to watch' },
    { _ref: 'Mitch Hedberg', Name: 'Mitch All Together', ComedianName: 'Mitch Hedberg', ReleaseYear: 2003, WhereToWatch: 'Comedy album', Status: 'Watched', Rating: 5 },
  ],
  'standup.clubs': [
    { _ref: 'The Marvelous Mrs. Maisel', Name: 'The Gaslight Cafe', PlaceName: 'New York, NY', IsFavorite: 1, Notes: 'Basement club. Two-drink minimum.' },
    { _ref: 'Funny People', Name: 'Funny Bone Comedy Club', PlaceName: 'Columbus, OH', Notes: 'Open mic on Wednesdays.' },
  ],
  'systems.systems': [
    { _ref: 'Tron', VersionNumber: '7.1', ReleaseChannel: 'Stable', IsLTS: 1 },
    { _ref: 'Silicon Valley', VersionNumber: '2.0 beta', ReleaseChannel: 'Beta' },
  ],
  'systems.devices': [
    { _ref: 'Tron', IsAutoUpdate: 1, Notes: 'End of line.' },
    { _ref: 'Silicon Valley', IsAutoUpdate: 0, Notes: 'Middle-out compression enabled.' },
  ],
  'taxes.docs': [
    { _ref: 'The Office (taxes)', DocumentType: 'W-2', Amount: 41200 },
    { _ref: 'Breaking Bad (Gray Matter)', DocumentType: '1099-DIV', Amount: 12.4 },
    { _ref: 'Schitt\'s Creek', DocumentType: '1098', Amount: 3840 },
  ],
  'taxes.deductions': [
    { _ref: 'Schitt\'s Creek', PayeeName: 'Rose Apothecary', Amount: 140, IsTaxDeductible: 1, Notes: 'Business supplies for the craft fair booth. Ew, David.' },
    { _ref: 'Superstore', PayeeName: 'Cloud 9', Amount: 89, IsTaxDeductible: 1, Notes: 'Work boots and a name tag. Store number 1217.' },
  ],
  'taxes.returns': [
    { _ref: 'Schitt\'s Creek', Jurisdiction: 'Federal', Status: 'Accepted', FilingStatus: 'Single', RefundOrAmountOwed: 612 },
    { _ref: 'Schitt\'s Creek', Jurisdiction: 'State', Status: 'Filed', FilingStatus: 'Single', RefundOrAmountOwed: 88 },
  ],
  'television.people': [
    { _ref: 'The Twilight Zone (Rod Serling)', Name: 'Rod Serling', Role: 'Writer', KnownFor: 'The Twilight Zone, Night Gallery', Hometown: 'Binghamton, NY', IsFavorite: 1 },
    { _ref: 'Mystery Science Theater 3000', Name: 'Joel Hodgson', Role: 'Host', KnownFor: 'Mystery Science Theater 3000', Hometown: 'Stevens Point, WI' },
    { _ref: 'Elvira', Name: 'Elvira, Mistress of the Dark', Role: 'Host', KnownFor: 'Movie Macabre', Notes: 'Horror host. Unpleasant dreams.' },
  ],
  'television.networks': [
    { _ref: 'Mystery Science Theater 3000', Name: 'Comedy Central', Role: 'Network', KnownFor: 'Mystery Science Theater 3000 (seasons 2-7)' },
    { _ref: 'Doctor Who', Name: 'BBC One', Role: 'Network', KnownFor: 'Doctor Who' },
  ],
  'theater.productions': [
    { _ref: 'The Rocky Horror Picture Show', Name: 'The Rocky Horror Show', ShowType: 'Musical', Status: 'Have tickets', TicketPrice: 35, Seats: 'Row F, splash zone', Notes: 'Bring a newspaper and toast. It\'s just a jump to the left.' },
    { _ref: 'The Phantom of the Opera', Name: 'The Phantom of the Opera', ShowType: 'Musical', Status: 'Went', TicketPrice: 89, Seats: 'Mezzanine, nowhere near the chandelier' },
    { _ref: 'Shakespeare', Name: 'Macbeth', ShowType: 'Play', Status: 'Want to go', TicketPrice: 40, Notes: 'Don\'t say the name inside the theater.' },
  ],
  'theater.companies': [
    { _ref: 'Waiting for Guffman', Name: 'Blaine Community Players', Role: 'Studio', KnownFor: 'Red, White and Blaine', Notes: 'Corky St. Clair directs.' },
    { _ref: 'Slings & Arrows', Name: 'New Burbage Festival', Role: 'Studio', KnownFor: 'Hamlet, Macbeth, King Lear' },
  ],
  'theater.stages': [
    { _ref: 'The Phantom of the Opera', Name: 'Opera Populaire', VenueType: 'Theater', PlaceName: 'Paris, France', Notes: 'Box 5 is always reserved.' },
    { _ref: 'Waiting for Guffman', Name: 'Blaine Community Center', VenueType: 'Theater', PlaceName: 'Blaine, MO' },
  ],
  'trips.upcoming': [
    { _ref: 'National Lampoon\'s Vacation', Name: 'Drive to Walley World', Status: 'Booked', Purpose: 'Family', EstimatedCost: 2400, Notes: 'Confirm the park is open before we leave this time.' },
    { _ref: 'The Lord of the Rings (Hobbiton)', Name: 'New Zealand: Hobbiton and Milford Sound', Status: 'Planning', Purpose: 'Leisure', EstimatedCost: 6500 },
  ],
  'trips.plans': [
    { _ref: 'National Lampoon\'s Vacation', Name: 'See the world\'s second-largest ball of twine', ItemType: 'Sightseeing', Cost: 0 },
    { _ref: 'National Lampoon\'s Vacation', Name: 'Lunch at Aunt Edna\'s', ItemType: 'Meal', Notes: 'Bring sandwiches.' },
    { _ref: 'The Lord of the Rings (Hobbiton)', Name: 'Hobbiton Movie Set tour', ItemType: 'Activity', Cost: 89 },
  ],
  'trips.bookings': [
    { _ref: 'The Shining (Overlook)', Name: 'Overlook Hotel, winter caretaker suite', ReservationType: 'Lodging', Status: 'Cancelled', Cost: 0, Notes: 'Changed our minds. Something about the hedge maze.' },
    { _ref: 'Planes, Trains and Automobiles', Name: 'Rental car, Wichita', ReservationType: 'Car Rental', Status: 'Confirmed', ConfirmationCode: 'MKR-3087', Cost: 214, IsPaid: 1, Notes: 'Make sure the car is actually in the lot.' },
    { _ref: 'The Polar Express', Name: 'Holiday train ride', ReservationType: 'Train', Status: 'Pending', Cost: 60, PartySize: 3 },
  ],
  'trips.packing': [
    { _ref: 'The Hitchhiker\'s Guide (towel)', Name: 'Towel', Category: 'Other', Quantity: 1, IsCarryOn: 1 },
    { _ref: 'National Lampoon\'s Vacation', Name: 'Sunscreen', Category: 'Toiletries', Quantity: 1 },
    { _ref: 'Planes, Trains and Automobiles', Name: 'Shower curtain rings', Category: 'Other', Quantity: 1, BagName: 'Trunk' },
  ],
  'trips.past': [
    { _ref: 'Planes, Trains and Automobiles', Name: 'Thanksgiving trip to Chicago', Status: 'Completed', Purpose: 'Family', EstimatedCost: 680, Notes: 'Took three days, a train, a bus and a burned-out car.' },
    { _ref: 'Tremors', Name: 'Camping in Perfection, Nevada', Status: 'Completed', Purpose: 'Leisure', EstimatedCost: 320, Notes: 'Stayed on the rocks.' },
  ],
  'websites.sites': [
    { _ref: 'Zombo.com', URL: 'https://www.example.com/zombo', Name: 'Anything is possible', Status: 'Live', Notes: 'Welcome. You can do anything. The only limit is yourself.' },
    { _ref: 'Space Jam', URL: 'https://www.example.com/space-jam', Name: 'Space Jam fan page (1996 layout)', Status: 'Retired', Notes: 'Still up somewhere. Starfield background.' },
  ],
  'websites.domains': [
    { _ref: 'Zombo.com', Name: 'example-zombo.com', IsAutoRenew: 1 },
    { _ref: 'Hackers (Gibson)', Name: 'garbage-file.example', IsAutoRenew: 0, Notes: 'Hack the planet.' },
  ],
  'organizations.all': [
    { _ref: 'Looney Tunes (Acme)', Name: 'Acme Corporation', OrganizationType: 'Company', CustomerSince: 1949, AccountLastFour: '0001', Notes: 'Rocket skates returned twice. Refund pending.' },
    { _ref: 'The Jetsons', Name: 'Spacely Space Sprockets', OrganizationType: 'Company', CustomerSince: 2062, Notes: 'Ordered a flying car part. Arrives in a capsule.' },
    { _ref: 'WALL-E (Buy n Large)', Name: 'Buy n Large', OrganizationType: 'Company', CustomerSince: 2008, Notes: 'Everything you need. Waste allocation not included.' },
  ],
};
