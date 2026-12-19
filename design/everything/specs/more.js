// NEW MODULES IN EXISTING GROUPS (framework pass, Dec 18). The whole-of-life checklist
// (coverage.js: American Time Use Survey activities, Consumer Expenditure Survey spending, USAGov and
// MyMoney.gov life events, WHO ICF life areas) found these gaps inside groups that already existed.
// framework.js adds them to their groups before it moves tabs into some of them.
const T = (tabs) => tabs; // readability only

// ================================================================================== CAREER
SEY.addModules('career', {
  team: [
    { who: 'HR business partner and benefits specialist', on: 'work', says: ['Most people under-use their benefits: the 401(k) match, HSA, FSA, tuition help, the employee assistance program (free counseling), and paid leave.', 'Keep your own record of reviews, raises, wins and time off; the employer\'s system won\'t follow you.'],
      changed: ['Work: the current job, benefits with enrollment dates and what each is worth, time off balances, reviews and raises, a wins log that feeds the résumé, and one-on-one notes.'] },
    { who: 'Employment lawyer (worker side)', on: 'work', says: ['Write down hours, pay and anything that might become a dispute (overtime, leave denied, harassment), with dates.'], changed: ['Work log with private notes, and links to the Wage and Hour Division and EEOC.'] },
  ],
  modules: [
    { id: 'profile', name: 'Profile', icon: 'id-card', pitch: 'The facts of your working life, entered once: contact, titles, experience, skills, languages, licenses and certifications. Résumés, applications and forms all fill from here.',
      tabs: [], tools: [], see: ['onet_online', 'mynextmove_vets', 'c1s_resume'], data: ['onet_titles', 'onet_skills', 'c1s_certs', 'c1s_licenses', 'linkedin_export'],
      links: [{ to: 'career.resume', how: 'Résumés are built from the Profile.' }, { to: 'career.jobs', how: 'Applications fill from it.' }, { to: 'education.schools', how: 'Degrees.' }, { to: 'career.work', how: 'Your current job.' }],
      premium: [], income: [] },
    { id: 'work', name: 'Work', icon: 'building', pitch: 'The job you have: benefits and what they\'re worth, time off, reviews and raises, wins for your next résumé, one-on-one notes, and your rights at work.',
      tabs: T([
        { id: 'job', name: 'My job', table: 'PersonOrganizations', from: 'commons', filter: 'Current job', view: 'form', about: 'Employer, title, start date, manager, schedule, pay and how you get paid.',
          cols: [['OrganizationID', 'ref:Organizations', 'Employer', '', 'req list auto=core.organizations'], ['JobTitle', 'text', 'Title', '', 'req list'], ['StartDate', 'date', 'Started', '', 'list'], ['SupervisorPersonID', 'ref:People', 'Manager', '', 'list'], ['WorkArrangement', 'pick:On-site|Hybrid|Remote', 'Where', '', 'list'], ['EmploymentType', 'pick:Full-time|Part-time|Contract|Internship|Freelance|Volunteer', 'Type', '', 'list']],
          rows: [['Riverbend Health (example)', 'IT Support Specialist', '2021-03-15', 'Dana Whitfield', 'Hybrid', 'Full-time']] },
        { id: 'benefits', name: 'Benefits', table: 'WorkBenefits', from: 'new', view: 'cards', about: 'Health, dental, vision, retirement match, HSA or FSA, life and disability, tuition help, EAP, with your elections and what each is worth.',
          cols: [['Name', 'text', 'Benefit', '', 'req list'], ['Kind', 'pick:Health|Dental|Vision|Retirement|HSA|FSA|Life|Disability|Tuition|EAP|Commuter|Other', 'Kind', '', 'list'], ['Election', 'text', 'Your election', '', 'list'], ['EmployeeCost', 'money', 'You pay (per paycheck)', '', 'list'], ['EmployerValue', 'money', 'Employer pays (per year)', '', 'list'], ['Notes', 'text', 'Notes', 'Match formula, waiting period…', 'list']],
          rows: [['401(k)', 'Retirement', '4 percent', '80', '1560', '100 percent match up to 3 percent, 50 percent of next 2'], ['Employee Assistance Program', 'EAP', 'Included', '0', '', '6 free counseling sessions a year'], ['Tuition assistance', 'Tuition', 'Not used', '0', '5250', 'Up to $5,250 a year, tax free']] },
        { id: 'timeoff', name: 'Time off', table: 'WorkTimeOff', from: 'new', view: 'timeline', about: 'Vacation, sick and personal days taken and planned, with balances (from your pay stub).',
          cols: [['Kind', 'pick:Vacation|Sick|Personal|Holiday|Parental|Bereavement|Jury duty|Unpaid', 'Kind', '', 'req list'], ['StartDate', 'date', 'From', '', 'req list'], ['EndDate', 'date', 'To', '', 'list'], ['Hours', 'num', 'Hours', '', 'list'], ['Status', 'pick:Planned|Requested|Approved|Taken|Denied', 'Status', '', 'list'], ['BalanceAfter', 'num', 'Balance after', '', 'list']],
          rows: [['Vacation', '2026-12-24', '2026-12-26', '24', 'Approved', '36'], ['Sick', '2026-10-07', '2026-10-07', '8', 'Taken', '40']] },
        { id: 'reviews', name: 'Reviews and raises', table: 'WorkReviews', from: 'new', view: 'timeline', about: 'Each review with rating, feedback, goals and the raise or promotion that came with it.',
          cols: [['ReviewDate', 'date', 'Date', '', 'req list'], ['Rating', 'text', 'Rating', '', 'list'], ['Raise', 'pct', 'Raise', '', 'list'], ['NewPay', 'money', 'New pay (yearly)', '', 'list priv'], ['Feedback', 'long', 'Feedback', '', 'priv'], ['Goals', 'long', 'Goals set', 'Become Goals in Personal if you like.', '']],
          rows: [['2026-03-10', 'Exceeds expectations', '4', '52000', 'Strong on ticket resolution; lead the Windows 11 migration next.', 'Earn Microsoft Azure Administrator']] },
        { id: 'wins', name: 'Wins', table: 'Achievements', from: 'commons', filter: 'At current job', about: 'Things you did, with numbers, written down the week they happen; they feed your résumé and your next review.',
          cols: [['Name', 'text', 'Win', '', 'req list'], ['AchievedDate', 'date', 'When', '', 'list'], ['Description', 'long', 'Result (with numbers)', '', 'list'], ['AchievementType', 'pick:Accomplishment|Award|Project|Publication|Patent', 'Kind', '', 'list']],
          rows: [['Cut password-reset tickets by 40 percent', '2026-09-30', 'Rolled out self-service reset for 1,200 staff.', 'Accomplishment']] },
        { id: 'oneonones', name: 'One-on-ones', table: 'Notes', from: 'commons', filter: 'Meetings with manager', about: 'Notes and follow-ups from meetings with your manager.',
          cols: [['Name', 'text', 'Meeting', '', 'req list'], ['Content', 'long', 'Notes', '', 'list'], ['CreatedAt', 'datetime', 'Date', '', 'list']],
          rows: [['1:1 with Dana, Dec 11', 'Asked about the sysadmin opening in Q2; she\'ll check budget. Follow up Jan 8.', '2026-12-11 14:00']] },
      ]),
      tools: [
        { id: 'benefits-value', name: 'What my benefits are worth', status: 'works', about: 'Total compensation (pay plus employer benefits), and money left on the table (unclaimed match, unused tuition help, EAP).', uses: ['benefits', 'finances.income'] },
        { id: 'open-enrollment', name: 'Open enrollment helper', status: 'works', about: 'Compares health plans with your past year\'s care from Health and Finances; reminds you of the deadline.', uses: ['benefits', 'health.care', 'finances.insurance'] },
        { id: 'raise', name: 'Ask for a raise', status: 'works', about: 'Your wins, pay history and local pay for your title (BLS) on one page to bring to the conversation.', uses: ['wins', 'reviews', 'bls_oews'] },
      ],
      see: ['dol_whd', 'eeoc', 'dol_fmla', 'osha_rights'],
      data: ['bls_oews', 'opm_pay'],
      links: [{ to: 'career.resume', how: 'Wins feed résumé bullets.' }, { to: 'finances.income', how: 'Paychecks.' }, { to: 'finances.retirement', how: '401(k).' }, { to: 'legal.contracts', how: 'Offer letter and agreements.' }, { to: 'personal.goals', how: 'Goals from reviews.' }, { to: 'core.calendar', how: 'Time off on the calendar.' }],
      premium: [], income: [] },
  ],
  rules: [
    { when: 'a week passes with no new win logged at work', then: ['Friday nudge: "Anything you\'re proud of this week?"'], to: ['career.work'] },
    { when: 'open enrollment is announced (date in Benefits)', then: ['Put the deadline on Today and open the helper.'], to: ['career.work', 'finances.insurance'] },
    { when: 'the 401(k) contribution is below the full match', then: ['Show how much match is being left behind per year.'], to: ['career.work', 'finances.retirement'] },
  ],
});

// ================================================================================== FINANCES
SEY.addModules('finances', {
  team: [
    { who: 'Retirement planner (CFP) and Social Security specialist', on: 'retirement', says: ['Social Security timing is the biggest retirement decision most people make; every year of delay past full retirement age adds 8 percent until 70.', 'Track every old 401(k); billions sit in forgotten accounts (the National Registry of Unclaimed Retirement Benefits and the DOL Retirement Savings Lost and Found help).'],
      changed: ['Retirement: all retirement accounts in one place, the Social Security estimate from your my Social Security statement, pensions, a simple readiness check, required minimum distributions, and a lost-account search.'] },
    { who: 'Philanthropy advisor and nonprofit finance officer', on: 'giving', says: ['Give with intention: a yearly giving budget, causes you care about, and checking a charity is real (IRS tax-exempt status) before giving.', 'Keep receipts: gifts of $250 or more need a written acknowledgment for the deduction.'],
      changed: ['Giving: donations with receipts and tax deductibility, charities checked against the IRS list with ProPublica financials, volunteering hours, and yearly totals for Taxes.'] },
  ],
  modules: [
    { id: 'retirement', name: 'Retirement', icon: 'sunset', pitch: 'Every retirement account, your Social Security estimate, pensions, whether you\'re on track, and lost accounts you may still own.',
      tabs: T([
        { id: 'ssa', name: 'Social Security', table: 'IncomeSources', from: 'commons', filter: 'Social Security estimates', about: 'Your estimated benefit at 62, full retirement age and 70, typed from your my Social Security statement (Seymour never signs in for you).',
          cols: [['Name', 'text', 'Estimate', '', 'req list'], ['ExpectedAmount', 'money', 'Monthly benefit', '', 'list'], ['StartDate', 'date', 'If you start', '', 'list'], ['Notes', 'text', 'From statement dated', '', 'list']],
          rows: [['At 62', '1610', '2054-06-01', '2026-06 statement'], ['At 67 (full)', '2330', '2059-06-01', '2026-06 statement'], ['At 70', '2890', '2062-06-01', '2026-06 statement']] },
        { id: 'pensions', name: 'Pensions', table: 'IncomeSources', from: 'commons', filter: 'Pensions', about: 'Pensions from past or current jobs, with the plan contact.',
          cols: [['Name', 'text', 'Pension', '', 'req list'], ['PayerOrganizationID', 'ref:Organizations', 'Plan', '', 'list'], ['ExpectedAmount', 'money', 'Monthly', '', 'list'], ['StartDate', 'date', 'Starts', '', 'list']],
          rows: [], empty: 'No pensions. If you worked for a company with one, the PBGC search can find it.' },
        { id: 'readiness', name: 'On track?', table: 'Accounts', from: 'view', about: 'A plain check: savings, contributions, Social Security and pension against a simple target income; what one more percent would do.',
          cols: [['Measure', 'text', 'Measure', '', 'list'], ['Now', 'calc', 'Now', '', 'list'], ['Target', 'calc', 'Target', '', 'list']],
          rows: [['Saved for retirement', '$31,400', '1x salary by 35 (rule of thumb)'], ['Saving rate (with match)', '7 percent', '12 to 15 percent'], ['One more percent', '+$71,000 by 67 (estimate)', '']] },
      ]),
      tools: [
        { id: 'lost', name: 'Find lost retirement money', status: 'works', about: 'Old employers from your work history checked against the DOL Retirement Savings Lost and Found, PBGC and the unclaimed retirement registry.', uses: ['career.profile', 'dol_lost_found'] },
        { id: 'when', name: 'When to claim Social Security', status: 'works', about: 'Break-even ages and spousal considerations from your estimates, in plain words.', uses: ['ssa'] },
      ],
      see: ['my_ssa', 'pbgc_search', 'unclaimed_retirement', 'dol_lost_found', 'savers_credit', 'finra_brokercheck', 'investor_gov'],
      data: ['irs_limits', 'treasury_rates'],
      links: [{ to: 'career.work', how: 'Employer plan and match.' }, { to: 'finances.investments', how: 'Retirement accounts count in net worth.' }, { to: 'finances.taxes', how: 'Contributions and the Saver\'s Credit.' }, { to: 'legal.estate', how: 'Beneficiaries.' }],
      premium: [], income: [] },
    { id: 'giving', name: 'Giving', icon: 'hand-coins', pitch: 'Donations with receipts, charities you trust (checked against the IRS list), volunteering hours, and yearly totals for taxes.',
      tabs: T([
        { id: 'donations', name: 'Donations', table: 'Donations', from: 'commons', view: 'timeline', about: 'Each gift with charity, amount, method, receipt and whether it\'s tax-deductible.',
          cols: [['DonorOrganizationID', 'ref:Organizations', 'To', 'Uses the recipient organization (commons reuses the donor columns for the giver\'s side).', 'req list auto=irs_eo'], ['Amount', 'money', 'Amount', '', 'req list'], ['DonationDate', 'date', 'Date', '', 'req list'], ['Method', 'pick:Card|Bank Transfer|Cash|Check|Stock|In-Kind|Other', 'Method', '', 'list'], ['InKindDescription', 'text', 'Items given', 'Clothes, furniture… with value.', 'list'], ['IsTaxDeductible', 'bool', 'Deductible', '', 'list'], ['ReceiptURL', 'file', 'Receipt', '', 'new']],
          rows: [['Mid-Ohio Food Collective', '50', '2026-11-27', 'Card', '', 'Yes', ''], ['Goodwill Columbus', '0', '2026-08-03', 'In-Kind', '2 bags of clothes (about $60)', 'Yes', '']] },
        { id: 'charities', name: 'Charities', table: 'Organizations', from: 'commons', filter: 'Nonprofits you support', about: 'Charities with IRS status, ProPublica financials and your yearly total.',
          cols: [['Name', 'text', 'Charity', '', 'req list auto=irs_eo,propublica_np'], ['IrsStatus', 'calc', 'IRS status', 'Eligible to receive deductible gifts?', 'list'], ['Revenue', 'calc', 'Revenue', 'From its latest Form 990.', 'list'], ['YourTotal', 'calc', 'You gave this year', '', 'list']],
          rows: [['Mid-Ohio Food Collective', '501(c)(3), eligible', '$100M+ (example)', '$50']] },
        { id: 'volunteering', name: 'Volunteering', table: 'VolunteerShifts', from: 'commons', about: 'Hours volunteered (miles driven for charity are deductible; time is not).',
          cols: [['VolunteerOpportunityID', 'ref:VolunteerOpportunities', 'Where', '', 'req list'], ['Status', 'pick:Signed Up|Attended|No-show|Cancelled', 'Status', '', 'list'], ['Hours', 'num', 'Hours', '', 'list']],
          rows: [['Mid-Ohio Food Collective warehouse shift', 'Attended', '3']] },
      ]),
      tools: [
        { id: 'check', name: 'Is this charity real?', status: 'works', about: 'IRS tax-exempt status, revoked list, and ProPublica Form 990s; warns about look-alike names.', uses: ['irs_eo', 'propublica_np'] },
        { id: 'year', name: 'Giving this year', status: 'works', about: 'Totals by charity, deductible amount, charity miles from Vehicles, and receipts missing for gifts of $250 or more.', uses: ['donations', 'home.vehicles.trips', 'finances.taxes'] },
      ],
      see: ['irs_teos', 'volunteer_gov', 'americorps', 'ftc_charity_scams'],
      data: ['irs_eo', 'propublica_np', 'everyorg'],
      links: [{ to: 'finances.taxes', how: 'Deductions.' }, { to: 'local.locals', how: 'Volunteer groups.' }, { to: 'home.belongings', how: 'Donated items.' }, { to: 'home.wardrobe', how: 'Clothes given away.' }],
      premium: [], income: ['Never take a cut of donations; Seymour links to the charity\'s own page.'] },
  ],
  rules: [
    { when: 'a donation of $250 or more has no receipt', then: ['Remind to get the written acknowledgment before filing taxes.'], to: ['finances.giving', 'finances.taxes'] },
    { when: 'a job ends in Career with a retirement plan', then: ['Add a task: roll over or keep the old 401(k), and note the plan contact.'], to: ['finances.retirement', 'career.profile'] },
  ],
});

// ================================================================================== GOVERNMENT
SEY.addModules('government', {
  team: [
    { who: 'Public benefits navigator (211 and legal aid)', on: 'benefits', says: ['People lose benefits at renewal, not application: a missed recertification letter ends SNAP or Medicaid. Track every case, renewal date and the papers each office wants.', 'Screen for everything at once; one program often qualifies you for others.'],
      changed: ['Benefits: each case with program, case number (last four), caseworker, renewal date and documents needed; a screener that links to official applications.'] },
    { who: 'Veterans service officer (accredited VSO)', on: 'service', says: ['Veterans leave benefits unclaimed: disability ratings that should be higher, GI Bill months, VA health care, home loans and state benefits. An accredited VSO helps free; never pay a claim shark.', 'Keep the DD-214 safe and know where it is.'],
      changed: ['Military and veterans: service record, DD-214 location, VA disability rating and claims, GI Bill months left, VA facilities near you, and free accredited help.'] },
  ],
  modules: [
    { id: 'benefits', name: 'Benefits', icon: 'hand-helping', pitch: 'Public benefits you get or could get: SNAP, Medicaid, WIC, housing help, unemployment, SSI and more, with renewal dates, documents and case notes.',
      tabs: T([
        { id: 'cases', name: 'My benefits', table: 'BenefitCases', from: 'new', view: 'cards', about: 'Each program with case number (last four), office, caseworker, amount and renewal date.',
          cols: [['PersonID', 'ref:People', 'For', '', 'req list'], ['Program', 'pick:SNAP|Medicaid|CHIP|WIC|TANF|SSI|SSDI|Unemployment|Housing voucher|LIHEAP|Lifeline|Child care|Other', 'Program', '', 'req list'], ['CaseLastFour', 'last4', 'Case number (last 4)', '', 'list priv'], ['OfficeOrganizationID', 'ref:Organizations', 'Office', '', 'list'], ['Amount', 'money', 'Amount', '', 'list priv'], ['RenewalDate', 'date', 'Renew by', 'Reminders at 60, 30 and 10 days.', 'list'], ['Status', 'pick:Applying|Active|Renewing|Denied|Appealing|Ended', 'Status', '', 'req list']],
          rows: [['Linda Ellis (Mom)', 'Medicaid', '4471', 'Franklin County JFS', '', '2027-01-07', 'Renewing']] },
        { id: 'papers', name: 'Papers needed', table: 'Tasks', from: 'commons', filter: 'Benefit documents', about: 'What each office asked for, with due dates; attach the scan from Files.',
          cols: [['Name', 'text', 'Paper', '', 'req list'], ['DueDate', 'datetime', 'Due', '', 'list'], ['Status', 'pick:Not Started|In Progress|On Hold|Completed|Cancelled', 'Status', '', 'list']],
          rows: [['Mom: last 30 days of pay stubs', '2027-01-05 00:00', 'In Progress']] },
        { id: 'screener', name: 'Could I qualify?', table: 'BenefitCases', from: 'view', about: 'Programs you may qualify for from household size, income and situation (on the device), with the official application.',
          cols: [['Program', 'text', 'Program', '', 'list'], ['Why', 'text', 'Why it may fit', '', 'list'], ['Apply', 'url', 'Apply', '', 'list']],
          rows: [['Saver\'s Credit', 'Income under the limit and you contribute to a 401(k)', 'irs.gov/savers-credit'], ['Lifeline (phone or internet)', 'Mom is on Medicaid', 'lifelinesupport.org']] },
      ]),
      tools: [
        { id: 'renew', name: 'Renewal kit', status: 'works', about: 'Before a renewal: the form link, documents from Files, and a checklist; after: the date you sent it and a confirmation note.', uses: ['cases', 'papers', 'core.files'] },
        { id: 'appeal', name: 'Appeal a denial', status: 'works', about: 'The deadline (often 30 to 90 days), how to ask for a hearing, and free legal aid.', uses: ['cases', 'legal.matters'] },
      ],
      see: ['usagov_benefits_p', 'findhelp_211', 'snap', 'medicaid', 'wic', 'lifeline', 'ssa_disability', 'c1s_ui', 'lawhelp', 'benefitscheckup'],
      data: ['usagov_benefits', 'programs'],
      links: [{ to: 'finances.income', how: 'Benefit income.' }, { to: 'home.mail', how: 'Renewal letters.' }, { to: 'family.caregiving', how: 'A parent\'s benefits.' }, { to: 'finances.freestuff', how: 'More free help.' }],
      premium: [], income: [] },
    { id: 'service', name: 'Military and veterans', icon: 'medal', pitch: 'For service members, veterans and their families: service record, VA claims and rating, GI Bill, VA health care and facilities, and free accredited help.',
      tabs: T([
        { id: 'record', name: 'Service record', table: 'MilitaryService', from: 'new', view: 'form', about: 'Branch, dates, job (MOS, rating or AFSC), rank, discharge and where the DD-214 is kept.',
          cols: [['PersonID', 'ref:People', 'Who', '', 'req'], ['Branch', 'pick:Army|Navy|Air Force|Marine Corps|Coast Guard|Space Force|National Guard|Reserve', 'Branch', '', 'req list'], ['StartDate', 'date', 'Entered', '', 'list'], ['EndDate', 'date', 'Separated', '', 'list'], ['JobCode', 'text', 'Job (MOS)', 'Translates to civilian jobs (O*NET).', 'list auto=onet_military'], ['DischargeType', 'pick:Honorable|General|Other than honorable|Bad conduct|Dishonorable|Still serving', 'Discharge', '', 'list priv'], ['DD214Where', 'text', 'DD-214 kept', '', 'list']],
          rows: [['Jordan Ellis', 'Army', '2010-06-14', '2014-06-13', '25B Information Technology Specialist', 'Honorable', 'Fire safe; scan in Files']] },
        { id: 'claims', name: 'VA claims', table: 'VAClaims', from: 'new', view: 'board:Status', about: 'Disability claims and ratings, education and home loan benefits, with status and decision dates.',
          cols: [['Kind', 'pick:Disability|Education (GI Bill)|Home loan|Health care|Pension|Other', 'Kind', '', 'req list'], ['Condition', 'text', 'Condition', '', 'list priv'], ['Rating', 'pct', 'Rating', '', 'list priv'], ['Status', 'pick:Gathering|Filed|Under review|Decision|Appeal', 'Status', '', 'req list'], ['DecisionDate', 'date', 'Decision', '', 'list']],
          rows: [['Disability', 'Tinnitus', '10', 'Decision', '2015-03-20'], ['Education (GI Bill)', '', '', 'Decision', '2015-08-01']] },
        { id: 'facilities', name: 'VA near you', table: 'Establishments', from: 'view', about: 'VA medical centers, clinics, Vet Centers and benefits offices near your places.',
          cols: [['Name', 'text', 'Facility', '', 'list'], ['Kind', 'text', 'Kind', '', 'list'], ['Distance', 'calc', 'Distance', '', 'list']],
          rows: [['Chalmers P. Wylie VA Ambulatory Care Center', 'Health', '4 miles'], ['Columbus Vet Center', 'Vet Center', '6 miles']] },
      ]),
      tools: [
        { id: 'gi-bill', name: 'GI Bill left', status: 'works', about: 'Months and days of entitlement left and what a program would cost (GI Bill Comparison Tool link).', uses: ['claims', 'education.schools'] },
        { id: 'translate', name: 'Military to civilian', status: 'works', about: 'Your MOS translated to civilian job titles and skills for the résumé (O*NET crosswalk).', uses: ['record', 'onet_military', 'career.profile'] },
      ],
      see: ['va_benefits', 'vso_find', 'vet_centers', 'veterans_crisis_line', 'military_onesource', 'hire_heroes', 'gi_bill', 'va_caregivers'],
      data: ['va_facilities', 'onet_military'],
      links: [{ to: 'career.profile', how: 'Service on your résumé.' }, { to: 'health.care', how: 'VA health care.' }, { to: 'legal.documents', how: 'DD-214.' }, { to: 'education.schools', how: 'GI Bill schools.' }, { to: 'finances.debt', how: 'VA home loan.' }],
      premium: [], income: [] },
  ],
  rules: [
    { when: 'a benefit renewal date is 60, 30 or 10 days away', then: ['Put it on Today with the renewal kit.'], to: ['government.benefits'] },
    { when: 'income or household size changes in Finances or Family', then: ['Remind to report it to benefit offices if required, and re-run the screener.'], to: ['government.benefits'] },
    { when: 'a veteran adds a new medical condition', then: ['Mention a free accredited VSO can review whether it is service-connected.'], to: ['government.service', 'health.medicines'] },
  ],
});

// ================================================================================== HEALTH
SEY.addModules('health', {
  team: [
    { who: 'Pharmacist (PharmD)', on: 'medicines', says: ['One medicine list for everyone in the household, with doses, prescriber, pharmacy and refill dates; check interactions whenever something is added.', 'Price shop: the same generic can cost 10 times more at one pharmacy; Cost Plus Drugs and manufacturer programs help.'],
      changed: ['Medicines (split from Medical) keeps medicines, doses, conditions and vaccines, plus pharmacies and a price check.'] },
    { who: 'Optometrist and audiologist', on: 'vision', says: ['Glasses prescriptions are yours to take (FTC Eyeglass Rule); contact lens prescriptions last at least a year. Over-the-counter hearing aids are legal and cheaper for mild to moderate loss.'],
      changed: ['Eyes and ears: exams, glasses and contact prescriptions with expiration, hearing tests, and glasses and hearing aids with warranty.'] },
    { who: 'Addiction medicine physician and peer recovery specialist', on: 'recovery', says: ['Recovery is personal: sober days, triggers, meetings and people to call; no shame language, and harm reduction (naloxone, fentanyl test strips) saves lives.'],
      changed: ['Recovery: a private day counter, cravings and triggers, meetings, support people, naloxone reminder, and the SAMHSA helpline always visible.'] },
    { who: 'OB-GYN, reproductive health nurse and privacy attorney', on: 'reproductive', says: ['Cycle and pregnancy data are among the most sensitive data people have; keep them on the device, never in analytics, never in shared household sync unless chosen.'],
      changed: ['Reproductive health is locked, device-only by default, and excluded from backups unless the person opts in; cycle, contraception and screenings.'] },
    { who: 'Disability rights advocate and occupational therapist', on: 'access', says: ['People with disabilities manage accommodations, equipment, services and benefits at once; one record of needs and accommodations to share with work, school or a doctor saves retelling.'],
      changed: ['Access needs: needs and accommodations, equipment with repairs, services like paratransit, and requests with dates and outcomes.'] },
  ],
  modules: [
    { id: 'medicines', name: 'Medicines', icon: 'pill', pitch: 'Medicines and doses for everyone in the household, conditions and allergies, vaccines, refills, pharmacies and paying less.',
      tabs: T([
        { id: 'pharmacies', name: 'Pharmacies', table: 'PersonEstablishments', from: 'commons', filter: 'Pharmacies', about: 'Your pharmacies with hours and which prescriptions are at each.',
          cols: [['EstablishmentID', 'ref:Establishments', 'Pharmacy', '', 'req list'], ['IsFavorite', 'bool', 'Main pharmacy', '', 'list'], ['Notes', 'text', 'Notes', 'Hours, drive-through…', 'list']],
          rows: [['Kroger Pharmacy (Grandview)', 'Yes', 'Drive-through until 9 PM']] },
      ]),
      tools: [
        { id: 'interactions', name: 'Check interactions', status: 'works', about: 'Checks every medicine and supplement in the household list against each other (RxNorm and DailyMed), and says to ask the pharmacist.', uses: ['medicines', 'rxnorm', 'dailymed'] },
        { id: 'price', name: 'Pay less for a medicine', status: 'works', about: 'Generic options, Cost Plus Drugs price, manufacturer assistance and NeedyMeds for this drug.', uses: ['medicines', 'rxnorm'] },
      ],
      see: ['poison_control', 'cost_plus', 'needymeds', 'medicare_extra_help', 'dea_takeback'],
      data: ['rxnorm', 'dailymed', 'openfda', 'cvx'],
      links: [{ to: 'health.care', how: 'Who prescribed it.' }, { to: 'family.caregiving', how: 'A parent\'s medicines.' }, { to: 'food.nutrition', how: 'Food and medicine interactions.' }, { to: 'safety.alerts', how: 'Drug recalls.' }],
      premium: [], income: [] },
    { id: 'vision', name: 'Eyes and ears', icon: 'eye', pitch: 'Eye and hearing exams, glasses and contact prescriptions with expiration dates, hearing tests, and glasses and hearing aids.',
      tabs: T([
        { id: 'exams', name: 'Exams', table: 'Appointments', from: 'commons', filter: 'Eye and hearing', about: 'Eye exams and hearing tests with the doctor and what was found.',
          cols: [['AppointmentType', 'pick:Checkup|Dental Cleaning|Eye Exam|Specialist|Urgent Care|Emergency|Telehealth|Therapy|Lab Work|Vaccination|Vet Visit|Grooming|Other', 'Kind', '', 'req list'], ['ScheduledAt', 'datetime', 'When', '', 'req list'], ['DoctorID', 'ref:Doctors', 'Doctor', '', 'list auto=health.care.doctors'], ['Status', 'pick:Scheduled|Completed|Cancelled|Rescheduled|No-show', 'Status', '', 'list']],
          rows: [['Eye Exam', '2026-02-18 16:00', 'Dr. Kim (Eyetopia, example)', 'Completed']] },
        { id: 'rx', name: 'Prescriptions', table: 'VisionPrescriptions', from: 'new', about: 'Glasses and contact lens prescriptions (yours to take anywhere) with expiration.',
          cols: [['PersonID', 'ref:People', 'For', '', 'req list'], ['Kind', 'pick:Glasses|Contacts', 'Kind', '', 'req list'], ['RightEye', 'text', 'Right (OD)', 'Sphere, cylinder, axis.', 'list'], ['LeftEye', 'text', 'Left (OS)', '', 'list'], ['PupillaryDistance', 'num', 'PD', '', 'adv'], ['ExpirationDate', 'date', 'Expires', '', 'list']],
          rows: [['Jordan Ellis', 'Glasses', '-1.75 -0.50 x 180', '-1.50', '63', '2028-02-18']] },
        { id: 'aids', name: 'Glasses and hearing aids', table: 'Belongings', from: 'commons', filter: 'Glasses and hearing aids', about: 'Pairs you own with warranty and where bought.',
          cols: [['Name', 'text', 'Item', '', 'req list'], ['PurchaseDate', 'date', 'Bought', '', 'list'], ['PurchasePrice', 'money', 'Paid', '', 'list'], ['WarrantyEndDate', 'date', 'Warranty', '', 'list']],
          rows: [['Everyday glasses', '2026-03-01', '79', '2027-03-01']] },
      ]),
      tools: [
        { id: 'order', name: 'Order glasses or contacts', status: 'works', about: 'Your prescription ready to paste into any store, and your rights under the FTC Eyeglass and Contact Lens Rules.', uses: ['rx'] },
        { id: 'hearing', name: 'Hearing check', status: 'works', about: 'When to get tested, free online screeners, and what over-the-counter hearing aids are for.', uses: ['exams'] },
      ],
      see: ['ftc_eyeglass_rule', 'eyecare_america', 'new_eyes', 'hlaa', 'fda_otc_hearing'],
      data: ['npi'],
      links: [{ to: 'health.care', how: 'Eye doctors are doctors.' }, { to: 'finances.insurance', how: 'Vision insurance and FSA.' }, { to: 'home.belongings', how: 'Glasses and aids are belongings.' }],
      premium: [], income: [] },
    { id: 'recovery', name: 'Recovery', icon: 'sprout', pitch: 'Private support for cutting back or quitting alcohol, tobacco, vaping or drugs: days, cravings and triggers, meetings, people to call, and help any time.',
      tabs: T([
        { id: 'days', name: 'Days', table: 'Habits', from: 'commons', filter: 'Quit or cut back', view: 'cards', about: 'What you\'re quitting or cutting back, since when, and money and time saved.',
          cols: [['Name', 'text', 'Goal', '', 'req list'], ['HabitType', 'pick:Build|Break', 'Kind', '', 'list'], ['StartDate', 'date', 'Since', '', 'req list'], ['SavedPerDay', 'money', 'Money saved a day', '', 'list new']],
          rows: [['No vaping', 'Break', '2026-09-01', '6']] },
        { id: 'cravings', name: 'Cravings', table: 'MoodLog', from: 'commons', filter: 'Cravings and triggers', view: 'timeline', about: 'When cravings hit, what triggered them and what helped.',
          cols: [['LoggedAt', 'datetime', 'When', '', 'req list'], ['Intensity', 'rating', 'How strong', '', 'list new'], ['Trigger', 'text', 'Trigger', '', 'list new'], ['WhatHelped', 'text', 'What helped', '', 'list new']],
          rows: [['2026-12-10 21:30', '3', 'Stress after on-call shift', 'Walked Biscuit, texted Sam']] },
        { id: 'meetings', name: 'Meetings and support', table: 'CommunityGroups', from: 'commons', filter: 'Support groups', about: 'Meetings you go to and people you can call.',
          cols: [['Name', 'text', 'Group or meeting', '', 'req list'], ['MeetingSchedule', 'text', 'When', '', 'list'], ['Phone', 'phone', 'Phone', '', 'list'], ['WebsiteURL', 'url', 'Link', '', '']],
          rows: [['Smokefree.gov text program', 'Daily texts', '', 'smokefree.gov']] },
      ]),
      tools: [
        { id: 'urge', name: 'Ride out a craving', status: 'works', about: 'A 10-minute plan: breathe, delay, distract, call someone, with your own reasons to stay on track.', uses: ['cravings', 'health.mental'] },
        { id: 'naloxone', name: 'Naloxone and safety', status: 'works', about: 'Where to get naloxone free or over the counter near you, and how to use it.', uses: ['meetings'] },
      ],
      see: ['samhsa_helpline', 'lifeline_988', 'findtreatment_p', 'smokefree_gov', 'rethinking_drinking', 'aa', 'smart_recovery', 'naloxone_finder'],
      data: ['findtreatment'],
      links: [{ to: 'health.mental', how: 'Mood and sleep.' }, { to: 'personal.habits', how: 'Habits you\'re building instead.' }, { to: 'finances.banking', how: 'Money saved.' }],
      premium: [], income: ['Never: no ads, no data sharing, no paid features in Recovery.'] },
    { id: 'reproductive', name: 'Reproductive health', icon: 'flower', pitch: 'Cycle, contraception, sexual health screenings and planning, kept on your device only and locked.',
      tabs: T([
        { id: 'cycle', name: 'Cycle', table: 'CycleLog', from: 'new', view: 'calendar', about: 'Period days, flow and symptoms, with predictions made on the device. Never synced unless you turn it on.',
          cols: [['LogDate', 'date', 'Date', '', 'req list priv'], ['Flow', 'pick:None|Spotting|Light|Medium|Heavy', 'Flow', '', 'list priv'], ['Symptoms', 'tags', 'Symptoms', '', 'list priv'], ['Notes', 'text', 'Notes', '', 'priv']],
          rows: [], empty: 'Private and device-only. Turn on in Settings > Modules.' },
        { id: 'contraception', name: 'Contraception', table: 'PersonMedications', from: 'commons', filter: 'Contraception', about: 'Method, start date, refills and replacement dates (ring, patch, IUD, implant).',
          cols: [['MedicationID', 'ref:Medications', 'Method', '', 'req list priv'], ['StartDate', 'date', 'Started', '', 'list priv'], ['NextRefillDate', 'date', 'Refill or replace', '', 'list priv']],
          rows: [] },
        { id: 'screenings', name: 'Screenings', table: 'Appointments', from: 'commons', filter: 'Reproductive and sexual health', about: 'Pap and HPV tests, STI screening and well-woman visits on the USPSTF schedule.',
          cols: [['ScheduledAt', 'datetime', 'When', '', 'req list priv'], ['Reason', 'text', 'Screening', '', 'list priv'], ['Status', 'pick:Scheduled|Completed|Cancelled|Rescheduled|No-show', 'Status', '', 'list']],
          rows: [] },
      ]),
      tools: [
        { id: 'privacy', name: 'Privacy settings', status: 'works', about: 'Choose device-only (default), include in encrypted backup, or include in sync; erase all reproductive data in one step.', uses: ['cycle'] },
      ],
      see: ['title_x_finder', 'bedsider', 'hrsa_health_center', 'postpartum_support'],
      data: ['uspstf', 'medlineplus'],
      links: [{ to: 'family.parenting', how: 'Pregnancy.' }, { to: 'health.medicines', how: 'Contraception is a medicine.' }],
      premium: [], income: ['Never: no ads, analytics or paid features in Reproductive health.'] },
    { id: 'access', name: 'Access needs', icon: 'accessibility', pitch: 'For people with disabilities and their families: needs and accommodations to share once, equipment and repairs, services like paratransit, and benefits.',
      tabs: T([
        { id: 'needs', name: 'Needs and accommodations', table: 'AccessNeeds', from: 'new', about: 'What helps you at work, school, the doctor and when traveling, written once to share.',
          cols: [['PersonID', 'ref:People', 'For', '', 'req list'], ['Area', 'pick:Mobility|Vision|Hearing|Cognitive|Communication|Mental health|Chronic illness|Other', 'Area', '', 'list priv'], ['Accommodation', 'text', 'What helps', '', 'req list'], ['Where', 'checks:Work|School|Medical|Travel|Home', 'Where', '', 'list']],
          rows: [] },
        { id: 'equipment', name: 'Equipment', table: 'Belongings', from: 'commons', filter: 'Medical and assistive equipment', about: 'Wheelchairs, CPAP, hearing devices, mobility aids, with supplier, warranty and supply refill dates.',
          cols: [['Name', 'text', 'Equipment', '', 'req list'], ['PurchaseDate', 'date', 'Got it', '', 'list'], ['WarrantyEndDate', 'date', 'Warranty', '', 'list'], ['Notes', 'text', 'Supplier and supplies', '', 'list']],
          rows: [] },
        { id: 'requests', name: 'Requests', table: 'Tasks', from: 'commons', filter: 'Accommodation requests', view: 'board:Status', about: 'Accommodation requests to employers, schools, landlords and agencies, with dates and answers.',
          cols: [['Name', 'text', 'Request', '', 'req list'], ['RelatedOrganizationID', 'ref:Organizations', 'To', '', 'list'], ['Status', 'pick:Not Started|In Progress|On Hold|Completed|Cancelled', 'Status', '', 'list']],
          rows: [] },
      ]),
      tools: [
        { id: 'share', name: 'Accommodation summary', status: 'works', about: 'A one-page summary of needs and accommodations for a new job, school or doctor.', uses: ['needs'] },
        { id: 'request', name: 'Ask for an accommodation', status: 'works', about: 'A request letter with the Job Accommodation Network\'s ideas for your situation and your ADA rights.', uses: ['needs', 'requests'] },
      ],
      see: ['ada_gov', 'jan', 'at3center', 'ndrn', 'able_nrc', 'ssa_disability', 'reduced_fare_transit', 'tsa_cares'],
      data: [],
      links: [{ to: 'career.work', how: 'Workplace accommodations.' }, { to: 'education.schools', how: 'School accommodations (504).' }, { to: 'local.transit', how: 'Paratransit.' }, { to: 'government.benefits', how: 'SSI and SSDI.' }, { to: 'technology.devices', how: 'Built-in accessibility features.' }],
      premium: [], income: [] },
  ],
  rules: [
    { when: 'a glasses or contact prescription expires within 30 days', then: ['Suggest scheduling an eye exam.'], to: ['health.vision'] },
    { when: 'a medicine is added for anyone in the household', then: ['Check interactions with everything else they take.'], to: ['health.medicines'] },
    { when: 'a recovery milestone is reached (30, 90, 365 days)', then: ['Celebrate it quietly on Today (only if the person chose to see milestones).'], to: ['health.recovery'] },
  ],
});

// ================================================================================== LOCAL
SEY.addModules('local', {
  team: [
    { who: 'Transit planner and mobility advocate', on: 'transit', says: ['Many people don\'t drive; transit, bikes, scooters, paratransit and reduced fares should be as easy as driving directions.', 'Open GTFS and GBFS feeds give routes, times and bike-share stations free.'],
      changed: ['Getting around: transit passes and fares, saved routes, bike share, parking and tolls, and reduced-fare programs.'] },
  ],
  modules: [
    { id: 'transit', name: 'Getting around', icon: 'bus', pitch: 'Buses, trains, bikes, scooters, parking and tolls: passes and fares, saved routes, the real cost of your commute, and reduced fares.',
      tabs: T([
        { id: 'passes', name: 'Passes', table: 'TransitPasses', from: 'new', about: 'Transit passes, bike-share memberships, toll tags and parking permits with balance and renewal.',
          cols: [['Name', 'text', 'Pass', '', 'req list'], ['Kind', 'pick:Transit|Bike share|Toll tag|Parking permit|Rideshare|Other', 'Kind', '', 'list'], ['OrganizationID', 'ref:Organizations', 'Agency', '', 'list'], ['Balance', 'money', 'Balance', '', 'list'], ['RenewalDate', 'date', 'Renews', '', 'list'], ['CardLastFour', 'last4', 'Card (last 4)', '', 'adv']],
          rows: [['COTA Smartcard', 'Transit', 'COTA', '18.50', '', '3301'], ['CoGo bike share', 'Bike share', 'CoGo', '', '2027-04-01', '']] },
        { id: 'routes', name: 'Routes', table: 'SavedRoutes', from: 'new', about: 'Trips you make often, with each way to get there and how long it takes.',
          cols: [['Name', 'text', 'Route', '', 'req list'], ['FromPlace', 'place', 'From', '', 'list auto=core.places'], ['ToPlace', 'place', 'To', '', 'list auto=core.places'], ['Mode', 'checks:Drive|Bus|Train|Bike|Walk|Scooter', 'Ways', '', 'list'], ['Minutes', 'int', 'Usual minutes', '', 'list']],
          rows: [['Home to work', 'Home (Columbus)', 'Riverbend Health (example)', 'Drive, Bus', '22']] },
        { id: 'commute', name: 'Commute cost', table: 'SavedRoutes', from: 'view', about: 'What each way to work really costs per month (fuel, parking, wear, fares) and the time it takes.',
          cols: [['Way', 'text', 'Way', '', 'list'], ['PerMonth', 'calc', 'Per month', '', 'list'], ['Time', 'calc', 'Time a day', '', 'list']],
          rows: [['Drive', '$186 (fuel, parking, wear at IRS rate)', '44 min'], ['Bus (COTA #2)', '$62 (31-day pass)', '62 min']] },
      ]),
      tools: [
        { id: 'next', name: 'Next departures', status: 'works', about: 'Next buses or trains at your saved stops from the agency\'s open feed, where real-time is published.', uses: ['routes', 'mobility_db'] },
        { id: 'bikes', name: 'Bikes near me', status: 'works', about: 'Bike-share and scooter availability from open GBFS feeds.', uses: ['gbfs'] },
        { id: 'reduced', name: 'Reduced fares', status: 'works', about: 'Reduced fare programs for seniors, people with disabilities, students and low-income riders in your area.', uses: ['passes'] },
      ],
      see: ['reduced_fare_transit', 'amtrak_discounts', 'paratransit_ada'],
      data: ['mobility_db', 'gbfs', 'nrel_stations', 'eia_gas'],
      links: [{ to: 'home.vehicles', how: 'Driving costs.' }, { to: 'career.work', how: 'Commute.' }, { to: 'finances.expenses', how: 'Fares and tolls.' }, { to: 'health.access', how: 'Paratransit.' }],
      premium: [], income: [] },
  ],
  rules: [
    { when: 'a transit card balance is below one week\'s fares', then: ['Remind to reload it.'], to: ['local.transit'] },
  ],
});

// ================================================================================== NATURE
SEY.addModules('nature', {
  team: [
    { who: 'Outdoor recreation planner and Leave No Trace trainer', on: 'outdoors', says: ['Hikers and campers need permits, reservations, fire restrictions, water levels and tides in one place, plus a trip plan left with someone.'],
      changed: ['Outdoors: outings log, trip plans with an "if I\'m not back" contact, licenses and permits, gear lists, and conditions (tides, streamflow, fire, park alerts).'] },
    { who: 'State wildlife agency officer (hunting and fishing)', on: 'outdoors', says: ['Licenses, tags and seasons are state by state and change yearly; link to the official regulations, never summarize limits.'], changed: ['Licenses come from Legal > Documents (hunting, fishing, boating) with renewal; seasons link to the state agency.'] },
  ],
  modules: [
    { id: 'outdoors', name: 'Outdoors', icon: 'mountain', pitch: 'Hiking, camping, paddling, fishing and hunting: outings, trip plans someone else can see, licenses and permits, gear, and conditions before you go.',
      tabs: T([
        { id: 'outings', name: 'Outings', table: 'Outings', from: 'new', view: 'timeline', about: 'Hikes, camping trips, paddles and rides with distance, people and photos.',
          cols: [['Name', 'text', 'Outing', '', 'req list'], ['Kind', 'pick:Hike|Camp|Paddle|Bike|Fish|Hunt|Climb|Ski|Other', 'Kind', '', 'list'], ['OutingDate', 'date', 'Date', '', 'req list'], ['EstablishmentID', 'ref:Establishments', 'Park or trail', '', 'list auto=ridb,nps'], ['Miles', 'num', 'Miles', '', 'list'], ['With', 'tags', 'With', '', 'list']],
          rows: [['Highbanks loop with Biscuit', 'Hike', '2026-11-29', 'Highbanks Metro Park', '4.2', 'Biscuit'], ['Hocking Hills camping', 'Camp', '2026-10-17', 'Hocking Hills State Park', '6.0', 'Sam Ortiz']] },
        { id: 'plans', name: 'Trip plans', table: 'Trips', from: 'commons', filter: 'Outdoor trips', about: 'Where you\'re going, when you\'ll be back, and who to call if you\'re not; shared with your contact.',
          cols: [['Name', 'text', 'Trip', '', 'req list'], ['StartDate', 'date', 'Start', '', 'list'], ['EndDate', 'date', 'Back by', '', 'list'], ['EmergencyPersonID', 'ref:People', 'If I\'m not back', '', 'list new'], ['Notes', 'long', 'Route and plan', '', '']],
          rows: [['Red River Gorge weekend', '2027-04-10', '2027-04-11', 'Sam Ortiz', 'Auxier Ridge trail, camp at Koomer Ridge']] },
        { id: 'gear', name: 'Gear', table: 'Belongings', from: 'commons', filter: 'Outdoor gear', view: 'cards', about: 'Tents, packs, boots, rods and more, with packing lists by trip type.',
          cols: [['Name', 'text', 'Gear', '', 'req list'], ['PurchaseDate', 'date', 'Bought', '', 'list'], ['Notes', 'text', 'Notes', '', 'list']],
          rows: [['2-person tent', '2023-05-01', 'Seam seal before spring'], ['Day pack', '2022-03-10', '']] },
      ]),
      tools: [
        { id: 'conditions', name: 'Before you go', status: 'works', about: 'Park alerts and closures (NPS, RIDB), weather, fire danger, tides (NOAA) and river levels (USGS) for the destination.', uses: ['plans', 'nps', 'ridb', 'noaa_tides', 'usgs_water', 'nws'] },
        { id: 'leave-plan', name: 'Leave a trip plan', status: 'works', about: 'Sends the plan to your contact from your phone and reminds you to check in when back.', uses: ['plans'] },
        { id: 'licenses', name: 'Licenses and seasons', status: 'works', about: 'Your hunting, fishing and boating licenses from Legal > Documents, with the state agency\'s regulations and seasons link.', uses: ['legal.documents'] },
      ],
      see: ['nps_free_passes', 'state_parks', 'lnt', 'state_wildlife'],
      data: ['ridb', 'nps', 'noaa_tides', 'usgs_water', 'firms', 'nws'],
      links: [{ to: 'nature.fauna', how: 'Wildlife you see.' }, { to: 'local.attractions', how: 'Parks and trails to try.' }, { to: 'health.fitness', how: 'Hikes count as workouts.' }, { to: 'safety.preparedness', how: 'Car and go-bag kits.' }],
      premium: [], income: [] },
  ],
  rules: [
    { when: 'a trip plan\'s back-by time passes without a check-in', then: ['Prompt the person; if no answer in 2 hours, offer to text their contact (only with permission set in advance).'], to: ['nature.outdoors'] },
  ],
});

// ================================================================================== PERSONAL
SEY.addModules('personal', {
  team: [
    { who: 'Behavior scientist (habit formation)', on: 'habits', says: ['Habits stick when they are tiny, tied to a cue, and tracked without punishment for a missed day.'], changed: ['Habits (split from Goals) with challenges, cues and a "never miss twice" view.'] },
    { who: 'Memory keeper and family archivist', on: 'memories', says: ['Photos are scattered across phones and clouds; the meaning (who, where, why) disappears first. Tag people and places, write one line per photo that matters, and keep a yearly album.'],
      changed: ['Memories: albums from your photo libraries (read on the device), people and places tagged from Core, stories and recordings, and a year in review.'] },
  ],
  modules: [
    { id: 'habits', name: 'Habits', icon: 'repeat', pitch: 'Small daily and weekly habits with check-ins, streaks that forgive a missed day, and challenges.',
      tabs: T([
        { id: 'challenges', name: 'Challenges', table: 'HabitChallenges', from: 'commons', about: '30-day and custom challenges built on a habit.',
          cols: [['Name', 'text', 'Challenge', '', 'req list'], ['HabitID', 'ref:Habits', 'Habit', '', 'req list auto=habits'], ['StartDate', 'date', 'Start', '', 'list'], ['EndDate', 'date', 'End', '', 'list'], ['TargetCheckIns', 'int', 'Goal', '', 'list'], ['Status', 'pick:Active|Completed|Failed|Abandoned', 'Status', '', 'list']],
          rows: [['30 days of 10-minute walks', 'Walk after lunch', '2026-12-01', '2026-12-30', '30', 'Active']] },
      ]),
      tools: [], see: ['move_your_way'], data: [],
      links: [{ to: 'personal.goals', how: 'Habits serve goals.' }, { to: 'health.fitness', how: 'Exercise habits.' }, { to: 'hobbies.creative', how: 'Practice habits.' }],
      premium: [], income: [] },
    { id: 'memories', name: 'Memories', icon: 'images', pitch: 'Your photos and stories with the people, places and moments tagged: albums, recorded family stories, and a year in review.',
      tabs: T([
        { id: 'photos', name: 'Photos', table: 'MediaFiles', from: 'commons', view: 'cards', about: 'Photos and videos from your libraries (read on the device from a folder or an export), with people and places.',
          cols: [['FileName', 'text', 'Photo', '', 'req list'], ['CapturedAt', 'datetime', 'Taken', '', 'list'], ['People', 'calc', 'People', 'Tagged from Core > People.', 'list'], ['Place', 'calc', 'Place', 'From the photo\'s location, rounded.', 'list'], ['Caption', 'text', 'Why it matters', '', 'list new']],
          rows: [['IMG_2025_first_snow.jpg', '2025-12-03 09:12', 'Biscuit', 'Highbanks Metro Park', 'First snow hike with Biscuit']] },
        { id: 'albums', name: 'Albums', table: 'MediaAlbums', from: 'commons', view: 'cards', about: 'Albums by event, year or person; shareable as a file.',
          cols: [['Name', 'text', 'Album', '', 'req list'], ['Description', 'text', 'About', '', 'list'], ['IsShared', 'bool', 'Shared', '', 'list']],
          rows: [['2026', 'The year', 'No'], ['Biscuit', 'Every good dog photo', 'No']] },
        { id: 'stories', name: 'Stories', table: 'Attachments', from: 'commons', filter: 'Recorded stories', about: 'Recorded and written family stories, with who told them (from Family tree interviews).',
          cols: [['FileName', 'text', 'Story', '', 'req list'], ['Description', 'text', 'About', '', 'list'], ['PersonID', 'ref:People', 'Told by', '', 'list new']],
          rows: [['Grandpa Ray on the 1978 blizzard.m4a', 'Snowed in for a week at the farm', 'Ray Ellis']] },
      ]),
      tools: [
        { id: 'import', name: 'Import photos', status: 'works', about: 'Reads a photo folder, Google Takeout or Apple Photos export on the device; nothing is uploaded.', uses: ['photos'] },
        { id: 'year', name: 'Year in review', status: 'works', about: 'Your year from every module: places, people, books, hikes, wins, photos, with nothing shared unless you choose.', uses: ['photos', 'personal.journal', 'core.places', 'entertainment.literature', 'career.work'] },
      ],
      see: ['loc_preservation', 'familysearch'],
      data: ['exif'],
      links: [{ to: 'family.familytree', how: 'Stories and old photos of relatives.' }, { to: 'personal.journal', how: 'On this day.' }, { to: 'hobbies.photography', how: 'Your best shots.' }, { to: 'technology.systems', how: 'Photo backups.' }],
      premium: ['Encrypted photo backup beyond the free allowance.'], income: [] },
  ],
  rules: [
    { when: 'a habit is missed two days in a row', then: ['Suggest making it smaller for a week, never a guilt message.'], to: ['personal.habits'] },
    { when: 'a date matches a past photo or journal entry', then: ['Show "On this day" on Today.'], to: ['personal.memories', 'personal.journal'] },
  ],
});

// ================================================================================== TECHNOLOGY
SEY.addModules('technology', {
  team: [
    { who: 'Privacy researcher (data brokers)', on: 'security', says: ['Hundreds of data brokers sell names, addresses and phone numbers; opting out one by one works but takes time, so do the biggest people-search sites first and recheck yearly.', 'California residents can use the state\'s free DROP platform to tell every registered broker at once.'],
      changed: ['Security and privacy adds data broker opt-outs (DROP for Californians, a ranked list for others), breach exposure and a privacy checkup.'] },
    { who: 'Digital wellbeing researcher', on: 'digitallife', says: ['People want control, not shame: see where time goes, download your data regularly, and clean up old accounts and storage.'], changed: ['Digital life: data downloads from big platforms, social accounts, storage, and screen time you choose to log.'] },
  ],
  modules: [
    { id: 'security', name: 'Security and privacy', icon: 'shield-check', pitch: 'Keep accounts safe and your data yours: sign-in safety for every account, breaches, actively exploited flaws, data broker opt-outs and a privacy checkup.',
      tabs: T([
        { id: 'brokers', name: 'Data brokers', table: 'OptOuts', from: 'new', filter: 'Data brokers', view: 'board:Status', about: 'People-search and data broker sites, biggest first, with opt-out status and a yearly recheck.',
          cols: [['Name', 'text', 'Site', '', 'req list'], ['Kind', 'pick:Junk mail|Credit offers|Phone calls|Catalogs|Data broker|Email|Other', 'Kind', '', 'list'], ['Status', 'pick:To do|Done|Renew', 'Status', '', 'req list'], ['DoneDate', 'date', 'Done', '', 'list'], ['RenewDate', 'date', 'Recheck', '', 'list'], ['URL', 'url', 'Opt-out page', '', '']],
          rows: [['Whitepages (example)', 'Data broker', 'Done', '2026-06-01', '2027-06-01', ''], ['Spokeo (example)', 'Data broker', 'To do', '', '', '']] },
      ]),
      tools: [
        { id: 'privacy-checkup', name: 'Privacy checkup', status: 'works', about: 'Phone, browser and Google, Apple, Microsoft and Meta privacy settings, step by step, with what each changes.', uses: ['accounts'] },
        { id: 'drop', name: 'California DROP', status: 'works', about: 'For California residents: one free request to every registered data broker through the state\'s DROP platform.', uses: ['brokers'] },
      ],
      see: ['privacy_guides', 'cppa_drop', 'cisa_secure', 'identitytheft_gov', 'ftc_tech_support'],
      data: ['twofa_directory', 'passkeys_directory', 'hibp_breaches', 'pwned_passwords', 'cisa_kev', 'nvd', 'osv', 'epss', 'broker_list'],
      links: [{ to: 'safety.scams', how: 'Scams and identity theft.' }, { to: 'legal.estate', how: 'Digital legacy.' }, { to: 'technology.apps', how: 'Apps you use.' }, { to: 'home.mail', how: 'Junk mail and call opt-outs.' }],
      premium: ['Breach alerts for your own email addresses (Have I Been Pwned paid API).'], income: [] },
    { id: 'digitallife', name: 'Digital life', icon: 'cloud', pitch: 'Your life online: download your data from big platforms, social accounts, cloud storage and what fills it, and screen time if you want to see it.',
      tabs: T([
        { id: 'exports', name: 'Data downloads', table: 'DataExports', from: 'new', about: 'When you last downloaded your data from Google, Apple, Meta, Microsoft, Amazon and others, and where the file is.',
          cols: [['Platform', 'text', 'Platform', '', 'req list'], ['LastExportDate', 'date', 'Last downloaded', '', 'list'], ['StoredWhere', 'text', 'Kept at', '', 'list'], ['HowURL', 'url', 'How to download', '', 'list']],
          rows: [['Google (Takeout)', '2026-01-15', 'External drive', 'takeout.google.com'], ['Facebook', '', '', 'facebook.com/dyi']] },
        { id: 'social', name: 'Social accounts', table: 'OnlineAccounts', from: 'commons', filter: 'Social media', about: 'Profiles you have, whether you still use them, and privacy settings checked.',
          cols: [['OrganizationID', 'ref:Organizations', 'Platform', '', 'req list'], ['Username', 'text', 'Handle', '', 'list'], ['Status', 'pick:Active|Closed', 'Status', '', 'list'], ['PrivacyChecked', 'date', 'Privacy checked', '', 'list new']],
          rows: [['Instagram', '@jordan.hikes', 'Active', '2026-05-02'], ['X', '@jellis_it', 'Closed', '']] },
        { id: 'screen', name: 'Screen time', table: 'ScreenTime', from: 'new', view: 'timeline', about: 'Weekly screen time you type or import from your phone\'s report, with your own targets.',
          cols: [['WeekOf', 'date', 'Week of', '', 'req list'], ['Hours', 'num', 'Hours', '', 'req list'], ['TopApp', 'text', 'Top app', '', 'list'], ['Target', 'num', 'Target hours', '', 'list']],
          rows: [['2026-12-07', '24.5', 'YouTube', '21']] },
      ]),
      tools: [
        { id: 'cleanup', name: 'Account cleanup', status: 'works', about: 'Old accounts you no longer use (from Apps and Accounts), with each site\'s delete link (JustDeleteMe list).', uses: ['social', 'technology.security.accounts'] },
        { id: 'storage', name: 'What\'s filling my storage?', status: 'works', about: 'Your cloud storage plans and what to clear before paying for more.', uses: ['technology.apps.subscriptions'] },
      ],
      see: ['privacy_guides', 'justdeleteme'],
      data: [],
      links: [{ to: 'legal.estate', how: 'Digital legacy wishes.' }, { to: 'personal.memories', how: 'Photos from downloads.' }, { to: 'health.mental', how: 'Screen time and mood.' }],
      premium: [], income: [] },
  ],
  rules: [
    { when: 'a data download is older than a year', then: ['Suggest a fresh download for the platforms you use most.'], to: ['technology.digitallife'] },
    { when: 'a data broker opt-out\'s recheck date arrives', then: ['Add a recheck task.'], to: ['technology.security'] },
  ],
});

// ================================================================================== CONNECTIONS
// The developer pass: every module is reachable from the places people already are.
SEY.addLinks([
  ['core.places', 'core.things', 'Things kept at a place.'],
  ['home.belongings', 'core.things', 'Belongings are things.'],
  ['finances.investments', 'core.things', 'Valuable things count toward net worth.'],
  ['finances.income', 'business.clients', 'Freelance income comes from clients.'],
  ['finances.taxes', 'business.operations', 'Business registrations, sales tax and quarterly estimates.'],
  ['career.work', 'business.clients', 'Side work and freelancing.'],
  ['career.profile', 'government.service', 'Military service on your résumé.'],
  ['health.care', 'government.service', 'VA health care.'],
  ['health.care', 'health.vision', 'Eye and hearing exams.'],
  ['health.care', 'health.reproductive', 'Screenings and well-woman visits (private).'],
  ['health.mental', 'health.recovery', 'Support for cutting back or quitting.'],
  ['safety.scams', 'legal.matters', 'Disputes, small claims and police reports.'],
  ['finances.debt', 'legal.matters', 'Collections and debt lawsuits.'],
  ['home.homes', 'legal.matters', 'Landlord disputes and deposits.'],
  ['family.household', 'legal.immigration', 'Family members\' immigration cases.'],
  ['core.places', 'nature.outdoors', 'Parks and trails you visit.'],
  ['local.attractions', 'nature.outdoors', 'Plan an outing.'],
  ['home.homes', 'safety.neighborhood', 'What is happening around your home.'],
  ['core.people', 'social.friends', 'Keep in touch with friends.'],
  ['personal.journal', 'social.dating', 'Dates worth remembering.'],
  ['core.calendar', 'social.gatherings', 'Parties and holidays you host.'],
  ['food.meals', 'social.gatherings', 'Menus for gatherings.'],
  ['technology.apps', 'technology.digitallife', 'Download your data and clean up old accounts.'],
  ['core.files', 'core.things', 'Receipts and manuals belong to things.'],
]);
