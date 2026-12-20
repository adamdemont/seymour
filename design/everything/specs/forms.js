// FORMS PASS (Dec 20, Adam: "forms need way more work to be ready with pre-loaded data for dropdowns
// and lookups, and for the aesthetics and number of relevant form fields for each form"). Each module's
// expert team sat with form and UX designers and went through every add form, one at a time: what would
// a professional in that field expect to write down, what should be picked from a standard list instead
// of typed, and what can be filled in from free data. The columns below are what they added. Layout,
// lists by column, defaults, units and tidying come from the form engine (app/form-smart.js); lookups
// and autofill from app/spec/form-rules.js. Nothing secret (last four only), $0.
//
// Column flags as everywhere: req, list (on the card), adv (under More details), new (not in commons
// yet: sent to the commons thread as a gap), priv (sensitive).
SEY.deepen([
  // ------------------------------------------------------------------------------------ Core
  { to: 'core.organizations',
    team: [{ who: 'Records manager and customer-service advocate (forms pass)', says: ['An organization card is what you reach for when something goes wrong: the phone that gets a person, the account it knows you by, and where to complain.'],
      changed: ['Organizations: main phone, email, mailing address, your account (last four), customer since, and notes.'] }],
    cols: { all: [['Phone', 'phone', 'Main phone', 'The number that reaches a person.', 'list new'], ['Email', 'email', 'Email', '', 'new'], ['AddressText', 'text', 'Mailing address', 'Where letters to them go.', 'new'],
      ['AccountLastFour', 'last4', 'Your account (last 4)', 'Only the last four characters are kept.', 'new'], ['CustomerSince', 'year', 'Customer since', '', 'new'], ['Notes', 'long', 'Notes', '', 'new']] } },
  { to: 'core.files',
    cols: { vault: [['IssuerName', 'text', 'Issued by', 'The agency, bank or office that gave it.', 'new'], ['ExpirationDate', 'date', 'Expires', 'Renewal reminders come from this.', 'list new'], ['TagsText', 'tags', 'Tags', '', 'new'], ['Notes', 'long', 'Notes', '', 'new']] } },
  // ------------------------------------------------------------------------------------ Business
  { to: 'business.clients',
    team: [{ who: 'Small-business bookkeeper and freelancer coach (forms pass)', says: ['An invoice is only as good as the client record behind it: the billing contact, address and how they pay.', 'Every time entry needs a rate, or it can never become an invoice line.'],
      changed: ['Clients: billing contact name, phone, address, preferred payment method, default rate. Time: rate, task and invoiced flag. Rates: unit and description.'] }],
    cols: {
      clients: [['BillingPhone', 'phone', 'Billing phone', '', 'new'], ['BillingAddress', 'text', 'Billing address', 'Printed on invoices.', 'new'], ['PaymentMethod', 'pick:Bank transfer (ACH)|Check|Card|PayPal|Venmo|Zelle|Cash|Other', 'Pays by', '', 'new'],
        ['DefaultRate', 'money', 'Default hourly rate', 'Starts each time entry for this client.', 'new'], ['ClientSinceDate', 'date', 'Client since', '', 'new'], ['Notes', 'long', 'Notes', '', 'new']],
      time: [['Task', 'text', 'Task or project', '', 'new'], ['Rate', 'money', 'Rate per hour', 'From the client\'s default rate; change it for this entry if needed.', 'new'], ['IsInvoiced', 'bool', 'Invoiced', '', 'new']],
      rates: [['Unit', 'pick:hour|day|project|item|word|page|month', 'Per', '', 'new'], ['Description', 'text', 'What it covers', '', 'new']] } },
  { to: 'business.invoices',
    cols: {
      invoices: [['Subtotal', 'money', 'Subtotal', '', 'new'], ['TaxTotal', 'money', 'Sales tax', '', 'new'], ['Discount', 'money', 'Discount', '', 'new'], ['Terms', 'pick:Due on receipt|Net 7|Net 15|Net 30|Net 45|Net 60', 'Terms', '', 'new'],
        ['PONumber', 'text', 'Client PO number', '', 'new'], ['SentDate', 'date', 'Sent', '', 'new'], ['Notes', 'long', 'Notes to the client', 'Printed at the bottom of the invoice.', 'new']],
      estimates: [['IssueDate', 'date', 'Issued', '', 'new'], ['Scope', 'long', 'Scope of work', '', 'new'], ['Notes', 'long', 'Notes', '', 'new']],
      payments: [['Reference', 'text', 'Check or transaction number', '', 'new'], ['Fee', 'money', 'Processing fee', 'What the payment service kept.', 'new']],
      expenses: [['Category', 'text', 'Category', '', 'new'], ['PaymentMethod', 'pick:Card|Bank transfer|Cash|Check|PayPal|Other', 'Paid with', '', 'new'], ['BusinessPercent', 'pct', 'Business use', 'For things used partly for business (a phone, a car).', 'new'], ['Notes', 'text', 'Notes', '', 'new']] } },
  { to: 'business.inventory',
    cols: {
      items: [['Category', 'text', 'Category', '', 'new'], ['Price', 'money', 'Selling price', '', 'new'], ['QuantityOnHand', 'num', 'On hand', '', 'list new'], ['Unit', 'text', 'Unit', '', 'new'], ['SupplierOrganizationID', 'ref:Organizations', 'Supplier', '', 'new'], ['StorageLocation', 'text', 'Where it\'s kept', '', 'new']],
      sales: [['Quantity', 'num', 'Quantity', '', 'new'], ['Marketplace', 'pick:Etsy|eBay|Shopify|Amazon|Facebook Marketplace|Craft fair|In person|Website|Other', 'Sold on', '', 'new'], ['OrderNumber', 'text', 'Order number', '', 'new'], ['BuyerName', 'text', 'Buyer', '', 'new']] } },
  { to: 'business.operations',
    cols: {
      registrations: [['StatePlaceKey', 'place', 'State', '', 'new list auto=places'], ['IssuedDate', 'date', 'Issued', '', 'new'], ['Fee', 'money', 'Renewal fee', '', 'new'], ['Notes', 'long', 'Notes', '', 'new']],
      insurance: [['InsurerOrganizationID', 'ref:Organizations', 'Insurer', '', 'new'], ['PolicyLastFour', 'last4', 'Policy (last 4)', '', 'new'], ['CoverageAmount', 'money', 'Coverage limit', '', 'new'], ['Deductible', 'money', 'Deductible', '', 'new'], ['BillingFrequency', 'pick:Monthly|Quarterly|Twice a year|Yearly', 'Billed', '', 'new'], ['AgentPhone', 'phone', 'Agent phone', '', 'new']] } },
  // ------------------------------------------------------------------------------------ Career
  { to: 'career.work',
    cols: {
      job: [['Department', 'text', 'Department or team', '', 'new'], ['EmployeeIDLastFour', 'last4', 'Employee ID (last 4)', '', 'new'], ['HRPhone', 'phone', 'HR phone', '', 'new']],
      benefits: [['ProviderName', 'text', 'Provider or plan', '', 'new'], ['CoverageLevel', 'pick:Just me|Me and spouse|Me and children|Family', 'Covers', '', 'new'], ['CostPeriod', 'pick:Per paycheck|Monthly|Yearly', 'Cost is per', '', 'new'], ['EnrollByDate', 'date', 'Enroll or change by', 'Open enrollment or a life-event deadline.', 'new']],
      timeoff: [['Notes', 'text', 'Notes', '', 'new'], ['ApprovedByPersonID', 'ref:People', 'Approved by', '', 'new']],
      reviews: [['ReviewerPersonID', 'ref:People', 'Reviewer', '', 'new'], ['ReviewPeriod', 'text', 'Period covered', 'Like "2026" or "Jan to Jun 2026".', 'new'], ['Strengths', 'long', 'Strengths named', '', 'new']],
      oneonones: [['WithPersonID', 'ref:People', 'With', '', 'new'], ['ActionItems', 'long', 'Action items', 'They can become tasks.', 'new'], ['NextMeetingDate', 'date', 'Next one', '', 'new']] } },
  // ------------------------------------------------------------------------------------ Family
  { to: 'family.household',
    cols: {
      chores: [['DueTime', 'time', 'By what time', '', 'new'], ['Instructions', 'text', 'How', '', 'new'], ['RewardAmount', 'money', 'Pays', 'For allowance tied to chores.', 'new']],
      allowance: [['EntryType', 'pick:Allowance|Chore pay|Gift|Spent|Saved|Given|Interest', 'Kind', '', 'new'], ['Notes', 'text', 'Notes', '', 'new']] } },
  { to: 'family.parenting',
    team: [{ who: 'Pediatric nurse and early childhood educator (forms pass)', says: ['A child\'s card should answer what a babysitter, school nurse or ER asks first: birth date, allergies, doctor, insurance, blood type.'],
      changed: ['Kids: nickname, pronouns, school, grade, allergies, medical notes, blood type, pediatrician. Checkups and milestones got the details a visit records.'] }],
    cols: {
      kids: [['KnownBy', 'text', 'Goes by', '', 'new'], ['Pronouns', 'text', 'Pronouns', '', 'new'], ['Allergies', 'text', 'Allergies', 'Food, medicine, insect or other.', 'new priv'], ['MedicalNotes', 'long', 'Medical notes', 'Conditions, medicines, what to do in an emergency.', 'new priv'],
        ['BloodType', 'pick:A+|A-|B+|B-|AB+|AB-|O+|O-|Unknown', 'Blood type', '', 'new priv adv'], ['ShirtSize', 'text', 'Clothes size', '', 'new'], ['ShoeSize', 'text', 'Shoe size', '', 'new']],
      checkups: [['DoctorID', 'ref:Doctors', 'Doctor', '', 'new'], ['WeightLb', 'num', 'Weight', '', 'new'], ['HeightInches', 'num', 'Height', '', 'new'], ['Notes', 'long', 'What the doctor said', '', 'new']],
      milestones: [['AgeMonths', 'int', 'Age in months', '', 'new'], ['PhotoURL', 'file', 'Photo', '', 'new']],
      childcare: [['Phone', 'phone', 'Phone', '', 'new'], ['ContactPersonID', 'ref:People', 'Contact', '', 'new'], ['StartDate', 'date', 'Started', '', 'new'], ['Notes', 'long', 'Notes', '', 'new']],
      activities: [['SchoolYear', 'text', 'School year', 'Like 2026-27.', 'new'], ['Activity', 'text', 'Activity or class', '', 'new'], ['Schedule', 'text', 'When', '', 'new'], ['Cost', 'money', 'Cost', '', 'new']],
      pregnancy: [['ConceptionDate', 'date', 'Conception (estimated)', '', 'new adv'], ['BirthPlaceName', 'text', 'Hospital or birth center', '', 'new'], ['BirthPlan', 'long', 'Birth plan', '', 'new']] } },
  { to: 'family.caregiving',
    team: [{ who: 'Geriatric care manager and hospice social worker (forms pass)', says: ['The person you care for needs one page an ER or a substitute caregiver can use: conditions, allergies, medicines kept elsewhere, the doctor, insurance, legal papers and who decides.'],
      changed: ['Care recipients: birth date, relationship, phone, address, conditions, allergies, mobility, diet, who holds power of attorney and the advance directive, and emergency notes. The care log gained mood, meals and vitals.'] }],
    cols: {
      recipients: [['Birthdate', 'date', 'Birth date', '', 'new'], ['Relationship', 'text', 'Your relationship', '', 'new'], ['Phone', 'phone', 'Phone', '', 'new'], ['AddressText', 'text', 'Where they live', '', 'new'],
        ['LivingSituation', 'pick:Own home|With family|Independent living|Assisted living|Memory care|Nursing home|Hospital|Other', 'Lives in', '', 'new'], ['Conditions', 'text', 'Main conditions', '', 'new priv'], ['Allergies', 'text', 'Allergies', '', 'new priv'],
        ['Mobility', 'pick:Walks alone|Cane|Walker|Wheelchair|Bed-bound', 'Gets around', '', 'new'], ['Diet', 'text', 'Diet', '', 'new'], ['DecisionMakerPersonID', 'ref:People', 'Health care proxy', 'Who decides if they can\'t.', 'new'], ['HasAdvanceDirective', 'bool', 'Has an advance directive', '', 'new'], ['EmergencyNotes', 'long', 'In an emergency', '', 'new priv']],
      log: [['Mood', 'pick:Good|Okay|Low|Agitated|Confused', 'Mood', '', 'new'], ['Ate', 'pick:All|Most|Some|Little|Nothing', 'Ate', '', 'new'], ['BloodPressure', 'text', 'Blood pressure', 'Like 120/80.', 'new'], ['Minutes', 'int', 'Time spent', '', 'new']],
      schedule: [['EndAt', 'datetime', 'Ends', '', 'new'], ['PrepTasks', 'text', 'What to do', '', 'new']] } },
  { to: 'family.familytree',
    cols: {
      family: [['StartDate', 'date', 'Since', 'Married, adopted, met.', 'new'], ['EndDate', 'date', 'Until', '', 'new'], ['Notes', 'text', 'Notes', '', 'new']],
      sources: [['PersonID', 'ref:People', 'About', '', 'new'], ['Citation', 'long', 'Citation', 'Where exactly: archive, film, page, line.', 'new'], ['PlaceName', 'text', 'Place', '', 'new']],
      dna: [['SharedSegments', 'int', 'Shared segments', '', 'new'], ['LongestSegmentCM', 'num', 'Longest segment (cM)', '', 'new'], ['Side', 'pick:Mother\'s side|Father\'s side|Both|Unknown', 'Side', '', 'new'], ['ContactedDate', 'date', 'Contacted', '', 'new']] } },
  // ------------------------------------------------------------------------------------ Finances
  { to: 'finances.retirement',
    team: [{ who: 'Certified Financial Planner and retirement plan specialist (forms pass)', says: ['A retirement account record needs the balance and its date, what you put in and how, and what it\'s invested in; Social Security needs your full-retirement-age amount and the age you plan to claim.'],
      changed: ['Retirement accounts: balance and as-of date, contribution type, year-to-date, target date fund, fees. Social Security: claim age, amounts at 62, full age and 70. Pensions: type, survivor option, COLA.'] }],
    cols: {
      retirement: [['Balance', 'money', 'Balance', '', 'list new'], ['BalanceDate', 'date', 'Balance as of', '', 'new'], ['ContributionType', 'pick:Pre-tax|Roth|After-tax|Mixed', 'Contributions are', '', 'new'], ['YearToDate', 'money', 'Put in this year', '', 'new'],
        ['InvestedIn', 'text', 'Invested in', 'Like a target date 2050 fund.', 'new'], ['ExpenseRatio', 'pct', 'Fees (expense ratio)', '', 'new adv'], ['AccountLastFour', 'last4', 'Account (last 4)', '', 'new adv']],
      ssa: [['ClaimAge', 'num', 'Plan to claim at', 'Age, between 62 and 70.', 'new'], ['AmountAt62', 'money', 'Monthly at 62', 'From your my Social Security statement.', 'new'], ['AmountAtFRA', 'money', 'Monthly at full retirement age', '', 'new'], ['AmountAt70', 'money', 'Monthly at 70', '', 'new'], ['StatementDate', 'date', 'Statement date', '', 'new']],
      pensions: [['PensionType', 'pick:Monthly for life|Lump sum|Either', 'Pays as', '', 'new'], ['SurvivorPercent', 'pct', 'Survivor benefit', '', 'new'], ['HasCOLA', 'bool', 'Cost-of-living raises', '', 'new'], ['Phone', 'phone', 'Pension office phone', '', 'new'], ['Notes', 'long', 'Notes', '', 'new']] } },
  { to: 'finances.giving',
    cols: {
      donations: [['Purpose', 'text', 'For', 'A fund, a campaign, in honor of someone.', 'new'], ['IsRecurring', 'bool', 'Gives every month', '', 'new'], ['FairMarketValue', 'money', 'Value of what you got back', 'A dinner or a gift lowers what you can deduct.', 'new adv'], ['TaxYear', 'year', 'Tax year', '', 'new']],
      charities: [['EIN', 'code', 'EIN', 'The charity\'s public tax ID (nine digits); look it up on IRS Tax Exempt Organization Search.', 'new'], ['WebsiteURL', 'url', 'Website', '', 'new'], ['Cause', 'pick:Animals|Arts and culture|Children and youth|Civil rights|Disaster relief|Education|Environment|Food and hunger|Health|Housing|International|Medical research|Mental health|Seniors|Veterans|Other', 'Cause', '', 'new']],
      volunteering: [['ShiftDate', 'date', 'Date', '', 'new'], ['StartTime', 'time', 'From', '', 'new'], ['EndTime', 'time', 'To', '', 'new'], ['Role', 'text', 'Role', '', 'new'], ['MilesDriven', 'num', 'Miles driven', 'Deductible at the charity mileage rate.', 'new']] } },
  // ------------------------------------------------------------------------------------ Government
  { to: 'government.benefits',
    team: [{ who: 'Benefits navigator and legal aid paralegal (forms pass)', says: ['Every benefit letter has a case number, a caseworker, a date it was mailed and a deadline. The deadline is what gets missed.'],
      changed: ['Cases: caseworker and phone, office address, applied and approved dates, how often it pays, recertification. Papers: kind, where to send it, sent date and how.'] }],
    cols: {
      cases: [['CaseworkerName', 'text', 'Caseworker', '', 'new'], ['CaseworkerPhone', 'phone', 'Caseworker phone', '', 'new'], ['AppliedDate', 'date', 'Applied', '', 'new'], ['ApprovedDate', 'date', 'Approved', '', 'new'],
        ['PayFrequency', 'pick:Monthly|Twice a month|Every two weeks|Weekly|Once', 'Pays', '', 'new'], ['PortalURL', 'url', 'Online account', '', 'new'], ['Notes', 'long', 'Notes', '', 'new']],
      papers: [['PaperKind', 'pick:Proof of income|Proof of address|ID|Recertification form|Appeal|Interview|Letter to answer|Other', 'Kind', '', 'new'], ['SendTo', 'text', 'Send to', 'Office, fax or upload site.', 'new'], ['SentDate', 'date', 'Sent', '', 'new'], ['SentHow', 'pick:Online|Mail|Fax|In person|Email', 'Sent by', '', 'new']] } },
  { to: 'government.service',
    cols: {
      record: [['FinalRank', 'text', 'Rank at discharge', '', 'new'], ['Component', 'pick:Active duty|Reserve|National Guard', 'Component', '', 'new'], ['Deployments', 'long', 'Deployments', '', 'new'], ['HasVAHealthCare', 'bool', 'Enrolled in VA health care', '', 'new']],
      claims: [['FiledDate', 'date', 'Filed', '', 'new'], ['ClaimNumberLastFour', 'last4', 'Claim (last 4)', '', 'new'], ['RepresentativeOrganizationID', 'ref:Organizations', 'Represented by', 'A Veterans Service Organization helps for free.', 'new'], ['NextStep', 'text', 'Next step', '', 'new']] } },
  { to: 'government.politics',
    cols: {
      debates: [['BroadcastNetwork', 'text', 'Where to watch', '', 'new'], ['Notes', 'long', 'Notes', '', 'new']],
      policies: [['Topic', 'pick:Economy|Taxes|Health care|Education|Environment|Energy|Housing|Immigration|Criminal justice|Civil rights|Foreign policy|Veterans|Labor|Technology|Transportation|Other', 'Topic', '', 'new']],
      parties: [['Phone', 'phone', 'Phone', '', 'new'], ['WebsiteURL', 'url', 'Website', '', 'new']] } },
  // ------------------------------------------------------------------------------------ Health
  { to: 'health.medicines',
    team: [{ who: 'Clinical pharmacist (forms pass)', says: ['A medicine record that\'s safe to hand to a new doctor has strength, form, route, why you take it, when it started, the prescription number and pharmacy phone.'],
      changed: ['Medicines: strength, form, route, reason, start date, Rx number (last 4), quantity and days supply. Vaccines: lot, manufacturer and site. Conditions: treating doctor and notes.'] }],
    cols: {
      medicines: [['Strength', 'text', 'Strength', 'Like 10 mg.', 'new'], ['Form', 'pick:Tablet|Capsule|Liquid|Injection|Inhaler|Cream|Patch|Drops|Spray|Other', 'Form', '', 'new'], ['Route', 'pick:By mouth|Under the tongue|On the skin|Inhaled|Injected|In the eye|In the ear|Nasal|Other', 'Taken', '', 'new adv'],
        ['Reason', 'text', 'For', 'What it treats.', 'new'], ['StartDate', 'date', 'Started', '', 'new'], ['RxLastFour', 'last4', 'Rx number (last 4)', '', 'new adv'], ['Quantity', 'int', 'Quantity per fill', '', 'new'], ['DaysSupply', 'int', 'Days supply', '', 'new']],
      conditions: [['TreatingDoctorID', 'ref:Doctors', 'Treated by', '', 'new'], ['Notes', 'long', 'Notes', '', 'new']],
      vaccines: [['Manufacturer', 'text', 'Maker', '', 'new adv'], ['LotNumber', 'text', 'Lot number', 'On your card or record; useful in a recall.', 'new adv'], ['Site', 'pick:Left arm|Right arm|Left thigh|Right thigh|Oral|Nasal|Other', 'Given in', '', 'new adv'], ['ProofURL', 'file', 'Record or card', '', 'new']],
      pharmacies: [['Phone', 'phone', 'Phone', '', 'new'], ['Hours', 'text', 'Hours', '', 'new'], ['IsMailOrder', 'bool', 'Mail order', '', 'new']] } },
  { to: 'health.vision',
    // The prescription as an optician writes it: each eye's numbers in their own boxes, not one line of text.
    drop: { rx: ['RightEye', 'LeftEye'] },
    cols: {
      exams: [['Reason', 'text', 'Reason', '', 'new'], ['Copay', 'money', 'Copay', '', 'new'], ['Notes', 'long', 'What they found', '', 'new']],
      rx: [['RightSphere', 'num', 'Right SPH', '', 'new'], ['RightCylinder', 'num', 'Right CYL', '', 'new'], ['RightAxis', 'int', 'Right axis', '', 'new'], ['LeftSphere', 'num', 'Left SPH', '', 'new'], ['LeftCylinder', 'num', 'Left CYL', '', 'new'], ['LeftAxis', 'int', 'Left axis', '', 'new'],
        ['AddPower', 'num', 'ADD (reading)', '', 'new'], ['IssuedDate', 'date', 'Written', '', 'new'], ['DoctorID', 'ref:Doctors', 'Written by', '', 'new'], ['ContactBrand', 'text', 'Contact lens brand and base curve', '', 'new adv']],
      aids: [['AidKind', 'pick:Glasses|Sunglasses|Contacts|Reading glasses|Magnifier|Low vision device|Other', 'Kind', '', 'new'], ['BrandID', 'ref:Brands', 'Brand', '', 'new'], ['StoreName', 'text', 'Bought at', '', 'new']] } },
  { to: 'health.recovery',
    cols: {
      days: [['Why', 'long', 'My reasons', 'Read this on hard days.', 'new'], ['SponsorName', 'text', 'Sponsor or support person', '', 'new']],
      cravings: [['Situation', 'pick:Alone|With others|At work|At home|Out|Online|Other', 'Where', '', 'new'], ['Feelings', 'pick:Stressed|Bored|Lonely|Angry|Sad|Tired|Happy|Anxious|Other', 'Feeling', '', 'new'], ['Outcome', 'pick:Rode it out|Called someone|Used a coping skill|Slipped', 'What happened', '', 'new']],
      meetings: [['Format', 'pick:In person|Online|Phone|Hybrid', 'Format', '', 'new'], ['PlaceName', 'text', 'Where', '', 'new'], ['MeetingURL', 'url', 'Online link', '', 'new'], ['Program', 'pick:SMART Recovery|LifeRing|Secular AA|Refuge Recovery|Recovery Dharma|Women for Sobriety|Peer support|Other', 'Program', '', 'new']] } },
  { to: 'health.reproductive',
    cols: {
      cycle: [['TemperatureF', 'num', 'Basal temperature', '', 'new'], ['Mood', 'pick:Good|Okay|Low|Irritable|Anxious', 'Mood', '', 'new']],
      contraception: [['MethodKind', 'pick:Pill|Patch|Ring|Shot|IUD|Implant|Condoms|Other', 'Kind', '', 'new'], ['ReplaceBy', 'date', 'Replace or renew by', 'An IUD, implant or shot\'s end date.', 'new'], ['PrescribedByDoctorID', 'ref:Doctors', 'Prescribed by', '', 'new']],
      screenings: [['DoctorID', 'ref:Doctors', 'Doctor', '', 'new'], ['Result', 'text', 'Result', '', 'new'], ['NextDue', 'date', 'Next due', '', 'new']] } },
  { to: 'health.access',
    cols: {
      needs: [['Notes', 'long', 'Details', '', 'new'], ['DocumentedDate', 'date', 'Documented', 'When a doctor or school wrote it down.', 'new']],
      equipment: [['EquipmentKind', 'pick:Wheelchair|Walker|Cane|Scooter|Hearing aid|CPAP|Oxygen|Hospital bed|Grab bars|Ramp|Communication device|Other', 'Kind', '', 'new'], ['SupplierName', 'text', 'Supplier', '', 'new'], ['CoveredBy', 'text', 'Paid by', 'Medicare, Medicaid, insurance, a loan program.', 'new'], ['ServiceDue', 'date', 'Service due', '', 'new']],
      requests: [['DueDate', 'date', 'Answer due', '', 'new'], ['SentDate', 'date', 'Asked on', '', 'new'], ['Notes', 'long', 'What you asked for', '', 'new']] } },
  // ------------------------------------------------------------------------------------ Hobbies
  { to: 'hobbies.crafts',
    cols: {
      projects: [['StartedDate', 'date', 'Started', '', 'new'], ['FinishedDate', 'date', 'Finished', '', 'new'], ['Designer', 'text', 'Pattern by', '', 'new'], ['Size', 'text', 'Size', '', 'new'], ['Notes', 'long', 'Notes', '', 'new']],
      stash: [['Brand', 'text', 'Brand', '', 'new'], ['YarnWeight', 'pick:Lace|Fingering|Sport|DK|Worsted|Aran|Bulky|Super bulky|Not yarn', 'Yarn weight', '', 'new'], ['Fiber', 'text', 'Fiber', '', 'new'], ['DyeLot', 'text', 'Dye lot', '', 'new adv'], ['Cost', 'money', 'Cost', '', 'new']] } },
  { to: 'hobbies.photography',
    cols: {
      gear: [['GearKind', 'pick:Camera body|Lens|Flash|Tripod|Bag|Memory card|Battery|Filter|Drone|Other', 'Kind', '', 'new'], ['PurchaseDate', 'date', 'Bought', '', 'new'], ['WarrantyEndDate', 'date', 'Warranty ends', '', 'new'], ['Notes', 'text', 'Notes', '', 'new']],
      shoots: [['ShootType', 'pick:Landscape|Portrait|Event|Wildlife|Street|Astro|Sports|Product|Other', 'Kind', '', 'new'], ['Notes', 'long', 'Shot list', '', 'new']],
      spots: [['SpotKind', 'pick:Landscape|Sunrise|Sunset|Wildlife|City|Night sky|Waterfall|Other', 'Kind', '', 'new'], ['Notes', 'long', 'Notes', 'Parking, permits, where to stand.', 'new']] } },
  { to: 'hobbies.creative',
    cols: {
      works: [['Genre', 'text', 'Genre', '', 'new'], ['StartedDate', 'date', 'Started', '', 'new'], ['TargetWordCount', 'int', 'Target length', '', 'new'], ['Notes', 'long', 'Notes', '', 'new']],
      practice: [['Rating', 'rating', 'How it went', '', 'new']],
      submissions: [['ResponseDate', 'date', 'Heard back', '', 'new'], ['PaymentAmount', 'money', 'Paid', '', 'new'], ['SubmissionURL', 'url', 'Submission page', '', 'new'], ['Notes', 'text', 'Notes', '', 'new']] } },
  // ------------------------------------------------------------------------------------ Home
  { to: 'home.homes',
    first: { lease: ['LandlordName', 'LeaseType', 'StartDate', 'EndDate', 'MonthlyRent', 'RentDueDay'] },
    team: [{ who: 'Tenant attorney and property manager (forms pass)', says: ['A lease record should answer the questions that come up later: who the landlord is and how to reach them, how and where rent is paid, what\'s included, the pet and parking terms, and how much notice to give.'],
      changed: ['Lease: landlord or HOA name, phone and email, lease type, grace period, how rent is paid, utilities included, pet deposit and rent, parking, renters insurance required, notice days.'] }],
    cols: {
      lease: [['LandlordName', 'text', 'Landlord, manager or HOA', '', 'list new'], ['LandlordPhone', 'phone', 'Their phone', '', 'new'], ['LandlordEmail', 'email', 'Their email', '', 'new'], ['LeaseType', 'pick:Fixed term|Month to month|HOA|Sublease|Room rental', 'Kind', '', 'new'],
        ['GraceDays', 'int', 'Grace period', 'Days after the due day before a late fee.', 'new'], ['PaymentMethod', 'pick:Online portal|Bank transfer|Check|Money order|Autopay|Cash|Other', 'Rent is paid by', '', 'new'], ['UtilitiesIncluded', 'checks:Water|Sewer|Trash|Gas|Electric|Internet|Heat', 'Included', '', 'new'],
        ['PetDeposit', 'money', 'Pet deposit', '', 'new'], ['PetRent', 'money', 'Pet rent', '', 'new'], ['Parking', 'text', 'Parking', 'Spot number or permit.', 'new'], ['IsRentersInsuranceRequired', 'bool', 'Renter\'s insurance required', '', 'new'], ['NoticeDays', 'int', 'Notice to move out', 'Days of notice the lease asks for.', 'new']],
      homes: [['Bedrooms', 'num', 'Bedrooms', '', 'new'], ['Bathrooms', 'num', 'Bathrooms', '', 'new'], ['SquareFeet', 'int', 'Size', '', 'new'], ['YearBuilt', 'year', 'Built', '', 'new'], ['PurchasePrice', 'money', 'Bought for', '', 'new'], ['ParcelNumber', 'text', 'Parcel number', 'A public number from the county assessor.', 'new adv']],
      rooms: [['WidthFeet', 'num', 'Width (feet)', '', 'new'], ['LengthFeet', 'num', 'Length (feet)', '', 'new'], ['FlooringType', 'pick:Carpet|Hardwood|Laminate|Tile|Vinyl|Concrete|Other', 'Floor', '', 'new']],
      smart: [['ModelNumber', 'text', 'Model', '', 'new'], ['InstalledDate', 'date', 'Installed', '', 'new'], ['AppName', 'text', 'Controlled with', '', 'new'], ['Notes', 'text', 'Notes', '', 'new']] } },
  { to: 'home.upkeep',
    cols: {
      upkeep: [['Season', 'pick:Spring|Summer|Fall|Winter|Any', 'Season', '', 'new'], ['DoneBy', 'pick:Me|Someone in the house|A pro', 'Who does it', '', 'new'], ['EstimatedCost', 'money', 'Usual cost', '', 'new']],
      log: [['Kind', 'pick:Routine|Repair|Replacement|Inspection|Cleaning|Upgrade', 'Kind', '', 'new'], ['Notes', 'long', 'Notes', '', 'new'], ['WarrantyUntil', 'date', 'Work warranty until', '', 'new'], ['ReceiptURL', 'file', 'Receipt', '', 'new']],
      appliances: [['SerialLastFour', 'last4', 'Serial (last 4)', '', 'new'], ['RoomID', 'ref:Rooms', 'Room', '', 'new'], ['PurchasePrice', 'money', 'Price', '', 'new'], ['WarrantyEndDate', 'date', 'Warranty ends', '', 'new'], ['ExpectedLifeYears', 'int', 'Expected life', '', 'new adv']],
      projects: [['StartDate', 'date', 'Starts', '', 'new'], ['EndDate', 'date', 'Done by', '', 'new'], ['IsPermitRequired', 'bool', 'Needs a permit', '', 'new'], ['Notes', 'long', 'Notes', '', 'new']] } },
  { to: 'home.utilities',
    cols: {
      internet: [['ProviderPhone', 'phone', 'Support phone', '', 'new'], ['ContractEndDate', 'date', 'Contract ends', '', 'new'], ['DataCapGB', 'int', 'Data cap (GB)', '', 'new adv'], ['EquipmentFee', 'money', 'Equipment rental', 'Owning your own modem often saves this.', 'new']],
      utilities: [['Phone', 'phone', 'Customer service', '', 'new'], ['PlanName', 'text', 'Plan or rate', '', 'new'], ['HasBudgetBilling', 'bool', 'Budget billing', '', 'new'], ['HasAutoPay', 'bool', 'Autopay', '', 'new'], ['StartDate', 'date', 'Service started', '', 'new']],
      readings: [['Notes', 'text', 'Notes', '', 'new']] } },
  { to: 'home.belongings',
    cols: {
      items: [['ModelNumber', 'text', 'Model', '', 'new'], ['Condition', 'pick:New|Like new|Good|Fair|Poor', 'Condition', '', 'new'], ['StoreName', 'text', 'Bought at', '', 'new'], ['WarrantyEndDate', 'date', 'Warranty ends', '', 'new'], ['Notes', 'long', 'Notes', '', 'new']],
      returns: [['StoreName', 'text', 'Store', '', 'new'], ['Amount', 'money', 'Refund', '', 'new'], ['ReturnReason', 'text', 'Why', '', 'new'], ['TrackingNumber', 'text', 'Return tracking', '', 'new']] } },
  { to: 'home.wardrobe',
    cols: {
      closet: [['BrandID', 'ref:Brands', 'Brand', '', 'new'], ['Material', 'text', 'Material', '', 'new'], ['CareInstructions', 'pick:Machine wash|Hand wash|Dry clean|Spot clean', 'Care', '', 'new'], ['PurchasePrice', 'money', 'Price', '', 'new'], ['Occasion', 'checks:Work|Casual|Formal|Workout|Outdoor', 'For', '', 'new']],
      outfits: [['Seasons', 'checks:Spring|Summer|Fall|Winter', 'Seasons', '', 'new'], ['LastWornDate', 'date', 'Last worn', '', 'new']],
      sizes: [['Measurement', 'text', 'Measurements', 'Chest, waist, inseam, foot length.', 'new']] } },
  { to: 'home.mail',
    cols: {
      packages: [['ExpectedDate', 'date', 'Expected', '', 'list new'], ['FromName', 'text', 'From', '', 'new'], ['OrderNumber', 'text', 'Order number', '', 'new']],
      letters: [['FromName', 'text', 'From', '', 'new'], ['LetterType', 'pick:Bill|Statement|Notice|Tax form|Check|Legal|Medical|Personal|Other', 'Kind', '', 'new']],
      optouts: [['Notes', 'text', 'Notes', '', 'new']] } },
  { to: 'home.moving',
    cols: {
      boxes: [['ToRoomName', 'text', 'Goes to', 'The room in the new place.', 'new'], ['WeightPounds', 'num', 'Weight', '', 'new adv'], ['PackedDate', 'date', 'Packed', '', 'new']],
      movers: [['MCNumber', 'text', 'MC number', 'Interstate movers have one; check it on FMCSA.', 'new'], ['Email', 'email', 'Email', '', 'new'], ['MoveDate', 'date', 'Move date', '', 'new'], ['Deposit', 'money', 'Deposit', 'Licensed movers rarely ask for a big one.', 'new'], ['InventoryURL', 'file', 'Inventory or estimate', '', 'new']] } },
  { to: 'home.househunting',
    cols: {
      searches: [['MaxMonthlyPayment', 'money', 'Most per month', '', 'new'], ['MinBathrooms', 'num', 'Bathrooms', '', 'new'], ['MoveByDate', 'date', 'Move by', '', 'new'], ['MaxCommuteMinutes', 'int', 'Longest commute', '', 'new']],
      listings: [['AddressText', 'text', 'Address', '', 'list new'], ['Bedrooms', 'num', 'Bedrooms', '', 'new'], ['Bathrooms', 'num', 'Bathrooms', '', 'new'], ['SquareFeet', 'int', 'Size', '', 'new'], ['HOAFee', 'money', 'HOA per month', '', 'new'],
        ['AvailableDate', 'date', 'Available', '', 'new'], ['TourAt', 'datetime', 'Tour', '', 'new'], ['AgentName', 'text', 'Agent or landlord', '', 'new'], ['AgentPhone', 'phone', 'Their phone', '', 'new'], ['Rating', 'rating', 'Your rating', '', 'new']] } },
  // ------------------------------------------------------------------------------------ Legal
  { to: 'legal.matters',
    cols: {
      matters: [['CourtName', 'text', 'Court or agency', '', 'new'], ['OtherParty', 'text', 'Other side', '', 'new'], ['MyRole', 'pick:Plaintiff|Defendant|Petitioner|Respondent|Witness|Claimant|Other', 'You are', '', 'new'], ['ClosedDate', 'date', 'Closed', '', 'new'], ['FeeArrangement', 'pick:Free (legal aid)|Hourly|Flat fee|Contingency|Self-represented', 'Fees', '', 'new']],
      deadlines: [['Notes', 'text', 'Notes', '', 'new']],
      filings: [['FiledDate', 'date', 'Filed', '', 'new'], ['FiledBy', 'pick:Me|My lawyer|Other side|Court', 'Filed by', '', 'new']] } },
  { to: 'legal.contracts',
    cols: {
      contracts: [['OtherPartyOrganizationID', 'ref:Organizations', 'With', '', 'list new'], ['Value', 'money', 'Value', '', 'new'], ['SignedDate', 'date', 'Signed', '', 'new'], ['CancelHow', 'text', 'How to cancel', '', 'new'], ['Notes', 'long', 'Notes', '', 'new']],
      obligations: [['Amount', 'money', 'Amount', '', 'new'], ['Notes', 'text', 'Notes', '', 'new']] } },
  { to: 'legal.estate',
    cols: {
      documents: [['AttorneyPersonID', 'ref:People', 'Lawyer', '', 'new'], ['BackupAgentPersonID', 'ref:People', 'Backup', '', 'new'], ['StatePlaceKey', 'place', 'Signed under the laws of', '', 'new list auto=places'], ['Notes', 'long', 'Notes', '', 'new']],
      beneficiaries: [['Relationship', 'text', 'Relationship', '', 'new']],
      digital: [['Notes', 'text', 'Notes', '', 'new']] } },
  { to: 'legal.immigration',
    cols: {
      cases: [['FiledDate', 'date', 'Filed', '', 'new'], ['ServiceCenter', 'text', 'Office or service center', '', 'new'], ['AttorneyPersonID', 'ref:People', 'Lawyer or accredited representative', '', 'new'], ['BiometricsAt', 'datetime', 'Biometrics appointment', '', 'new'], ['InterviewAt', 'datetime', 'Interview', '', 'new']],
      status: [['IssueDate', 'date', 'Issued', '', 'new'], ['Category', 'text', 'Category or class', 'Like H-1B, F-1 or C09.', 'new']] } },
  // ------------------------------------------------------------------------------------ Local
  { to: 'local.transit',
    cols: {
      passes: [['HasAutoReload', 'bool', 'Reloads by itself', '', 'new'], ['Fare', 'money', 'Fare or monthly cost', '', 'new'], ['IsReducedFare', 'bool', 'Reduced fare', 'Seniors, students, people with disabilities and low income often qualify.', 'new']],
      routes: [['Notes', 'text', 'Notes', '', 'new'], ['DepartTime', 'time', 'Usually leave at', '', 'new']] } },
  // ------------------------------------------------------------------------------------ Nature
  { to: 'nature.outdoors',
    cols: {
      outings: [['DurationMinutes', 'int', 'Time', '', 'new'], ['ElevationGainFeet', 'int', 'Elevation gain', '', 'new'], ['Difficulty', 'pick:Easy|Moderate|Hard|Very hard', 'Difficulty', '', 'new'], ['Weather', 'text', 'Weather', '', 'new'], ['Rating', 'rating', 'Rating', '', 'new'], ['Notes', 'long', 'Notes', '', 'new']],
      plans: [['TripKind', 'pick:Day hike|Backpacking|Camping|Paddling|Climbing|Skiing|Other', 'Kind', '', 'new'], ['TrailheadName', 'text', 'Trailhead or put-in', '', 'new'], ['ReturnBy', 'datetime', 'Back by', 'If you\'re not back, your emergency contact acts.', 'new'], ['PermitNumber', 'text', 'Permit', '', 'new']],
      gear: [['OutdoorGearKind', 'pick:Shelter|Sleep|Pack|Clothing|Footwear|Cooking|Water|Navigation|Safety|Other', 'Kind', '', 'new'], ['WeightOunces', 'num', 'Weight (oz)', '', 'new'], ['BrandID', 'ref:Brands', 'Brand', '', 'new']] } },
  // ------------------------------------------------------------------------------------ Productivity
  { to: 'personal.habits',
    cols: {
      habits: [['StartDate', 'date', 'Started', '', 'new'], ['Why', 'text', 'Why it matters', '', 'new'], ['Cue', 'text', 'After I…', 'Tie it to something you already do.', 'new']],
      challenges: [['Reward', 'text', 'Reward', '', 'new']] } },
  { to: 'personal.memories',
    cols: {
      albums: [['StartDate', 'date', 'From', '', 'new'], ['EndDate', 'date', 'To', '', 'new']],
      stories: [['StoryDate', 'date', 'When', '', 'new'], ['PlaceName', 'text', 'Where', '', 'new']] } },
  // ------------------------------------------------------------------------------------ Safety
  { to: 'safety.preparedness',
    cols: {
      plan: [['LocalContactPersonID', 'ref:People', 'Local contact', '', 'new'], ['ShutoffNotes', 'long', 'Water, gas and power shutoffs', 'Where they are and what tool opens them.', 'new'], ['RadioStationName', 'text', 'Emergency radio station', '', 'new']],
      kits: [['Category', 'pick:Water|Food|First aid|Light and power|Tools|Documents|Medicine|Pet|Baby|Clothing|Other', 'Category', '', 'new'], ['Unit', 'text', 'Unit', '', 'new']],
      alarms: [['AlarmKind', 'pick:Smoke|Carbon monoxide|Combination|Fire extinguisher|Radon|Water leak', 'Kind', '', 'new'], ['BatteryChangedDate', 'date', 'Battery changed', '', 'new']] } },
  { to: 'safety.scams',
    cols: {
      check: [['SenderName', 'text', 'Said they were', '', 'new'], ['SenderContact', 'text', 'Number, address or link', 'Never stored as a link to click.', 'new'], ['AmountLost', 'money', 'Money lost', '', 'new'], ['ReportedTo', 'checks:FTC|FBI IC3|Bank|Police|State attorney general|Platform', 'Reported to', '', 'new']],
      recovery: [['DueDate', 'date', 'Due', '', 'new'], ['Notes', 'text', 'Notes', '', 'new']] } },
  { to: 'safety.neighborhood',
    cols: { checklist: [['SafetyArea', 'pick:Lighting|Locks|Cameras|Neighbors|Traffic|Walking routes|Other', 'Area', '', 'new'], ['DueDate', 'date', 'Do by', '', 'new'], ['Notes', 'text', 'Notes', '', 'new']] } },
  // ------------------------------------------------------------------------------------ Social
  { to: 'social.friends',
    cols: {
      circles: [['HowWeMet', 'text', 'How we met', '', 'new'], ['Birthday', 'date', 'Birthday', 'Year optional.', 'new'], ['Interests', 'text', 'Into', 'What to talk about, what they\'d like as a gift.', 'new']],
      plans: [['EndAt', 'datetime', 'Ends', '', 'new'], ['Notes', 'text', 'Notes', '', 'new']] } },
  { to: 'social.gatherings',
    cols: {
      events: [['EndTime', 'datetime', 'Ends', '', 'new'], ['GuestCount', 'int', 'Expected guests', '', 'new'], ['Theme', 'text', 'Theme', '', 'new'], ['Notes', 'long', 'Notes', '', 'new']],
      guests: [['Phone', 'phone', 'Phone', '', 'new'], ['Notes', 'text', 'Notes', '', 'new']],
      timeline: [['OwnerPersonID', 'ref:People', 'Who', '', 'new']] } },
  // ------------------------------------------------------------------------------------ Technology
  { to: 'technology.security',
    cols: {
      accounts: [['AccountType', 'pick:Email|Bank|Shopping|Social|Work|Government|Health|Utility|Streaming|Other', 'Kind', '', 'new'], ['HasPasskey', 'bool', 'Passkey set up', '', 'new'], ['RecoveryPhoneLastFour', 'last4', 'Recovery phone (last 4)', '', 'new adv'], ['Notes', 'text', 'Notes', 'Never a password or recovery code.', 'new']],
      brokers: [['Notes', 'text', 'Notes', '', 'new']] } },
  { to: 'technology.digitallife',
    cols: {
      exports: [['ExportFormat', 'pick:ZIP|JSON|CSV|HTML|Other', 'Format', '', 'new'], ['SizeGB', 'num', 'Size (GB)', '', 'new'], ['NextExportDate', 'date', 'Next export', '', 'new']],
      social: [['ProfileURL', 'url', 'Profile', '', 'new'], ['Visibility', 'pick:Public|Friends|Private', 'Who sees it', '', 'new'], ['LastPostDate', 'date', 'Last posted', '', 'new']],
      screen: [['Device', 'text', 'Device', '', 'new'], ['Pickups', 'int', 'Pickups', '', 'new']] } },
]);

// The app's own hand-built forms, the same way: each module's experts, one form at a time (SEY.handForms;
// `to` is the app module and tab, `table` the app table that keeps them).
SEY.handForms([
  // Entertainment: the people behind what you watch and listen to.
  ...['radio.hosts', 'standup.comics', 'movies.filmmakers', 'television.people', 'television.networks', 'theater.companies'].map((to) => ({ to, table: 'Creators',
    cols: [['Birthdate', 'date', 'Born', '', 'new adv'], ['Hometown', 'text', 'From', '', 'new'], ['SocialURL', 'url', 'Social profile', '', 'new'], ['WikipediaURL', 'url', 'Wikipedia', '', 'new adv'], ['IsFavorite', 'bool', 'A favorite', '', 'new']] })),
  { to: 'music.artists', table: 'Interests',
    cols: [['Genre', 'text', 'Genre', '', 'new'], ['Origin', 'text', 'From', 'Where the artist or band is from.', 'new'], ['ActiveSince', 'year', 'Active since', '', 'new'], ['WebsiteURL', 'url', 'Website', '', 'new'], ['Notes', 'long', 'Notes', '', 'new']] },
  { to: 'music.albums', table: 'PersonWorks', cols: [['Format', 'pick:Streaming|Vinyl|CD|Cassette|Digital download|Other', 'Format', '', 'new'], ['Label', 'text', 'Label', '', 'new adv']] },
  { to: 'collections.collections', table: 'Collections',
    cols: [['StartedYear', 'year', 'Collecting since', '', 'new'], ['StorageLocation', 'text', 'Kept in', '', 'new'], ['InsuredValue', 'money', 'Insured for', '', 'new'], ['Goal', 'text', 'Goal', 'Like "every state quarter".', 'new']] },
  { to: 'collections.items', table: 'CollectibleItems', cols: [['PurchaseDate', 'date', 'Got it', '', 'new'], ['PurchasePrice', 'money', 'Paid', '', 'new'], ['EstimatedValue', 'money', 'Worth now', '', 'new'], ['AcquiredFrom', 'text', 'From', 'A shop, show, auction or person.', 'new']] },
  // Finances.
  { to: 'budget.categories', table: 'BudgetLines',
    cols: [['Kind', 'pick:Needs|Wants|Savings|Debt|Giving|Income', 'Kind', 'Needs, wants and savings (the 50/30/20 split).', 'new'], ['Notes', 'text', 'Notes', '', 'new']] },
  { to: 'credit.scores', table: 'CreditScores', cols: [['Notes', 'text', 'Notes', '', 'new']] },
  { to: 'credit.reports', table: 'CreditReports', cols: [['Accounts', 'int', 'Accounts listed', '', 'new'], ['HardInquiries', 'int', 'Hard inquiries', '', 'new'], ['FileURL', 'file', 'Report', '', 'new']] },
  { to: 'credit.freezes', table: 'CreditFreezes', cols: [['Method', 'pick:Online|Phone|Mail', 'Done by', '', 'new'], ['ConfirmationLastFour', 'last4', 'Confirmation (last 4)', 'Keep the PIN itself in your password manager.', 'new']] },
  { to: 'credit.disputes', table: 'CreditDisputes', cols: [['Creditor', 'text', 'Creditor or collector', '', 'new'], ['Method', 'pick:Online|Mail (certified)|Phone', 'Sent by', '', 'new'], ['TrackingNumber', 'text', 'Certified mail tracking', '', 'new']] },
  { to: 'investments.balances', table: 'AccountBalances', cols: [['Contributions', 'money', 'Put in since last', '', 'new'], ['Notes', 'text', 'Notes', '', 'new']] },
  { to: 'investments.holdings', table: 'Investments', cols: [['PurchaseDate', 'date', 'Bought', '', 'new'], ['Notes', 'text', 'Notes', '', 'new']] },
  { to: 'liabilities.debts', table: 'Accounts', cols: [['OrganizationID', 'ref:Organizations', 'Lender', '', 'new'], ['OpeningDate', 'date', 'Opened', '', 'new']] },
  { to: 'freestuff.wins', table: 'FreeWins', cols: [['Notes', 'text', 'Notes', '', 'new']] },
  { to: 'gifts.given', table: 'Gifts', cols: [['StoreName', 'text', 'From', 'The store or site.', 'new'], ['ThankYouSent', 'bool', 'Thank-you sent', '', 'new'], ['Notes', 'text', 'Notes', '', 'new']] },
  // Food and health.
  { to: 'groceries.list', table: 'ShoppingListItems', cols: [['StoreName', 'text', 'Store', '', 'new'], ['EstimatedPrice', 'money', 'About', '', 'new'], ['Notes', 'text', 'Notes', 'A brand, size or a coupon.', 'new']] },
  { to: 'fitness.sleep', table: 'SleepLog', cols: [['Awakenings', 'int', 'Times woke up', '', 'new'], ['FeltRested', 'pick:Yes|Somewhat|No', 'Felt rested', '', 'new'], ['Caffeine', 'bool', 'Caffeine after noon', '', 'new'], ['Screens', 'bool', 'Screens in the last hour', '', 'new']] },
  { to: 'nutrition.targets', table: 'NutritionTargets', cols: [['Unit', 'text', 'Unit', '', 'new'], ['Reason', 'text', 'Why', 'A doctor\'s advice, a goal.', 'new']] },
  { to: 'mental.coping', table: 'CopingTools', cols: [['WhenToUse', 'text', 'When it helps', '', 'new'], ['Minutes', 'int', 'Takes', '', 'new'], ['SourceURL', 'url', 'Where it came from', '', 'new adv']] },
  { to: 'hygiene.routines', table: 'CareRoutines', cols: [['TimeOfDay', 'pick:Morning|Evening|Any time', 'When', '', 'new'], ['Minutes', 'int', 'Takes', '', 'new']] },
  { to: 'pets.pets', table: 'Pets', cols: [['Color', 'text', 'Color and markings', '', 'new'], ['WeightLb', 'num', 'Weight', '', 'new'], ['VetName', 'text', 'Vet', '', 'new'], ['VetPhone', 'phone', 'Vet phone', '', 'new'], ['LicenseTag', 'text', 'License tag', '', 'new adv'], ['Diet', 'text', 'Food', '', 'new'], ['Allergies', 'text', 'Allergies', '', 'new']] },
  { to: 'pets.vaccines', table: 'Vaccinations', cols: [['Manufacturer', 'text', 'Maker', '', 'new adv'], ['ClinicName', 'text', 'Given at', '', 'new']] },
  // Garden and nature.
  { to: 'garden.gardens', table: 'Gardens',
    cols: [['SizeSqFt', 'int', 'Size (sq ft)', '', 'new'], ['Sunlight', 'pick:Full sun|Part sun|Part shade|Full shade', 'Sun', '', 'new'], ['SoilType', 'pick:Loam|Clay|Sand|Silt|Potting mix|Raised bed mix|Unknown', 'Soil', '', 'new'], ['Irrigation', 'pick:By hand|Hose|Drip|Sprinkler|Rain only', 'Watered by', '', 'new'], ['LastFrostDate', 'date', 'Last spring frost', 'Planting dates count from it.', 'new']] },
  { to: 'garden.care', table: 'PlantCareSchedules', cols: [['Amount', 'text', 'How much', 'Like 1 inch of water or 1 tbsp fertilizer.', 'new'], ['Notes', 'text', 'Notes', '', 'new']] },
  { to: 'garden.history', table: 'PlantCareLogs', cols: [['Amount', 'text', 'How much', '', 'new'], ['Product', 'text', 'Product used', '', 'new']] },
  ...['fauna', 'flora', 'fungi', 'microbes'].map((m) => ({ to: `${m}.sightings`, table: 'Sightings',
    cols: [['Weather', 'text', 'Weather', '', 'new'], ['Habitat', 'text', 'Habitat', 'Woods, wetland, backyard…', 'new'], ['Behavior', 'text', 'What it was doing', '', 'new'], ['PhotoURL', 'file', 'Photo', '', 'new'], ['IsConfident', 'bool', 'Sure of the ID', '', 'new']] })),
  // Learning, work and things.
  { to: 'resume.letters', table: 'CoverLetters',
    cols: [['OrganizationID', 'ref:Organizations', 'For', '', 'new'], ['JobTitle', 'text', 'Job', '', 'new'], ['Tone', 'pick:Formal|Warm|Brief', 'Tone', '', 'new'], ['SentDate', 'date', 'Sent', '', 'new']] },
  { to: 'resume.resumes', table: 'Resumes', cols: [['TargetJobTitle', 'text', 'Aimed at', 'The job title this version targets.', 'new'], ['Format', 'pick:Chronological|Hybrid|Federal|Academic CV', 'Format', '', 'new'], ['UpdatedDate', 'date', 'Last updated', '', 'new']] },
  { to: 'notebook.notes', table: 'Notes', cols: [['Tags', 'tags', 'Tags', '', 'new'], ['SourceURL', 'url', 'Source', '', 'new adv']] },
  { to: 'systems.devices', table: 'SoftwareInstallations', cols: [['LicenseLastFour', 'last4', 'License (last 4)', '', 'new adv'], ['Notes', 'text', 'Notes', '', 'new']] },
  { to: 'trips.packing', table: 'PackingItems', cols: [['ForPersonID', 'ref:People', 'For', '', 'new'], ['BagName', 'text', 'Bag', '', 'new'], ['IsCarryOn', 'bool', 'Carry-on', '', 'new']] },
  { to: 'restaurants.places', table: 'Establishments', cols: [['PriceLevel', 'pick:$|$$|$$$|$$$$', 'Price', '', 'new'], ['Hours', 'text', 'Hours', '', 'new'], ['Reservations', 'pick:Not needed|Recommended|Required', 'Reservations', '', 'new'], ['DietOptions', 'checks:Vegetarian|Vegan|Gluten-free|Dairy-free|Nut-free|Kids menu', 'Good for', '', 'new'], ['Notes', 'long', 'Notes', '', 'new']] },
  { to: 'restaurants.visits', table: 'Reviews', cols: [['PartySize', 'int', 'Party of', '', 'new'], ['Spent', 'money', 'Spent', '', 'new'], ['Ordered', 'text', 'What you had', '', 'new'], ['WouldReturn', 'bool', 'Would go back', '', 'new']] },
  { to: 'heritage.stories', table: 'HistoryNotes', cols: [['Year', 'year', 'Year', '', 'new'], ['PeopleNamed', 'text', 'People in it', '', 'new']] },
  { to: 'laws.rights', table: 'Rights', cols: [['WhereToComplain', 'url', 'Where to complain', '', 'new'], ['CheckedDate', 'date', 'Checked', '', 'new']] },
  { to: 'sources.bookmarks', table: 'Bookmarks', cols: [['Tags', 'tags', 'Tags', '', 'new'], ['Author', 'text', 'Author', '', 'new adv']] },
]);
