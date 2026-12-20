// SAMPLE ROWS for Demo Mode (Adam, December 20: "sample data in every nook and cranny"; seed it with
// pop culture, from the popular to the obscure, mostly science fiction, horror and fantasy, and The
// Twilight Zone throughout). A tab's own `rows` are the design's sample rows; rows here are more of
// them, written as { Column: value } with the design's column names, for tabs whose design gave none
// and for tabs where a pop culture row shows the idea better. Everything is made up or a fictional
// reference: no real person's private details (scripts/demo.test.js checks the words too).
//
// app/demo/build.js puts these first, then each tab's own rows, then values worked out from each
// column's kind and name (app/demo/values.js). scripts/demo-rows.mjs writes them into the app;
// scripts/demo.test.js fails when a tab that keeps rows has none here or in its own `rows`.
(function (root) {
  const SEY = root.SEY || (root.SEY = { groups: [], D: {}, P: {}, team: [] });
  const add = (/** @type {Record<string, object[]>} */ o) => Object.assign(SEY.sampleRows || (SEY.sampleRows = {}), o);
  add({
    'business.operations.insurance': [
      { Name: 'General liability (Maple Street Repair)', PolicyType: 'Other', Premium: '480', RenewalDate: '2027-03-01' },
      { Name: 'Equipment floater, Talky Tina repair bench', PolicyType: 'Other', Premium: '120', RenewalDate: '2027-06-15' },
    ],
    'career.profile.licenses': [
      { CertificationID: 'CompTIA Security+', Status: 'Earned', CredentialID: '1138', IssueDate: '2024-02-12', ExpirationDate: '2027-02-12', CEHoursRequired: '50', RenewalFee: '50' },
      { CertificationID: 'Amateur radio license (Technician)', Status: 'Earned', CredentialID: '0451', IssueDate: '2023-10-31', ExpirationDate: '2033-10-31' },
    ],
    'career.jobs.offers': [
      { JobApplicationID: 'Systems Administrator, Massive Dynamic', BaseSalary: '68000', SalaryPeriod: 'Annual', Bonus: '2000', SignOnBonus: '1500', RetirementMatchPct: '4', HealthPremiumMonthly: '145', PTODays: '15', Contingencies: 'Background check|References', DecisionDeadline: '2027-01-08', StartDate: '2027-02-01', Status: 'Pending' },
    ],
    'family.household.allowance': [
      { PersonID: 'Anthony Fremont', EntryDate: '2026-12-13', Amount: '5', Jar: 'Save', Reason: 'Kept the cornfield tidy' },
      { PersonID: 'Anthony Fremont', EntryDate: '2026-12-06', Amount: '3', Jar: 'Spend', Reason: 'Comic books from the drugstore' },
    ],
    'family.parenting.pregnancy': [
      { PersonID: 'Janet Tyler', DueDate: '2027-05-19', BirthPlace: 'Willoughby General Hospital', Notes: 'Birth plan drafted; bag packed by week 36.' },
    ],
    'family.parenting.kids': [
      { FirstName: 'Christie Fremont', Birthdate: '2019-08-22' },
      { FirstName: 'Billy Lowery', Birthdate: '2016-03-04' },
    ],
    'family.parenting.checkups': [
      { PersonID: 'Christie Fremont', ScheduledAt: '2027-01-14 09:30', VisitAge: '7 years', Status: 'Scheduled' },
      { PersonID: 'Billy Lowery', ScheduledAt: '2026-11-02 15:00', VisitAge: '10 years', Status: 'Completed' },
    ],
    'family.parenting.milestones': [
      { PersonID: 'Christie Fremont', Milestone: 'Read a whole chapter book (The Phantom Tollbooth)', Area: 'Language', ReachedDate: '2026-10-12' },
      { PersonID: 'Billy Lowery', Milestone: 'Rode a bike without training wheels', Area: 'Movement', ReachedDate: '2022-06-18' },
    ],
    'family.parenting.childcare': [
      { OrganizationID: 'Sunnydale After School Club', CareType: 'After school', WeeklyCost: '85', Hours: 'Weekdays 3 to 6 PM', PickupPeople: 'Rupert Giles, Joyce Summers' },
    ],
    'family.parenting.activities': [
      { PersonID: 'Billy Lowery', OrganizationID: 'Hawkins Middle School', GradeLevel: '5th grade', SupportPlan: 'None', TeacherPersonID: 'Scott Clarke' },
    ],
    'finances.retirement.pensions': [
      { Name: 'Rekall pension (vested)', PayerOrganizationID: 'Rekall Incorporated', ExpectedAmount: '640', StartDate: '2057-04-01' },
      { Name: 'Social Security estimate', PayerOrganizationID: 'Social Security Administration', ExpectedAmount: '2140', StartDate: '2059-04-01' },
    ],
    'health.reproductive.cycle': [
      { LogDate: '2026-12-02', Flow: 'Medium', Symptoms: 'Cramps|Tired', Notes: 'Heating pad and a Night Gallery rerun.' },
      { LogDate: '2026-12-03', Flow: 'Light', Symptoms: 'Headache' },
    ],
    'health.reproductive.contraception': [
      { MedicationID: 'Norethindrone 0.35 mg', StartDate: '2026-01-05', NextRefillDate: '2027-01-02' },
    ],
    'health.reproductive.screenings': [
      { ScheduledAt: '2027-02-09 10:15', Reason: 'Annual well-woman visit and Pap test', Status: 'Scheduled' },
    ],
    'health.access.needs': [
      { PersonID: 'Henry Bemis', Area: 'Vision', Accommodation: 'Large-print materials and a spare pair of reading glasses', Where: 'Work|Home' },
      { PersonID: 'Gart Williams', Area: 'Mobility', Accommodation: 'Ground-floor seat near the exit on train trips', Where: 'Travel' },
    ],
    'health.access.equipment': [
      { Name: 'Spare reading glasses (+2.50)', PurchaseDate: '2026-08-14', Notes: 'Kept in the bank vault drawer, just in case.' },
      { Name: 'Folding cane', PurchaseDate: '2025-03-02', WarrantyEndDate: '2027-03-02' },
    ],
    'health.access.requests': [
      { Name: 'Ask Willoughby Library for an accessible study carrel', RelatedOrganizationID: 'Willoughby Public Library', Status: 'In Progress' },
    ],
    'legal.immigration.cases': [
      { PersonID: 'Trillian Astra', FormType: 'I-765 (work permit)', ReceiptNumber: 'IOE0912345678', PriorityDate: '2026-09-03', Status: 'Biometrics', NextStep: 'Biometrics appointment on Jan 6' },
    ],
    'legal.immigration.status': [
      { PersonID: 'Trillian Astra', DocumentType: 'Passport', DocumentLastFour: '4242', ExpirationDate: '2031-04-30', IssuingCountryID: 'United Kingdom' },
    ],
    'local.travel.flights': [
      { FlightNumber: 'OA815', AirlineOrganizationID: 'Oceanic Airlines', DepartureAirportID: 'SYD', ArrivalAirportID: 'LAX', DepartureAt: '2027-03-22 14:55', ArrivalAt: '2027-03-22 10:40', Seats: '23B', Status: 'Scheduled' },
      { FlightNumber: 'TZ2000', AirlineOrganizationID: 'Twilight Air', DepartureAirportID: 'CMH', ArrivalAirportID: 'LAX', DepartureAt: '2026-11-20 19:20', ArrivalAt: '2026-11-20 21:35', Seats: '7A (the wing seat)', Status: 'Arrived' },
    ],
    'safety.scams.recovery': [
      { Name: 'Report the "Talky Tina refund" text to the FTC', Status: 'Completed', Reference: 'FTC report 2026-1138', DoneDate: '2026-12-01' },
      { Name: 'Freeze credit at all three bureaus', Status: 'In Progress' },
    ],
    'social.dating.dates': [
      { PersonName: 'Nan Adams', MetVia: 'Friends', StartAt: '2027-01-09 19:00', Place: 'The Double R Diner', Notes: 'Pie, coffee, and no hitchhikers.' },
      { PersonName: 'Martin Sloan', MetVia: 'Event', StartAt: '2026-12-12 18:30', Place: 'Homewood bandstand concert', Notes: 'Talked about summers past.' },
    ],
  });
})(typeof window !== 'undefined' ? window : globalThis);
