// LEGAL (new in the framework pass, F-14): the American Time Use Survey counts "legal services" as
// its own activity, and the life events people most dread (a death, a lawsuit, an immigration case,
// a ticket, a dispute with a landlord or a company) all run on documents and deadlines. Government >
// Documents moves here (F-18). Seymour is never a lawyer: it keeps facts, dates and documents
// organized, explains in plain words with sources, and points to free legal aid. It never stores the
// contents of a will or passwords, only where things are kept and who holds them.
SEY.group({
  id: 'legal', name: 'Legal', icon: 'scale', pitch: 'Your papers and your rights: IDs and renewals, legal matters and deadlines, contracts and leases, your estate plan and "if something happens to me", and immigration cases.',
  team: [
    { who: 'Legal aid attorney (LSC-funded)', on: 'matters', says: ['Most people facing a legal problem never talk to a lawyer; free legal aid and court self-help centers exist in every state.', 'Deadlines decide cases: an answer to a lawsuit, an appeal window, a response to a notice. Missing one loses the case.'],
      changed: ['Legal matters track every deadline with reminders and link LawHelp.org and court self-help for the person\'s state.'] },
    { who: 'Paralegal and court clerk', on: 'matters', says: ['Keep the case number, court, judge, every filing with its date, and every hearing; bring copies.'], changed: ['Matters hold filings, hearings and correspondence with dates; a "what to bring" list for each hearing.'] },
    { who: 'Contract attorney', on: 'contracts', says: ['Auto-renewals, cancellation windows and notice periods cost people money; know the dates.', 'Keep a signed copy of every agreement and what each side promised.'],
      changed: ['Contracts show auto-renew and the last day to cancel, with obligations and a reminder before the notice window.'] },
    { who: 'Estate planning attorney', on: 'estate', says: ['Everyone needs a will or trust, a financial power of attorney, a health care proxy and advance directive, and beneficiaries on every account. Beneficiary designations override the will.', 'Tell people where documents are; don\'t store passwords in an estate list.'],
      changed: ['Estate: document checklist with where each original is kept, beneficiaries per account, guardians for kids and pets, digital legacy contacts, final wishes, and an "if something happens to me" letter.'] },
    { who: 'Probate and bereavement specialist', on: 'estate', says: ['After a death, families must notify Social Security, close accounts, claim benefits and life insurance, and settle the estate; a checklist with who to call saves weeks.'],
      changed: ['"When someone dies" checklist built from what Seymour knows about that person\'s accounts, policies and benefits.'] },
    { who: 'Immigration attorney and DOJ-accredited representative', on: 'immigration', says: ['Receipt numbers, priority dates, status expiration and travel rules are life-changing; reminders must be early and accurate, with official sources only.', 'Notario fraud is common; only lawyers and accredited representatives may give immigration legal advice.'],
      changed: ['Immigration tracks cases by receipt number with links to USCIS case status, documents by expiration, and a warning about notario fraud with the DOJ list of accredited representatives.'] },
    { who: 'Records manager (vital records)', on: 'documents', says: ['Know where originals are (safe, deposit box, lawyer) and when each ID expires; renewal lead times differ by state.'], changed: ['Documents (moved from Government) shows where originals are kept and uses the commons renewal rules by state.'] },
    { who: 'Expert developers (Seymour team)', on: 'legal', says: ['Commons legal group has LegalMatters, LegalMatterDocuments, Contracts and ContractObligations; documents use PersonDocuments and DocumentRenewalRules. New: MatterDeadlines, EstateItems, Beneficiaries, ImmigrationCases.', 'Everything in Legal is private (app lock, encrypted backup); nothing leaves the device.'] },
  ],
  modules: [
    // ---------------------------------------------------------------------------------- Matters
    { id: 'matters', name: 'Legal matters', icon: 'gavel', pitch: 'Disputes, lawsuits, tickets, claims and court cases: deadlines, hearings, filings and who\'s helping you, plus free legal aid.',
      tabs: [
        { id: 'matters', name: 'Matters', table: 'LegalMatters', from: 'commons', view: 'board:Status', about: 'Each legal problem: what kind, court and case number, your lawyer or legal aid, and status.',
          cols: [['Name', 'text', 'Matter', '', 'req list'], ['MatterType', 'pick:Dispute|Litigation|Claim|Compliance|Traffic|Small Claims|Eviction|Family|Estate|Other', 'Kind', '', 'list more'], ['Status', 'pick:Open|On Hold|Closed', 'Status', '', 'req list'], ['CourtCaseNumber', 'text', 'Case number', '', 'list'], ['AttorneyPersonID', 'ref:People', 'Lawyer or advocate', '', 'list'], ['OpenedDate', 'date', 'Opened', '', 'list'], ['Description', 'long', 'What happened', '', 'priv']],
          rows: [['Security deposit dispute', 'Small Claims', 'Open', '', '', '2026-10-05', 'Former landlord kept $600 without an itemized list.'], ['Speeding ticket (I-71)', 'Traffic', 'Closed', '2026 TRD 01234 (example)', '', '2026-04-11', 'Paid fine; 2 points.']] },
        { id: 'deadlines', name: 'Deadlines and hearings', table: 'MatterDeadlines', from: 'new', view: 'timeline', about: 'Every date that matters: answer due, hearing, appeal window, payment due; reminders at 14, 7 and 2 days.',
          cols: [['LegalMatterID', 'ref:LegalMatters', 'Matter', '', 'req list auto=matters'], ['Name', 'text', 'What', '', 'req list'], ['DueAt', 'datetime', 'When', '', 'req list'], ['Kind', 'pick:Answer|Hearing|Filing|Appeal|Payment|Mediation|Other', 'Kind', '', 'list'], ['Place', 'text', 'Where', 'Court address or video link.', 'list'], ['Status', 'pick:Upcoming|Done|Missed|Moved', 'Status', '', 'list']],
          rows: [['Security deposit dispute', 'File small claims complaint', '2027-01-15 16:00', 'Filing', 'Franklin County Municipal Court', 'Upcoming']] },
        { id: 'filings', name: 'Papers', table: 'LegalMatterDocuments', from: 'commons', about: 'Filings, letters, evidence and agreements for each matter, with dates.',
          cols: [['LegalMatterID', 'ref:LegalMatters', 'Matter', '', 'req list'], ['Name', 'text', 'Paper', '', 'req list'], ['DocumentType', 'pick:Filing|Correspondence|Evidence|Agreement|Other', 'Kind', '', 'list'], ['DocumentDate', 'date', 'Date', '', 'list'], ['FileURL', 'file', 'File', '', 'req']],
          rows: [['Security deposit dispute', 'Demand letter to landlord', 'Correspondence', '2026-10-20', ''], ['Security deposit dispute', 'Move-out photos', 'Evidence', '2026-09-30', '']] },
      ],
      tools: [
        { id: 'demand', name: 'Demand letter', status: 'works', about: 'A plain, dated demand letter filled from the matter, citing your state\'s rule where Seymour has one (deposits, refunds).', uses: ['matters', 'filings', 'home.homes'] },
        { id: 'help', name: 'Find free legal help', status: 'works', about: 'Legal aid, court self-help centers and lawyer referral for your state and kind of problem.', uses: ['courtlistener'] },
        { id: 'bring', name: 'What to bring to court', status: 'works', about: 'Checklist for a hearing: papers, copies, witnesses, ID, and how to dress and behave.', uses: ['deadlines', 'filings'] },
      ],
      see: ['lawhelp', 'lsc_find', 'court_self_help', 'lii_wex', 'stateside_legal', 'aba_free_legal_answers'],
      data: ['courtlistener', 'state_court_links'],
      links: [{ to: 'home.homes', how: 'Landlord disputes use the lease and move-in photos.' }, { to: 'finances.debt', how: 'Debt collection lawsuits.' }, { to: 'home.vehicles', how: 'Traffic tickets and points.' }, { to: 'core.calendar', how: 'Hearings on the calendar.' }],
      premium: [], income: [] },
    // ---------------------------------------------------------------------------------- Contracts
    { id: 'contracts', name: 'Contracts', icon: 'file-signature', pitch: 'Agreements you\'ve signed (gym, phone, alarm, service plans, employment, loans): renewal and cancellation dates, what each side promised, and the signed copy.',
      tabs: [
        { id: 'contracts', name: 'Contracts', table: 'Contracts', from: 'commons', about: 'Every agreement with its type, dates, auto-renew and the last day to cancel.',
          cols: [['Name', 'text', 'Agreement', '', 'req list'], ['ContractType', 'pick:Service Agreement|NDA|Employment|Lease|Purchase|License|Partnership|Vendor|Terms of Service|Other', 'Kind', '', 'list'], ['Status', 'pick:Draft|In Review|Out for Signature|Active|Expired|Terminated', 'Status', '', 'list'], ['EffectiveDate', 'date', 'Starts', '', 'list'], ['ExpirationDate', 'date', 'Ends', '', 'list'], ['AutoRenews', 'bool', 'Auto-renews', '', 'list'], ['RenewalNoticeDays', 'int', 'Notice to cancel (days)', 'Seymour reminds you before the window closes.', 'list'], ['DocumentURL', 'file', 'Signed copy', '', '']],
          rows: [['Planet Fitness membership', 'Service Agreement', 'Active', '2025-01-03', '', 'Yes', '30', ''], ['Riverbend Health offer letter', 'Employment', 'Active', '2021-03-15', '', '', '', '']] },
        { id: 'obligations', name: 'Promises', table: 'ContractObligations', from: 'commons', about: 'What each side agreed to do, and by when.',
          cols: [['ContractID', 'ref:Contracts', 'Agreement', '', 'req list auto=contracts'], ['Description', 'text', 'Promise', '', 'req list'], ['ResponsibleParty', 'text', 'Who', '', 'list'], ['DueDate', 'date', 'By', '', 'list'], ['Status', 'pick:Open|Done|Waived', 'Status', '', 'list']],
          rows: [['Planet Fitness membership', 'Annual fee $49 charged in February', 'Planet Fitness', '2027-02-15', 'Open']] },
      ],
      tools: [
        { id: 'cancel', name: 'Cancel it', status: 'works', about: 'Whether you can still cancel (for a sale at your home or a temporary location, the FTC Cooling-Off Rule\'s three-day date), then the steps, the notice deadline and a dated letter. State automatic-renewal laws and the federal ROSCA law cover subscriptions; the FTC\'s 2024 click-to-cancel rule was struck down in July 2025.', uses: ['contracts', 'ftc_cooling_off'] },
        { id: 'read', name: 'Plain-words summary', status: 'later', about: 'Highlights dates, fees, auto-renew and arbitration clauses in a contract you paste (on the device).', uses: ['contracts'] },
      ],
      see: ['ftc_negative_option', 'cfpb_complaint', 'tosdr_p'],
      data: ['tosdr'],
      links: [{ to: 'finances.expenses', how: 'Subscriptions and memberships charge money.' }, { to: 'home.homes', how: 'Leases.' }, { to: 'career.work', how: 'Employment agreements.' }, { to: 'core.tasks', how: 'Cancel-by reminders.' }],
      premium: [], income: [] },
    // ---------------------------------------------------------------------------------- Estate
    { id: 'estate', name: 'Estate', icon: 'scroll', pitch: 'Your plan for "if something happens to me": will, powers of attorney, health care wishes, beneficiaries, guardians, digital legacy and a letter for your family. Where things are, never passwords.',
      tabs: [
        { id: 'documents', name: 'Checklist', table: 'EstateItems', from: 'new', view: 'board:Status', about: 'The documents everyone should have, whether you have each one, where the original is, and when it was last reviewed.',
          cols: [['Name', 'pick:Will|Living trust|Financial power of attorney|Health care proxy|Advance directive (living will)|HIPAA release|Guardian for children|Guardian for pets|Funeral wishes|Letter of instruction', 'Document', '', 'req list'], ['Status', 'pick:Need|Drafting|Signed|Review', 'Status', '', 'req list'], ['WhereKept', 'text', 'Original kept', 'Safe, deposit box, lawyer\'s office…', 'list'], ['AgentPersonID', 'ref:People', 'Agent or guardian', '', 'list auto=core.people'], ['SignedDate', 'date', 'Signed', '', 'list'], ['ReviewDate', 'date', 'Review by', 'Every 3 to 5 years and after big life events.', 'list']],
          rows: [['Health care proxy', 'Signed', 'Fire safe, bedroom closet', 'Linda Ellis', '2024-05-02', '2029-05-02'], ['Will', 'Need', '', '', '', ''], ['Guardian for pets', 'Need', '', 'Sam Ortiz', '', '']] },
        { id: 'beneficiaries', name: 'Beneficiaries', table: 'Beneficiaries', from: 'new', about: 'Who receives each account and policy. These override a will, so they must be current.',
          cols: [['AccountID', 'ref:Accounts', 'Account or policy', 'Retirement, life insurance, bank (POD/TOD).', 'req list auto=finances.banking.accounts'], ['PersonID', 'ref:People', 'Beneficiary', '', 'req list'], ['Kind', 'pick:Primary|Contingent', 'Primary or backup', '', 'list'], ['Percent', 'pct', 'Share', '', 'list'], ['CheckedDate', 'date', 'Checked', '', 'list']],
          rows: [['Riverbend Health 401(k)', 'Linda Ellis', 'Primary', '100', '2025-01-10'], ['Group life insurance', 'Linda Ellis', 'Primary', '100', '2025-01-10']] },
        { id: 'digital', name: 'Digital legacy', table: 'OnlineAccounts', from: 'commons', filter: 'Legacy settings', about: 'For your main accounts: the legacy contact or inactive-account setting, and what you want done (memorialize, delete, download).',
          cols: [['OrganizationID', 'ref:Organizations', 'Account', '', 'req list'], ['LegacySetting', 'pick:Set|Not set|Not offered', 'Legacy contact set', 'Apple Legacy Contact, Google Inactive Account Manager, Facebook legacy contact…', 'list new'], ['Wish', 'pick:Memorialize|Delete|Download for family|Transfer', 'Your wish', '', 'list new'], ['LegacyPersonID', 'ref:People', 'Contact', '', 'list new']],
          rows: [['Google', 'Set', 'Download for family', 'Linda Ellis'], ['Facebook', 'Not set', 'Memorialize', '']] },
      ],
      tools: [
        { id: 'letter', name: 'If something happens to me', status: 'works', about: 'A printable letter for your family: where documents are, who to call, accounts and policies (names and last four only), wishes, pets, and digital legacy.', uses: ['documents', 'beneficiaries', 'digital', 'finances.banking.accounts', 'finances.insurance'] },
        { id: 'after-death', name: 'When someone dies', status: 'works', about: 'A step-by-step checklist (Social Security, accounts, benefits, insurance, credit bureaus, subscriptions) built from what Seymour knows about that person.', uses: ['core.people', 'finances.banking', 'finances.expenses', 'government.benefits'] },
        { id: 'forms', name: 'Free state forms', status: 'works', about: 'Your state\'s free advance directive and power of attorney forms, and whether a will must be witnessed or notarized.', uses: ['documents'] },
      ],
      see: ['caringinfo', 'prepare_for_care', 'naic_life_locator', 'usagov_death', 'ssa_survivors', 'lawhelp'],
      data: ['state_estate_rules'],
      links: [{ to: 'finances.banking', how: 'Accounts and their beneficiaries.' }, { to: 'finances.insurance', how: 'Life insurance.' }, { to: 'technology.security', how: 'Accounts for the digital legacy list.' }, { to: 'family.pets', how: 'A guardian for each pet.' }, { to: 'family.caregiving', how: 'A parent\'s documents.' }, { to: 'core.files', how: 'Scans of signed documents.' }],
      premium: [], income: [] },
    // ---------------------------------------------------------------------------------- Immigration
    { id: 'immigration', name: 'Immigration', icon: 'globe', pitch: 'Visas, green cards and citizenship: cases by receipt number, status and document expiration dates, travel rules, and trusted free help.',
      tabs: [
        { id: 'cases', name: 'Cases', table: 'ImmigrationCases', from: 'new', view: 'board:Status', about: 'Each USCIS, State Department or immigration court case with its receipt number and status.',
          cols: [['PersonID', 'ref:People', 'For', '', 'req list'], ['FormType', 'text', 'Form', 'I-130, I-485, I-765, N-400, DS-260…', 'req list'], ['ReceiptNumber', 'text', 'Receipt number', 'Opens USCIS case status.', 'list priv'], ['PriorityDate', 'date', 'Priority date', 'Compared to the Visa Bulletin.', 'list'], ['Status', 'pick:Preparing|Filed|Biometrics|Interview|RFE|Approved|Denied|Withdrawn', 'Status', '', 'req list'], ['NextStep', 'text', 'Next step', '', 'list']],
          rows: [], empty: 'For anyone with a visa, green card or citizenship case. Nothing here is shared.' },
        { id: 'status', name: 'Status and documents', table: 'TravelDocuments', from: 'commons', filter: 'Immigration documents', about: 'Visa, green card, work permit and I-94 with expiration dates (last four only).',
          cols: [['PersonID', 'ref:People', 'For', '', 'req list'], ['DocumentType', 'pick:Passport|Visa|National ID|Driver\'s License|Trusted Traveler|Vaccination Certificate|Other', 'Document', '', 'list more'], ['DocumentLastFour', 'last4', 'Number (last 4)', '', 'list'], ['ExpirationDate', 'date', 'Expires', '', 'list'], ['IssuingCountryID', 'ref:Countries', 'Country', '', 'list']],
          rows: [] },
      ],
      tools: [
        { id: 'case-status', name: 'Check case status', status: 'works', about: 'Opens USCIS case status for the receipt number and processing times for the form and office.', uses: ['cases', 'uscis_links'] },
        { id: 'bulletin', name: 'Visa Bulletin check', status: 'works', about: 'Compares your priority date with this month\'s Visa Bulletin chart.', uses: ['cases', 'visa_bulletin'] },
      ],
      see: ['uscis_p', 'doj_accredited_reps', 'immigration_advocates', 'ftc_notario', 'cbp_i94'],
      data: ['uscis_links', 'visa_bulletin'],
      links: [{ to: 'legal.documents', how: 'Passport and IDs.' }, { to: 'local.travel', how: 'Travel rules while a case is pending.' }, { to: 'career.work', how: 'Work permit dates.' }],
      premium: [], income: [] },
  ],
  rules: [
    { when: 'a legal deadline is 14, 7 or 2 days away', then: ['Put it on Today with what to bring; add a task.'], to: ['legal.matters', 'core.tasks'] },
    { when: 'a contract\'s cancellation window opens', then: ['Ask: keep or cancel? Cancel opens the steps and letter.'], to: ['legal.contracts', 'finances.expenses'] },
    { when: 'a life event happens (marriage, divorce, birth, death, new account)', then: ['Suggest reviewing beneficiaries and estate documents.'], to: ['legal.estate', 'personal.journal'] },
    { when: 'an estate document\'s review date passes', then: ['Add a review task.'], to: ['legal.estate'] },
    { when: 'an immigration document expires within 180 days', then: ['Put it on Today with the renewal form and filing window.'], to: ['legal.immigration'] },
    { when: 'an ID or license expires within its renewal window', then: ['Add a renewal task with the state\'s online link (renewal rules).'], to: ['legal.documents'] },
  ],
});
