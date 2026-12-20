// Demo Mode's hand-picked rows (docs/demo.md), part 5: hobbies, home, legal, local, people and safety. See part1.js.

/** @type {Record<string, Record<string, any>[]>} */
export default {
  'crafts.projects': [
    { _ref: 'Doctor Who (scarf)', Name: 'Fourth Doctor scarf', Craft: 'Knitting', Status: 'In progress', Size: '12 feet so far', Notes: 'Garter stitch, seven colors. Would you like a jelly baby?' },
    { _ref: 'Portlandia', Name: 'Put a bird on it tote', Craft: 'Sewing', Status: 'Finished', Notes: 'Put a bird on it.' },
    { _ref: 'Minecraft', Name: 'Creeper desk lamp', Craft: '3D printing', Status: 'Ready', Designer: 'Mojang fan pattern', Notes: 'Doesn\'t explode. Tested twice.' },
  ],
  'crafts.stash': [
    { _ref: 'Doctor Who (scarf)', Name: 'Worsted wool, camel', SupplyType: 'Yarn', Quantity: 4, Unit: 'skeins', Color: 'Camel', YarnWeight: 'Worsted', Fiber: 'Wool', Cost: 28 },
    { _ref: 'Minecraft', Name: 'PLA filament, creeper green', SupplyType: 'Filament', Quantity: 1, Unit: 'kg spool', Color: 'Green', Brand: 'Hatchbox', Cost: 22 },
  ],
  'photography.gear': [
    { _ref: 'Rear Window', Name: 'Telephoto lens, 400mm', GearKind: 'Lens', PurchasePrice: 899, Notes: 'For birds. Not for looking at the neighbors.' },
    { _ref: 'Spider-Man (Daily Bugle)', Name: 'Mirrorless camera body', GearKind: 'Camera body', PurchasePrice: 1299, Notes: 'J. Jonah Jameson still wants pictures of Spider-Man.' },
  ],
  'photography.shoots': [
    { _ref: 'Spider-Man (Daily Bugle)', Title: 'Rooftop shots downtown', ShootType: 'Street', LocationText: 'Downtown rooftops', Status: 'Tentative', Notes: 'Bring a web-proof bag.' },
    { _ref: 'Close Encounters of the Third Kind', Title: 'Night sky at Devils Tower', ShootType: 'Astro', LocationText: 'Devils Tower, WY', Status: 'Confirmed', Notes: 'Five-note tune, just in case.' },
  ],
  'photography.spots': [
    { _ref: 'Close Encounters of the Third Kind', Name: 'Devils Tower overlook', PlaceName: 'Devils Tower, WY', BestTime: 'After dark, new moon', SpotKind: 'Night sky', Latitude: 44.5902, Longitude: -104.7146 },
    { _ref: 'The Goonies (Haystack Rock)', Name: 'Haystack Rock at low tide', PlaceName: 'Cannon Beach, OR', BestTime: 'Sunset at low tide', SpotKind: 'Sunset', Latitude: 45.8844, Longitude: -123.9686, Notes: 'Goonies never say die.' },
  ],
  'creative.works': [
    { _ref: 'Murder, She Wrote', Name: 'The Corpse Danced at Midnight', WorkType: 'Book', CreativeStatus: 'Revising', WordCount: 72000, TargetWordCount: 80000, Genre: 'Mystery', Notes: 'J.B. Fletcher swears it\'s fiction.' },
    { _ref: 'Misery', Name: 'Misery\'s Return', WorkType: 'Book', CreativeStatus: 'Drafting', WordCount: 18000, TargetWordCount: 90000, Genre: 'Romance', Notes: 'Number one fan is waiting. Very patiently.' },
  ],
  'creative.practice': [
    { _ref: 'Whiplash', Skill: 'Drums', Minutes: 60, Rating: 3, Notes: 'Not quite my tempo.' },
    { _ref: 'The Joy of Painting', Skill: 'Landscape painting', Minutes: 30, Rating: 5, Notes: 'Happy little trees. No mistakes, just happy accidents.' },
  ],
  'creative.submissions': [
    { _ref: 'Murder, She Wrote', Status: 'Sent', Fee: 0, Notes: 'Sent to the Cabot Cove Gazette.' },
    { _ref: 'Misery', Status: 'Declined', Fee: 3, Notes: 'They said "needs more cockadoodie car chases."' },
  ],
  'homes.lease': [
    { _ref: 'Friends', LandlordName: 'Mr. Treeger', LeaseType: 'Fixed term', MonthlyRent: 1450, RentDueDay: 1, LateFee: 50, SecurityDeposit: 1450, GraceDays: 5, PaymentMethod: 'Online portal', UtilitiesIncluded: 'Water, trash', Parking: 'Street' },
  ],
  'homes.homes': [
    { _ref: 'Friends', Name: 'Apartment 20', PlaceName: 'New York, NY', HomeType: 'Apartment', Ownership: 'Rent', Bedrooms: 2, Bathrooms: 1, SquareFeet: 900, YearBuilt: 1928 },
    { _ref: 'Home Alone', Name: 'The McCallister house', PlaceName: 'Winnetka, IL', HomeType: 'House', Ownership: 'Own', Bedrooms: 5, Bathrooms: 3.5, SquareFeet: 4200, YearBuilt: 1920 },
  ],
  'homes.rooms': [
    { _ref: 'Home Alone', Name: 'Basement', Floor: 'Basement', SquareFeet: 600, FlooringType: 'Concrete', Notes: 'The furnace is NOT alive. Probably.' },
    { _ref: 'Friends', Name: 'Living room', Floor: '5th', SquareFeet: 280, PaintColor: 'Lavender', FlooringType: 'Hardwood', Notes: 'Frame around the peephole stays.' },
  ],
  'homes.smart': [
    { _ref: '2001: A Space Odyssey', Name: 'Hallway smart speaker', DeviceType: 'Sensor', Platform: 'Matter', AppName: 'Home', Notes: 'Named it HAL. It won\'t open the pod bay doors.' },
    { _ref: 'Wallace & Gromit', Name: 'Front door smart lock', DeviceType: 'Lock', Platform: 'Matter', AppName: 'Home', Notes: 'Simpler than the Techno Trousers.' },
  ],
  'upkeep.upkeep': [
    { _ref: 'Home Improvement', Name: 'Change the furnace filter', IntervalDays: 90, Season: 'Any', DoneBy: 'Me', EstimatedCost: 15, Instructions: 'More power! Just kidding, a 16x25x1 filter.' },
    { _ref: 'Fargo', Name: 'Salt the front steps', IntervalDays: 7, Season: 'Winter', DoneBy: 'Someone in the house', Instructions: 'Rock salt by the door. Oh yah, you betcha.' },
  ],
  'upkeep.log': [
    { _ref: 'Home Improvement', Description: 'Fixed the garbage disposal', Kind: 'Repair', Cost: 0, Notes: 'Read the manual first this time. Al was right.' },
    { _ref: 'The Money Pit', Description: 'Bathtub fell through the floor (fixed)', Kind: 'Repair', Cost: 1850, Notes: 'Two weeks.' },
  ],
  'upkeep.appliances': [
    { _ref: 'Home Improvement', ApplianceType: 'Furnace', ModelNumber: 'BINFORD-6100', FilterSize: '16x25x1', ExpectedLifeYears: 18 },
    { _ref: 'The Jetsons', ApplianceType: 'Refrigerator', ModelNumber: 'RF-2062', ExpectedLifeYears: 14 },
  ],
  'upkeep.projects': [
    { _ref: 'Home Improvement', Name: 'Finish the garage workshop', Status: 'In Progress', Budget: 2500, ActualCost: 1900, Notes: 'Binford tools only.' },
    { _ref: 'The Money Pit', Name: 'Rebuild the staircase', Status: 'Planned', Budget: 8000, IsPermitRequired: 1 },
  ],
  'utilities.internet': [
    { _ref: 'The Net', PlanName: 'Fiber 500', Cost: 65, BillingFrequency: 'Monthly', Status: 'Active', SpeedPaidMbps: 500, SpeedMeasuredMbps: 462 },
  ],
  'utilities.utilities': [
    { _ref: 'Back to the Future (1.21 gigawatts)', UtilityType: 'Electric', AccountLastFour: '1955', PlanName: 'Standard residential', HasAutoPay: 1, IsActive: 1 },
    { _ref: 'The Simpsons (Springfield Nuclear)', UtilityType: 'Gas', AccountLastFour: '0742', HasBudgetBilling: 1, IsActive: 1 },
  ],
  'utilities.readings': [
    { _ref: 'Back to the Future (1.21 gigawatts)', Reading: 612, Unit: 'kWh', Cost: 88.4, Notes: 'Well under 1.21 gigawatts.' },
    { _ref: 'Back to the Future (1.21 gigawatts)', Reading: 704, Unit: 'kWh', Cost: 101.2, Notes: 'Space heater month.' },
  ],
  'belongings.items': [
    { _ref: 'A Christmas Story (leg lamp)', Name: 'Leg lamp', Category: 'Art', PurchasePrice: 0, EstimatedValue: 150, Condition: 'Good', Notes: 'A major award. Fra-gee-lay.' },
    { _ref: 'The Big Lebowski (rug)', Name: 'Persian-style area rug', Category: 'Furniture', PurchasePrice: 420, Condition: 'Good', Notes: 'Really ties the room together.' },
    { _ref: 'Cars', Name: 'Lightning McQueen die-cast car', Category: 'Art', PurchasePrice: 12, Condition: 'Like new', Notes: 'Ka-chow.' },
  ],
  'belongings.returns': [
    { _ref: 'Clueless', Name: 'Plaid yellow blazer', ReturnStatus: 'Returning', StoreName: 'Macy\'s', Amount: 89, ReturnReason: 'Way too Cher. As if!' },
    { _ref: 'Jingle All the Way', Name: 'Turbo-Man action figure (duplicate)', ReturnStatus: 'Refunded', StoreName: 'Toy store', Amount: 39.99, ReturnReason: 'Got two. It\'s Turbo time.' },
  ],
  'wardrobe.closet': [
    { _ref: 'Seinfeld (puffy shirt)', Name: 'Puffy shirt', ClothingType: 'Top', Color: 'White', Size: 'M', CareInstructions: 'Hand wash', Occasion: 'Never. I don\'t want to be a pirate.' },
    { _ref: 'The Wizard of Oz (slippers)', Name: 'Ruby red flats', ClothingType: 'Shoes', Color: 'Red', Size: '8', CareInstructions: 'Spot clean', Occasion: 'Going home' },
    { _ref: 'A Christmas Story (bunny suit)', Name: 'Pink bunny pajamas', ClothingType: 'Sleepwear', Color: 'Pink', Size: 'L', CareInstructions: 'Machine wash', Occasion: 'Gift from Aunt Clara' },
  ],
  'wardrobe.outfits': [
    { _ref: 'The Wizard of Oz (slippers)', Name: 'Gingham and ruby flats', Items: 'Blue gingham dress, ruby red flats', Occasion: 'Casual' },
    { _ref: 'The Matrix (outfit)', Name: 'Long black coat look', Items: 'Black trench coat, tiny sunglasses, black boots', Occasion: 'Formal' },
  ],
  'wardrobe.sizes': [
    { _ref: 'Green Lantern', SizeType: 'Ring', Size: '8', BrandNote: 'In brightest day, in blackest night. Size 8.' },
    { _ref: 'Cinderella (slipper)', SizeType: 'Shoe', Size: '6', BrandNote: 'Glass runs small.' },
  ],
  'mail.packages': [
    { _ref: 'Cast Away (FedEx)', Description: 'Box with wings on it', Carrier: 'FedEx', Status: 'In Transit', Direction: 'Sent', MailType: 'Package', PostageCost: 24.5 },
    { _ref: 'Postman Pat', Description: 'Birthday card for Ted Glen', Carrier: 'USPS', Status: 'Delivered', Direction: 'Sent', MailType: 'Card', PostageCost: 0.78 },
  ],
  'mail.letters': [
    { _ref: 'Harry Potter (Hogwarts letter)', Description: 'Acceptance letter (green ink)', FromName: 'Deputy Headmistress', Status: 'Delivered', LetterType: 'Personal', Direction: 'Received', MailType: 'Letter', Notes: 'Arrived by owl. Then 40 more.' },
    { _ref: 'Miracle on 34th Street (letters)', Description: 'Letters to Santa (bag of 20)', FromName: 'U.S. Post Office', Status: 'Delivered', LetterType: 'Notice', Direction: 'Received', MailType: 'Letter' },
  ],
  'mail.optouts': [
    { _ref: 'plain', Name: 'Prescreened credit offers', OptOutType: 'Credit offers', Status: 'Done', URL: 'https://www.optoutprescreen.com/', Notes: 'Good for five years.' },
    { _ref: 'plain', Name: 'National Do Not Call Registry', OptOutType: 'Phone calls', Status: 'Done', URL: 'https://www.donotcall.gov/' },
  ],
  'moving.boxes': [
    { _ref: 'Toy Story (moving)', BoxNumber: 1, Contents: 'Toys: cowboy, space ranger, piggy bank, dinosaur. Do NOT leave in the truck.', IsFragile: 1, IsOpenFirst: 1, ToRoomName: 'Andy\'s room' },
    { _ref: 'Toy Story (moving)', BoxNumber: 2, Contents: 'Kitchen: plates, mugs, coffee maker', IsFragile: 1, ToRoomName: 'Kitchen', WeightPounds: 28 },
  ],
  'moving.movers': [
    { _ref: 'Two Guys and a Truck', Name: 'Two Guys with a Truck Moving', QuoteAmount: 1850, QuoteType: 'Binding not to exceed', Deposit: 200 },
  ],
  'househunting.searches': [
    { _ref: 'The Amityville Horror', Name: 'Three bedrooms, no haunted history', ListingType: 'For Sale', MaxPrice: 375000, MinBedrooms: 3, MinBathrooms: 2, MustHaves: 'Garage, no voices telling us to get out', IsActive: 1 },
  ],
  'househunting.listings': [
    { _ref: 'The Amityville Horror', ListingURL: 'https://www.example.com/listings/112-ocean-ave', ListingType: 'For Sale', Price: 289000, Status: 'Active', Bedrooms: 5, Bathrooms: 3, SquareFeet: 3600, Description: 'Dutch colonial, waterfront, quarter-moon windows. Priced to move. Quickly.', Rating: 2 },
    { _ref: 'Poltergeist', ListingURL: 'https://www.example.com/listings/cuesta-verde', ListingType: 'For Sale', Price: 340000, Status: 'Pending', Bedrooms: 4, Bathrooms: 2.5, SquareFeet: 2400, Description: 'New planned community. Great TV reception.', Rating: 3 },
  ],
  'matters.matters': [
    { _ref: 'Better Call Saul', Name: 'Small claims: security deposit', MatterType: 'Dispute', Status: 'Open', MyRole: 'Plaintiff', OtherParty: 'Old landlord', Description: 'S\'all good, man. Kept the move-out photos.' },
  ],
  'matters.deadlines': [
    { _ref: 'Better Call Saul', Name: 'Hearing at the courthouse', DeadlineType: 'Hearing', Status: 'Upcoming', Location: 'Municipal court, room 3' },
    { _ref: 'Better Call Saul', Name: 'File photos as evidence', DeadlineType: 'Filing', Status: 'Done' },
  ],
  'matters.filings': [
    { _ref: 'Better Call Saul', Name: 'Small claims complaint', DocumentType: 'Filing', FileURL: 'https://www.example.com/files/complaint.pdf', FiledBy: 'Me' },
  ],
  'contracts.contracts': [
    { _ref: 'The Little Mermaid', Name: 'Voice-for-legs agreement', ContractType: 'Service Agreement', Status: 'Terminated', AutoRenews: 0, CancelHow: 'Kiss before sunset on day three', Notes: 'Read the fine print. Ursula wrote it.' },
    { _ref: 'Rumpelstiltskin', Name: 'Straw-into-gold services', ContractType: 'Vendor', Status: 'Active', AutoRenews: 1, RenewalNoticeDays: 3, CancelHow: 'Guess the vendor\'s name' },
  ],
  'contracts.obligations': [
    { _ref: 'Rumpelstiltskin', Description: 'Deliver first-born (disputed)', ResponsibleParty: 'Me', Status: 'Waived', Notes: 'Guessed the name. Contract void.' },
    { _ref: 'The Little Mermaid', Description: 'Return the voice in a seashell', ResponsibleParty: 'Other party', Status: 'Done' },
  ],
  'estate.documents': [
    { _ref: 'Knives Out', DocumentType: 'Will', Status: 'Signed', WhereKept: 'Lawyer\'s office, copy in the fire safe', StatePlaceName: 'Massachusetts', Notes: 'Read it in the library, with everyone present.' },
    { _ref: 'plain', DocumentType: 'Health care proxy', Status: 'Need' },
  ],
  'estate.beneficiaries': [
    { _ref: 'Knives Out', BeneficiaryType: 'Primary', SharePercent: 100, Relationship: 'Nurse and friend' },
  ],
  'estate.digital': [
    { _ref: 'plain', LegacySetting: 'Set', LegacyWish: 'Memorialize' },
    { _ref: 'plain', LegacySetting: 'Not set', LegacyWish: 'Download for family' },
  ],
  'immigration.cases': [
    { _ref: 'Coming to America', FormType: 'I-485', Status: 'Biometrics', NextStep: 'Biometrics appointment', ServiceCenter: 'National Benefits Center' },
  ],
  'immigration.status': [
    { _ref: 'Coming to America', DocumentType: 'Passport', DocumentLastFour: '1988', Category: 'Zamunda' },
  ],
  'transit.passes': [
    { _ref: 'Speed', Name: 'Bus pass', PassType: 'Transit', Balance: 42.5, HasAutoReload: 1, Fare: 2, CardLastFour: '2525' },
    { _ref: 'The Fast and the Furious', Name: 'E-ZPass', PassType: 'Toll tag', Balance: 31, HasAutoReload: 1 },
  ],
  'transit.routes': [
    { _ref: 'Speed', Name: 'Commute downtown', FromName: 'Home', ToName: 'Office', Modes: 'Bus', Minutes: 34, Notes: 'Pop quiz, hotshot: take the 2 if the 7 is late.' },
    { _ref: 'The Wizard of Oz (yellow brick road)', Name: 'Walk to the library', FromName: 'Home', ToName: 'Library', Modes: 'Walk', Minutes: 18, Notes: 'Follow the yellow-brick sidewalk.' },
  ],
  'outdoors.outings': [
    { _ref: 'The Blair Witch Project', Name: 'Burkittsville woods loop', OutingType: 'Hike', Miles: 6.2, Difficulty: 'Moderate', Rating: 2, Notes: 'Got turned around twice. Found stick figures. Left early.' },
    { _ref: 'A River Runs Through It', Name: 'Fly fishing the Blackfoot', OutingType: 'Fish', Miles: 2, Difficulty: 'Easy', Rating: 5 },
    { _ref: 'Stand by Me', Name: 'Railroad trail walk', OutingType: 'Hike', Miles: 8, Difficulty: 'Moderate', Rating: 4, Notes: 'Stayed off the trestle.' },
  ],
  'outdoors.plans': [
    { _ref: 'Friday the 13th', Name: 'Weekend at Camp Crystal Lake', TripKind: 'Camping', TrailheadName: 'Crystal Lake trailhead', Notes: 'Leave by Thursday. Just in case.' },
    { _ref: 'Wild (Cheryl Strayed)', Name: 'Pacific Crest Trail section hike', TripKind: 'Backpacking', TrailheadName: 'Bridge of the Gods', PermitNumber: 'PCT-2614' },
  ],
  'outdoors.gear': [
    { _ref: 'Frozen', Name: 'Zero-degree sleeping bag', OutdoorGearKind: 'Sleep', WeightOunces: 48, Notes: 'The cold never bothered me anyway. Except at night.' },
    { _ref: 'Wild (Cheryl Strayed)', Name: 'Backpack, 55 liters', OutdoorGearKind: 'Pack', WeightOunces: 40, Notes: 'Pack lighter than Monster.' },
  ],
  'habits.habits': [
    { _ref: 'Rocky (stairs)', Name: 'Run the stairs', Frequency: 'Weekdays', TargetPerPeriod: 1, Unit: 'run', ShowStreak: 1, Cue: 'After coffee', Why: 'Training montage, but slower.' },
    { _ref: 'The Karate Kid (balance)', Name: 'Balance practice', Frequency: 'Daily', TargetPerPeriod: 5, Unit: 'minutes', ShowStreak: 1, Cue: 'Before brushing teeth' },
    { _ref: 'Ted Lasso (biscuits)', Name: 'Bake for the neighbors', Frequency: 'Weekly', TargetPerPeriod: 1, Unit: 'batch', Cue: 'Sunday afternoon', Why: 'Biscuits with the boss.' },
  ],
  'habits.checkins': [
    { _ref: 'Rocky (stairs)', Amount: 1, Status: 'Done', Notes: 'Made it to the top. Arms up.' },
    { _ref: 'Rocky (stairs)', Amount: 0, Status: 'Skipped', Notes: 'Rain.' },
  ],
  'habits.challenges': [
    { _ref: 'Rocky (stairs)', Name: 'Thirty days of stairs', TargetCheckIns: 30, Status: 'Active', Reward: 'Cheesesteak' },
  ],
  'memories.photos': [
    { _ref: 'The Shining (photo)', FileName: 'July 4th Ball, 1921.jpg', Caption: 'Gold Room party. Who\'s that in front?', MediaType: 'Photo', Source: 'Scan' },
    { _ref: 'Stand by Me', FileName: 'Summer trip, the four of us.jpg', Caption: 'I never had any friends later on like the ones I had when I was twelve.', MediaType: 'Photo', Source: 'Phone' },
  ],
  'memories.albums': [
    { _ref: 'Stand by Me', Name: 'Summer of the trail walk', Description: 'Photos from the railroad trail.' },
    { _ref: 'Up (adventure book)', Name: 'My Adventure Book', Description: 'Stuff I\'m going to do. Plus the pages after.', IsShared: 1 },
  ],
  'memories.stories': [
    { _ref: 'Big Fish', FileName: 'The giant catfish story.m4a', Description: 'Dad tells the one about the fish no one could catch. Again.', PlaceName: 'Ashton, AL', MediaType: 'audio/mp4' },
  ],
  'preparedness.plan': [
    { _ref: 'Shaun of the Dead', MeetNearby: 'The Winchester (the pub)', MeetOutsideArea: 'Mom\'s house', EvacuationRoute: 'Out the back, through the garden, over the fence.', PetsPlan: 'Carrier by the door.', RadioStationName: 'NOAA Weather Radio' },
  ],
  'preparedness.kits': [
    { _ref: 'Shaun of the Dead', Name: 'Bottled water', KitName: 'Home', Quantity: 14, Unit: 'gallons', Category: 'Water' },
    { _ref: 'The Day After Tomorrow', Name: 'Hand-crank flashlight radio', KitName: 'Go-bag', Quantity: 1, Unit: 'each', Category: 'Light and power' },
    { _ref: 'Zombieland (rules)', Name: 'First aid kit', KitName: 'Car', Quantity: 1, Unit: 'kit', Category: 'First aid' },
  ],
  'preparedness.alarms': [
    { _ref: 'Backdraft', Name: 'Hallway smoke alarm', AlarmKind: 'Smoke' },
    { _ref: 'Backdraft', Name: 'Kitchen fire extinguisher', AlarmKind: 'Fire extinguisher' },
  ],
  'preparedness.prepare': [
    { _ref: 'Twister (prepare)', Name: 'Bike helmets in the basement', Quantity: 3, KeptAt: 'Basement shelf', ForHazards: 'Tornado', IsReady: 1 },
    { _ref: 'Dante\'s Peak', Name: 'N95 masks', Quantity: 10, KeptAt: 'Hall closet', ForHazards: 'Wildfire smoke, ash', IsReady: 1 },
  ],
  'alerts.settings': [
    { _ref: 'Sharknado', Name: 'Tornado warnings near home', WatchType: 'Weather', IsActive: 1 },
    { _ref: 'plain', Name: 'Boil water notice', WatchType: 'Words', IsActive: 1 },
  ],
  'scams.check': [
    { _ref: 'Nigerian prince email', Channel: 'Email', Summary: 'A prince needs help moving $14 million. Just send bank details.', WarningSigns: 'Stranger, urgency, money for you', Verdict: 'Likely scam', SenderName: 'Prince (no last name)' },
    { _ref: 'plain', Channel: 'Call', Summary: 'Caller says the "IRS" will arrest me unless I pay in gift cards.', WarningSigns: 'Gift cards, threats, caller ID spoofed', Verdict: 'Likely scam', AmountLost: 0, ReportedTo: 'reportfraud.ftc.gov' },
  ],
  'scams.recovery': [
    { _ref: 'Catch Me If You Can (fraud)', Title: 'Freeze credit at all three bureaus', Status: 'Done' },
    { _ref: 'Catch Me If You Can (fraud)', Title: 'Report to the FTC', Status: 'Open', Reference: 'IdentityTheft.gov' },
  ],
  'neighborhood.checklist': [
    { _ref: 'Home Alone (lights)', Title: 'Put porch lights on a timer', Status: 'Done', SafetyArea: 'Lighting', Notes: 'Makes it look like someone is home. No mannequins needed.' },
    { _ref: 'Rear Window (watch)', Title: 'Join the neighborhood watch', Status: 'Open', SafetyArea: 'Neighbors' },
  ],
  'friends.circles': [
    { _ref: 'Ernest P. Worrell', PersonID: 'Ernest P. Worrell', Circles: 'Close friends', ReachOutEveryDays: 14, WhatsNew: 'New job at the camp. Hey, Vern!', HowWeMet: 'Neighbors', Interests: 'Fishing, inventions' },
    { _ref: 'Bob\'s Burgers', PersonID: 'Tina Belcher', Circles: 'Friends', ReachOutEveryDays: 30, WhatsNew: 'Writing friend fiction', HowWeMet: 'Wonder Wharf' },
    { _ref: 'The Twilight Zone (Bemis)', PersonID: 'Henry Bemis', Circles: 'Acquaintances', ReachOutEveryDays: 90, WhatsNew: 'Finally has time enough to read', HowWeMet: 'The bank', Interests: 'Books. All of them.' },
  ],
  'friends.plans': [
    { _ref: 'Ernest P. Worrell', Title: 'Fishing with Ernest', WithPeople: 'Ernest P. Worrell', LocationText: 'Kamp Kikakee lake', Status: 'Confirmed', Notes: 'Knowwhutimean?' },
    { _ref: 'Bill & Ted\'s Excellent Adventure', Title: 'Band practice in the garage', WithPeople: 'Bill, Ted', LocationText: 'San Dimas', Status: 'Tentative', Notes: 'Be excellent to each other.' },
  ],
  'dating.dates': [
    { _ref: 'When Harry Met Sally', PersonName: 'Sally', MetVia: 'Friends', PlaceName: 'Katz\'s Delicatessen', Notes: 'I\'ll have what she\'s having.' },
    { _ref: 'Groundhog Day (date)', PersonName: 'Rita', MetVia: 'Work', PlaceName: 'Punxsutawney', Notes: 'Sweet vermouth on the rocks, with a twist. Third try went well.' },
  ],
  'dating.ideas': [
    { _ref: 'Dirty Dancing', Text: 'Take a dance class. Nobody puts Baby in a corner.', PriceLevel: '$$', Source: 'Movie night idea' },
    { _ref: 'Lady and the Tramp', Text: 'Spaghetti dinner, one long noodle', PriceLevel: '$', Source: 'Classic' },
    { _ref: 'Night at the Planetarium', Text: 'Free stargazing night at the observatory', PriceLevel: 'Free', Source: 'Library flyer' },
  ],
  'gatherings.events': [
    { _ref: 'The Great Gatsby (party)', Name: 'Roaring twenties New Year\'s party', EventType: 'Festival', PlaceName: 'Home', Budget: 400, Status: 'Scheduled', GuestCount: 30, Theme: 'Old sport chic' },
    { _ref: 'Clue', Name: 'Murder mystery dinner', EventType: 'Theater Performance', PlaceName: 'Home', Budget: 150, Status: 'Scheduled', GuestCount: 6, Theme: 'Mr. Boddy\'s mansion. Communism was just a red herring.' },
  ],
  'gatherings.guests': [
    { _ref: 'Clue', RSVP: 'Yes', PlusOnes: 0, Bringing: 'The candlestick', Notes: 'Comes as Colonel Mustard.' },
    { _ref: 'Clue', RSVP: 'Maybe', PlusOnes: 1, Bringing: 'Dessert', Notes: 'Mrs. White. Flames on the side of her face.' },
  ],
  'gatherings.timeline': [
    { _ref: 'Clue', Title: 'Hide the clue cards', Status: 'Open' },
    { _ref: 'The Great Gatsby (party)', Title: 'Order the champagne tower', Status: 'Done' },
  ],
  'security.accounts': [
    { _ref: 'WarGames (password)', Username: 'joshua', MFAEnabled: 1, MFAMethod: 'App', Status: 'Active', AccountType: 'Work', HasPasskey: 1, Notes: 'Old password was "Joshua." Changed it. Shall we play a game?' },
    { _ref: 'Spaceballs (12345)', Username: 'druidia', MFAEnabled: 1, MFAMethod: 'Security Key', Status: 'Active', AccountType: 'Bank', Notes: 'Was 1-2-3-4-5. Same as my luggage. Fixed.' },
  ],
  'security.brokers': [
    { _ref: 'Enemy of the State', Name: 'People-search site removal', OptOutType: 'Data broker', Status: 'To do', Notes: 'They know where I bought the lingerie.' },
    { _ref: 'plain', Name: 'Marketing mail opt-out', OptOutType: 'Junk mail', Status: 'Renew', URL: 'https://www.dmachoice.org/' },
  ],
  'digitallife.exports': [
    { _ref: 'The Social Network (export)', Platform: 'Facebook', StoredWhere: 'External drive', ExportFormat: 'ZIP', SizeGB: 2.4 },
    { _ref: 'You\'ve Got Mail', Platform: 'AOL Mail', StoredWhere: 'Cloud folder', ExportFormat: 'HTML', SizeGB: 0.3 },
  ],
  'digitallife.social': [
    { _ref: 'The Social Network (export)', Username: 'thefacebook', Status: 'Active', Visibility: 'Friends' },
    { _ref: 'Black Mirror (Nosedive)', Username: 'lacie.pound', Status: 'Closed', Visibility: 'Public' },
  ],
  'digitallife.screen': [
    { _ref: 'Black Mirror (Nosedive)', Hours: 21, TopApp: 'Photos', TargetHours: 14, Device: 'Phone', Pickups: 640 },
    { _ref: 'Ready Player One', Hours: 34, TopApp: 'OASIS', TargetHours: 20, Device: 'Headset', Pickups: 40 },
  ],
};
