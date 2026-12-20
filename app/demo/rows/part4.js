// Demo Mode's hand-picked rows (docs/demo.md), part 4: business, work, family, government and health. See part1.js.

/** @type {Record<string, Record<string, any>[]>} */
export default {
  'files.vault': [
    { _ref: 'Indiana Jones (Raiders)', FileName: 'Warehouse receipt, crate 9906753.pdf', DocumentType: 'Receipt', IssuerName: 'Government Warehouse', OriginalLocation: 'Top men are working on it', Notes: 'Who? Top. Men.' },
    { _ref: 'National Treasure', FileName: 'Declaration of Independence (back side).jpg', DocumentType: 'Record', IssuerName: 'National Archives', OriginalLocation: 'Desk drawer', Notes: 'A gift-shop copy. Lemon juice not applied.' },
    { _ref: 'Beetlejuice', FileName: 'Handbook for the Recently Deceased.pdf', DocumentType: 'Policy', IssuerName: 'Afterlife caseworker office', OriginalLocation: 'Attic', Notes: 'Reads like stereo instructions.' },
  ],
  'clients.clients': [
    { _ref: 'Batman (Wayne Enterprises)', Name: 'Wayne Enterprises', BillingEmail: 'accounts@example.com', PaymentTermsDays: 30, Status: 'Active', PaymentMethod: 'Bank transfer (ACH)', DefaultRate: 150, Notes: 'Pays on time. Odd hours. Asks for a lot of gadgets.' },
    { _ref: 'Iron Man', Name: 'Stark Industries', BillingEmail: 'billing@example.com', PaymentTermsDays: 15, Status: 'Active', PaymentMethod: 'Card', DefaultRate: 175 },
    { _ref: 'The Terminator (Cyberdyne)', Name: 'Cyberdyne Systems', PaymentTermsDays: 45, Status: 'Inactive', PaymentMethod: 'Check', Notes: 'Stopped after the Skynet project. Bad vibes.' },
  ],
  'clients.time': [
    { _ref: 'Batman (Wayne Enterprises)', ClientID: 'Wayne Enterprises', Hours: 3.5, Description: 'Grappling gun design review', IsBillable: 1, Task: 'Design', Rate: 150 },
    { _ref: 'Iron Man', ClientID: 'Stark Industries', Hours: 2, Description: 'Arc reactor brochure copy', IsBillable: 1, Task: 'Writing', Rate: 175 },
    { _ref: 'Batman (Wayne Enterprises)', ClientID: 'Wayne Enterprises', Hours: 1, Description: 'Call with Mr. Fox about the new car', IsBillable: 0, Task: 'Meetings' },
  ],
  'clients.rates': [
    { _ref: 'Iron Man', Name: 'Consulting', RateType: 'Hourly', Amount: 175, Unit: 'hour', IsActive: 1 },
    { _ref: 'Batman (Wayne Enterprises)', Name: 'Gadget design, per project', RateType: 'Flat', Amount: 4500, Unit: 'project', IsActive: 1, Description: 'Bat-themed branding costs extra.' },
  ],
  'invoices.invoices': [
    { _ref: 'Iron Man', InvoiceNumber: 'INV-1963', ClientID: 'Stark Industries', Total: 5250, Status: 'Paid', Terms: 'Net 30' },
    { _ref: 'Iron Man', InvoiceNumber: 'INV-2008', ClientID: 'Stark Industries', Total: 350, Status: 'Sent', Terms: 'Net 15' },
  ],
  'invoices.estimates': [
    { _ref: 'Iron Man', EstimateNumber: 'EST-3000', ClientID: 'Stark Industries', Total: 3000, Status: 'Sent', Scope: 'Suit design brochure, three versions. "I love you 3000."' },
    { _ref: 'Iron Man', EstimateNumber: 'EST-0052', ClientID: 'Stark Industries', Total: 1800, Status: 'Accepted', Scope: 'Suit paint, hot rod red.' },
  ],
  'invoices.payments': [
    { _ref: 'Iron Man', Amount: 5250, Method: 'Bank Transfer', Reference: 'JARVIS sent it' },
  ],
  'invoices.expenses': [
    { _ref: 'Ghost World', PayeeName: 'Office Depot', Amount: 42.18, ScheduleCLine: 'Office', PaymentMethod: 'Card', BusinessPercent: 100, Notes: 'Printer ink. Again.' },
    { _ref: 'Ghost World', PayeeName: 'Adobe', Amount: 59.99, ScheduleCLine: 'Software', PaymentMethod: 'Card', BusinessPercent: 100 },
  ],
  'inventory.items': [
    { _ref: 'Gilmore Girls (Doose)', SKU: 'DM-001', Name: 'Doose\'s Market tote bag', UnitCost: 4, Price: 15, QuantityOnHand: 22, ReorderPoint: 5, Unit: 'each', Category: 'Bags', IsActive: 1 },
    { _ref: 'Stranger Things', SKU: 'SA-1985', Name: 'Scoops Ahoy sailor hat pin', UnitCost: 1.5, Price: 9, QuantityOnHand: 64, ReorderPoint: 10, Unit: 'each', Category: 'Pins', IsActive: 1 },
  ],
  'inventory.sales': [
    { _ref: 'Stranger Things', SalePrice: 9, MarketplaceFees: 0.9, ShippingCost: 1.2, Quantity: 1, Marketplace: 'Etsy', BuyerName: 'Steve H.' },
    { _ref: 'Gilmore Girls (Doose)', SalePrice: 30, Quantity: 2, Marketplace: 'Craft fair', BuyerName: 'Kirk G.' },
  ],
  'operations.registrations': [
    { _ref: 'Arrested Development (banana stand)', Name: 'Bluth\'s Original Frozen Banana', RegistrationType: 'Trade name (DBA)', StatePlaceName: 'California', Fee: 25, Notes: 'There\'s always money in the banana stand.' },
    { _ref: 'Arrested Development (banana stand)', Name: 'Banana stand LLC', RegistrationType: 'LLC', StatePlaceName: 'California', Fee: 70 },
  ],
  'operations.insurance': [
    { _ref: 'Scooby-Doo', Name: 'Mystery Machine van', PolicyType: 'Auto', Premium: 48, BillingFrequency: 'Monthly', CoverageAmount: 100000, ProviderOrganizationID: 'Coolsville Insurance' },
  ],
  'profile.contact': [
    { _ref: 'Zoolander (profile)', Name: 'Derek Zoolander', KnownBy: 'Derek', WorkAuthorization: 'US citizen', ClearanceLevel: 'None' },
  ],
  'profile.titles': [
    { _ref: 'Brooklyn Nine-Nine', OccupationRole: 'Target', Headline: 'Detective. Cool cool cool cool cool.', IsPrimary: 0 },
    { _ref: 'Zoolander (profile)', OccupationRole: 'Current', Headline: 'Professional model. Center for Kids Who Can\'t Read Good.', IsPrimary: 1 },
  ],
  'profile.experience': [
    { _ref: 'Quantum Leap', JobTitle: 'Physicist', OrganizationID: 'Project Quantum Leap', EmploymentType: 'Full-time', PlaceName: 'Stallion\'s Gate, NM', Description: 'Led the time travel project. Oh, boy.' },
    { _ref: 'Big', JobTitle: 'VP of product development', OrganizationID: 'MacMillan Toy Company', EmploymentType: 'Full-time', PlaceName: 'New York, NY', Description: 'Played the giant floor piano with the CEO. Got promoted.' },
  ],
  'profile.skills': [
    { _ref: 'Napoleon Dynamite (skills)', SkillID: 'Nunchuck skills', Proficiency: 'Advanced', YearsOfExperience: 4 },
    { _ref: 'Big', SkillID: 'Product testing', Proficiency: 'Expert', YearsOfExperience: 12 },
  ],
  'profile.languages': [
    { _ref: 'Dora the Explorer', LanguageID: 'es', Proficiency: 'Conversational', TestedWith: 'Duolingo' },
    { _ref: 'Inglourious Basterds', LanguageID: 'it', Proficiency: 'Basic', TestedWith: 'Buongiorno test (failed)' },
  ],
  'profile.licenses': [
    { _ref: 'plain', JurisdictionName: 'Ohio', Status: 'Earned', CEHoursRequired: 8 },
  ],
  'profile.certifications': [
    { _ref: 'plain', Status: 'In Progress' },
  ],
  'work.job': [
    { _ref: 'The IT Crowd', OrganizationID: 'Reynholm Industries', JobTitle: 'IT support', WorkArrangement: 'On-site', EmploymentType: 'Full-time', Department: 'IT (basement, have you tried turning it off and on again?)' },
  ],
  'work.benefits': [
    { _ref: 'The IT Crowd', Name: 'Health plan', BenefitType: 'Health', Election: 'PPO', CoverageLevel: 'Just me', EmployeeCostPerYear: 1800, EmployerValuePerYear: 7200, ProviderName: 'Reynholm Health' },
    { _ref: 'The IT Crowd', Name: '401(k) match', BenefitType: 'Retirement', Election: '6% with 4% match', EmployerValuePerYear: 2400 },
  ],
  'work.timeoff': [
    { _ref: 'Ferris Bueller (sick day)', TimeOffType: 'Sick', Hours: 8, Status: 'Taken', Notes: 'Ninth sick day this semester. Very convincing.' },
    { _ref: 'Holiday Inn', TimeOffType: 'Vacation', Hours: 40, Status: 'Approved', Notes: 'A week at the lake.' },
  ],
  'work.reviews': [
    { _ref: 'The IT Crowd', Rating: 'Exceeds expectations', RaisePercent: 3, Feedback: 'Fixed the internet (the black box). Fewer fires this year.', Goals: 'Answer the phone more. Fire extinguisher training.', ReviewPeriod: 'Last year' },
  ],
  'work.wins': [
    { _ref: 'Apollo 13', Name: 'Fit a square filter into a round hole', AchievementType: 'Accomplishment', Description: 'Built a CO2 scrubber from a sock, a hose and duct tape. Failure was not an option.' },
    { _ref: 'Hidden Figures', Name: 'Checked the launch math by hand', AchievementType: 'Project', Description: 'The astronaut asked for the numbers from the person, not the computer.' },
  ],
  'work.oneonones': [
    { _ref: 'Office Space (Lumbergh)', Name: 'One-on-one with Bill', Content: 'Yeah, if you could come in on Saturday, that would be great.', ActionItems: 'Find the red stapler. New cover sheets on TPS reports.' },
  ],
  'household.chores': [
    { _ref: 'The Karate Kid', Name: 'Wax the car', Frequency: 'Monthly', Points: 10, Instructions: 'Wax on, wax off. Circles. Breathe.' },
    { _ref: 'The Brady Bunch', Name: 'Dishes', Frequency: 'Daily', Points: 3, Instructions: 'Alice says rinse first.' },
    { _ref: 'Cinderella', Name: 'Sweep the fireplace', Frequency: 'Weekly', Points: 5, Instructions: 'Done by midnight.' },
  ],
  'household.allowance': [
    { _ref: 'Richie Rich', Amount: 5, Jar: 'Save', EntryType: 'Allowance', Reason: 'Weekly allowance' },
    { _ref: 'The Karate Kid', Amount: 3, Jar: 'Spend', EntryType: 'Chore pay', Reason: 'Waxed the car. Painted the fence too.' },
  ],
  'parenting.pregnancy': [
    { _ref: 'Juno', BirthPlaceName: 'Riverside Hospital', Notes: 'Baby is the size of a navel orange. Everything is fine, homeskillet.', BirthPlan: 'Hospital birth. Music: something by the Moldy Peaches.' },
  ],
  'parenting.kids': [
    { _ref: 'Calvin and Hobbes', Name: 'Calvin', KnownBy: 'Spaceman Spiff', Allergies: 'None', ShirtSize: 'Youth M', ShoeSize: 'Youth 2', MedicalNotes: 'Insists his tiger is real. Tiger is fine.' },
    { _ref: 'Matilda (kid)', Name: 'Matilda', Allergies: 'Peanuts', ShirtSize: 'Youth S', ShoeSize: 'Youth 13' },
  ],
  'parenting.checkups': [
    { _ref: 'Calvin and Hobbes', Status: 'Completed', VisitAge: '6 years', WeightLb: 46, HeightInches: 45, Notes: 'Dr. said no more jumping off the wagon.' },
    { _ref: 'Matilda (kid)', Status: 'Scheduled', VisitAge: '5 years', Notes: 'Bring her library book.' },
  ],
  'parenting.milestones': [
    { _ref: 'Calvin and Hobbes', Milestone: 'Built a snowman army', Area: 'Thinking', AgeMonths: 72, Notes: 'Deranged mutant killer monster snow goons. Very creative.' },
    { _ref: 'Matilda (kid)', Milestone: 'Read a whole chapter book alone', Area: 'Language', AgeMonths: 48 },
  ],
  'parenting.childcare': [
    { _ref: 'Mary Poppins', OrganizationID: 'Cherry Tree Lane Nanny Agency', CareType: 'Nanny', WeeklyCost: 520, Schedule: 'Weekdays 8 AM to 5 PM, until the wind changes', ApprovedPickup: 'Bert' },
    { _ref: 'Daddy Day Care', OrganizationID: 'Daddy Day Care', CareType: 'Center', WeeklyCost: 240, Schedule: 'Weekdays 7:30 AM to 6 PM' },
  ],
  'parenting.activities': [
    { _ref: 'The Bad News Bears', OrganizationID: 'North Valley Little League', Activity: 'Baseball', Schedule: 'Saturdays 9 AM', Cost: 85, Credential: 'Other' },
    { _ref: 'School of Rock', OrganizationID: 'Horace Green Prep', Activity: 'Band', Schedule: 'Tuesdays after school', Cost: 0, Credential: 'Other' },
  ],
  'caregiving.recipients': [
    { _ref: 'The Golden Girls', Name: 'Sophia Petrillo', Relationship: 'Grandmother', LivingSituation: 'With family', Mobility: 'Cane', Diet: 'Low salt. Will still ask for cheesecake.', Conditions: 'High blood pressure', HasAdvanceDirective: 1 },
    { _ref: 'Up (Carl)', Name: 'Carl Fredricksen', Relationship: 'Neighbor', LivingSituation: 'Own home', Mobility: 'Walker', Diet: 'Soft foods' },
  ],
  'caregiving.log': [
    { _ref: 'The Golden Girls', EntryType: 'Visit', Mood: 'Good', Ate: 'Most', Notes: 'Told a Picture it: Sicily, 1922 story. Twice.', Minutes: 90 },
    { _ref: 'Up (Carl)', EntryType: 'Call', Mood: 'Okay', Notes: 'Says the house is fine. Asked about the balloons.', Minutes: 15 },
  ],
  'caregiving.schedule': [
    { _ref: 'The Golden Girls', Title: 'Drive Sophia to the doctor', LocationText: 'Shady Pines Medical Center', Status: 'Confirmed', PrepTasks: 'Bring the medication list and her purse.' },
    { _ref: 'Up (Carl)', Title: 'Lunch with Carl', Status: 'Tentative' },
  ],
  'familytree.family': [
    { _ref: 'The Addams Family (tree)', RelationshipType: 'Sibling', Notes: 'Wednesday and Pugsley. Keep them apart near the electric chair.' },
    { _ref: 'The Munsters', RelationshipType: 'Parent', Notes: 'Grandpa says he\'s 378.' },
  ],
  'familytree.sources': [
    { _ref: 'Roots', Title: 'Ship manifest, 1767', SourceType: 'Immigration Record', Repository: 'National Archives', PlaceName: 'Annapolis, MD' },
    { _ref: 'The Munsters', Title: '1313 Mockingbird Lane deed', SourceType: 'Vital Record', Repository: 'County recorder', PlaceName: 'Mockingbird Heights' },
  ],
  'familytree.trees': [
    { _ref: 'The Munsters', Name: 'Munster family tree', Visibility: 'Private', Description: 'Both sides, back to Transylvania.' },
  ],
  'familytree.dna': [
    { _ref: 'Star Wars (Vader)', MatchName: 'L. Skywalker', SharedCentimorgans: 3450, PredictedRelationship: 'Parent or child', Side: 'Father\'s side', Notes: 'Search your feelings. You know it to be true.' },
    { _ref: 'The Parent Trap', MatchName: 'H. Parker', SharedCentimorgans: 3600, PredictedRelationship: 'Identical twin', Side: 'Both', Notes: 'Met at summer camp. Plotting.' },
  ],
  'retirement.retirement': [
    { _ref: 'Futurama', Name: 'Fry\'s old savings, 401(k)', RetirementPlanType: '401(k)', ContributionPercent: 6, EmployerMatch: '50% up to 6%', ContributionType: 'Pre-tax', Balance: 48200, InvestedIn: '93 cents and 1,000 years of interest' },
    { _ref: 'Futurama', Name: 'Roth IRA', RetirementPlanType: 'Roth IRA', ContributionType: 'Roth', Balance: 15400 },
  ],
  'retirement.ssa': [
    { _ref: 'About Schmidt', Name: 'Social Security', ExpectedAmount: 2150, ClaimAge: 67, AmountAt62: 1500, AmountAtFRA: 2150, AmountAt70: 2670, Notes: 'Retired from Woodmen of the World Insurance. Now what?' },
  ],
  'retirement.pensions': [
    { _ref: 'About Schmidt', Name: 'Insurance company pension', PensionType: 'Monthly for life', ExpectedAmount: 820, SurvivorPercent: 50, HasCOLA: 0 },
  ],
  'giving.donations': [
    { _ref: 'It\'s Always Sunny (Kitten Mittens)', Amount: 25, Method: 'Card', Purpose: 'Animal shelter: cat supplies', IsTaxDeductible: 1, IsRecurring: 1 },
    { _ref: 'Arthur', Amount: 50, Method: 'Bank Transfer', Purpose: 'Library book drive', IsTaxDeductible: 1, InHonorOf: 'Having fun isn\'t hard when you\'ve got a library card' },
  ],
  'giving.charities': [
    { _ref: 'Ace Ventura', Name: 'Shady Acres Animal Rescue', Cause: 'Animals' },
    { _ref: 'Reading Rainbow', Name: 'Reading Rainbow Literacy Fund', Cause: 'Education' },
  ],
  'giving.volunteering': [
    { _ref: 'Ace Ventura', Status: 'Signed Up', Hours: 3, Role: 'Dog walker', MilesDriven: 6 },
    { _ref: 'Reading Rainbow', Status: 'Attended', Hours: 2, Role: 'Story time reader' },
  ],
  'politics.debates': [
    { _ref: 'Veep', Name: 'Vice presidential debate', ParticipantNames: 'Selina Meyer, the other one', HostName: 'Moderator', BroadcastNetwork: 'Public TV', Notes: 'Watch for the word "momentum."' },
  ],
  'politics.ideologies': [
    { _ref: 'Star Trek (Federation)', Name: 'Post-scarcity economics', Description: 'An economy where most things are cheap or free to make, so work is for its own sake. Popular on starships.' },
    { _ref: 'Utopia (Thomas More)', Name: 'Utopianism', Description: 'Planning an ideal society. The word means "no place."' },
  ],
  'politics.parties': [
    { _ref: 'Monty Python (Silly Party)', Abbreviation: 'SP', Color: 'Yellow' },
  ],
  'politics.policies': [
    { _ref: 'Bill Nye the Science Guy', Name: 'Science funding in schools', Topic: 'Education', IsFollowing: 1, MyView: 'More labs, fewer lectures. Science rules.' },
    { _ref: 'WALL-E', Name: 'Recycling and landfill rules', Topic: 'Environment', IsFollowing: 1, MyView: 'Fewer trash towers, please.' },
  ],
  'politics.rights': [
    { _ref: '12 Angry Men', Name: 'Jury duty: what you\'re owed', Topic: 'Worker', PlaceName: 'Ohio', Summary: 'Employers can\'t fire you for jury service. Pay depends on the county.' },
    { _ref: 'The Rainmaker', Name: 'Appealing an insurance denial', Topic: 'Health Care', PlaceName: 'United States', Summary: 'You can ask for an internal appeal, then an outside review.' },
  ],
  'benefits.cases': [
    { _ref: 'plain', Program: 'SNAP', CaseNumberLastFour: '4821', Status: 'Active', Amount: 292, PayFrequency: 'Monthly', CaseworkerName: 'County office' },
  ],
  'benefits.papers': [
    { _ref: 'Brazil (Form 27B/6)', Title: 'Send Form 27B/6', Status: 'Waiting', PaperKind: 'Recertification form', SendTo: 'Central Services', SentHow: 'Mail' },
    { _ref: 'Asterix (Pass A-38)', Title: 'Get Pass A-38', Status: 'Open', PaperKind: 'Other', SendTo: 'The Place That Sends You Mad', SentHow: 'In person' },
  ],
  'service.record': [
    { _ref: 'M*A*S*H', Branch: 'Army', DischargeType: 'Honorable', FinalRank: 'Captain', Component: 'Active duty', Deployments: '4077th Mobile Army Surgical Hospital, Korea', HasVAHealthCare: 1 },
  ],
  'service.claims': [
    { _ref: 'M*A*S*H', ClaimType: 'Education (GI Bill)', Status: 'Filed', NextStep: 'Wait for the letter. Write back to Sidney.' },
  ],
  'medicines.medicines': [
    { _ref: 'Mary Poppins (spoonful)', MedicationID: 'Amoxicillin', Dosage: '500 mg', Frequency: 'Three Times Daily', Status: 'Active', Strength: '500 mg', Form: 'Capsule', Instructions: 'With food. A spoonful of sugar is optional.' },
    { _ref: 'Limitless', MedicationID: 'Ibuprofen', Dosage: '200 mg', Frequency: 'As Needed', Status: 'Active', Strength: '200 mg', Form: 'Tablet', Instructions: 'Does not unlock 100% of your brain. Sadly.' },
  ],
  'medicines.doses': [
    { _ref: 'Mary Poppins (spoonful)', Status: 'Taken' },
    { _ref: 'Mary Poppins (spoonful)', Status: 'Missed' },
  ],
  'medicines.conditions': [
    { _ref: 'Monk (allergy)', Name: 'Penicillin allergy', ConditionType: 'Allergy', Severity: 'Moderate', Reaction: 'Rash', Status: 'Active' },
    { _ref: 'Bubble Boy', Name: 'Seasonal allergies', ConditionType: 'Allergy', Severity: 'Mild', Reaction: 'Sneezing', Status: 'Managed', Notes: 'Not living in a bubble. Yet.' },
  ],
  'medicines.vaccines': [
    { _ref: 'Outbreak', VaccineName: 'Flu shot', DoseNumber: 1, Site: 'Left arm', Manufacturer: 'Sanofi' },
    { _ref: '28 Days Later', VaccineName: 'Tetanus (Tdap)', DoseNumber: 1, Site: 'Right arm' },
  ],
  'medicines.pharmacies': [
    { _ref: 'It\'s a Wonderful Life', IsFavorite: 1, Hours: '9 AM to 9 PM', Notes: 'Mr. Gower checks every label twice.' },
  ],
  'vision.exams': [
    { _ref: 'Mr. Magoo', AppointmentType: 'Eye Exam', Status: 'Scheduled', Reason: 'Annual exam', Copay: 20, Notes: 'Bring the old glasses. If I can find them.' },
  ],
  'vision.rx': [
    { _ref: 'Mr. Magoo', PrescriptionType: 'Glasses', RightSphere: -4.25, RightCylinder: -0.5, RightAxis: 90, LeftSphere: -4, LeftCylinder: -0.75, LeftAxis: 85, PupillaryDistanceMm: 63 },
  ],
  'vision.aids': [
    { _ref: 'The Blues Brothers', Name: 'Black wayfarer sunglasses', AidKind: 'Sunglasses', PurchasePrice: 35, StoreName: 'Mall kiosk' },
    { _ref: 'Where\'s Waldo?', Name: 'Round wire frames', AidKind: 'Glasses', PurchasePrice: 140, StoreName: 'Warby Parker' },
  ],
  'recovery.days': [
    { _ref: 'Mad Men (no smoking)', Name: 'Smoke-free', HabitType: 'Break', SavedPerDay: 11, Why: 'The office stopped looking like 1962.' },
  ],
  'recovery.cravings': [
    { _ref: 'Mad Men (no smoking)', Intensity: 4, Trigger: 'Coffee after lunch', WhatHelped: 'Walked around the block', Situation: 'At work', Feelings: 'Stressed', Outcome: 'Rode it out' },
    { _ref: 'Mad Men (no smoking)', Intensity: 2, Trigger: 'Long drive', WhatHelped: 'Gum and a podcast', Situation: 'Out', Feelings: 'Bored', Outcome: 'Used a coping skill' },
  ],
  'recovery.meetings': [
    { _ref: 'plain', Name: 'Tuesday night SMART Recovery', MeetingSchedule: 'Tuesdays, 7 PM', Format: 'Hybrid', PlaceName: 'Columbus, OH', Program: 'SMART Recovery' },
  ],
  'reproductive.cycle': [
    { _ref: 'plain', Flow: 'Medium', Symptoms: 'Cramps', Mood: 'Okay' },
    { _ref: 'plain', Flow: 'Light', Mood: 'Good' },
  ],
  'reproductive.contraception': [
    { _ref: 'plain', MethodKind: 'Pill' },
  ],
  'reproductive.screenings': [
    { _ref: 'plain', AppointmentType: 'Checkup', Status: 'Scheduled', Reason: 'Annual exam' },
  ],
  'access.needs': [
    { _ref: 'Daredevil', Area: 'Vision', Accommodation: 'Screen reader and large-print forms', AppliesTo: 'Work, bank, doctor\'s office' },
    { _ref: 'Children of a Lesser God', Area: 'Hearing', Accommodation: 'ASL interpreter for appointments', AppliesTo: 'Doctor, school meetings' },
  ],
  'access.equipment': [
    { _ref: 'X-Men (Professor X)', Name: 'Lightweight wheelchair', EquipmentKind: 'Wheelchair', SupplierName: 'Mobility Plus', CoveredBy: 'Insurance, 80%', Notes: 'Hover version not available yet.' },
    { _ref: 'Children of a Lesser God', Name: 'Behind-the-ear hearing aids', EquipmentKind: 'Hearing aid', SupplierName: 'Hear Well Audiology', CoveredBy: 'Paid out of pocket' },
  ],
  'access.requests': [
    { _ref: 'Daredevil', Title: 'Ask HR for screen reader software', Status: 'Waiting', Notes: 'Sent the form Monday.' },
  ],
};
